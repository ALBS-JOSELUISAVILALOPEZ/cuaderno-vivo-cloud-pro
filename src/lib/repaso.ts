import type { Node as PMNode } from '@tiptap/pm/model'
import type { Biblioteca, Contenidos } from '../types'
import { carasDeCuaderno } from '../store/useStore'
import { docDesdeJSON } from './indice'
import { ES_ROTULO_REPREGUNTA, ES_ROTULO_RESPUESTA, infoParte, PREGUNTA_CIERRE, rotuloParte, ROTULO_RESPUESTA, ROTULOS_ANOTACION } from './protocolo'
import { leerClave, escribirClave } from './storage'

export type OrigenTarjeta = 'protocolo' | 'repregunta' | 'titulo' | 'propia'

export interface Tarjeta {
  id: string
  origen: OrigenTarjeta
  frente: string
  dorso: string
  caraId?: string
}

export interface EstadoTarjeta {
  caja: number
  proxima: number
  vistas: number
}

/** Días hasta el siguiente repaso según la caja (sistema Leitner). */
export const INTERVALOS = [0, 0, 1, 3, 7, 14, 30]

const texto = (n: PMNode) => n.textBetween(0, n.content.size, '\n', ' ').replace(/\n{3,}/g, '\n\n').trim()

/** Texto real de una parte, sin los rótulos vacíos «Pregunta n:» / «Mi respuesta:» del punto 6. */
const sinRotulos = (t: string) =>
  t
    .split('\n')
    .map((l) => l.replace(/^\s*pregunta\s+\d+\s*:\s*/i, '').replace(new RegExp(`^\\s*${ROTULO_RESPUESTA.trim()}\\s*`, 'i'), '').trim())
    .map((l) => ROTULOS_ANOTACION.reduce((t, r) => (t.toLowerCase().startsWith(r.trim().toLowerCase()) ? t.slice(r.trim().length).trim() : t), l))
    .filter(Boolean)
    .join('\n')

const SIN_RESPUESTA = '(sin respuesta escrita todavía)'
const ES_PREGUNTA_N = /^\s*pregunta\s+\d+\s*:\s*/i

/**
 * Frente y dorso de una repregunta. La de ahora: «❓ Repregunta:» (uno o más párrafos) hasta
 * «Respuesta:»; lo demás (incluido el protocolo) es el dorso. La antigua: su título y el resto.
 */
export function partesRepregunta(n: PMNode): { frente: string; dorso: string } {
  const hijos: PMNode[] = []
  n.forEach((h) => {
    hijos.push(h)
  })
  if (hijos[0]?.type.name === 'repreguntaTitulo') {
    return { frente: hijos[0].textContent.trim(), dorso: hijos.slice(1).map(texto).join('\n').trim() }
  }
  const frente: string[] = []
  const dorso: string[] = []
  let enRespuesta = false
  for (const h of hijos) {
    let t = texto(h)
    if (!enRespuesta && h.type.name === 'paragraph' && ES_ROTULO_RESPUESTA.test(t)) {
      enRespuesta = true
      t = t.replace(ES_ROTULO_RESPUESTA, '')
    }
    if (enRespuesta) dorso.push(t)
    else frente.push(t.replace(ES_ROTULO_REPREGUNTA, ''))
  }
  return { frente: frente.join('\n').trim(), dorso: dorso.join('\n').trim() }
}

/** Pares «Pregunta n» / «Mi respuesta» del punto 6 (solo los que tienen la pregunta escrita). */
export function preguntasDelPunto6(parte: PMNode): { pregunta: string; respuesta: string }[] {
  const out: { pregunta: string; respuesta: string }[] = []
  let actual: { pregunta: string; respuesta: string; enRespuesta: boolean } | null = null
  const cerrar = () => {
    if (actual && actual.pregunta.trim()) out.push({ pregunta: actual.pregunta.trim(), respuesta: actual.respuesta.trim() })
  }
  parte.forEach((h) => {
    if (h.type.name === 'protocoloRotulo' || h.type.name === 'protocoloGrupo') return
    const t = texto(h)
    if (ES_PREGUNTA_N.test(t)) {
      cerrar()
      actual = { pregunta: t.replace(ES_PREGUNTA_N, ''), respuesta: '', enRespuesta: false }
    } else if (actual && ES_ROTULO_RESPUESTA.test(t)) {
      actual.enRespuesta = true
      actual.respuesta += (actual.respuesta ? '\n' : '') + t.replace(ES_ROTULO_RESPUESTA, '')
    } else if (actual) {
      if (actual.enRespuesta) actual.respuesta += (actual.respuesta ? '\n' : '') + t
      else actual.pregunta += '\n' + t
    }
  })
  cerrar()
  return out
}

/** Tarjetas a partir de protocolos, repreguntas y títulos de los cuadernos indicados. */
export function tarjetasDeCuadernos(b: Biblioteca, contenidos: Contenidos, cuadernoIds: string[]): Tarjeta[] {
  const out: Tarjeta[] = []
  for (const cid of cuadernoIds) {
    for (const cara of carasDeCuaderno(b, cid)) {
      const json = contenidos[cara.id]
      const doc = json ? docDesdeJSON(json) : null
      if (!doc) continue
      let i = 0
      const hijos: PMNode[] = []
      doc.forEach((n) => {
        hijos.push(n)
      })
      hijos.forEach((n, idx) => {
        const t = n.type.name
        if (t === 'protocolo') {
          const tit = n.firstChild?.type.name === 'protocoloTitulo' ? n.firstChild.textContent.trim() : ''
          const tema = tit || (n.attrs.continuacion ? 'Protocolo (continuación)' : 'Protocolo sin título')
          n.forEach((p) => {
            if (p.type.name !== 'protocoloParte') return
            // los subtítulos editables van en el frente de la tarjeta, no en la respuesta
            let rotulo = ''
            let cuerpo = ''
            p.forEach((h) => {
              if (h.type.name === 'protocoloRotulo') rotulo = h.textContent.trim()
              else if (h.type.name !== 'protocoloGrupo') cuerpo += (cuerpo ? '\n' : '') + texto(h)
            })
            cuerpo = cuerpo.trim()
            if (!cuerpo || cuerpo === PREGUNTA_CIERRE || !sinRotulos(cuerpo)) return
            // Punto 6: una tarjeta por cada «Pregunta n», con su «Mi respuesta» detrás.
            if (String(p.attrs.parte) === '6') {
              const pares = preguntasDelPunto6(p)
              if (pares.length) {
                for (const par of pares) out.push({ id: `${cara.id}:p${i++}`, origen: 'protocolo', frente: `${tema}\n${par.pregunta}`, dorso: par.respuesta || SIN_RESPUESTA, caraId: cara.id })
                return
              }
            }
            const info = infoParte(String(p.attrs.parte), p.attrs)
            out.push({ id: `${cara.id}:p${i++}`, origen: 'protocolo', frente: `${tema}\n${rotulo || rotuloParte(info)}`, dorso: cuerpo, caraId: cara.id })
          })
        } else if (t === 'repregunta') {
          const { frente, dorso } = partesRepregunta(n)
          if (frente || dorso) out.push({ id: `${cara.id}:r${i++}`, origen: 'repregunta', frente: frente || 'Repregunta sin título', dorso: dorso || SIN_RESPUESTA, caraId: cara.id })
        } else if (t === 'heading' && n.textContent.trim()) {
          const nivel = n.attrs.level ?? 1
          let cuerpo = ''
          for (let k = idx + 1; k < hijos.length; k++) {
            const s = hijos[k]
            if (s.type.name === 'heading' && (s.attrs.level ?? 1) <= nivel) break
            if (s.type.name === 'protocolo' || s.type.name === 'repregunta') break
            cuerpo += (cuerpo ? '\n' : '') + texto(s)
            if (cuerpo.length > 700) break
          }
          if (cuerpo.trim()) out.push({ id: `${cara.id}:t${i++}`, origen: 'titulo', frente: n.textContent.trim(), dorso: cuerpo.trim().slice(0, 900), caraId: cara.id })
        }
      })
    }
  }
  return out
}

export const leerPropias = async () => (await leerClave<Tarjeta[]>('repaso:propias')) ?? []
export const guardarPropias = (t: Tarjeta[]) => escribirClave('repaso:propias', t)
export const leerEstados = async () => (await leerClave<Record<string, EstadoTarjeta>>('repaso:estados')) ?? {}
export const guardarEstados = (e: Record<string, EstadoTarjeta>) => escribirClave('repaso:estados', e)

/** Nuevo estado tras responder. */
export function calificar(e: EstadoTarjeta | undefined, sabia: boolean, ahora = Date.now()): EstadoTarjeta {
  const caja = sabia ? Math.min(6, (e?.caja ?? 1) + 1) : 1
  return { caja, vistas: (e?.vistas ?? 0) + 1, proxima: ahora + INTERVALOS[caja] * 86_400_000 }
}

/** Orden de estudio: primero las vencidas y nuevas, luego por caja. */
export function ordenar(ts: Tarjeta[], estados: Record<string, EstadoTarjeta>, ahora = Date.now()): Tarjeta[] {
  return [...ts].sort((a, b) => {
    const ea = estados[a.id]
    const eb = estados[b.id]
    const va = !ea || ea.proxima <= ahora ? 0 : 1
    const vb = !eb || eb.proxima <= ahora ? 0 : 1
    if (va !== vb) return va - vb
    return (ea?.caja ?? 0) - (eb?.caja ?? 0)
  })
}

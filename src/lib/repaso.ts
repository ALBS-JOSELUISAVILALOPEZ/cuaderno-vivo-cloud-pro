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

/* ------------------------------------------------------------ repaso corregido por la IA */

/** Medianoche de mañana (hora de este equipo): lo que fallas vuelve mañana temprano. */
export function inicioDeManana(ahora = Date.now()): number {
  const d = new Date(ahora)
  d.setHours(24, 0, 0, 0)
  return d.getTime()
}

/**
 * Nuevo estado según el puntaje de la IA: 1 sube de caja; 0,5 baja una caja y vuelve mañana;
 * 0 vuelve a la caja 1 y mañana.
 */
export function calificarConPuntaje(e: EstadoTarjeta | undefined, puntaje: number, ahora = Date.now()): EstadoTarjeta {
  if (puntaje >= 1) return calificar(e, true, ahora)
  const caja = puntaje > 0 ? Math.max(1, (e?.caja ?? 1) - 1) : 1
  return { caja, vistas: (e?.vistas ?? 0) + 1, proxima: inicioDeManana(ahora) }
}

export interface RevisionIA {
  /** 1 correcta, 0,5 incompleta, 0 incorrecta */
  puntaje: number
  comentario: string
  /** Re-explicación en palabras sencillas (si no estuvo bien). */
  explicacion: string
}

export function instruccionRepaso(frente: string, dorso: string, respuesta: string): string {
  const sinDorso = !dorso.trim() || dorso.includes(SIN_RESPUESTA)
  return `Eres un tutor paciente que ayuda a un profesional de RR. HH. de Perú a repasar sus apuntes. Él respondió una tarjeta de repaso con sus propias palabras. Escribe en español y háblale de tú.

Compara su respuesta con la de su cuaderno. Acepta sinónimos, otro orden y sus propias palabras si la idea es correcta; no castigues la ortografía.${sinDorso ? ' La tarjeta no tiene respuesta escrita en el cuaderno: corrige con lo que sabes con seguridad y, si una cifra o norma puede haber cambiado, dilo con la palabra «verifica».' : ' No agregues datos, cifras ni normas que no estén en la respuesta del cuaderno.'}
Puntaje: 1 = correcta, 0.5 = incompleta o con un error menor, 0 = incorrecta o en blanco.
- «comentario»: 1 a 3 líneas: qué tiene bien y qué le falta o qué está mal.
- «explicacion»: si el puntaje no es 1, vuelve a explicar la idea en palabras sencillas con un ejemplo corto (máximo 6 líneas); si es 1, déjalo vacío.

Responde SOLO con JSON válido: {"puntaje":1,"comentario":"…","explicacion":"…"}

TARJETA (pregunta):
"""
${frente}
"""

RESPUESTA DE SU CUADERNO:
"""
${sinDorso ? '(no tiene)' : dorso}
"""

SU RESPUESTA:
"""
${respuesta.trim() || '(en blanco)'}
"""`
}

/** Lee la corrección de la IA; null si no se entiende. */
export function parsearRepaso(texto: string): RevisionIA | null {
  const limpio = texto.replace(/```(?:json)?\s*([\s\S]*?)```/i, '$1')
  const i = limpio.indexOf('{')
  const j = limpio.lastIndexOf('}')
  if (i < 0 || j <= i) return null
  let o: Record<string, unknown>
  try {
    o = JSON.parse(limpio.slice(i, j + 1).replace(/,\s*}/g, '}')) as Record<string, unknown>
  } catch {
    return null
  }
  const n = Number(o.puntaje)
  if (!Number.isFinite(n)) return null
  const p = n > 1 ? n / 100 : n
  const puntaje = p >= 0.75 ? 1 : p >= 0.25 ? 0.5 : 0
  const s = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, 2000) : '')
  return { puntaje, comentario: s(o.comentario), explicacion: puntaje < 1 ? s(o.explicacion) : '' }
}

/* ------------------------------------------------------------ resumen del día */

export interface RepasoDelDia {
  /** «2026-12-01» (fecha de este equipo) */
  dia: string
  items: { id: string; frente: string; puntaje: number; hora: number; caraId?: string }[]
}

export const claveDia = (t = Date.now()) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function leerDia(ahora = Date.now()): Promise<RepasoDelDia> {
  const d = await leerClave<RepasoDelDia>('repaso:dia')
  return d && d.dia === claveDia(ahora) && Array.isArray(d.items) ? d : { dia: claveDia(ahora), items: [] }
}

/** Anota una tarjeta repasada hoy (la última respuesta de cada tarjeta es la que cuenta). */
export function anotarEnDia(d: RepasoDelDia, item: RepasoDelDia['items'][number], ahora = Date.now()): RepasoDelDia {
  const base = d.dia === claveDia(ahora) ? d.items.filter((x) => x.id !== item.id) : []
  return { dia: claveDia(ahora), items: [...base, { ...item, frente: item.frente.slice(0, 200) }].slice(-500) }
}
export const guardarDia = (d: RepasoDelDia) => escribirClave('repaso:dia', d)

import { generateJSON, type JSONContent } from '@tiptap/core'
import { marked } from 'marked'
import type { Biblioteca, Cara, Contenidos, Cuaderno, Hoja, Libro, RespaldoJSON, Tomo } from '../../types'
import { crearExtensiones } from '../../editor/extensiones'
import { ahora, letraCara, uid } from '../ids'
import { PROPS_DEFECTO } from '../paper'
import { bibliotecaVacia } from '../../store/useStore'

let extensiones: ReturnType<typeof crearExtensiones> | null = null
const ext = () => (extensiones ??= crearExtensiones())

export function htmlAJSON(html: string): JSONContent {
  try {
    const j = generateJSON(html || '<p></p>', ext())
    if (!j.content?.length) return { type: 'doc', content: [{ type: 'paragraph' }] }
    return j
  } catch {
    return { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: html.replace(/<[^>]+>/g, ' ') }] }] }
  }
}

export function markdownAHTML(md: string): string {
  return marked.parse(md, { gfm: true, breaks: false, async: false }) as string
}

export function textoAHTML(t: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return t
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

export interface ResultadoImport {
  biblioteca: Biblioteca
  contenidos: Contenidos
  resumen: string
}

/** Valida y repara un respaldo propio (ids faltantes, caras sin contenido, etc.). */
function repararBiblioteca(b: Biblioteca, c: Contenidos): ResultadoImport {
  const out = bibliotecaVacia()
  out.meta = { ...out.meta, ...(b.meta ?? {}) }
  const contenidos: Contenidos = {}
  let nCaras = 0
  for (const tid of b.tomoIds ?? []) {
    const t = b.tomos?.[tid]
    if (!t) continue
    out.tomos[tid] = { ...t, libroIds: [] }
    out.tomoIds.push(tid)
    for (const lid of t.libroIds ?? []) {
      const l = b.libros?.[lid]
      if (!l) continue
      out.libros[lid] = { ...l, tomoId: tid, cuadernoIds: [] }
      out.tomos[tid].libroIds.push(lid)
      for (const cid of l.cuadernoIds ?? []) {
        const cu = b.cuadernos?.[cid]
        if (!cu) continue
        out.cuadernos[cid] = { ...cu, libroId: lid, tipo: cu.tipo ?? 'sesion', hojaIds: [] }
        out.libros[lid].cuadernoIds.push(cid)
        for (const hid of cu.hojaIds ?? []) {
          const h = b.hojas?.[hid]
          if (!h) continue
          out.hojas[hid] = { ...h, cuadernoId: cid, caraIds: [] }
          out.cuadernos[cid].hojaIds.push(hid)
          for (const caraId of h.caraIds ?? []) {
            const cara = b.caras?.[caraId]
            if (!cara) continue
            out.caras[caraId] = {
              ...cara,
              hojaId: hid,
              props: { ...PROPS_DEFECTO, ...(cara.props ?? {}), margenes: { ...PROPS_DEFECTO.margenes, ...(cara.props?.margenes ?? {}) } },
              temas: cara.temas ?? [],
              tags: cara.tags ?? [],
              notas: cara.notas ?? {},
              comentarios: cara.comentarios ?? {},
              tinta: cara.tinta ?? [],
              modo: cara.modo ?? 'paginado',
            }
            out.hojas[hid].caraIds.push(caraId)
            contenidos[caraId] = c?.[caraId] ?? { type: 'doc', content: [{ type: 'paragraph' }] }
            nCaras++
          }
        }
      }
    }
  }
  return { biblioteca: out, contenidos, resumen: `${out.tomoIds.length} tomo(s), ${Object.keys(out.cuadernos).length} cuaderno(s), ${nCaras} cara(s)` }
}

const titulo = (o: Record<string, unknown>, def: string) => String(o.titulo ?? o.title ?? o.nombre ?? o.name ?? def)
const arr = (o: Record<string, unknown>, ...claves: string[]) => {
  for (const k of claves) if (Array.isArray(o[k])) return o[k] as Record<string, unknown>[]
  return []
}

/** Importa estructuras anidadas de las versiones HTML anteriores (tomos › libros › cuadernos › hojas/sheets › caras/faceA/faceB). */
function importarAnidado(raiz: Record<string, unknown>): ResultadoImport | null {
  const tomosIn = arr(raiz, 'tomos')
  if (!tomosIn.length) return null
  const b = bibliotecaVacia()
  const contenidos: Contenidos = {}
  let nCaras = 0
  for (const [ti, t] of tomosIn.entries()) {
    const tomo: Tomo = { id: uid('tomo'), titulo: titulo(t, `Tomo ${ti + 1}`), libroIds: [], creado: ahora() }
    b.tomos[tomo.id] = tomo
    b.tomoIds.push(tomo.id)
    for (const [li, l] of arr(t, 'libros', 'books').entries()) {
      const libro: Libro = { id: uid('libro'), tomoId: tomo.id, titulo: titulo(l, `Libro ${li + 1}`), cuadernoIds: [], creado: ahora() }
      b.libros[libro.id] = libro
      tomo.libroIds.push(libro.id)
      for (const [ci, c] of arr(l, 'cuadernos', 'notebooks').entries()) {
        const tipoTxt = String(c.tipo ?? c.type ?? '').toLowerCase()
        const cu: Cuaderno = { id: uid('cuad'), libroId: libro.id, titulo: titulo(c, `Cuaderno ${ci + 1}`), tipo: tipoTxt.startsWith('estruct') ? 'estructurado' : 'sesion', hojaIds: [], creado: ahora() }
        b.cuadernos[cu.id] = cu
        libro.cuadernoIds.push(cu.id)
        for (const [hi, h] of arr(c, 'hojas', 'sheets', 'pages').entries()) {
          const hoja: Hoja = { id: uid('hoja'), cuadernoId: cu.id, titulo: titulo(h, `Hoja ${hi + 1}`), caraIds: [], creado: ahora() }
          b.hojas[hoja.id] = hoja
          cu.hojaIds.push(hoja.id)
          const caras: Record<string, unknown>[] = arr(h, 'caras', 'faces')
          if (!caras.length) {
            for (const k of ['faceA', 'faceB', 'caraA', 'caraB']) if (h[k] && typeof h[k] === 'object') caras.push(h[k] as Record<string, unknown>)
            for (const k of ['htmlA', 'htmlB', 'contentA', 'contentB']) if (typeof h[k] === 'string') caras.push({ html: h[k] })
            if (!caras.length && (typeof h.html === 'string' || typeof h.contenido === 'string')) caras.push(h)
          }
          if (!caras.length) caras.push({ html: '' })
          caras.forEach((f, i) => {
            const cara: Cara = {
              id: uid('cara'),
              hojaId: hoja.id,
              titulo: `Cara ${letraCara(i)}`,
              temas: Array.isArray(f.temas) ? (f.temas as string[]) : [],
              tags: Array.isArray(f.tags) ? (f.tags as string[]).map((x) => String(x).replace(/^#/, '')) : [],
              props: { ...PROPS_DEFECTO },
              modo: 'paginado',
              notas: {},
              comentarios: {},
              tinta: [],
              actualizado: ahora(),
            }
            if (String(f.bgPattern ?? '').includes('line')) cara.props.trama = 'rayado'
            if (String(f.bgPattern ?? '').includes('grid')) cara.props.trama = 'cuadriculado'
            if (String(f.bgPattern ?? '').includes('dot')) cara.props.trama = 'punteado'
            const notas = arr(f, 'marginalNotes', 'notas')
            notas.forEach((n) => {
              const id = String(n.id ?? uid('nota'))
              cara.notas[id] = { id, texto: String(n.text ?? n.texto ?? ''), color: '#f59e0b', creado: ahora() }
            })
            b.caras[cara.id] = cara
            hoja.caraIds.push(cara.id)
            const html = String(f.html ?? f.contenido ?? f.content ?? '')
            const conNotas = html.replace(/data-note-id="([^"]+)"/g, 'data-nota="$1"').replace(/class="marginal-anchor"/g, 'class="cv-nota"')
            contenidos[cara.id] = typeof f.content === 'object' && f.content ? (f.content as JSONContent) : htmlAJSON(conNotas)
            nCaras++
          })
        }
      }
    }
  }
  return { biblioteca: b, contenidos, resumen: `${b.tomoIds.length} tomo(s), ${Object.keys(b.cuadernos).length} cuaderno(s), ${nCaras} cara(s) desde una versión anterior` }
}

/** Lee un archivo JSON de respaldo (propio o de versiones anteriores). */
export function importarJSON(texto: string): ResultadoImport {
  let datos: unknown
  try {
    datos = JSON.parse(texto)
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  const d = datos as Partial<RespaldoJSON> & Record<string, unknown>
  if (d.biblioteca && (d.biblioteca as Biblioteca).tomoIds) return repararBiblioteca(d.biblioteca as Biblioteca, (d.contenidos as Contenidos) ?? {})
  if ((d as unknown as Biblioteca).tomoIds && (d as unknown as Biblioteca).caras) return repararBiblioteca(d as unknown as Biblioteca, {})
  const anidado = importarAnidado(d)
  if (anidado) return anidado
  if (d.state && typeof d.state === 'object') {
    const a = importarAnidado(d.state as Record<string, unknown>)
    if (a) return a
  }
  throw new Error('No reconozco el formato. Usa un respaldo JSON de Cuaderno Vivo.')
}

/**
 * Une una biblioteca importada con la actual sin pisar nada (ids nuevos si chocan).
 * Un tomo con el mismo nombre que uno existente no se duplica: sus libros entran en él, y lo mismo
 * con los libros del mismo nombre. Los cuadernos siempre se agregan; si ya hay uno con ese nombre
 * en el mismo libro, el importado lleva «(importado)» para distinguirlo.
 */
export function fusionar(actual: Biblioteca, contActual: Contenidos, nueva: ResultadoImport): { biblioteca: Biblioteca; contenidos: Contenidos } {
  const b: Biblioteca = JSON.parse(JSON.stringify(actual))
  const c: Contenidos = { ...contActual }
  const choca = (id: string) => !!(b.tomos[id] || b.libros[id] || b.cuadernos[id] || b.hojas[id] || b.caras[id])
  const mapa = new Map<string, string>()
  const nid = (id: string, pref: string) => {
    if (!mapa.has(id)) mapa.set(id, choca(id) ? uid(pref) : id)
    return mapa.get(id)!
  }
  const clave = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const n = nueva.biblioteca
  const agregadas: string[] = []
  for (const tid of n.tomoIds) {
    const t = n.tomos[tid]
    const igual = b.tomoIds.find((x) => clave(b.tomos[x].titulo) === clave(t.titulo))
    const ntid = igual ?? nid(tid, 'tomo')
    if (!igual) {
      b.tomos[ntid] = { ...t, id: ntid, libroIds: [] }
      b.tomoIds.push(ntid)
    }
    for (const lid of t.libroIds) {
      const l = n.libros[lid]
      const libroIgual = b.tomos[ntid].libroIds.find((x) => clave(b.libros[x].titulo) === clave(l.titulo))
      const nl = libroIgual ?? nid(lid, 'libro')
      if (!libroIgual) {
        b.libros[nl] = { ...l, id: nl, tomoId: ntid, cuadernoIds: [] }
        b.tomos[ntid].libroIds.push(nl)
      }
      for (const cid of l.cuadernoIds) {
        const cu = n.cuadernos[cid]
        const nc = nid(cid, 'cuad')
        const repetido = b.libros[nl].cuadernoIds.some((x) => clave(b.cuadernos[x].titulo) === clave(cu.titulo))
        b.cuadernos[nc] = { ...cu, id: nc, libroId: nl, titulo: repetido ? `${cu.titulo} (importado)` : cu.titulo, hojaIds: cu.hojaIds.map((x) => nid(x, 'hoja')) }
        b.libros[nl].cuadernoIds.push(nc)
        for (const hid of cu.hojaIds) {
          const h = n.hojas[hid]
          const nh = nid(hid, 'hoja')
          b.hojas[nh] = { ...h, id: nh, cuadernoId: nc, caraIds: h.caraIds.map((x) => nid(x, 'cara')) }
          for (const caraId of h.caraIds) {
            const nca = nid(caraId, 'cara')
            b.caras[nca] = { ...n.caras[caraId], id: nca, hojaId: nh }
            c[nca] = nueva.contenidos[caraId] ?? { type: 'doc', content: [{ type: 'paragraph' }] }
            agregadas.push(nca)
          }
        }
      }
    }
  }
  // Si alguna cara cambió de id (ya existía una igual), los enlaces internos del respaldo la siguen.
  const cambiadas = new Map([...mapa].filter(([viejo, nuevo]) => viejo !== nuevo && n.caras[viejo]))
  if (cambiadas.size) for (const id of agregadas) c[id] = reescribirEnlacesInternos(c[id], cambiadas)
  return { biblioteca: b, contenidos: c }
}

/** Cambia los enlaces «#cara:viejo» por «#cara:nuevo» según el mapa (devuelve un documento nuevo solo si cambió algo). */
export function reescribirEnlacesInternos(doc: JSONContent, mapa: Map<string, string>): JSONContent {
  let cambio = false
  const visitar = (n: JSONContent): JSONContent => {
    let marks = n.marks
    if (marks?.some((m) => m.type === 'link' && typeof m.attrs?.href === 'string' && m.attrs.href.startsWith('#cara:') && mapa.has(m.attrs.href.slice(6)))) {
      cambio = true
      marks = marks.map((m) => (m.type === 'link' && typeof m.attrs?.href === 'string' && mapa.has(m.attrs.href.slice(6)) ? { ...m, attrs: { ...m.attrs, href: `#cara:${mapa.get(m.attrs.href.slice(6))}` } } : m))
    }
    const content = n.content?.map(visitar)
    return { ...n, ...(marks ? { marks } : {}), ...(content ? { content } : {}) }
  }
  const out = visitar(doc)
  return cambio ? out : doc
}

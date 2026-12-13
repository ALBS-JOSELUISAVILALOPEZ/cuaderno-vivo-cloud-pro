import type { Editor, JSONContent } from '@tiptap/core'
import { Fragment, type Node as PMNode } from '@tiptap/pm/model'
import { TextSelection, type Transaction } from '@tiptap/pm/state'
import { canJoin } from '@tiptap/pm/transform'
import type { EditorView } from '@tiptap/pm/view'
import { areaDe, cuandoSeMonte, editorDe, pedirFoco } from './registro'
import { getStore } from '../store/useStore'
import { uid } from '../lib/ids'

/**
 * Paginado automático entre caras.
 *
 *  - Cara en "paginado": si el contenido no cabe, lo que sobra pasa al inicio de la cara
 *    siguiente (Cara A → Cara B → Cara A de la hoja siguiente, empujando hacia abajo lo que
 *    ya tenga; si no hay hoja siguiente, una hoja nueva con Cara A y Cara B). Los párrafos, listas,
 *    tablas (por filas), protocolos y repreguntas se parten sin perder texto.
 *  - Si después queda espacio (se borró texto o la hoja creció), el contenido que llegó
 *    por el flujo vuelve a la cara anterior y se vuelve a unir con su otra mitad.
 *  - Cara en "expandible": crece hacia abajo y no pasa nada a la cara siguiente.
 *  - El cursor sigue al texto: si estabas escribiendo en lo que pasó a la otra cara,
 *    sigues escribiendo allí, sin saltar a la hoja 1.
 */

const pendientes = new Set<string>()
let raf = 0
/**
 * Anti-rebote: si una cara trajo contenido de la siguiente y enseguida tuvo que devolverlo
 * (quedó igual que antes), no vuelve a intentarlo hasta que su texto cambie.
 */
const antesDeAspirar = new Map<string, string>()
const bloqueoAspirar = new Map<string, string>()
/**
 * Huella del documento para el anti-rebote. Cuenta el texto y también los atributos de cada nodo
 * (tamaño de letra, ancho, datos de una calculadora…): si solo cambia la letra con A−, la huella
 * cambia y la cara vuelve a intentar traer lo que quedó en la siguiente. Antes solo miraba el texto
 * y una calculadora achicada se quedaba partida con un hueco que no dejaba escribir.
 */
export function firma(d: PMNode): string {
  let h = 0x811c9dc5
  const mezclar = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 0x01000193)
    }
  }
  d.descendants((n) => {
    mezclar(n.type.name)
    mezclar(n.isText ? n.text ?? '' : JSON.stringify(n.attrs))
    for (const m of n.marks) mezclar(m.type.name + JSON.stringify(m.attrs))
    mezclar('|')
    return true
  })
  return `${d.content.size}|${d.childCount}|${(h >>> 0).toString(36)}`
}
const operaciones = new Map<string, number[]>()
const pausadas = new Map<string, number>()

export function programarRevision(caraId: string) {
  pendientes.add(caraId)
  if (!raf) raf = requestAnimationFrame(procesar)
}

function procesar() {
  raf = 0
  const ids = [...pendientes]
  pendientes.clear()
  for (const id of ids) {
    try {
      revisar(id)
    } catch (e) {
      console.warn('[paginado]', e)
    }
  }
}

/** Freno de seguridad: si una cara hace demasiadas operaciones seguidas, se pausa un momento. */
function permitir(caraId: string): boolean {
  const ahora = performance.now()
  const hasta = pausadas.get(caraId)
  if (hasta && ahora < hasta) {
    setTimeout(() => programarRevision(caraId), hasta - ahora + 20)
    return false
  }
  const lista = (operaciones.get(caraId) ?? []).filter((t) => ahora - t < 2000)
  lista.push(ahora)
  operaciones.set(caraId, lista)
  if (lista.length > 90) {
    pausadas.set(caraId, ahora + 1500)
    operaciones.set(caraId, [])
    console.warn('[paginado] pausa de seguridad en', caraId)
    return false
  }
  return true
}

interface Medidor {
  top: number
  escala: number
}

function medidor(view: EditorView): Medidor {
  const r = view.dom.getBoundingClientRect()
  const escala = r.width / ((view.dom as HTMLElement).offsetWidth || 1) || 1
  return { top: r.top, escala }
}

function caja(el: Element, m: Medidor) {
  const r = el.getBoundingClientRect()
  return { top: (r.top - m.top) / m.escala, bottom: (r.bottom - m.top) / m.escala, alto: r.height / m.escala }
}

const esElemento = (n: Node | null): n is HTMLElement => !!n && n.nodeType === 1

// ───────────────────────── Buscar dónde cortar ─────────────────────────

/**
 * Borde inferior de la LÍNEA donde está la posición p. coordsAtPos da el alto de las letras,
 * que es menor que el alto de la línea (interlineado); se suma la mitad de la diferencia.
 */
function fondoLinea(view: EditorView, p: number, m: Medidor, altoLinea: number): number {
  try {
    const r = view.coordsAtPos(p, 1)
    const letras = (r.bottom - r.top) / m.escala
    const extra = Number.isFinite(altoLinea) ? Math.max(0, (altoLinea - letras) / 2) : 0
    return (r.bottom - m.top) / m.escala + extra
  } catch {
    return Infinity
  }
}

const altoLineaDe = (el: Node | null) => (esElemento(el) ? parseFloat(getComputedStyle(el).lineHeight) : NaN)

function corteTexto(view: EditorView, nodo: PMNode, pos: number, limite: number, m: Medidor): number | null {
  const ini = pos + 1
  const fin = pos + 1 + nodo.content.size
  if (fin <= ini) return null
  const el = view.nodeDOM(pos)
  const lh = altoLineaDe(el)
  const abajo = (p: number) => fondoLinea(view, p, m, lh)
  // relleno o borde bajo la última línea (también ocupa sitio en la parte que se queda)
  const pie = esElemento(el) ? Math.max(0, Math.min(40, caja(el, m).bottom - abajo(fin))) : 0
  const lim = limite - pie
  if (abajo(ini) > lim + 0.5) return null
  if (abajo(fin) <= lim + 0.5) return null
  let lo = ini
  let hi = fin
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (abajo(mid) > lim + 0.5) hi = mid
    else lo = mid
  }
  return hi > ini && hi < fin ? hi : null
}

function corteDentro(view: EditorView, nodo: PMNode, pos: number, limite: number, m: Medidor): number | null {
  if (nodo.isTextblock) return corteTexto(view, nodo, pos, limite, m)
  if (nodo.isAtom || nodo.isLeaf) return null
  const esTabla = nodo.type.name === 'table'
  // el relleno y el borde de abajo del contenedor también ocupan sitio: los hijos deben caber
  // por encima de ellos (si no, el contenedor se sale unos píxeles y se iba entero a la cara siguiente)
  const elN = view.nodeDOM(pos)
  const elU = nodo.lastChild ? view.nodeDOM(pos + nodo.nodeSize - 1 - nodo.lastChild.nodeSize) : null
  if (esElemento(elN) && esElemento(elU)) limite -= Math.max(0, Math.min(40, caja(elN, m).bottom - caja(elU, m).bottom))
  let off = pos + 1
  for (let k = 0; k < nodo.childCount; k++) {
    const hijo = nodo.child(k)
    const el = view.nodeDOM(off)
    if (esElemento(el)) {
      const c = caja(el, m)
      if (c.bottom > limite + 0.5) {
        if (esTabla) return k > 0 ? off : null
        if (c.top >= limite - 1 && k > 0) return off
        const d = corteDentro(view, hijo, off, limite, m)
        if (d != null) return d
        return k > 0 ? off : null
      }
    }
    off += hijo.nodeSize
  }
  return null
}

type Corte = { tipo: 'nada' } | { tipo: 'imposible' } | { tipo: 'corte'; pos: number }

/** El bloque flota al costado (con texto u otro bloque a su lado). */
const alCostadoDOM = (el: HTMLElement) => el.hasAttribute('data-caja-costado') || el.getAttribute('data-ajuste') === 'costado'
/** Bloque al centro con texto a los dos lados: no se parte (sus columnas irían a caras distintas). */
const esFilaDOM = (el: HTMLElement) => el.classList.contains('cv-fila-tres')

export function buscarCorte(view: EditorView, limite: number): Corte {
  const doc = view.state.doc
  const m = medidor(view)
  let pos = 0
  for (let i = 0; i < doc.childCount; i++) {
    const nodo = doc.child(i)
    if (nodo.type.name === 'saltoCara' && i < doc.childCount - 1) {
      const resto = doc.content.cut(pos + nodo.nodeSize)
      const soloVacio = resto.childCount === 1 && resto.firstChild!.type.name === 'paragraph' && resto.firstChild!.content.size === 0
      if (!soloVacio) return { tipo: 'corte', pos: pos + nodo.nodeSize }
    }
    const el = view.nodeDOM(pos)
    if (esElemento(el)) {
      const c = caja(el, m)
      if (c.bottom > limite + 0.5) {
        if (c.top >= limite - 1 && i > 0) return { tipo: 'corte', pos }
        // un bloque «al costado» no se parte: pasa entero a la cara siguiente (si allí cabe). Partido,
        // el espacio de su costado quedaba sin poder escribirse (lo de al lado iría entre sus mitades).
        if (i > 0 && alCostadoDOM(el) && c.alto <= limite) return { tipo: 'corte', pos }
        if (esFilaDOM(el)) return i > 0 ? { tipo: 'corte', pos } : { tipo: 'imposible' }
        const d = corteDentro(view, nodo, pos, limite, m)
        if (d != null) return { tipo: 'corte', pos: d }
        return i > 0 ? { tipo: 'corte', pos } : { tipo: 'imposible' }
      }
    }
    pos += nodo.nodeSize
  }
  return { tipo: 'nada' }
}

// ───────────────────────── Partir nodos ─────────────────────────

interface Partido {
  izq: PMNode | null
  der: PMNode | null
  /** posición real del corte (puede retroceder a un límite de bloque) */
  corte: number
  /** posiciones agregadas al inicio de la parte derecha (fila de cabecera repetida) */
  extra: number
}

function conAttrs(n: PMNode, extra: Record<string, unknown>): Record<string, unknown> {
  const a: Record<string, unknown> = { ...n.attrs }
  const definidos = n.type.spec.attrs ?? {}
  for (const [k, v] of Object.entries(extra)) if (k in definidos) a[k] = v
  return a
}

function crearPar(n: PMNode, izq: Fragment, der: Fragment, sid: string): [PMNode, PMNode] | null {
  try {
    const L = n.type.createChecked(conAttrs(n, { splitId: sid }), izq, n.marks)
    const R = n.type.createChecked(conAttrs(n, { splitId: sid, continuacion: true, flujo: true }), der, n.marks)
    return [L, R]
  } catch {
    return null
  }
}

function hijos(n: PMNode, desde: number, hasta = n.childCount): PMNode[] {
  const out: PMNode[] = []
  for (let i = desde; i < hasta; i++) out.push(n.child(i))
  return out
}

export function partir(n: PMNode, pos: number, corte: number): Partido {
  if (corte <= pos) return { izq: null, der: n, corte: pos, extra: 0 }
  if (corte >= pos + n.nodeSize) return { izq: n, der: null, corte: pos + n.nodeSize, extra: 0 }
  const sid = (n.attrs.splitId as string) || uid('sp')

  if (n.isTextblock) {
    const off = corte - pos - 1
    if (off <= 0) return { izq: null, der: n, corte: pos, extra: 0 }
    if (off >= n.content.size) return { izq: n, der: null, corte: pos + n.nodeSize, extra: 0 }
    const par = crearPar(n, n.content.cut(0, off), n.content.cut(off), sid)
    if (!par) return { izq: null, der: n, corte: pos, extra: 0 }
    return { izq: par[0], der: par[1], corte, extra: 0 }
  }
  if (n.isAtom || n.isLeaf) return { izq: null, der: n, corte: pos, extra: 0 }

  // contenedor: buscar el hijo donde cae el corte
  let off = pos + 1
  let limiteB = -1
  for (let k = 0; k < n.childCount; k++) {
    const h = n.child(k)
    const ini = off
    const fin = off + h.nodeSize
    if (corte <= ini) {
      limiteB = k
      break
    }
    if (corte < fin) {
      if (n.type.name !== 'table') {
        const p = partir(h, ini, corte)
        if (p.izq && p.der) {
          const par = crearPar(n, Fragment.from([...hijos(n, 0, k), p.izq]), Fragment.from([p.der, ...hijos(n, k + 1)]), sid)
          if (par) return { izq: par[0], der: par[1], corte: p.corte, extra: p.extra }
        }
        limiteB = p.izq ? k + 1 : k
      } else limiteB = k
      break
    }
    off = fin
  }
  if (limiteB < 0) limiteB = n.childCount
  if (limiteB <= 0) return { izq: null, der: n, corte: pos, extra: 0 }
  if (limiteB >= n.childCount) return { izq: n, der: null, corte: pos + n.nodeSize, extra: 0 }
  let posB = pos + 1
  for (let k = 0; k < limiteB; k++) posB += n.child(k).nodeSize

  let derHijos = hijos(n, limiteB)
  let extra = 0
  if (n.type.name === 'table') {
    // Repite la fila de cabecera en la continuación de la tabla.
    const f0 = n.firstChild
    const esCabecera = !!f0 && f0.childCount > 0 && hijos(f0, 0).every((c) => c.type.name === 'tableHeader')
    if (esCabecera && limiteB > 1) {
      const rep = f0!.type.create({ ...f0!.attrs, repetida: true }, f0!.content, f0!.marks)
      derHijos = [rep, ...derHijos]
      extra = rep.nodeSize
    }
  }
  const par = crearPar(n, Fragment.from(hijos(n, 0, limiteB)), Fragment.from(derHijos), sid)
  if (!par) return { izq: null, der: n, corte: pos, extra: 0 }
  return { izq: par[0], der: par[1], corte: posB, extra }
}

// ───────────────────────── Unir mitades ─────────────────────────

/** Une bloques partidos (mismo splitId) a ambos lados de una posición. */
export function unirEn(tr: Transaction, posicion: number) {
  let p = posicion
  for (let g = 0; g < 12; g++) {
    if (p <= 0 || p >= tr.doc.content.size) break
    const $p = tr.doc.resolve(p)
    const antes = $p.nodeBefore
    const despues = $p.nodeAfter
    if (!antes || !despues) break
    if (antes.type !== despues.type || !antes.attrs.splitId || antes.attrs.splitId !== despues.attrs.splitId) break
    if (despues.type.name === 'table') {
      // quitar filas de cabecera repetidas
      let off = p + 1
      const borrar: [number, number][] = []
      despues.forEach((fila) => {
        if (fila.attrs.repetida) borrar.push([off, off + fila.nodeSize])
        off += fila.nodeSize
      })
      for (const [a, b] of borrar.reverse()) {
        if (despues.childCount > borrar.length) tr.delete(a, b)
      }
    }
    if (!canJoin(tr.doc, p)) break
    tr.join(p)
    p = p - 1
    if (antes.isTextblock) break
  }
}

// ───────────────────────── Cara siguiente ─────────────────────────

/** Respuesta de esta sesión cuando se cerró la pregunta sin elegir (no se guarda en la hoja). */
const desbordeSesion = new Map<string, 'caras' | 'hoja'>()

function desbordeDe(hojaId: string): 'caras' | 'hoja' | undefined {
  return getStore().biblioteca.hojas[hojaId]?.desborde ?? desbordeSesion.get(hojaId)
}

/** Se cerró la pregunta sin elegir: por esta vez sigue como antes (a la hoja siguiente). */
export function desbordeSinElegir(hojaId: string, caraId: string) {
  desbordeSesion.set(hojaId, 'hoja')
  programarRevision(caraId)
}

/**
 * La última cara de una hoja se llenó y la hoja no dice qué hacer: se pregunta (más caras aquí o la hoja siguiente)
 * y el paginado espera la respuesta. Las hojas que creó el paginado siguen a su hoja de origen sin preguntar.
 */
function hayQuePreguntar(caraId: string): boolean {
  const st = getStore()
  const cara = st.biblioteca.caras[caraId]
  const hoja = cara && st.biblioteca.hojas[cara.hojaId]
  if (!hoja || hoja.autoCreada || desbordeDe(hoja.id)) return false
  if (hoja.caraIds[hoja.caraIds.length - 1] !== caraId) return false
  const dlg = st.ui.dialogo
  if (!dlg) st.abrirDialogo('desborde', { hojaId: hoja.id, caraId })
  else if (dlg.tipo !== 'desborde') setTimeout(() => programarRevision(caraId), 1200)
  return true
}

/** Agrega al final de la hoja una cara enlazada para el sobrante (cuando la hoja crece con caras propias). */
function caraNuevaEnHoja(caraId: string, contenido?: JSONContent): string | null {
  const st = getStore()
  const cara = st.biblioteca.caras[caraId]
  if (!cara) return null
  return (
    st.crearCara({
      hojaId: cara.hojaId,
      despuesDeCaraId: caraId,
      modo: 'paginado',
      heredarDeCaraId: caraId,
      enlazada: true,
      ...(contenido ? { contenido } : {}),
    }) || null
  )
}

function siguienteEnlazada(caraId: string): string | null {
  const b = getStore().biblioteca
  const cara = b.caras[caraId]
  if (!cara) return null
  const hoja = b.hojas[cara.hojaId]
  if (!hoja) return null
  const i = hoja.caraIds.indexOf(caraId)
  if (i < hoja.caraIds.length - 1) return hoja.caraIds[i + 1]
  // la hoja crece con caras propias: el sobrante nunca entra a la hoja siguiente (que puede ser otro tema)
  if (desbordeDe(hoja.id) === 'caras') return null
  const cuad = b.cuadernos[hoja.cuadernoId]
  if (!cuad) return null
  // La hoja siguiente recibe el sobrante aunque la hayas creado tú: lo que ya tiene baja
  // las líneas que hagan falta, cara por cara (como en Word). Si no hay hoja siguiente, se crea una.
  const sig = b.hojas[cuad.hojaIds[cuad.hojaIds.indexOf(hoja.id) + 1]]
  if (sig && sig.caraIds.length) {
    const c0 = b.caras[sig.caraIds[0]]
    if (c0) return c0.id
  }
  return null
}

/**
 * true si un bloque partido sigue en la cara siguiente (esta cara tiene su primera mitad).
 * La segunda mitad, que llegó por el flujo, ya no sigue: debajo de ella se puede escribir.
 */
export function sigueEnLaSiguiente(caraId: string, splitId: string): boolean {
  const dest = siguienteEnlazada(caraId)
  if (!dest) return false
  const ed = editorDe(dest)
  if (ed && !ed.isDestroyed) return ed.state.doc.firstChild?.attrs.splitId === splitId
  const j = getStore().contenidos[dest]
  return j?.content?.[0]?.attrs?.splitId === splitId
}

const parrafoVacio = (n: PMNode | null | undefined) => !!n && n.type.name === 'paragraph' && n.content.size === 0
const docVacio = (d: PMNode) => d.childCount === 1 && parrafoVacio(d.firstChild)

/**
 * Cada cara tiene su propio editor y, por lo tanto, su propio esquema. Un nodo de una cara
 * no puede insertarse tal cual en otra (ProseMirror compara los tipos por identidad y
 * descarta lo que no reconoce); hay que recrearlo con el esquema del editor de destino.
 */
function aEsquema(ed: Editor, n: PMNode): PMNode {
  return n.type.schema === ed.schema ? n : ed.schema.nodeFromJSON(n.toJSON())
}

function marcarFlujo(n: PMNode): PMNode {
  if (!('flujo' in (n.type.spec.attrs ?? {})) || n.attrs.flujo) return n
  return n.type.create({ ...n.attrs, flujo: true }, n.content, n.marks)
}

/** Lleva contenido al inicio de la cara siguiente (o a una hoja nueva). */
function entregar(caraId: string, movidos: PMNode[], cursor: number | null) {
  const st = getStore()
  const frag = Fragment.from(movidos)
  const dest = siguienteEnlazada(caraId)
  if (!dest) {
    const cara = st.biblioteca.caras[caraId]
    const hoja = st.biblioteca.hojas[cara.hojaId]
    if (desbordeDe(hoja.id) === 'caras') {
      const id = caraNuevaEnHoja(caraId, { type: 'doc', content: frag.toJSON() })
      if (cursor != null && id) pedirFoco(id, cursor)
      return
    }
    const { caraIds } = st.crearHoja({
      cuadernoId: hoja.cuadernoId,
      despuesDeHojaId: hoja.id,
      autoCreada: true,
      heredarDeCaraId: caraId,
      ambasCaras: true,
      modoA: 'paginado',
      modoB: 'paginado',
      contenidoA: { type: 'doc', content: frag.toJSON() },
    })
    if (cursor != null && caraIds[0]) pedirFoco(caraIds[0], cursor)
    return
  }
  const ed = editorDe(dest)
  if (!ed || ed.isDestroyed) {
    // la cara siguiente no está montada: se guarda como JSON
    const actual = st.contenidos[dest]
    const contenido = actual && !(actual.content?.length === 1 && actual.content[0].type === 'paragraph' && !actual.content[0].content) ? actual.content ?? [] : []
    st.reemplazarContenido(dest, { type: 'doc', content: [...frag.toJSON(), ...contenido] })
    if (cursor != null) pedirFoco(dest, cursor)
    return
  }
  const est = ed.state
  const tr = est.tr
  const local = Fragment.from(movidos.map((n) => aEsquema(ed, n)))
  if (docVacio(est.doc)) tr.replaceWith(0, est.doc.content.size, local)
  else tr.insert(0, local)
  const pasos = tr.steps.length
  unirEn(tr, local.size)
  tr.setMeta('addToHistory', false).setMeta('paginacion', true)
  if (cursor != null) {
    const mapeado = tr.mapping.slice(pasos).map(Math.min(cursor, local.size))
    try {
      tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, Math.min(mapeado, tr.doc.content.size)))))
    } catch {
      /* se deja la selección */
    }
  }
  ed.view.dispatch(tr)
  if (cursor != null) enfocar(ed)
}

function enfocar(ed: Editor) {
  ed.view.focus()
  try {
    const coords = ed.view.coordsAtPos(ed.state.selection.head)
    const el = document.elementFromPoint(coords.left, coords.top)
    if (!el || !ed.view.dom.contains(el)) {
      const nodo = ed.view.domAtPos(ed.state.selection.head).node as HTMLElement
      const destino = nodo.nodeType === 1 ? nodo : nodo.parentElement
      destino?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  } catch {
    /* nada */
  }
}

// ───────────────────────── Revisión de una cara ─────────────────────────

export function revisar(caraId: string) {
  const ed = editorDe(caraId)
  const area = areaDe(caraId)
  const cara = getStore().biblioteca.caras[caraId]
  if (!ed || ed.isDestroyed || !area || !cara || !ed.isEditable) return
  const view = ed.view
  if (view.composing) {
    setTimeout(() => programarRevision(caraId), 300)
    return
  }
  if (cara.modo !== 'paginado') {
    area.classList.remove('cv-desborde')
    return
  }
  const limite = area.clientHeight
  if (limite < 20) return
  const r = buscarCorte(view, limite)
  if (r.tipo === 'imposible') {
    area.classList.add('cv-desborde')
    return
  }
  area.classList.remove('cv-desborde')
  if (r.tipo === 'nada') {
    aspirar(caraId, ed, limite)
    return
  }
  if (!permitir(caraId)) return
  empujar(caraId, ed, r.pos)
}

/** Caras que esperan a que se monte la hoja nueva para pasarle su sobrante. */
const esperandoHoja = new Map<string, number>()

/**
 * Si no hay cara siguiente, primero se crea la hoja nueva (vacía) y se espera a que su editor
 * exista; recién entonces se mueve el texto. Así el cursor pasa a la hoja nueva en el mismo
 * instante y ninguna tecla queda escrita en la cara anterior (lo que desordenaba el texto).
 */
function prepararSiguiente(caraId: string): boolean {
  const esperar = (dest: string) => {
    esperandoHoja.set(caraId, performance.now())
    cuandoSeMonte(dest, () => {
      if (esperandoHoja.delete(caraId)) programarRevision(caraId)
    })
    setTimeout(() => programarRevision(caraId), 1600)
  }
  const desde = esperandoHoja.get(caraId)
  const vencido = desde != null && performance.now() - desde > 1500 // si nunca se montó, se pasa como JSON
  if (desde == null && hayQuePreguntar(caraId)) return false
  const dest = siguienteEnlazada(caraId)
  if (dest) {
    if (editorDe(dest) || vencido || !document.querySelector(`.cv-pagina[data-cara-id="${dest}"]`)) return true
    if (desde == null) esperar(dest)
    return false
  }
  if (vencido) return true
  if (desde != null) return false
  const st = getStore()
  const cara = st.biblioteca.caras[caraId]
  const hoja = cara && st.biblioteca.hojas[cara.hojaId]
  if (!hoja) return true
  if (desbordeDe(hoja.id) === 'caras') {
    const id = caraNuevaEnHoja(caraId)
    if (!id) return true
    esperar(id)
    return false
  }
  const { caraIds } = st.crearHoja({
    cuadernoId: hoja.cuadernoId,
    despuesDeHojaId: hoja.id,
    autoCreada: true,
    heredarDeCaraId: caraId,
    ambasCaras: true,
    modoA: 'paginado',
    modoB: 'paginado',
  })
  if (!caraIds[0]) return true
  esperar(caraIds[0])
  return false
}

/**
 * Deja en la cara la parte izquierda de un bloque partido borrando desde el corte hasta el final, en
 * vez de reemplazar el bloque: el bloque sigue siendo «el mismo» para el historial de deshacer. Luego
 * pone los atributos de la parte izquierda (splitId) a lo largo del borde del corte. Si el resultado
 * no queda idéntico a «izq», devuelve false (y se usa el reemplazo de siempre).
 */
function recortarEnSitio(tr: Transaction, pos: number, indice: number, corte: number, izq: PMNode): boolean {
  try {
    tr.delete(corte, tr.doc.content.size)
    const ajustar = (enPos: number, objetivo: PMNode): boolean => {
      const actual = tr.doc.nodeAt(enPos)
      if (!actual || actual.type !== objetivo.type || actual.childCount !== objetivo.childCount) return false
      for (const k of Object.keys(objetivo.attrs)) if (actual.attrs[k] !== objetivo.attrs[k]) tr.setNodeAttribute(enPos, k, objetivo.attrs[k])
      if (objetivo.isTextblock || !objetivo.lastChild || !actual.lastChild) return true
      return ajustar(enPos + actual.nodeSize - 1 - actual.lastChild.nodeSize, objetivo.lastChild)
    }
    if (!ajustar(pos, izq)) return false
    return tr.doc.childCount === indice + 1 && !!tr.doc.lastChild?.eq(izq)
  } catch {
    return false
  }
}

function empujar(caraId: string, ed: Editor, corte: number) {
  if (!prepararSiguiente(caraId)) return
  esperandoHoja.delete(caraId)
  const view = ed.view
  const doc = view.state.doc
  let pos = 0
  let i = 0
  for (; i < doc.childCount; i++) {
    const n = doc.child(i)
    if (corte < pos + n.nodeSize) break
    pos += n.nodeSize
  }
  if (i >= doc.childCount) return
  const nodo = doc.child(i)
  let izq: PMNode | null = null
  let der: PMNode | null = null
  let desde = pos
  let efectivo = pos
  let extra = 0
  if (corte > pos) {
    const p = partir(nodo, pos, corte)
    if (!p.der) {
      desde = pos + nodo.nodeSize
      efectivo = desde
    } else if (p.izq) {
      izq = p.izq
      der = p.der
      efectivo = p.corte
      extra = p.extra
    }
  }
  if (desde === 0 && !izq) return // no queda nada en la cara: no se puede cortar aquí
  const movidos: PMNode[] = []
  if (der) movidos.push(marcarFlujo(der))
  doc.content.cut(izq ? pos + nodo.nodeSize : desde).forEach((n) => movidos.push(marcarFlujo(n)))

  // posición del cursor dentro de lo que se mueve
  const sel = view.state.selection.head
  let cursor: number | null = null
  if (view.hasFocus() && sel >= efectivo) {
    const prof = izq ? doc.resolve(efectivo).depth : 0
    cursor = prof + extra + (sel - efectivo)
  }

  // Párrafos vacíos al final que no tienen el cursor: se descartan en vez de moverlos.
  let tamTotal = movidos.reduce((s2, n) => s2 + n.nodeSize, 0)
  while (movidos.length && parrafoVacio(movidos[movidos.length - 1])) {
    const ult = movidos[movidos.length - 1]
    if (cursor != null && cursor >= tamTotal - ult.nodeSize) break
    movidos.pop()
    tamTotal -= ult.nodeSize
  }

  let tr = view.state.tr
  if (izq) {
    // Se recorta el bloque en su sitio (no se reemplaza): así Ctrl+Z de lo que cambiaste en él
    // (un dato, el ancho, la letra…) sigue funcionando después de que el paginado lo parta.
    if (!recortarEnSitio(tr, pos, i, efectivo, izq)) {
      tr = view.state.tr
      tr.replaceWith(pos, doc.content.size, izq)
    }
  } else tr.delete(desde, doc.content.size)
  tr.setMeta('addToHistory', false).setMeta('paginacion', true)
  if (cursor != null) {
    try {
      tr.setSelection(TextSelection.atEnd(tr.doc))
    } catch {
      /* nada */
    }
  }
  view.dispatch(tr)
  // (puede devolverlo en varios pasos: se compara en cada uno hasta que coincida o haya otro intento)
  const previa = antesDeAspirar.get(caraId)
  if (previa && previa === firma(view.state.doc)) {
    bloqueoAspirar.set(caraId, previa)
    antesDeAspirar.delete(caraId)
  }
  if (movidos.length) entregar(caraId, movidos, cursor)
}

/** Alto desde el borde superior del bloque hasta el final de su primera línea o fila. */
function primeraUnidad(view: EditorView, nodo: PMNode, pos: number, m: Medidor): number {
  const el = view.nodeDOM(pos)
  if (!esElemento(el)) return Infinity
  const top = caja(el, m).top
  if (nodo.isTextblock) {
    if (!nodo.content.size) return caja(el, m).alto
    const f = fondoLinea(view, pos + 1, m, altoLineaDe(el))
    return Number.isFinite(f) ? f - top : caja(el, m).alto
  }
  if (nodo.isAtom || nodo.isLeaf || !nodo.firstChild) return caja(el, m).alto
  if (nodo.type.name === 'table') {
    const f = view.nodeDOM(pos + 1)
    return esElemento(f) ? caja(f, m).bottom - top : caja(el, m).alto
  }
  const hijoTop = (() => {
    const h = view.nodeDOM(pos + 1)
    return esElemento(h) ? caja(h, m).top - top : 0
  })()
  return hijoTop + primeraUnidad(view, nodo.firstChild, pos + 1, m)
}

/** Relleno + borde inferior de un contenedor y de sus primeros hijos (protocolo, parte, cita…). */
function pieContenedor(view: EditorView, nodo: PMNode, pos: number, m: Medidor): number {
  if (nodo.isTextblock || nodo.isAtom || nodo.isLeaf || !nodo.firstChild || !nodo.lastChild || nodo.type.name === 'table') return 0
  const el = view.nodeDOM(pos)
  const ultimo = view.nodeDOM(pos + nodo.nodeSize - 1 - nodo.lastChild.nodeSize)
  const propio = esElemento(el) && esElemento(ultimo) ? Math.max(0, caja(el, m).bottom - caja(ultimo, m).bottom) : 0
  return propio + pieContenedor(view, nodo.firstChild, pos + 1, m)
}

/**
 * Dónde termina lo escrito en la cara. Casi siempre es el fondo del último bloque, pero un bloque
 * «al costado» (flota) puede bajar más que el texto que lo sigue: se toma el más bajo de todos.
 */
function fondoContenido(view: EditorView, m: Medidor): number {
  const doc = view.state.doc
  let fondo = 0
  let p = 0
  for (let i = 0; i < doc.childCount; i++) {
    const n = doc.child(i)
    const ultimo = i === doc.childCount - 1
    const el = view.nodeDOM(p)
    if (esElemento(el) && (ultimo || alCostadoDOM(el))) fondo = Math.max(fondo, caja(el, m).bottom)
    p += n.nodeSize
  }
  return fondo
}

/** Trae de vuelta lo que llegó por el flujo, si ahora cabe. */
function aspirar(caraId: string, ed: Editor, limite: number) {
  const sigId = siguienteEnlazada(caraId)
  if (!sigId) return
  const sig = editorDe(sigId)
  const caraSig = getStore().biblioteca.caras[sigId]
  if (!sig || sig.isDestroyed || !caraSig) return
  const docS = sig.state.doc
  const primero = docS.firstChild
  if (!primero || !primero.attrs.flujo || docVacio(docS)) return
  const view = ed.view
  const bloqueo = bloqueoAspirar.get(caraId)
  if (bloqueo) {
    if (bloqueo === firma(view.state.doc)) return
    bloqueoAspirar.delete(caraId)
  }
  const m = medidor(view)
  const doc = view.state.doc
  const fondo = docVacio(doc) ? 0 : fondoContenido(view, m)
  const libre = limite - fondo
  if (libre < 8) return
  const mS = medidor(sig.view)
  const elP = sig.view.nodeDOM(0)
  if (!esElemento(elP)) return
  const altoP = caja(elP, mS).alto
  const margen = parseFloat(getComputedStyle(elP).marginTop || '0') || 0
  const entero = altoP + margen <= libre - 1
  let mover = entero
  // un bloque al costado no se trae a pedazos (se partiría y su costado no se podría escribir)
  if (!mover && !primero.isAtom && !alCostadoDOM(elP) && !esFilaDOM(elP)) {
    // ¿cabe al menos la primera línea (o fila)? entonces se trae y el corte vuelve a partir el resto
    // (más el relleno y el borde inferior de los contenedores, que también ocupan sitio al unirse)
    mover = primeraUnidad(sig.view, primero, 0, mS) + pieContenedor(sig.view, primero, 0, mS) + margen + 2 <= libre
  }
  if (!mover || !permitir(caraId)) return

  // Si el primero cabe entero, se traen de una vez todos los bloques siguientes que también caben
  // (así, al borrar mucho texto, el contenido sube en una sola pasada).
  const traer: PMNode[] = [primero]
  let tam = primero.nodeSize
  if (entero) {
    const topP = caja(elP, mS).top
    for (let k = 1; k < docS.childCount; k++) {
      const n = docS.child(k)
      if ('flujo' in (n.type.spec.attrs ?? {}) && !n.attrs.flujo) break
      const el = sig.view.nodeDOM(tam)
      if (!esElemento(el)) break
      if (caja(el, mS).bottom - topP + margen > libre - 1) break
      traer.push(n)
      tam += n.nodeSize
    }
  }
  const todo = tam >= docS.content.size

  const selS = sig.state.selection.head
  const cursorEnPrimero = sig.view.hasFocus() && selS <= tam
  // 1) agregar al final de esta cara
  const tr = view.state.tr
  const fin = doc.content.size
  const traido = Fragment.from(traer.map((n) => aEsquema(ed, n)))
  if (docVacio(doc)) tr.replaceWith(0, fin, traido)
  else tr.insert(fin, traido)
  const baseIns = docVacio(doc) ? 0 : fin
  const pasos = tr.steps.length
  unirEn(tr, baseIns)
  tr.setMeta('addToHistory', false).setMeta('paginacion', true)
  if (cursorEnPrimero) {
    const mapeado = tr.mapping.slice(pasos).map(baseIns + selS)
    try {
      tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(mapeado, tr.doc.content.size))))
    } catch {
      /* nada */
    }
  }
  antesDeAspirar.set(caraId, firma(view.state.doc))
  view.dispatch(tr)
  // 2) quitarlo de la cara siguiente
  const trS = sig.state.tr
  if (todo) trS.replaceWith(0, docS.content.size, sig.schema.nodes.paragraph.create())
  else trS.delete(0, tam)
  trS.setMeta('addToHistory', false).setMeta('paginacion', true)
  sig.view.dispatch(trS)
  if (cursorEnPrimero) enfocar(ed)
  // la cara siguiente puede traer de la suya
  programarRevision(sigId)
  programarRevision(caraId)
  limpiarHojasVacias(sigId)
}

/** Quita hojas creadas por el paginado que quedaron vacías. */
function limpiarHojasVacias(caraId: string) {
  setTimeout(() => {
    const st = getStore()
    const cara = st.biblioteca.caras[caraId]
    if (!cara) return
    const hoja = st.biblioteca.hojas[cara.hojaId]
    if (!hoja?.autoCreada) return
    const vacias = hoja.caraIds.every((id) => {
      const ed = editorDe(id)
      const c = st.biblioteca.caras[id]
      if (!c || Object.keys(c.notas).length || c.tinta.length || c.temas.length) return false
      if (ed && !ed.isDestroyed) return docVacio(ed.state.doc) && !ed.view.hasFocus()
      const j = st.contenidos[id]
      return !j || !j.content || (j.content.length === 1 && j.content[0].type === 'paragraph' && !j.content[0].content)
    })
    if (vacias) st.quitarHojaAuto(hoja.id)
  }, 400)
}

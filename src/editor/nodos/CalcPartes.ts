import { Node, mergeAttributes, type Editor, type JSONContent } from '@tiptap/core'
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { Node as PMNode } from '@tiptap/pm/model'
import type { EditorView, NodeView, ViewMutationRecord } from '@tiptap/pm/view'
import { calculadora, calcularSeguro, entradasPorDefecto, formatear, soles, type Campo, type DefCalculadora, type Entradas, type Fila, type Resultado, type Valor } from '../../lib/calc/laboral'
import { uid } from '../../lib/ids'
import { todosLosEditores } from '../registro'
import { ponerAtributos } from '../atributosNodo'

/**
 * Calculadora dentro de la hoja, dividida en partes como el protocolo:
 *   calcHoja (recuadro verde) → calcTexto (título, subtítulos, notas y base: texto normal y editable),
 *   calcDato (un dato con su casilla), calcFila (una fila del resultado), calcAviso (avisos del cálculo).
 * Cada parte es un bloque: si la calculadora no cabe en la cara, lo que sobra pasa a la siguiente
 * (la segunda mitad lleva «continuación»). Los datos viven en el recuadro (atributo «entradas») y las
 * dos mitades se mantienen iguales: lo que cambias en una se ve en la otra.
 */

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    calcPartes: {
      insertarCalculadora: (tipo: string, entradas?: Entradas) => ReturnType
    }
  }
}

export const ATOMOS_CALC = ['calcDato', 'calcFila', 'calcAviso']

/** Letra de una parte de la calculadora (tamaño en %, negrita, cursiva). */
export interface LetraParte {
  tam?: number
  negrita?: boolean
  cursiva?: boolean
}
export type ParteCalc = 'titulo' | 'subtitulos' | 'etiquetas' | 'casillas' | 'filas' | 'total' | 'notas'
/** Colores y letra de cada parte de la calculadora (lo que no se cambia, queda como siempre). */
export interface EstiloCalc {
  acento?: string
  tituloFondo?: string
  tituloTexto?: string
  fondo?: string
  texto?: string
  subtitulos?: string
  etiquetas?: string
  casillas?: string
  casillasTexto?: string
  filas?: string
  montos?: string
  total?: string
  notas?: string
  letra?: Partial<Record<ParteCalc, LetraParte>>
}
const VARS_COLOR: [keyof EstiloCalc, string][] = [
  ['acento', '--calc-acento'],
  ['tituloFondo', '--calc-titulo-fondo'],
  ['tituloTexto', '--calc-titulo-texto'],
  ['fondo', '--calc-fondo'],
  ['texto', '--calc-texto'],
  ['subtitulos', '--calc-subtitulos'],
  ['etiquetas', '--calc-etiquetas'],
  ['casillas', '--calc-casillas'],
  ['casillasTexto', '--calc-casillas-texto'],
  ['filas', '--calc-filas'],
  ['montos', '--calc-montos'],
  ['total', '--calc-total'],
  ['notas', '--calc-notas'],
]
const colorValido = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c)

/** Variables CSS de la calculadora (colores, letra por parte, ancho y ubicación). */
export function estiloCalcCss(a: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  const e = (a.estilo ?? {}) as EstiloCalc
  for (const [k, v] of VARS_COLOR) if (colorValido(e[k])) out[v] = e[k] as string
  for (const [parte, l] of Object.entries(e.letra ?? {}) as [ParteCalc, LetraParte][]) {
    if (!l) continue
    if (typeof l.tam === 'number' && l.tam >= 50 && l.tam <= 250) out[`--calc-${parte}-tam`] = `${l.tam / 100}`
    if (typeof l.negrita === 'boolean') out[`--calc-${parte}-peso`] = l.negrita ? '700' : '400'
    if (typeof l.cursiva === 'boolean') out[`--calc-${parte}-estilo`] = l.cursiva ? 'italic' : 'normal'
  }
  return out
}

export const ANCHO_MIN = 30
/** Ancho en % de la cara (30 a 100). */
export const anchoDe = (a: Record<string, unknown>) => {
  const n = Number(a.ancho)
  return Number.isFinite(n) && n > 0 ? Math.max(ANCHO_MIN, Math.min(100, Math.round(n))) : 100
}
/**
 * Tamaño de la letra (A−/A+). Los bordes izquierdo y derecho solo cambian el ancho (el contenido se
 * acomoda); la esquina y el borde de abajo cambian ancho y letra a la vez (todo se achica igual).
 */
export const ESCALA_MIN = 40
export const ESCALA_MAX = 200
export const letraDe = (a: Record<string, unknown>) => Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, Math.round(Number(a.escala) || 100)))

// ───────────────────────── Estado calculado (con caché) ─────────────────────────

export interface EstadoCalc {
  def: DefCalculadora
  e: Entradas
  r: Resultado
}

/** El mismo objeto de atributos da el mismo resultado: escribir una nota no recalcula. */
const cache = new WeakMap<object, EstadoCalc>()

export function estadoCalc(hoja: PMNode): EstadoCalc {
  const attrs = hoja.attrs as object
  let s = cache.get(attrs)
  if (!s) {
    const def = calculadora(hoja.attrs.tipo)
    const e: Entradas = { ...entradasPorDefecto(def), ...(hoja.attrs.entradas || {}) }
    s = { def, e, r: calcularSeguro(def, e) }
    cache.set(attrs, s)
  }
  return s
}

const filaDe = (r: Resultado, i: number): Fila | null => {
  if (i === -1) return r.total ? { etiqueta: r.total.etiqueta, valor: r.total.valor, formato: 'soles' } : null
  return r.filas[i] ?? null
}

function valorTexto(c: Campo, v: Valor | undefined): string {
  if (c.tipo === 'check') return v === true ? 'Sí' : 'No'
  if (c.tipo === 'select') return c.opciones?.find((o) => o.valor === String(v))?.etiqueta ?? String(v ?? '')
  return String(v ?? '')
}

const esVisible = (c: Campo, e: Entradas) => !c.visible || c.visible(e)

// ───────────────────────── Construir una calculadora nueva ─────────────────────────

const texto = (t: string, marcas?: string[]): JSONContent => ({ type: 'text', text: t, ...(marcas?.length ? { marks: marcas.map((m) => ({ type: m })) } : {}) })
const parte = (rol: string, ...contenido: JSONContent[]): JSONContent => {
  const c = contenido.filter((x) => x.text)
  return { type: 'calcTexto', attrs: { rol }, ...(c.length ? { content: c } : {}) }
}

/** La calculadora en partes, lista para insertar: título, datos, resultado, avisos, notas y base legal. */
export function calcHojaJSON(tipo: string, guardadas?: Entradas | null): JSONContent {
  const def = calculadora(tipo)
  const e: Entradas = { ...entradasPorDefecto(def), ...(guardadas || {}) }
  const r = calcularSeguro(def, e)
  const notas = r.notas.filter((n) => n.trim())
  return {
    type: 'calcHoja',
    attrs: { calcId: uid('calc'), tipo: def.id, entradas: e, escala: 100, filasMax: r.filas.length - 1 },
    content: [
      parte('titulo', texto(`🧮 ${def.nombre}`)),
      parte('subtitulo', texto('Datos')),
      ...def.campos.map((c) => ({ type: 'calcDato', attrs: { campo: c.id } })),
      parte('subtitulo', texto('Resultado')),
      ...r.filas.map((_, i) => ({ type: 'calcFila', attrs: { i } })),
      { type: 'calcFila', attrs: { i: -1 } },
      { type: 'calcAviso' },
      ...(notas.length ? [parte('subtitulo', texto('Notas')), ...notas.map((n) => parte('nota', texto(n)))] : []),
      parte('base', texto('Base legal: ', ['bold']), texto(def.base)),
    ],
  }
}

/** Cambia las calculadoras antiguas (un solo bloque) por la calculadora en partes, con los mismos datos. */
export function migrarCalculadoras(json: JSONContent): JSONContent {
  const rec = (n: JSONContent): JSONContent => {
    if (n.type === 'calculadora') return calcHojaJSON(String(n.attrs?.tipo ?? 'cts'), (n.attrs?.entradas as Entradas | null) ?? null)
    if (!n.content) return n
    let cambio = false
    const content = n.content.map((h) => {
      const x = rec(h)
      if (x !== h) cambio = true
      return x
    })
    return cambio ? { ...n, content } : n
  }
  return rec(json)
}

// ───────────────────────── Mitades en otras caras ─────────────────────────

const firmaAttrs = (a: Record<string, unknown>) => JSON.stringify([a.tipo, a.entradas, a.escala, a.filasMax, a.ancho, a.alinear, a.ajuste, a.estilo])
const claveDe = (a: Record<string, unknown>) => (a.calcId ? `${a.calcId}|${a.splitId ?? ''}` : '')

interface Mitad {
  view: EditorView
  pos: number
  node: PMNode
}

/** Recorre las calculadoras de un documento (sin entrar en el texto de los párrafos). */
function cadaHoja(doc: PMNode, fn: (n: PMNode, pos: number) => void) {
  doc.descendants((n, pos) => {
    if (n.type.name === 'calcHoja') {
      fn(n, pos)
      return false
    }
    return !n.isTextblock && !n.isAtom
  })
}

/** Todas las partes de una calculadora partida entre caras (la propia incluida). */
function mitades(calcId: string, splitId: string | null, propia?: Mitad): Mitad[] {
  if (!splitId) return propia ? [propia] : []
  const out: Mitad[] = []
  for (const ed of todosLosEditores().values()) {
    if (ed.isDestroyed) continue
    cadaHoja(ed.state.doc, (n, pos) => {
      if (n.attrs.calcId === calcId && n.attrs.splitId === splitId) out.push({ view: ed.view, pos, node: n })
    })
  }
  return out
}

/**
 * Borra un tramo que entra a medias en una calculadora sin romperla: dentro de ella solo se borra
 * texto (título, subtítulos, notas; una nota entera se quita) y quedan sus datos, filas y avisos.
 * Lo de fuera de la calculadora se borra como siempre, y una calculadora que queda entera dentro del
 * tramo se borra entera. Devuelve false si el tramo no toca ninguna calculadora a medias.
 */
export function borrarCuidandoCalc(tr: Transaction, from: number, to: number): boolean {
  if (to <= from) return false
  const parciales: { pos: number; node: PMNode }[] = []
  tr.doc.nodesBetween(from, to, (n, pos) => {
    if (n.type.name === 'calcHoja') {
      if (pos < from || pos + n.nodeSize > to) parciales.push({ pos, node: n })
      return false
    }
    return !n.isTextblock
  })
  if (!parciales.length) return false
  const fuera: [number, number][] = []
  const dentro: [number, number][] = []
  let cursor = from
  for (const { pos, node } of parciales) {
    const fin = pos + node.nodeSize
    if (cursor < pos) fuera.push([cursor, pos])
    let off = pos + 1
    node.forEach((h) => {
      const a = off
      const b = off + h.nodeSize
      if (h.type.name === 'calcTexto') {
        if (from <= a && to >= b && h.attrs.rol === 'nota') dentro.push([a, b])
        else {
          const x = Math.max(from, a + 1)
          const y = Math.min(to, b - 1)
          if (x < y) dentro.push([x, y])
        }
      }
      off = b
    })
    cursor = Math.max(cursor, fin)
  }
  if (cursor < to) fuera.push([cursor, to])
  // de atrás hacia adelante: lo ya borrado no mueve lo que falta
  const todos = [...fuera.map((r) => ({ r, fuera: true })), ...dentro.map((r) => ({ r, fuera: false }))].sort((x, y) => y.r[0] - x.r[0])
  for (const { r, fuera: f } of todos) {
    if (f) tr.deleteRange(r[0], r[1])
    else tr.delete(r[0], r[1])
  }
  return true
}

/**
 * La última parte (en el orden de lectura) de una calculadora partida entre caras; sin partir, ella
 * misma. Todas las caras están en la página, así que el orden de lectura es el del documento.
 */
export function ultimaParte(view: EditorView, pos: number): Mitad | null {
  const node = view.state.doc.nodeAt(pos)
  if (!node || node.type.name !== 'calcHoja') return null
  const propia = { view, pos, node }
  let ult: Mitad = propia
  for (const m of mitades(node.attrs.calcId, node.attrs.splitId, propia)) {
    if (m.view === ult.view) {
      if (m.pos > ult.pos) ult = m
    } else if (ult.view.dom.compareDocumentPosition(m.view.dom) & 4 /* DOCUMENT_POSITION_FOLLOWING */) ult = m
  }
  return ult
}

let sincronizando = false

/** Copia datos, tamaño y filas a las otras mitades (sin entrar en su historial de deshacer). */
function propagar(origen: EditorView, a: Record<string, unknown>) {
  if (!a.splitId || !a.calcId) return
  const f = firmaAttrs(a)
  for (const ed of todosLosEditores().values()) {
    if (ed.isDestroyed || ed.view === origen) continue
    const tr = ed.state.tr
    cadaHoja(ed.state.doc, (n, pos) => {
      if (n.attrs.calcId === a.calcId && n.attrs.splitId === a.splitId && firmaAttrs(n.attrs) !== f) {
        ponerAtributos(tr, pos, { tipo: a.tipo, entradas: a.entradas, escala: a.escala, filasMax: a.filasMax, ancho: a.ancho, alinear: a.alinear, ajuste: a.ajuste, estilo: a.estilo })
      }
    })
    if (!tr.docChanged) continue
    sincronizando = true
    try {
      ed.view.dispatch(tr.setMeta('addToHistory', false))
    } finally {
      sincronizando = false
    }
  }
}

/** Si el resultado ahora tiene más filas que las que hay en la hoja, se agregan después de la última. */
function asegurarFilas(view: EditorView, pos: number, hoja: PMNode) {
  const necesarias = estadoCalc(hoja).r.filas.length - 1
  const max = typeof hoja.attrs.filasMax === 'number' ? hoja.attrs.filasMax : -1
  if (necesarias <= max) return
  const todas = mitades(hoja.attrs.calcId, hoja.attrs.splitId, { view, pos, node: hoja })
  let destino: Mitad | null = null
  let donde = -1
  let mejor = -1
  for (const m of todas) {
    let off = m.pos + 1
    m.node.forEach((h) => {
      if (h.type.name === 'calcFila' && h.attrs.i >= mejor) {
        mejor = h.attrs.i
        destino = m
        donde = off + h.nodeSize
      }
      off += h.nodeSize
    })
  }
  if (!destino) {
    // sin filas: al final de la última parte
    destino = todas[todas.length - 1] ?? { view, pos, node: hoja }
    donde = destino.pos + destino.node.nodeSize - 1
  }
  const d = destino as Mitad
  const tipo = d.view.state.schema.nodes.calcFila
  const nuevas: PMNode[] = []
  for (let i = max + 1; i <= necesarias; i++) nuevas.push(tipo.create({ i }))
  const tr = d.view.state.tr.insert(donde, nuevas)
  const actual = tr.doc.nodeAt(d.pos)
  if (actual?.type.name === 'calcHoja') ponerAtributos(tr, d.pos, { filasMax: necesarias })
  tr.setMeta('addToHistory', false)
  d.view.dispatch(tr)
  const nueva = d.view.state.doc.nodeAt(d.pos)
  if (nueva) propagar(d.view, nueva.attrs)
}

const esResultado = (h: PMNode) =>
  h.type.name === 'calcFila' || h.type.name === 'calcAviso' || (h.type.name === 'calcTexto' && h.attrs.rol === 'subtitulo' && h.textContent.trim() === 'Resultado')

/**
 * «Generar» (José, 13 dic 2026): vuelve a poner el resultado con los datos de arriba, debajo de los datos
 * (subtítulo, filas, total y aviso); si ya no quedaban notas ni base legal, también las pone. Lo que se
 * escribió debajo se queda y baja. En una calculadora partida entre caras, el resultado queda en esta parte.
 */
export function regenerarCalc(view: EditorView, pos: number): boolean {
  const hoja = view.state.doc.nodeAt(pos)
  if (!hoja || hoja.type.name !== 'calcHoja' || !view.editable) return false
  const { def, r } = estadoCalc(hoja)
  const schema = view.state.schema
  const todas = mitades(hoja.attrs.calcId, hoja.attrs.splitId, { view, pos, node: hoja })
  let conTexto = false
  for (const m of todas) m.node.forEach((h) => {
    if (h.type.name === 'calcTexto' && (h.attrs.rol === 'nota' || h.attrs.rol === 'base')) conTexto = true
  })
  // las otras partes pierden sus filas (el resultado entero queda aquí)
  for (const m of todas) {
    if (m.view === view && m.pos === pos) continue
    const t2 = m.view.state.tr
    let off = m.pos + 1
    const quitar: [number, number][] = []
    m.node.forEach((h) => {
      if (esResultado(h)) quitar.push([off, off + h.nodeSize])
      off += h.nodeSize
    })
    for (let i = quitar.length - 1; i >= 0; i--) t2.delete(quitar[i][0], quitar[i][1])
    if (t2.docChanged) m.view.dispatch(t2.setMeta('addToHistory', false))
  }
  const hijos: PMNode[] = []
  let tras = 0
  hoja.forEach((h) => {
    if (esResultado(h)) return
    hijos.push(h)
    if (h.type.name === 'calcDato') tras = hijos.length
  })
  const json = (j: JSONContent) => schema.nodeFromJSON(j)
  const resultado = [
    json(parte('subtitulo', texto('Resultado'))),
    ...r.filas.map((_, i) => schema.nodes.calcFila.create({ i })),
    schema.nodes.calcFila.create({ i: -1 }),
    schema.nodes.calcAviso.create(),
  ]
  const notas = r.notas.filter((n) => n.trim())
  const finales = conTexto
    ? []
    : [...(notas.length ? [json(parte('subtitulo', texto('Notas'))), ...notas.map((n) => json(parte('nota', texto(n))))] : []), json(parte('base', texto('Base legal: ', ['bold']), texto(def.base)))]
  const nueva = hoja.type.create({ ...hoja.attrs, filasMax: r.filas.length - 1 }, [...hijos.slice(0, tras), ...resultado, ...hijos.slice(tras), ...finales], hoja.marks)
  const tr = view.state.tr.replaceWith(pos, pos + hoja.nodeSize, nueva)
  view.dispatch(tr.scrollIntoView())
  return true
}

/** Mantiene iguales las mitades y agrega filas cuando el resultado crece. */
const sincroCalc = new PluginKey('sincroCalc')
function pluginSincro() {
  return new Plugin({
    key: sincroCalc,
    view: () => ({
      update(view: EditorView, antes: EditorState) {
        if (sincronizando || view.state.doc === antes.doc) return
        const previas = new Map<string, string>()
        cadaHoja(antes.doc, (n) => {
          const k = claveDe(n.attrs)
          if (k) previas.set(k, firmaAttrs(n.attrs))
        })
        const cambiadas: { pos: number; node: PMNode }[] = []
        cadaHoja(view.state.doc, (n, pos) => {
          const k = claveDe(n.attrs)
          const prev = k ? previas.get(k) : undefined
          if (prev !== undefined && prev !== firmaAttrs(n.attrs)) cambiadas.push({ pos, node: n })
        })
        if (!cambiadas.length) return
        // fuera de este ciclo de actualización (ProseMirror no admite despachar dentro de él con seguridad)
        setTimeout(() => {
          if ((view as EditorView & { isDestroyed?: boolean }).isDestroyed || !view.dom.isConnected) return
          for (const c of cambiadas) {
            const n = view.state.doc.nodeAt(c.pos)
            if (!n || n.type.name !== 'calcHoja' || n.attrs.calcId !== c.node.attrs.calcId) continue
            propagar(view, n.attrs)
            asegurarFilas(view, c.pos, n)
          }
        }, 0)
      },
    }),
    props: {
      // Con una fila, un dato o un aviso seleccionado, una tecla no lo reemplaza por texto.
      handleKeyDown(view, ev) {
        const s = view.state.selection
        // Retroceso/Supr con un tramo que entra a medias en una calculadora: se borra el texto, no sus datos
        if ((ev.key === 'Backspace' || ev.key === 'Delete') && s instanceof TextSelection && !s.empty && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
          const tr = view.state.tr
          if (borrarCuidandoCalc(tr, s.from, s.to)) {
            view.dispatch(tr.scrollIntoView())
            return true
          }
          return false
        }
        if (!(s instanceof NodeSelection) || !ATOMOS_CALC.includes(s.node.type.name)) return false
        if (ev.key === 'Enter' && s.node.type.name === 'calcDato') {
          const el = view.nodeDOM(s.from) as HTMLElement | null
          el?.querySelector<HTMLElement>('input, select, textarea')?.focus()
          return true
        }
        return ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey
      },
      handleTextInput(view, _from, _to, text) {
        const s = view.state.selection
        if (s instanceof TextSelection && !s.empty) {
          const tr = view.state.tr
          if (!borrarCuidandoCalc(tr, s.from, s.to)) return false
          const p = tr.mapping.map(s.from, -1)
          const $p = tr.doc.resolve(p)
          if ($p.parent.inlineContent) tr.insertText(text, p)
          view.dispatch(tr.scrollIntoView())
          return true
        }
        return s instanceof NodeSelection && ATOMOS_CALC.includes(s.node.type.name)
      },
    },
  })
}

// ───────────────────────── Vistas ─────────────────────────

type ObtenerPos = () => number | undefined

/** Recuadro de la calculadora a la que pertenece una parte. */
function hojaDe(view: EditorView, getPos: ObtenerPos): { hoja: PMNode; pos: number } | null {
  const p = getPos()
  if (typeof p !== 'number') return null
  try {
    const $p = view.state.doc.resolve(p)
    if ($p.depth < 1 || $p.parent.type.name !== 'calcHoja') return null
    return { hoja: $p.parent, pos: $p.before() }
  } catch {
    return null
  }
}

/** Cómo refrescar cada parte cuando cambian los datos del recuadro. */
const refrescos = new WeakMap<Element, () => void>()

function boton(texto: string, titulo: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'cv-calc-btn'
  b.textContent = texto
  b.title = titulo
  b.setAttribute('aria-label', titulo)
  b.addEventListener('mousedown', (e) => e.preventDefault())
  b.addEventListener('click', (e) => {
    e.preventDefault()
    fn()
  })
  return b
}

class VistaHoja implements NodeView {
  dom: HTMLElement
  contentDOM: HTMLElement
  private barra: HTMLElement
  private attrsPrevios: object | null = null
  private editablePrevio: boolean | null = null

  constructor(
    private node: PMNode,
    private view: EditorView,
    private getPos: ObtenerPos,
    private editor: Editor,
  ) {
    this.dom = document.createElement('div')
    this.dom.className = 'cv-calc-hoja'
    this.barra = document.createElement('div')
    this.barra.className = 'cv-calc-barra'
    this.barra.contentEditable = 'false'
    this.barra.append(
      boton('A−', 'Letra más chica (texto y montos)', () => this.escalar(-10)),
      boton('A+', 'Letra más grande (texto y montos)', () => this.escalar(10)),
      boton('🎨 Estilo', 'Colores, letra de cada parte, ancho y texto al costado', () => this.panel('estilo')),
      boton('🕘 Historial', 'Guardar este cálculo con un nombre y ver los cálculos guardados por fecha y hora', () => this.panel('historial')),
      boton('Quitar', 'Quitar la calculadora (en todas sus caras; Ctrl+Z la devuelve en esta)', () => this.quitar()),
    )
    this.contentDOM = document.createElement('div')
    this.contentDOM.className = 'cv-calc-cuerpo'
    // asas para estirar o achicar desde los bordes y la esquina
    this.asas = document.createElement('div')
    this.asas.className = 'cv-calc-asas'
    this.asas.contentEditable = 'false'
    for (const [lado, titulo] of [
      ['der', 'Arrastra para hacerla más angosta o más ancha (el contenido se acomoda)'],
      ['izq', 'Arrastra para hacerla más angosta o más ancha desde la izquierda'],
      ['abajo', 'Arrastra hacia arriba o abajo para achicarla o agrandarla entera (letra incluida)'],
      ['esq', 'Arrastra la esquina para achicarla o agrandarla entera (letra incluida)'],
    ] as const) {
      const a = document.createElement('div')
      a.className = `cv-asa cv-calc-asa ${lado}`
      a.title = titulo
      a.addEventListener('pointerdown', (e) => this.estirar(e, lado))
      this.asas.append(a)
    }
    this.dom.append(this.barra, this.contentDOM, this.asas)
    this.aplicar()
  }

  private asas: HTMLElement

  /** Estilo e historial se abren en un panel flotante (lo dibuja la app). */
  private panel(cual: 'estilo' | 'historial') {
    window.dispatchEvent(new CustomEvent('cv-panel-calc', { detail: { cual, view: this.view, getPos: this.getPos, ancla: this.dom } }))
  }

  /** Arrastrar un borde o la esquina: el ancho cambia y la letra lo sigue (se guarda al soltar). */
  private estirar(e: PointerEvent, lado: 'der' | 'izq' | 'abajo' | 'esq') {
    if (!this.view.editable || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const caja = this.view.dom as HTMLElement
    const rc = caja.getBoundingClientRect()
    const esc = rc.width / (caja.offsetWidth || 1) || 1
    const anchoCara = caja.clientWidth * esc
    const r0 = this.dom.getBoundingClientRect()
    const a0 = anchoDe(this.node.attrs)
    const e0 = letraDe(this.node.attrs)
    const x0 = e.clientX
    const y0 = e.clientY
    let ancho = a0
    let escala = e0
    let alinear = String(this.node.attrs.alinear || 'izquierda')
    if (lado === 'der' && alinear === 'derecha') alinear = 'izquierda'
    if (lado === 'izq' && alinear === 'izquierda') alinear = 'derecha'
    this.dom.classList.add('cv-estirando')
    const mover = (ev: PointerEvent) => {
      if (lado === 'der' || lado === 'izq') {
        const nuevo = lado === 'der' ? ((ev.clientX - r0.left) / anchoCara) * 100 : ((r0.right - ev.clientX) / anchoCara) * 100
        ancho = Math.max(ANCHO_MIN, Math.min(100, Math.round(nuevo)))
      } else {
        // esquina o borde de abajo: todo crece o se achica en la misma proporción
        const rv = Math.max(0.2, (r0.height + (ev.clientY - y0)) / r0.height)
        const rh = Math.max(0.2, (r0.width + (ev.clientX - x0)) / r0.width)
        let f = lado === 'esq' ? Math.max(rv, rh) : rv
        f = Math.max(ANCHO_MIN / a0, ESCALA_MIN / e0, Math.min(f, ESCALA_MAX / e0))
        ancho = Math.max(ANCHO_MIN, Math.min(100, Math.round(a0 * f)))
        escala = Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, Math.round(e0 * f)))
      }
      this.mostrar({ ...this.node.attrs, ancho, alinear, escala })
    }
    const soltar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      this.dom.classList.remove('cv-estirando')
      const pos = this.getPos()
      if (typeof pos !== 'number' || (ancho === a0 && escala === e0 && alinear === this.node.attrs.alinear)) return this.aplicar()
      this.view.dispatch(ponerAtributos(this.view.state.tr, pos, { ancho, alinear, escala }))
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  }

  /** Ancho, ubicación, letra y colores en el recuadro. */
  private mostrar(a: Record<string, unknown>) {
    const st = this.dom.style
    const ancho = anchoDe(a)
    const letra = letraDe(a)
    st.fontSize = letra === 100 ? '' : `${letra}%`
    // al costado se descuenta el margen, para que dos de 1/2 (o tres de 1/3) entren en una fila
    st.width = ancho < 100 ? (a.ajuste === 'costado' && a.alinear !== 'centro' ? `calc(${ancho}% - 14px)` : `${ancho}%`) : ''
    this.dom.dataset.alinear = ancho < 100 ? String(a.alinear || 'izquierda') : ''
    this.dom.dataset.ajuste = ancho < 100 && a.ajuste === 'costado' ? 'costado' : ''
    this.dom.classList.toggle('angosta', ancho < 55)
    const vars = estiloCalcCss(a)
    for (const prop of Array.from(st)) if (prop.startsWith('--calc-') && !(prop in vars)) st.removeProperty(prop)
    for (const [k, v] of Object.entries(vars)) st.setProperty(k, v)
  }

  private aplicar() {
    const a = this.node.attrs
    const d = this.dom.dataset
    d.calcHoja = a.tipo
    if (a.splitId) d.split = a.splitId
    else delete d.split
    if (a.continuacion) d.continuacion = '1'
    else delete d.continuacion
    if (a.flujo) d.flujo = '1'
    else delete d.flujo
    this.mostrar(a)
    const editable = this.view.editable
    this.barra.hidden = !editable
    this.asas.hidden = !editable
    if (this.attrsPrevios !== a || this.editablePrevio !== editable) {
      this.attrsPrevios = a
      this.editablePrevio = editable
      const cuerpo = this.contentDOM
      // las partes se refrescan cuando ProseMirror terminó de actualizar este recuadro
      queueMicrotask(() => {
        for (const el of Array.from(cuerpo.children)) refrescos.get(el)?.()
      })
    }
  }

  private escalar(paso: number) {
    const pos = this.getPos()
    if (typeof pos !== 'number' || !this.view.editable) return
    const actual = Number(this.node.attrs.escala) || 100
    const escala = Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, actual + paso))
    if (escala === actual) return
    this.view.dispatch(ponerAtributos(this.view.state.tr, pos, { escala }))
  }

  private quitar() {
    const pos = this.getPos()
    if (typeof pos !== 'number' || !this.view.editable) return
    const { calcId, splitId } = this.node.attrs
    // primero las otras caras (sin historial), luego esta (con Ctrl+Z)
    if (splitId) {
      for (const m of mitades(calcId, splitId)) {
        if (m.view === this.view) continue
        const doc = m.view.state.doc
        const tr = m.view.state.tr
        if (doc.childCount === 1 && doc.firstChild === m.node) tr.replaceWith(0, doc.content.size, m.view.state.schema.nodes.paragraph.create())
        else tr.delete(m.pos, m.pos + m.node.nodeSize)
        m.view.dispatch(tr.setMeta('addToHistory', false))
      }
    }
    const p = this.getPos()
    if (typeof p !== 'number') return
    const doc = this.view.state.doc
    const tr = this.view.state.tr
    if (doc.childCount === 1) tr.replaceWith(0, doc.content.size, this.view.state.schema.nodes.paragraph.create())
    else tr.delete(p, p + this.node.nodeSize)
    const $p = tr.doc.resolve(Math.min(p, tr.doc.content.size))
    const s = Selection.findFrom($p, -1, true) ?? Selection.findFrom($p, 1, true)
    if (s) tr.setSelection(s)
    this.view.dispatch(tr)
    this.editor.commands.focus()
  }

  update(node: PMNode) {
    if (node.type !== this.node.type) return false
    this.node = node
    this.aplicar()
    return true
  }

  stopEvent(e: Event) {
    const t = e.target as globalThis.Node
    return this.barra.contains(t) || this.asas.contains(t)
  }

  ignoreMutation(m: ViewMutationRecord) {
    if (m.type === 'selection') return false
    return m.target === this.dom || this.barra.contains(m.target) || this.asas.contains(m.target)
  }
}

class VistaDato implements NodeView {
  dom: HTMLElement
  private clave = ''
  private control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null = null

  constructor(
    private node: PMNode,
    private view: EditorView,
    private getPos: ObtenerPos,
  ) {
    this.dom = document.createElement('div')
    this.dom.className = 'cv-calc-dato'
    refrescos.set(this.dom, () => this.refrescar())
    this.refrescar()
  }

  private cambiar(v: Valor) {
    if (!this.view.editable) return
    const h = hojaDe(this.view, this.getPos)
    if (!h) return
    const { def, e } = estadoCalc(h.hoja)
    const campo = String(this.node.attrs.campo)
    let nuevas: Entradas = { ...e, [campo]: v }
    if (def.alCambiar) nuevas = def.alCambiar(campo, nuevas)
    this.view.dispatch(ponerAtributos(this.view.state.tr, h.pos, { entradas: nuevas }))
  }

  private construir(c: Campo) {
    this.dom.textContent = ''
    this.dom.className = `cv-calc-dato tipo-${c.tipo}`
    const id = uid('cd')
    let control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    if (c.tipo === 'select') {
      const sel = document.createElement('select')
      for (const o of c.opciones ?? []) {
        const op = document.createElement('option')
        op.value = o.valor
        op.textContent = o.etiqueta
        sel.append(op)
      }
      sel.addEventListener('change', () => this.cambiar(sel.value))
      control = sel
    } else if (c.tipo === 'area') {
      const ta = document.createElement('textarea')
      ta.rows = 6
      ta.spellcheck = false
      ta.addEventListener('input', () => this.cambiar(ta.value))
      control = ta
    } else if (c.tipo === 'check') {
      const ck = document.createElement('input')
      ck.type = 'checkbox'
      ck.addEventListener('change', () => this.cambiar(ck.checked))
      control = ck
    } else {
      const inp = document.createElement('input')
      inp.type = c.tipo === 'numero' ? 'number' : 'text'
      if (c.tipo === 'numero') {
        inp.step = String(c.paso ?? 'any')
        if (c.min != null) inp.min = String(c.min)
        if (c.max != null) inp.max = String(c.max)
        inp.inputMode = 'decimal'
      }
      inp.addEventListener('input', () => this.cambiar(c.tipo === 'numero' ? (inp.value === '' ? 0 : Number(inp.value)) : inp.value))
      control = inp
    }
    control.id = id
    // las teclas se quedan en la casilla (Ctrl+Z, Retroceso no van a la hoja); Esc y las flechas salen
    ;(control as HTMLElement).addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      if (e.key === 'Escape') {
        e.preventDefault()
        this.salir(0)
        return
      }
      if (control instanceof HTMLTextAreaElement) return
      // listas y casillas de marcar: las flechas solo mueven (la lista se abre con Alt+↓, Espacio o clic)
      if (control instanceof HTMLSelectElement || (control as HTMLInputElement).type === 'checkbox') {
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault()
          this.salir(-1)
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault()
          this.salir(1)
        }
        return
      }
      const inp = control as HTMLInputElement
      let ini = true
      let fin = true
      try {
        if (inp.selectionStart != null && inp.selectionEnd != null) {
          ini = inp.selectionStart === 0 && inp.selectionEnd === 0
          fin = inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length
        }
      } catch {
        /* en las de número no se sabe dónde está el cursor */
      }
      const sinCursor = inp.type === 'number'
      if (e.key === 'ArrowUp' || (e.key === 'ArrowLeft' && ini && !sinCursor)) {
        e.preventDefault()
        this.salir(-1)
      } else if (e.key === 'ArrowDown' || (e.key === 'ArrowRight' && fin && !sinCursor) || e.key === 'Enter') {
        e.preventDefault()
        this.salir(1)
      }
    })
    const etiqueta = document.createElement('label')
    etiqueta.htmlFor = id
    etiqueta.className = 'cv-calc-dato-et'
    etiqueta.textContent = c.etiqueta
    if (c.ayuda) etiqueta.title = c.ayuda
    if (c.tipo === 'check') {
      etiqueta.prepend(control)
      this.dom.append(etiqueta)
    } else this.dom.append(etiqueta, control)
    this.control = control
    // al lado del último dato: «Generar» vuelve a poner el resultado abajo (si se borró)
    const h = hojaDe(this.view, this.getPos)
    const campos = h ? estadoCalc(h.hoja).def.campos : []
    if (campos.length && campos[campos.length - 1].id === c.id) {
      const fila = document.createElement('div')
      fila.className = 'cv-calc-generar'
      fila.append(
        boton('↻ Generar', 'Generar el resultado con estos datos: vuelve a poner abajo las filas, el total y el aviso (y las notas y la base legal, si ya no estaban). Lo que escribiste debajo baja; Ctrl+Z lo deshace', () => {
          const hh = hojaDe(this.view, this.getPos)
          if (hh) regenerarCalc(this.view, hh.pos)
        }),
      )
      this.dom.append(fila)
    }
  }

  /**
   * Salir de la casilla: Esc deja el dato seleccionado (Supr lo quita, Enter vuelve a la casilla);
   * las flechas pasan a la parte anterior o siguiente (otra casilla, un texto o una fila), como en
   * las líneas de un bloque de código.
   */
  private salir(dir: -1 | 0 | 1) {
    const p = this.getPos()
    if (typeof p !== 'number') return
    const view = this.view
    const { state } = view
    if (dir === 0) {
      view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, p)))
      view.focus()
      return
    }
    const $p = state.doc.resolve(p)
    const hoja = $p.parent
    let k = $p.index() + dir
    let borde = dir > 0 ? p + this.node.nodeSize : p
    while (k >= 0 && k < hoja.childCount) {
      const h = hoja.child(k)
      const hPos = dir > 0 ? borde : borde - h.nodeSize
      const el = view.nodeDOM(hPos) as HTMLElement | null
      if (!el?.classList?.contains('cv-oculto')) {
        if (h.type.name === 'calcDato') {
          const c = el?.querySelector<HTMLInputElement>('input, select, textarea')
          if (c && !c.disabled) {
            c.focus()
            try {
              c.select?.()
            } catch {
              /* casilla sin texto que seleccionar */
            }
            return
          }
        }
        const sel = h.isTextblock ? TextSelection.create(state.doc, dir > 0 ? hPos + 1 : hPos + h.nodeSize - 1) : NodeSelection.create(state.doc, hPos)
        view.dispatch(state.tr.setSelection(sel).scrollIntoView())
        view.focus()
        return
      }
      borde = dir > 0 ? borde + h.nodeSize : borde - h.nodeSize
      k += dir
    }
    // fuera de la calculadora
    const s = Selection.findFrom(state.doc.resolve(dir > 0 ? $p.after() : $p.before()), dir, true)
    view.dispatch(state.tr.setSelection(s ?? NodeSelection.create(state.doc, p)).scrollIntoView())
    view.focus()
  }

  private refrescar() {
    const h = hojaDe(this.view, this.getPos)
    const campoId = String(this.node.attrs.campo)
    const est = h ? estadoCalc(h.hoja) : null
    const c = est?.def.campos.find((x) => x.id === campoId)
    if (!est || !c) {
      this.dom.classList.add('cv-oculto')
      return
    }
    const clave = `${est.def.id}|${c.id}`
    if (clave !== this.clave) {
      this.construir(c)
      this.clave = clave
    }
    this.dom.classList.toggle('cv-oculto', !esVisible(c, est.e))
    const ctl = this.control
    if (!ctl) return
    const v = est.e[c.id] ?? c.defecto
    if (ctl instanceof HTMLInputElement && ctl.type === 'checkbox') ctl.checked = v === true
    else if (document.activeElement !== ctl) {
      const s = typeof v === 'boolean' ? '' : String(v)
      if (ctl.value !== s) ctl.value = s
    }
    const editable = this.view.editable
    if (ctl instanceof HTMLSelectElement || (ctl instanceof HTMLInputElement && ctl.type === 'checkbox')) ctl.disabled = !editable
    else ctl.readOnly = !editable
  }

  update(node: PMNode) {
    if (node.type !== this.node.type) return false
    const cambio = node.attrs.campo !== this.node.attrs.campo
    this.node = node
    if (cambio) this.clave = ''
    this.refrescar()
    return true
  }

  stopEvent(e: Event) {
    const t = e.target as HTMLElement | null
    return !!t?.closest?.('input, select, textarea, label, button')
  }

  ignoreMutation() {
    return true
  }
}

class VistaFila implements NodeView {
  dom: HTMLElement
  private et: HTMLElement
  private val: HTMLElement

  constructor(
    private node: PMNode,
    private view: EditorView,
    private getPos: ObtenerPos,
  ) {
    this.dom = document.createElement('div')
    this.et = document.createElement('span')
    this.et.className = 'et'
    this.val = document.createElement('span')
    this.val.className = 'val'
    this.dom.append(this.et, this.val)
    refrescos.set(this.dom, () => this.refrescar())
    this.refrescar()
  }

  private refrescar() {
    const h = hojaDe(this.view, this.getPos)
    const i = Number(this.node.attrs.i)
    const f = h ? filaDe(estadoCalc(h.hoja).r, i) : null
    this.dom.className = `cv-calc-fila${i === -1 ? ' total' : ''}${f?.destacado ? ' dest' : ''}${f?.tipo === 'seccion' ? ' seccion' : ''}${f && typeof f.valor === 'number' && f.valor < 0 ? ' neg' : ''}${f ? '' : ' cv-oculto'}`
    if (!f) return
    if (this.et.textContent !== f.etiqueta) this.et.textContent = f.etiqueta
    const v = i === -1 ? soles(Number(f.valor)) : formatear(f)
    if (this.val.textContent !== v) this.val.textContent = v
  }

  update(node: PMNode) {
    if (node.type !== this.node.type) return false
    this.node = node
    this.refrescar()
    return true
  }

  ignoreMutation() {
    return true
  }
}

class VistaAviso implements NodeView {
  dom: HTMLElement

  constructor(
    private node: PMNode,
    private view: EditorView,
    private getPos: ObtenerPos,
  ) {
    this.dom = document.createElement('div')
    this.dom.className = 'cv-calc-aviso'
    refrescos.set(this.dom, () => this.refrescar())
    this.refrescar()
  }

  private refrescar() {
    const h = hojaDe(this.view, this.getPos)
    const r = h ? estadoCalc(h.hoja).r : null
    const lista = r ? [...(r.error ? [`No se pudo calcular: ${r.error}`] : []), ...(r.avisos ?? [])] : []
    this.dom.classList.toggle('cv-oculto', !lista.length)
    const firma = lista.join('\n')
    if (this.dom.dataset.firma === firma) return
    this.dom.dataset.firma = firma
    this.dom.textContent = ''
    for (const a of lista) {
      const p = document.createElement('div')
      p.textContent = `⚠ ${a}`
      this.dom.append(p)
    }
  }

  update(node: PMNode) {
    if (node.type !== this.node.type) return false
    this.node = node
    this.refrescar()
    return true
  }

  ignoreMutation() {
    return true
  }
}

// ───────────────────────── HTML (exportar, copiar, PDF) ─────────────────────────

/**
 * Al pasar a HTML, ProseMirror dibuja primero el recuadro y luego sus partes: el recuadro deja aquí
 * su resultado para que cada parte escriba su valor.
 */
let enHTML: EstadoCalc | null = null

// ───────────────────────── Retroceso y Supr dentro de la calculadora ─────────────────────────

/**
 * Al inicio (o al final) de un texto de la calculadora, junto a un dato o una fila, Retroceso/Supr no
 * los borra: el cursor pasa al texto anterior (o siguiente). Un texto vacío sí se quita. Para borrar
 * un dato o una fila: haz clic en él y pulsa Supr.
 */
function teclaBorrar(editor: Editor, dir: -1 | 1): boolean {
  const { state, view } = editor
  const sel = state.selection
  if (!(sel instanceof TextSelection) || !sel.$cursor) return false
  const $c = sel.$cursor
  if ($c.parent.type.name !== 'calcTexto' || $c.depth < 2) return false
  const enBorde = dir < 0 ? $c.parentOffset === 0 : $c.parentOffset === $c.parent.content.size
  if (!enBorde) return false
  const hoja = $c.node($c.depth - 1)
  const idx = $c.index($c.depth - 1)
  const vecino = dir < 0 ? (idx > 0 ? hoja.child(idx - 1) : null) : idx < hoja.childCount - 1 ? hoja.child(idx + 1) : null
  if (vecino?.type.name === 'calcTexto') return false // dos textos se juntan como siempre
  const tr = state.tr
  const desde = $c.before()
  if ($c.parent.content.size === 0 && hoja.childCount > 1) {
    tr.delete(desde, $c.after())
    const $p = tr.doc.resolve(Math.min(desde, tr.doc.content.size))
    const s = Selection.findFrom($p, dir, true) ?? Selection.findFrom($p, -dir, true)
    if (s) tr.setSelection(s)
    view.dispatch(tr)
    return true
  }
  const s = Selection.findFrom(state.doc.resolve(dir < 0 ? desde : $c.after()), dir, true)
  if (s) view.dispatch(tr.setSelection(s).scrollIntoView())
  return true
}

// ───────────────────────── Nodos ─────────────────────────

export const CalcTexto = Node.create({
  name: 'calcTexto',
  group: 'calcParte',
  content: 'inline*',
  marks: '_',
  defining: true,
  priority: 1000,
  addAttributes() {
    return {
      rol: {
        default: 'nota',
        keepOnSplit: false,
        parseHTML: (el) => el.getAttribute('data-calc-texto') || 'nota',
        renderHTML: (a) => ({ 'data-calc-texto': a.rol || 'nota' }),
      },
    }
  },
  parseHTML: () => [{ tag: 'div[data-calc-texto]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { class: `cv-calc-t cv-calc-t-${node.attrs.rol || 'nota'}` }), 0],
  addKeyboardShortcuts() {
    return {
      Backspace: () => teclaBorrar(this.editor, -1),
      Delete: () => teclaBorrar(this.editor, 1),
    }
  },
})

export const CalcDato = Node.create({
  name: 'calcDato',
  group: 'calcParte',
  atom: true,
  selectable: true,
  addAttributes() {
    return { campo: { default: '', parseHTML: (el) => el.getAttribute('data-calc-dato') || '', renderHTML: (a) => ({ 'data-calc-dato': a.campo }) } }
  },
  parseHTML: () => [{ tag: 'div[data-calc-dato]' }],
  renderHTML({ node, HTMLAttributes }) {
    const s = enHTML
    const c = s?.def.campos.find((x) => x.id === node.attrs.campo)
    if (!s || !c) return ['div', mergeAttributes(HTMLAttributes, { class: 'cv-calc-dato', hidden: 'hidden' })]
    const v = valorTexto(c, s.e[c.id] ?? c.defecto)
    const attrs = mergeAttributes(HTMLAttributes, { class: `cv-calc-dato tipo-${c.tipo}`, ...(esVisible(c, s.e) ? {} : { hidden: 'hidden' }) })
    return ['div', attrs, ['span', { class: 'cv-calc-dato-et' }, c.etiqueta], c.tipo === 'area' ? ['pre', { class: 'cv-calc-dato-val' }, v] : ['span', { class: 'cv-calc-dato-val' }, v]]
  },
  addNodeView() {
    return ({ node, view, getPos }) => new VistaDato(node, view, getPos as ObtenerPos)
  },
})

export const CalcFila = Node.create({
  name: 'calcFila',
  group: 'calcParte',
  atom: true,
  selectable: true,
  addAttributes() {
    return { i: { default: 0, parseHTML: (el) => Number(el.getAttribute('data-calc-fila') ?? 0), renderHTML: (a) => ({ 'data-calc-fila': String(a.i) }) } }
  },
  parseHTML: () => [{ tag: 'div[data-calc-fila]' }],
  renderHTML({ node, HTMLAttributes }) {
    const i = Number(node.attrs.i)
    const f = enHTML ? filaDe(enHTML.r, i) : null
    if (!f) return ['div', mergeAttributes(HTMLAttributes, { class: 'cv-calc-fila', hidden: 'hidden' })]
    const clase = `cv-calc-fila${i === -1 ? ' total' : ''}${f.destacado ? ' dest' : ''}${f.tipo === 'seccion' ? ' seccion' : ''}`
    return ['div', mergeAttributes(HTMLAttributes, { class: clase }), ['span', { class: 'et' }, f.etiqueta], ['span', { class: 'val' }, i === -1 ? soles(Number(f.valor)) : formatear(f)]]
  },
  addNodeView() {
    return ({ node, view, getPos }) => new VistaFila(node, view, getPos as ObtenerPos)
  },
})

export const CalcAviso = Node.create({
  name: 'calcAviso',
  group: 'calcParte',
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: 'div[data-calc-aviso]' }],
  renderHTML({ HTMLAttributes }) {
    const r = enHTML?.r
    const lista = r ? [...(r.error ? [`No se pudo calcular: ${r.error}`] : []), ...(r.avisos ?? [])] : []
    const attrs = mergeAttributes(HTMLAttributes, { 'data-calc-aviso': '', class: 'cv-calc-aviso', ...(lista.length ? {} : { hidden: 'hidden' }) })
    return ['div', attrs, ...lista.map((a) => ['div', {}, `⚠ ${a}`])] as never
  },
  addNodeView() {
    return ({ node, view, getPos }) => new VistaAviso(node, view, getPos as ObtenerPos)
  },
})

export const CalcHoja = Node.create({
  name: 'calcHoja',
  group: 'block',
  content: 'calcParte+',
  isolating: true,
  defining: true,
  addAttributes() {
    return {
      calcId: { default: null, rendered: false },
      tipo: { default: 'cts', rendered: false },
      entradas: { default: null, rendered: false },
      escala: { default: 100, rendered: false },
      filasMax: { default: -1, rendered: false },
      /** % del ancho de la cara (al estirar o achicar desde los bordes) */
      ancho: { default: 100, rendered: false },
      /** izquierda, centro o derecha (si no ocupa todo el ancho) */
      alinear: { default: 'izquierda', rendered: false },
      /** «linea»: sola en su línea; «costado»: el texto sigue al lado */
      ajuste: { default: 'linea', rendered: false },
      /** colores y letra por parte */
      estilo: { default: null, rendered: false },
    }
  },
  parseHTML: () => [
    {
      tag: 'div[data-calc-hoja]',
      contentElement: (el) => (el as HTMLElement).querySelector<HTMLElement>(':scope > .cv-calc-cuerpo') ?? (el as HTMLElement),
      getAttrs: (el) => {
        const h = el as HTMLElement
        let entradas: Entradas | null = null
        try {
          entradas = JSON.parse(h.getAttribute('data-entradas') || 'null')
        } catch {
          /* datos dañados: se usan los de siempre */
        }
        const n = Number(h.getAttribute('data-filas-max'))
        let estilo: EstiloCalc | null = null
        try {
          estilo = JSON.parse(h.getAttribute('data-estilo') || 'null')
        } catch {
          /* sin estilo */
        }
        const alinear = h.getAttribute('data-alinear')
        // lo pegado es una calculadora nueva: no queda enlazada con la original
        return {
          calcId: uid('calc'),
          tipo: h.getAttribute('data-calc-hoja') || 'cts',
          entradas,
          escala: Number(h.getAttribute('data-escala')) || 100,
          filasMax: Number.isFinite(n) ? n : -1,
          ancho: Number(h.getAttribute('data-ancho')) || 100,
          alinear: alinear === 'centro' || alinear === 'derecha' ? alinear : 'izquierda',
          ajuste: h.getAttribute('data-ajuste') === 'costado' ? 'costado' : 'linea',
          estilo,
        }
      },
    },
  ],
  renderHTML({ node, HTMLAttributes }) {
    enHTML = estadoCalc(node)
    const escala = Number(node.attrs.escala) || 100
    const ancho = anchoDe(node.attrs)
    const letra = letraDe(node.attrs)
    const estilo = Object.entries(estiloCalcCss(node.attrs)).map(([k, v]) => `${k}: ${v}`)
    if (letra !== 100) estilo.push(`font-size: ${letra}%`)
    if (ancho < 100) estilo.push(`width: ${ancho}%`)
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-calc-hoja': node.attrs.tipo,
        'data-entradas': JSON.stringify(enHTML.e),
        'data-escala': String(escala),
        'data-filas-max': String(node.attrs.filasMax),
        ...(ancho < 100 ? { 'data-ancho': String(ancho), 'data-alinear': String(node.attrs.alinear || 'izquierda'), 'data-ajuste': String(node.attrs.ajuste || 'linea') } : {}),
        ...(node.attrs.estilo ? { 'data-estilo': JSON.stringify(node.attrs.estilo) } : {}),
        class: 'cv-calc-hoja',
        ...(estilo.length ? { style: estilo.join('; ') } : {}),
      }),
      ['div', { class: 'cv-calc-cuerpo' }, 0],
    ]
  },
  addCommands() {
    return {
      insertarCalculadora:
        (tipo, entradas) =>
        ({ commands }) =>
          commands.insertContent(calcHojaJSON(tipo, entradas)),
    }
  },
  addNodeView() {
    return ({ node, view, getPos, editor }) => new VistaHoja(node, view, getPos as ObtenerPos, editor)
  },
  addProseMirrorPlugins() {
    return [pluginSincro()]
  },
})

/** Texto de la calculadora para leer en voz alta, buscar o resumir (sin editor). */
export function calcHojaTexto(n: JSONContent): string {
  const tipo = String(n.attrs?.tipo ?? 'cts')
  const def = calculadora(tipo)
  const e: Entradas = { ...entradasPorDefecto(def), ...((n.attrs?.entradas as Entradas | null) || {}) }
  const r = calcularSeguro(def, e)
  const filas = r.filas.filter((f) => f.tipo !== 'seccion').map((f) => `${f.etiqueta}: ${formatear(f)}`)
  if (r.total) filas.push(`${r.total.etiqueta}: ${soles(r.total.valor)}`)
  return `[Calculadora: ${def.nombre}]\n${filas.join('\n')}\n`
}

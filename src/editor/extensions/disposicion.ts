import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { todosLosEditores } from '../registro'
import { ponerAtributos } from '../atributosNodo'
import { ANCHO_MIN, anchoDe } from '../nodos/CalcPartes'
import { anchosColumnas, anchosGuardados, anchoUtilCara, escalarColumnasEn } from './tablas'

/**
 * Ancho y lugar de los bloques (bloque de código, tabla, esquema, imagen, video, archivo, protocolo,
 * repregunta, cita, índice y listas). Lo mismo que ya tenía la calculadora, para todos:
 *  - ancho: fracción de la cara (todo, 1/2, 1/3, 2/3, 1/4, 3/4, 1/5, 1/6, 1/10) o un % propio;
 *  - lugar: izquierda, centro o derecha;
 *  - al costado: el bloque flota y el espacio de al lado se puede usar, con texto (flechas, Tab y
 *    clic en cualquier punto, como en el resto de la cara) o con otro bloque al costado (dos o tres
 *    protocolos, una calculadora junto a un gráfico…).
 *
 * La calculadora guarda lo mismo en sus propios atributos (ancho, alinear, ajuste): aquí se lee y se
 * escribe en ellos, para que haya un solo lugar donde cambiarlo.
 */

export const TIPOS_CAJA = [
  'codeBlock',
  'table',
  'esquema',
  'figura',
  'video',
  'adjunto',
  'protocolo',
  'repregunta',
  'blockquote',
  'indiceCuaderno',
  'taskList',
  'bulletList',
  'orderedList',
]

export type Lugar = 'izquierda' | 'centro' | 'derecha'
export interface Caja {
  /** % del ancho de la cara (10 a 100) */
  ancho: number
  lugar: Lugar
  /** flota y deja usar el espacio de al lado */
  costado: boolean
}

export const ANCHO_CAJA_MIN = 10

/** Una línea de texto de la cara (párrafo o título). El bloque de código también es «de texto» para
 * ProseMirror, pero aquí es un bloque. */
export const esLinea = (n: PMNode | null | undefined): boolean => !!n && n.isTextblock && n.type.name !== 'codeBlock'

/** Fracciones que se ofrecen (en % de la cara). */
export const FRACCIONES: { et: string; titulo: string; v: number }[] = [
  { et: 'Todo', titulo: 'Todo el ancho de la cara', v: 100 },
  { et: '3/4', titulo: 'Tres cuartos', v: 75 },
  { et: '2/3', titulo: 'Dos tercios', v: 66.67 },
  { et: '1/2', titulo: 'La mitad', v: 50 },
  { et: '1/3', titulo: 'Un tercio', v: 33.33 },
  { et: '1/4', titulo: 'Un cuarto', v: 25 },
  { et: '1/5', titulo: 'Un quinto', v: 20 },
  { et: '1/6', titulo: 'Un sexto', v: 16.67 },
  { et: '1/10', titulo: 'Un décimo', v: 10 },
]

const LUGARES: Lugar[] = ['izquierda', 'centro', 'derecha']

/** Caja válida o null (sin caja = todo el ancho, como siempre). Ignora valores raros pegados de afuera. */
export function cajaSana(v: unknown): Caja | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const n = Number(o.ancho)
  const ancho = Number.isFinite(n) ? Math.max(ANCHO_CAJA_MIN, Math.min(100, Math.round(n * 100) / 100)) : 100
  const lugar = LUGARES.includes(o.lugar as Lugar) ? (o.lugar as Lugar) : 'izquierda'
  const costado = o.costado === true && ancho < 100 && lugar !== 'centro'
  if (ancho >= 100) return null
  return { ancho, lugar, costado }
}

/** Ancho y lugar de un bloque, sea calculadora o cualquier otro. */
export function cajaDe(n: PMNode): Caja {
  if (n.type.name === 'calcHoja') {
    const ancho = anchoDe(n.attrs)
    const lugar = LUGARES.includes(n.attrs.alinear) ? (n.attrs.alinear as Lugar) : 'izquierda'
    return { ancho, lugar, costado: ancho < 100 && n.attrs.ajuste === 'costado' && lugar !== 'centro' }
  }
  return cajaSana(n.attrs.caja) ?? { ancho: 100, lugar: 'izquierda', costado: false }
}

export const tieneCaja = (n: PMNode | null | undefined): n is PMNode => !!n && (n.type.name === 'calcHoja' || TIPOS_CAJA.includes(n.type.name))

/** Ancho mínimo de ese bloque (la calculadora no baja de su mínimo para que se lean los montos). */
export const anchoMinimo = (n: PMNode) => (n.type.name === 'calcHoja' ? ANCHO_MIN : ANCHO_CAJA_MIN)

/** Atributos para pintar la caja (en el editor y al exportar). */
export function atributosCaja(c: Caja | null): Record<string, string> {
  if (!c) return {}
  const a: Record<string, string> = {
    class: 'cv-ancho-bloque',
    'data-caja-lugar': c.lugar,
    style: `--caja-ancho: ${c.ancho}%`,
  }
  if (c.costado) a['data-caja-costado'] = '1'
  return a
}

/** Los atributos que guardan esa caja en ese bloque (la calculadora usa los suyos). */
function atributosDeCaja(n: PMNode, c: Caja): Record<string, unknown> {
  return n.type.name === 'calcHoja'
    ? { ancho: Math.round(c.ancho), alinear: c.lugar, ajuste: c.costado ? 'costado' : 'linea' }
    : { caja: cajaSana(c) }
}

/**
 * Cambia ancho, lugar o «al costado» de un bloque y de sus otras partes si está partido entre caras.
 * Si queda al costado, se asegura de que haya una línea después para escribir al lado.
 */
export function ponerCaja(view: EditorView, pos: number, cambio: Partial<Caja>): number | null {
  const n = view.state.doc.nodeAt(pos)
  if (!tieneCaja(n) || !view.editable) return null
  const actual = cajaDe(n)
  const min = anchoMinimo(n)
  const sig: Caja = { ...actual, ...cambio }
  sig.ancho = Math.max(min, Math.min(100, sig.ancho))
  if (sig.ancho >= 100) sig.costado = false
  if (sig.lugar === 'centro' && sig.costado) sig.lugar = 'izquierda'
  const attrs = atributosDeCaja(n, sig)
  const tr = ponerAtributos(view.state.tr, pos, attrs)
  // tabla que se adapta a su marco: las columnas toman el ancho nuevo (José, 13 dic 2026)
  let kTabla = 0
  let anchosTabla: number[] = []
  if (n.type.name === 'table' && n.attrs.ajusteTabla !== 'cortar' && Math.abs(sig.ancho - actual.ancho) >= 0.5) {
    anchosTabla = anchosColumnas(view, pos)
    const total = anchosTabla.reduce((a, b) => a + b, 0)
    const meta = (sig.ancho / 100) * anchoUtilCara(view) - (sig.costado ? 12 : 0)
    if (total > 0 && meta > 0) {
      kTabla = meta / total
      escalarColumnasEn(tr, pos, anchosTabla, kTabla)
    }
  }
  let nueva = pos
  if (sig.costado) {
    const despues = tr.doc.resolve(pos + n.nodeSize).nodeAfter
    if (!despues || !esLinea(despues)) tr.insert(pos + n.nodeSize, view.state.schema.nodes.paragraph.create())
    // pegado a otro bloque que ya está al costado: se quita la línea vacía que los separa, para que
    // queden uno al lado del otro (si no, este empezaría una línea más abajo)
    const $p = tr.doc.resolve(pos)
    const i = $p.index(0)
    if ($p.depth === 0 && i >= 2) {
      const vacia = tr.doc.child(i - 1)
      const otro = tr.doc.child(i - 2)
      if (vacia.type.name === 'paragraph' && !vacia.content.size && !vacia.attrs.nota && tieneCaja(otro) && cajaDe(otro).costado) {
        tr.delete(pos - vacia.nodeSize, pos)
        nueva = pos - vacia.nodeSize
      }
    }
  }
  if (!tr.docChanged) return null
  view.dispatch(tr)
  // las otras partes del mismo bloque (en otras caras), sin entrar a su historial
  const split = n.attrs.splitId as string | null
  if (split && n.type.name !== 'calcHoja') {
    for (const ed of todosLosEditores().values()) {
      if (ed.isDestroyed || ed.view === view) continue
      const t2 = ed.state.tr
      ed.state.doc.forEach((h, p) => {
        if (h.type.name !== n.type.name || h.attrs.splitId !== split) return
        ponerAtributos(t2, p, attrs)
        if (kTabla) escalarColumnasEn(t2, p, anchosGuardados(h, anchosTabla), kTabla)
      })
      if (t2.docChanged) ed.view.dispatch(t2.setMeta('addToHistory', false))
    }
  }
  return nueva
}

/**
 * Nota debajo del bloque, como en los artículos («Nota. Extraído de…»). Es una línea de texto más
 * (negrita, cursiva, Tab, Enter: todo funciona), con letra algo más chica; lo de abajo baja solo.
 */
export function agregarNota(view: EditorView, pos: number): boolean {
  const n = view.state.doc.nodeAt(pos)
  if (!n || !view.editable) return false
  const { schema } = view.state
  const fin = pos + n.nodeSize
  const siguiente = view.state.doc.resolve(fin).nodeAfter
  // si ya tiene nota, el cursor va al final de esa nota
  if (siguiente && siguiente.type.name === 'paragraph' && siguiente.attrs.nota) {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, fin + siguiente.nodeSize - 1)).scrollIntoView())
    view.focus()
    return true
  }
  // en una fila de bloques lado a lado, la nota va después del último de la fila (debajo de todos);
  // si se pusiera entre dos bloques, el de al lado bajaría
  let donde = fin
  if (cajaDe(n).costado && tieneCaja(n)) {
    let sig = view.state.doc.resolve(donde).nodeAfter
    while (sig && alCostado(sig)) {
      donde += sig.nodeSize
      sig = view.state.doc.resolve(donde).nodeAfter
    }
    if (donde !== fin && sig && sig.type.name === 'paragraph' && sig.attrs.nota) {
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, donde + sig.nodeSize - 1)).scrollIntoView())
      view.focus()
      return true
    }
  }
  const cursiva = schema.marks.italic
  const rotulo = schema.text('Nota.', cursiva ? [cursiva.create()] : [])
  const par = schema.nodes.paragraph.create({ nota: true }, [rotulo, schema.text(' ')])
  const tr = view.state.tr.insert(donde, par)
  tr.setSelection(TextSelection.create(tr.doc, donde + par.nodeSize - 1))
  tr.setStoredMarks([])
  view.dispatch(tr.scrollIntoView())
  view.focus()
  return true
}

/** Lleva el cursor a la línea de al lado del bloque (la crea si no hay). */
export function escribirAlCostado(view: EditorView, pos: number): boolean {
  const n = view.state.doc.nodeAt(pos)
  if (!n) return false
  const fin = pos + n.nodeSize
  let tr = view.state.tr
  let sig = tr.doc.resolve(fin).nodeAfter
  if (sig && sig.type.name === 'paragraph' && sig.attrs.nota) {
    // la nota va pegada al bloque: se escribe después de ella
    const fn = fin + sig.nodeSize
    sig = tr.doc.resolve(fn).nodeAfter
    if (!sig || !esLinea(sig)) tr = tr.insert(fn, view.state.schema.nodes.paragraph.create())
    tr.setSelection(TextSelection.create(tr.doc, fn + 1))
  } else {
    if (!sig || !esLinea(sig)) tr = tr.insert(fin, view.state.schema.nodes.paragraph.create())
    tr.setSelection(TextSelection.create(tr.doc, fin + 1))
  }
  view.dispatch(tr.scrollIntoView())
  view.focus()
  return true
}

/** El bloque más su nota de debajo (van juntos al moverlos): [desde, hasta) en la cara. */
function conNota(doc: PMNode, i: number, pos: number): { fin: number; cuantos: number } {
  const n = doc.child(i)
  const sig = i + 1 < doc.childCount ? doc.child(i + 1) : null
  if (sig && sig.type.name === 'paragraph' && sig.attrs.nota) return { fin: pos + n.nodeSize + sig.nodeSize, cuantos: 2 }
  return { fin: pos + n.nodeSize, cuantos: 1 }
}

/**
 * Sube o baja un bloque (con su nota) por encima o por debajo de lo que tiene al lado: una línea de
 * texto, o un bloque entero con su nota. Devuelve la posición nueva del bloque, o null si no se movió.
 */
export function moverBloque(view: EditorView, pos: number, dir: -1 | 1): number | null {
  const { state } = view
  const doc = state.doc
  const n = doc.nodeAt(pos)
  if (!n || !view.editable) return null
  const $p = doc.resolve(pos)
  if ($p.depth !== 0) return null
  const i = $p.index(0)
  const { fin, cuantos } = conNota(doc, i, pos)
  const contenido = doc.slice(pos, fin).content
  const tr = state.tr
  let destino: number
  if (dir < 0) {
    if (i === 0) return null
    let j = i - 1
    let ini = pos - doc.child(j).nodeSize
    // encima hay la nota de otro bloque: se pasa por encima de los dos
    if (doc.child(j).type.name === 'paragraph' && doc.child(j).attrs.nota && j > 0 && !esLinea(doc.child(j - 1))) {
      j--
      ini -= doc.child(j).nodeSize
    }
    tr.delete(pos, fin)
    tr.insert(ini, contenido)
    destino = ini
  } else {
    const j = i + cuantos
    if (j >= doc.childCount) return null
    const sig = conNota(doc, j, fin)
    const salto = esLinea(doc.child(j)) ? doc.child(j).nodeSize : sig.fin - fin
    tr.delete(pos, fin)
    tr.insert(pos + salto, contenido)
    destino = pos + salto
  }
  // la selección sigue en el mismo lugar del bloque
  const sel = state.selection
  try {
    if (sel instanceof NodeSelection && sel.from === pos) tr.setSelection(NodeSelection.create(tr.doc, destino))
    else if (sel.from >= pos && sel.to <= fin) tr.setSelection(TextSelection.create(tr.doc, destino + (sel.anchor - pos), destino + (sel.head - pos)))
  } catch {
    /* si no se puede, queda donde la deje ProseMirror */
  }
  view.dispatch(tr.scrollIntoView())
  return destino
}

export type Destino = 'encima' | 'debajo' | 'izquierda' | 'derecha'

/**
 * Lleva un bloque (con su nota) junto a otro hijo de la cara, en un solo paso (Ctrl+Z lo devuelve):
 *  - encima / debajo: antes o después de esa línea o de ese bloque (con su nota);
 *  - izquierda / derecha de otro bloque: quedan lado a lado (los dos «al costado», de 1/2 si no
 *    caben), como al poner un protocolo a la izquierda de una tabla: la tabla pasa a la derecha.
 */
export function llevarBloque(view: EditorView, pos: number, otro: number, donde: Destino): boolean {
  const { state } = view
  const doc = state.doc
  const a = doc.nodeAt(pos)
  const b = doc.nodeAt(otro)
  if (!a || !b || !view.editable || pos === otro) return false
  const $a = doc.resolve(pos)
  const $b = doc.resolve(otro)
  if ($a.depth !== 0 || $b.depth !== 0) return false
  const ia = $a.index(0)
  const { fin } = conNota(doc, ia, pos)
  if (otro > pos && otro < fin) return false
  // encima o debajo de un bloque que está en una fila lado a lado: antes o después de toda la fila
  let ib = $b.index(0)
  let iniB = otro
  if (donde === 'encima' && alCostado(b)) {
    while (ib > 0 && ib - 1 !== ia && alCostado(doc.child(ib - 1))) {
      ib--
      iniB -= doc.child(ib).nodeSize
    }
  }
  let finB = conNota(doc, $b.index(0), otro).fin
  if (donde === 'debajo' && alCostado(b)) {
    let k = doc.resolve(finB).index(0)
    while (k < doc.childCount && k !== ia && (alCostado(doc.child(k)) || (doc.child(k).type.name === 'paragraph' && doc.child(k).attrs.nota))) {
      finB += doc.child(k).nodeSize
      k++
    }
  }
  const tr = state.tr
  const lado = donde === 'izquierda' || donde === 'derecha'
  if (lado) {
    if (!tieneCaja(a) || !tieneCaja(b)) return false
    const ca = cajaDe(a)
    const cb = cajaDe(b)
    let anchoA = ca.ancho < 100 ? ca.ancho : 50
    let anchoB = cb.ancho < 100 ? cb.ancho : 50
    if (anchoA + anchoB > 100) {
      if (100 - anchoB >= Math.max(anchoMinimo(a), 20)) anchoA = 100 - anchoB
      else anchoA = anchoB = 50
    }
    ponerAtributos(tr, pos, atributosDeCaja(a, { ancho: Math.max(anchoMinimo(a), anchoA), lugar: 'izquierda', costado: true }))
    ponerAtributos(tr, otro, atributosDeCaja(b, { ancho: Math.max(anchoMinimo(b), anchoB), lugar: 'izquierda', costado: true }))
  } else if (tieneCaja(a) && cajaDe(a).costado && !esLinea(b)) {
    // encima o debajo de otro bloque: deja de estar al costado
    ponerAtributos(tr, pos, atributosDeCaja(a, { ...cajaDe(a), costado: false }))
  }
  // a la izquierda: justo antes del otro; a la derecha: justo después (antes de su nota, que pasa a
  // ser la nota de la fila); encima: antes; debajo: después del otro y de su nota
  const destino = donde === 'izquierda' ? otro : donde === 'encima' ? iniB : donde === 'derecha' ? otro + b.nodeSize : finB
  let posA = pos
  if (!(destino >= pos && destino <= fin)) {
    const contenido = tr.doc.slice(pos, fin).content
    tr.delete(pos, fin)
    posA = tr.mapping.map(destino)
    tr.insert(posA, contenido)
  }
  // lado a lado (o al costado de unas líneas): una línea después, para escribir debajo o al lado
  if (lado || alCostado(tr.doc.nodeAt(posA))) {
    let k = tr.doc.resolve(posA).index(0)
    let p = posA
    while (k < tr.doc.childCount) {
      const h = tr.doc.child(k)
      if (!alCostado(h) && !(h.type.name === 'paragraph' && h.attrs.nota)) break
      p += h.nodeSize
      k++
    }
    if (k >= tr.doc.childCount || !esLinea(tr.doc.child(k))) tr.insert(p, state.schema.nodes.paragraph.create())
  }
  if (!tr.docChanged) return false
  try {
    tr.setSelection(NodeSelection.create(tr.doc, posA))
  } catch {
    /* queda donde la deje ProseMirror */
  }
  view.dispatch(tr.scrollIntoView())
  return true
}

const claveCajas = new PluginKey<DecorationSet>('cajas')

const alCostado = (n: PMNode | null | undefined) => tieneCaja(n) && cajaDe(n).costado

function decorar(state: EditorState): DecorationSet {
  const decos: Decoration[] = []
  let anterior: PMNode | null = null
  let antes: PMNode | null = null
  state.doc.forEach((n, pos) => {
    if (TIPOS_CAJA.includes(n.type.name)) {
      const c = cajaSana(n.attrs.caja)
      if (c) decos.push(Decoration.node(pos, pos + n.nodeSize, atributosCaja(c)))
    }
    if (n.type.name === 'paragraph' && n.attrs.nota && anterior && tieneCaja(anterior)) {
      const c = cajaDe(anterior)
      if (c.costado && alCostado(antes)) {
        // nota de una fila de bloques lado a lado: va debajo de toda la fila (como «Figura 1a y 1b»)
        decos.push(Decoration.node(pos, pos + n.nodeSize, { class: 'cv-nota-fila' }))
      } else if (c.ancho < 100) {
        // la nota de un bloque angosto toma su mismo ancho y lugar (queda debajo de él)
        decos.push(Decoration.node(pos, pos + n.nodeSize, { ...atributosCaja(c), class: 'cv-ancho-bloque cv-nota-de-caja' }))
      }
    }
    antes = anterior
    anterior = n
  })
  return DecorationSet.create(state.doc, decos)
}

export const Disposicion = Extension.create({
  name: 'disposicion',
  priority: 1000,

  addGlobalAttributes() {
    return [
      {
        types: TIPOS_CAJA,
        attributes: {
          caja: {
            default: null,
            keepOnSplit: true,
            parseHTML: (el) => {
              const t = el.getAttribute('data-caja')
              if (!t) return null
              try {
                return cajaSana(JSON.parse(t))
              } catch {
                return null
              }
            },
            renderHTML: (a) => {
              const c = cajaSana(a.caja)
              return c ? { ...atributosCaja(c), 'data-caja': JSON.stringify(c) } : {}
            },
          },
        },
      },
      {
        types: ['paragraph'],
        attributes: {
          nota: {
            default: null,
            keepOnSplit: true,
            parseHTML: (el) => (el.classList.contains('cv-nota') || el.getAttribute('data-nota') ? true : null),
            renderHTML: (a) => (a.nota ? { class: 'cv-nota', 'data-nota': '1' } : {}),
          },
        },
      },
    ]
  },

  addKeyboardShortcuts() {
    // Enter en una línea de nota vacía: deja de ser nota (como al salir de una lista)
    const salirDeNota = () => {
      const { state, view } = this.editor
      const s = state.selection
      if (!s.empty || s.$from.parent.type.name !== 'paragraph' || !s.$from.parent.attrs.nota || s.$from.parent.content.size) return false
      view.dispatch(state.tr.setNodeAttribute(s.$from.before(), 'nota', null))
      return true
    }
    return { Enter: salirDeNota }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: claveCajas,
        state: {
          init: (_, state) => decorar(state),
          apply: (tr, v, _old, state) => (tr.docChanged ? decorar(state) : v),
        },
        props: {
          decorations: (state) => claveCajas.getState(state),
          handleDOMEvents: {
            // Red de seguridad: en un bloque que flota al costado, Chrome a veces escribe la letra en
            // la línea de abajo (si el cursor quedó justo después de un espacio al final). Si el lugar
            // donde el navegador va a escribir no es donde está el cursor, se escribe donde está.
            beforeinput: (view, e) => {
              const ev = e as InputEvent
              if (ev.inputType !== 'insertText' || !ev.data || ev.isComposing) return false
              const sel = view.state.selection
              if (!sel.empty || sel.$from.depth < 1) return false
              const r = typeof ev.getTargetRanges === 'function' ? ev.getTargetRanges()[0] : undefined
              if (!r) return false
              let donde: number
              try {
                donde = view.posAtDOM(r.startContainer, r.startOffset)
              } catch {
                return false
              }
              if (donde === sel.from) return false
              const el = view.nodeDOM(sel.$from.before(1))
              if (!(el instanceof HTMLElement) || !(el.hasAttribute('data-caja-costado') || el.dataset.ajuste === 'costado')) return false
              ev.preventDefault()
              view.dispatch(view.state.tr.insertText(ev.data).scrollIntoView())
              return true
            },
          },
        },
      }),
    ]
  },
})

import { Node, mergeAttributes } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { ponerAtributos } from '../atributosNodo'
import { anchosColumnas, anchoUtilCara, escalarColumnasEn } from '../extensions/tablas'

/** Una tabla que se adapta a su marco toma el ancho de la columna del centro (en el mismo paso). */
function adaptarTablaDelCentro(view: EditorView, tr: Transaction, tablaAntes: number, tablaDespues: number, anchoPct: number) {
  const t = view.state.doc.nodeAt(tablaAntes)
  if (!t || t.type.name !== 'table' || t.attrs.ajusteTabla === 'cortar') return
  const anchos = anchosColumnas(view, tablaAntes)
  const total = anchos.reduce((a, b) => a + b, 0)
  const meta = (anchoPct / 100) * anchoUtilCara(view)
  if (total > 0 && meta > 0) escalarColumnasEn(tr, tablaDespues, anchos, meta / total)
}

/**
 * Bloque al centro con texto a los dos lados (José, 2 dic 2026).
 *
 * Word hace que un mismo texto rodee una imagen por los dos lados; los navegadores no pueden (el texto
 * solo pasa por un costado de un bloque flotante). Por eso aquí son tres columnas: texto a la
 * izquierda | el bloque | texto a la derecha. Se escribe en cada lado; las flechas recorren primero
 * las líneas del lado izquierdo y luego las del derecho, sin entrar al bloque. La fila no se parte
 * entre caras: si no cabe, pasa entera a la cara siguiente.
 */

/** Bloques que pueden ir al centro de la fila. */
export const TIPOS_CENTRO = ['codeBlock', 'table', 'esquema', 'figura', 'video', 'adjunto', 'protocolo', 'repregunta', 'blockquote', 'indiceCuaderno']

export const ANCHO_CENTRO_MIN = 20
export const ANCHO_CENTRO_MAX = 80
const anchoSano = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(ANCHO_CENTRO_MIN, Math.min(ANCHO_CENTRO_MAX, Math.round(n))) : 50
}

export const LadoTexto = Node.create({
  name: 'ladoTexto',
  content: 'block+',
  isolating: true,
  defining: true,
  addAttributes() {
    return {
      /** candado: en ese lado no se escribe (el texto que tenía pasó debajo del bloque) (José, 13 dic 2026) */
      bloqueado: {
        default: false,
        parseHTML: (el) => (el as HTMLElement).hasAttribute('data-bloqueado'),
        renderHTML: (a) => (a.bloqueado ? { 'data-bloqueado': '1' } : {}),
      },
    }
  },
  parseHTML: () => [{ tag: 'div.cv-fila-lado' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { class: 'cv-fila-lado' }), 0],
})

export const CentroFila = Node.create({
  name: 'centroFila',
  content: `(${TIPOS_CENTRO.join(' | ')})`,
  isolating: true,
  parseHTML: () => [{ tag: 'div.cv-fila-centro' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { class: 'cv-fila-centro' }), 0],
})

export const FilaCentro = Node.create({
  name: 'filaCentro',
  group: 'block',
  content: 'ladoTexto centroFila ladoTexto',
  isolating: true,
  addAttributes() {
    return {
      /** % del ancho de la cara para el bloque del centro; los lados se reparten el resto */
      ancho: {
        default: 50,
        parseHTML: (el) => anchoSano((el as HTMLElement).getAttribute('data-ancho')),
        renderHTML: (a) => ({ 'data-ancho': anchoSano(a.ancho), style: `--fila-centro: ${anchoSano(a.ancho)}%` }),
      },
      splitId: { default: null, rendered: false },
    }
  },
  parseHTML: () => [{ tag: 'div.cv-fila-tres' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { class: 'cv-fila-tres' }), 0],
  addProseMirrorPlugins() {
    return [
      // el cursor nunca se queda en un lado con candado: con un clic o bajando pasa a la línea de debajo
      // de la fila; subiendo o con la flecha izquierda, a lo de arriba
      new Plugin({
        key: new PluginKey('ladoBloqueado'),
        appendTransaction: (trs, viejo, nuevo) => {
          if (!trs.some((t) => t.selectionSet || t.docChanged)) return null
          const $f = nuevo.selection.$from
          for (let d = $f.depth; d > 1; d--) {
            if ($f.node(d).type.name !== 'ladoTexto') continue
            if (!$f.node(d).attrs.bloqueado || $f.node(d - 1).type.name !== 'filaCentro') return null
            const fila = $f.before(d - 1)
            const fin = fila + $f.node(d - 1).nodeSize
            const atras = !trs.some((t) => t.getMeta('pointer')) && viejo.selection.from > nuevo.selection.from
            if (atras) {
              const antes = fila > 0 ? Selection.findFrom(nuevo.doc.resolve(fila), -1, true) : null
              if (antes) return nuevo.tr.setSelection(antes)
            }
            const tr = nuevo.tr
            const sig = nuevo.doc.resolve(fin).nodeAfter
            if (!sig || !sig.isTextblock || sig.type.name === 'codeBlock') tr.insert(fin, nuevo.schema.nodes.paragraph.create())
            return tr.setSelection(TextSelection.create(tr.doc, fin + 1))
          }
          return null
        },
      }),
    ]
  },
})

/** Si la posición está en el bloque del centro de una fila: la fila y el bloque. */
export function filaDe(doc: PMNode, pos: number): { fila: number; nodo: PMNode; bloque: number } | null {
  const $p = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)))
  for (let d = $p.depth; d > 0; d--) {
    if ($p.node(d).type.name === 'filaCentro') {
      const fila = $p.before(d)
      const nodo = $p.node(d)
      return { fila, nodo, bloque: fila + 1 + nodo.child(0).nodeSize + 1 }
    }
  }
  const n = doc.nodeAt(pos)
  if (n?.type.name === 'filaCentro') return { fila: pos, nodo: n, bloque: pos + 1 + n.child(0).nodeSize + 1 }
  return null
}

/**
 * Pone el bloque al centro con texto a los dos lados: cada lado empieza con una línea vacía y el cursor
 * queda en el lado izquierdo (se puede escribir o pegar en cada uno). Con `bloqueos`, ese lado empieza
 * con candado (no se escribe en él) y el cursor va al otro.
 */
export function ponerFilaCentro(view: EditorView, pos: number, anchoPedido?: number, bloqueos: { izq?: boolean; der?: boolean } = {}): boolean {
  const { state } = view
  const { schema, doc } = state
  const n = doc.nodeAt(pos)
  const $p = doc.resolve(pos)
  if (!n || !TIPOS_CENTRO.includes(n.type.name) || $p.depth !== 0 || !view.editable || n.attrs.splitId) return false
  // el ancho del centro: el pedido o el que ya tenía el bloque (si era angosto)
  const propio = Number((n.attrs.caja as { ancho?: number } | null)?.ancho)
  const ancho = anchoPedido ?? (Number.isFinite(propio) ? propio : 50)
  const tr = state.tr
  // el bloque va sin caja propia: ocupa su columna
  const bloque = n.type.create({ ...n.attrs, caja: null }, n.content, n.marks)
  const vacia = () => schema.nodes.paragraph.create()
  const fila = schema.nodes.filaCentro.create({ ancho: Math.max(ANCHO_CENTRO_MIN, Math.min(ANCHO_CENTRO_MAX, ancho < 100 ? ancho : 50)) }, [
    schema.nodes.ladoTexto.create({ bloqueado: !!bloqueos.izq }, vacia()),
    schema.nodes.centroFila.create(null, bloque),
    schema.nodes.ladoTexto.create({ bloqueado: !!bloqueos.der }, vacia()),
  ])
  tr.replaceWith(pos, pos + n.nodeSize, fila)
  adaptarTablaDelCentro(view, tr, pos, pos + 1 + fila.child(0).nodeSize + 1, fila.attrs.ancho)
  // una línea después de la fila, para seguir escribiendo debajo
  const fin = pos + fila.nodeSize
  const sig = tr.doc.resolve(fin).nodeAfter
  if (!sig || !sig.isTextblock || sig.type.name === 'codeBlock') tr.insert(fin, schema.nodes.paragraph.create())
  // el cursor, en el lado izquierdo; si ese tiene candado, en el derecho
  const enDerecho = bloqueos.izq && !bloqueos.der
  tr.setSelection(TextSelection.create(tr.doc, enDerecho ? pos + fila.nodeSize - 3 : pos + 3))
  view.dispatch(tr.scrollIntoView())
  view.focus()
  return true
}

/**
 * Deshace la fila: el texto del lado izquierdo, el bloque (al centro, sin texto al lado) y el texto del
 * lado derecho quedan uno debajo del otro. Con `sinBloque`, el bloque se borra y queda solo el texto.
 */
export function quitarFilaCentro(view: EditorView, pos: number, sinBloque = false): boolean {
  const { state } = view
  const f = filaDe(state.doc, pos)
  if (!f || !view.editable) return false
  const { fila, nodo } = f
  const izq = nodo.child(0)
  const bloque = nodo.child(1).firstChild
  const der = nodo.child(2)
  const util = (l: PMNode) => {
    const out: PMNode[] = []
    l.forEach((h) => {
      if (!(h.type.name === 'paragraph' && !h.content.size)) out.push(h)
    })
    return out
  }
  const nodos: PMNode[] = [...util(izq)]
  const iBloque = nodos.length
  if (bloque && !sinBloque) nodos.push(bloque.type.create({ ...bloque.attrs, caja: { ancho: nodo.attrs.ancho, lugar: 'centro', costado: false } }, bloque.content, bloque.marks))
  nodos.push(...util(der))
  if (!nodos.length) nodos.push(state.schema.nodes.paragraph.create())
  const tr = state.tr.replaceWith(fila, fila + nodo.nodeSize, nodos)
  let p = fila
  for (let k = 0; k < iBloque; k++) p += nodos[k].nodeSize
  try {
    if (bloque && !sinBloque) tr.setSelection(NodeSelection.create(tr.doc, p))
    else tr.setSelection(TextSelection.near(tr.doc.resolve(fila)))
  } catch {
    /* queda donde la deje ProseMirror */
  }
  view.dispatch(tr.scrollIntoView())
  view.focus()
  return true
}

/** Cambia el ancho del bloque del centro (los lados se reparten el resto). */
export function anchoFila(view: EditorView, pos: number, ancho: number): boolean {
  const f = filaDe(view.state.doc, pos)
  if (!f) return false
  const nuevo = Math.max(ANCHO_CENTRO_MIN, Math.min(ANCHO_CENTRO_MAX, Math.round(ancho)))
  const tr = ponerAtributos(view.state.tr, f.fila, { ancho: nuevo })
  if (!tr.docChanged) return false
  adaptarTablaDelCentro(view, tr, f.bloque, f.bloque, nuevo)
  view.dispatch(tr)
  return true
}

/** Lo que tiene un lado, sin las líneas vacías del principio y del final. */
function contenidoDe(lado: PMNode): PMNode[] {
  const hijos: PMNode[] = []
  lado.forEach((h) => hijos.push(h))
  const vacia = (h: PMNode) => h.type.name === 'paragraph' && !h.content.size && !h.attrs.nota
  while (hijos.length && vacia(hijos[0])) hijos.shift()
  while (hijos.length && vacia(hijos[hijos.length - 1])) hijos.pop()
  return hijos
}

/**
 * Candado de un lado del bloque al centro (José, 13 dic 2026). Al bloquear, el texto de ese lado pasa
 * debajo de la fila (no se borra) y en ese lado ya no se escribe. Si quedan bloqueados los dos lados, el
 * bloque queda al centro sin texto al lado (sin fila) y el texto de los lados, debajo. Al desbloquear, el
 * cursor queda en ese lado, listo para escribir.
 */
export function bloquearLado(view: EditorView, pos: number, lado: 'izq' | 'der', bloquear: boolean): boolean {
  const { state } = view
  const f = filaDe(state.doc, pos)
  if (!f || !view.editable) return false
  const { fila, nodo } = f
  if (nodo.childCount !== 3) return false
  const i = lado === 'izq' ? 0 : 2
  const este = nodo.child(i)
  const otro = nodo.child(2 - i)
  const posIzq = fila + 1
  const posDer = fila + 1 + nodo.child(0).nodeSize + nodo.child(1).nodeSize
  const posEste = lado === 'izq' ? posIzq : posDer
  const tr = state.tr
  if (!bloquear) {
    if (!este.attrs.bloqueado) return false
    tr.setNodeMarkup(posEste, undefined, { ...este.attrs, bloqueado: false })
    tr.setSelection(TextSelection.create(tr.doc, posEste + 2))
    view.dispatch(tr.scrollIntoView())
    view.focus()
    return true
  }
  if (este.attrs.bloqueado) return false
  const fin = fila + nodo.nodeSize
  if (otro.attrs.bloqueado) {
    // los dos con candado: el bloque al centro, sin fila, y debajo el texto de los dos lados
    const bloque = nodo.child(1).firstChild
    const nodos: PMNode[] = []
    if (bloque) nodos.push(bloque.type.create({ ...bloque.attrs, caja: { ancho: nodo.attrs.ancho, lugar: 'centro', costado: false } }, bloque.content, bloque.marks))
    nodos.push(...contenidoDe(nodo.child(0)), ...contenidoDe(nodo.child(2)))
    if (!nodos.length) nodos.push(state.schema.nodes.paragraph.create())
    tr.replaceWith(fila, fin, nodos)
    try {
      tr.setSelection(bloque ? NodeSelection.create(tr.doc, fila) : TextSelection.near(tr.doc.resolve(fila)))
    } catch {
      /* queda donde la deje ProseMirror */
    }
    view.dispatch(tr.scrollIntoView())
    view.focus()
    return true
  }
  // el texto de este lado pasa debajo de la fila; el lado queda con una línea vacía y el candado
  const texto = contenidoDe(este)
  if (texto.length) tr.insert(fin, texto)
  tr.replaceWith(posEste + 1, posEste + este.nodeSize - 1, state.schema.nodes.paragraph.create())
  tr.setNodeMarkup(posEste, undefined, { ...este.attrs, bloqueado: true })
  // el cursor, al final del otro lado (así la barra del bloque sigue a la vista)
  const g = filaDe(tr.doc, fila)
  if (g) {
    const posOtro = lado === 'izq' ? fila + 1 + g.nodo.child(0).nodeSize + g.nodo.child(1).nodeSize : fila + 1
    const finOtro = posOtro + g.nodo.child(2 - i).nodeSize - 1
    tr.setSelection(Selection.near(tr.doc.resolve(finOtro), -1))
  }
  view.dispatch(tr.scrollIntoView())
  view.focus()
  return true
}

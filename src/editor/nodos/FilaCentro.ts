import { Node, mergeAttributes } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { ponerAtributos } from '../atributosNodo'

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
 * queda en el lado izquierdo (se puede escribir o pegar en cada uno).
 */
export function ponerFilaCentro(view: EditorView, pos: number, anchoPedido?: number): boolean {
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
    schema.nodes.ladoTexto.create(null, vacia()),
    schema.nodes.centroFila.create(null, bloque),
    schema.nodes.ladoTexto.create(null, vacia()),
  ])
  tr.replaceWith(pos, pos + n.nodeSize, fila)
  // una línea después de la fila, para seguir escribiendo debajo
  const fin = pos + fila.nodeSize
  const sig = tr.doc.resolve(fin).nodeAfter
  if (!sig || !sig.isTextblock || sig.type.name === 'codeBlock') tr.insert(fin, schema.nodes.paragraph.create())
  tr.setSelection(TextSelection.create(tr.doc, pos + 3))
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
  const tr = ponerAtributos(view.state.tr, f.fila, { ancho: Math.max(ANCHO_CENTRO_MIN, Math.min(ANCHO_CENTRO_MAX, Math.round(ancho))) })
  if (!tr.docChanged) return false
  view.dispatch(tr)
  return true
}

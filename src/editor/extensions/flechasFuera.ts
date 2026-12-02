import { Extension, type Editor } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { TIPOS_BLOQUE, claveBorde } from './bordesBloque'
import { pasarACara } from './entreCaras'

/**
 * Las flechas nunca entran a un bloque desde afuera (José, 2 dic 2026).
 *
 * Con el cursor en el texto (fuera de calculadoras, tablas, protocolos, bloques de código, esquemas…):
 *  - Arriba y abajo van de línea en línea por el texto, también por las líneas que están al costado de un
 *    bloque, sin meterse en él ni saltarse líneas. El cursor intenta quedarse en la misma columna.
 *  - Izquierda y derecha, al llegar al final (o al inicio) de una línea, pasan a la línea de texto que
 *    sigue, saltando el bloque.
 *  - Con Mayús hacen lo mismo, pero seleccionando (la selección puede abarcar el bloque entero).
 * A un bloque se entra con un clic; desde adentro, las flechas sí salen.
 */

interface Linea {
  top: number
  bottom: number
  left: number
  right: number
}

interface Bloque {
  /** posición del párrafo (antes de abrirlo) */
  pos: number
  node: PMNode
}

/** Párrafos y títulos que no están dentro de un bloque, en el orden del documento. */
function textoFuera(doc: PMNode): Bloque[] {
  const out: Bloque[] = []
  doc.descendants((node, pos) => {
    if (TIPOS_BLOQUE.has(node.type.name)) return false
    if (node.isTextblock) {
      out.push({ pos, node })
      return false
    }
    return true
  })
  return out
}

const dentroDeBloque = (state: EditorState, pos: number) => {
  const $p = state.doc.resolve(pos)
  for (let d = $p.depth; d > 0; d--) if (TIPOS_BLOQUE.has($p.node(d).type.name)) return true
  return false
}

/** Las líneas de un párrafo en pantalla (las de al lado de un bloque son más cortas). */
function lineasDe(view: EditorView, b: Bloque): Linea[] {
  const dom = view.nodeDOM(b.pos)
  if (!(dom instanceof HTMLElement)) return []
  const r = document.createRange()
  r.selectNodeContents(dom)
  const rects = [...r.getClientRects()].filter((x) => x.height > 0)
  if (!rects.length) {
    // párrafo vacío: su única línea es donde queda el cursor
    try {
      const c = view.coordsAtPos(b.pos + 1)
      return [{ top: c.top, bottom: c.bottom, left: c.left, right: c.left + 1 }]
    } catch {
      return []
    }
  }
  const lineas: Linea[] = []
  for (const x of [...rects].sort((a, z) => a.top - z.top || a.left - z.left)) {
    const centro = (x.top + x.bottom) / 2
    const l = lineas.find((y) => centro > y.top && centro < y.bottom)
    if (l) {
      l.left = Math.min(l.left, x.left)
      l.right = Math.max(l.right, x.right)
      l.top = Math.min(l.top, x.top)
      l.bottom = Math.max(l.bottom, x.bottom)
    } else lineas.push({ top: x.top, bottom: x.bottom, left: x.left, right: x.right })
  }
  return lineas
}

/** Posición dentro del párrafo, en esa línea, lo más cerca posible de la columna x. */
function posEnLinea(view: EditorView, b: Bloque, l: Linea, x: number): number {
  const ini = b.pos + 1
  const fin = b.pos + b.node.nodeSize - 1
  const cx = Math.max(l.left + 1, Math.min(x, l.right - 1))
  const r = view.posAtCoords({ left: cx, top: (l.top + l.bottom) / 2 })
  if (r && r.pos >= ini && r.pos <= fin) return r.pos
  // si cae en otro lado (p. ej. justo en el borde del bloque), el extremo de la línea más cercano
  const a = view.posAtCoords({ left: l.left + 1, top: (l.top + l.bottom) / 2 })
  return a && a.pos >= ini && a.pos <= fin ? a.pos : ini
}

/** Columna que se recuerda mientras se sube o baja (como en cualquier editor de texto). */
const claveColumna = new PluginKey<{ pos: number; x: number } | null>('flechasFueraColumna')

/** Adónde va el cursor al subir o bajar una línea sin entrar a bloques. null = no hay más texto en la cara. */
export function destinoVertical(view: EditorView, abajo: boolean): { pos: number; x: number } | null {
  const { state } = view
  const head = state.selection.head
  const lista = textoFuera(state.doc)
  const i = lista.findIndex((b) => head > b.pos && head < b.pos + b.node.nodeSize)
  if (i < 0) return null
  const col = claveColumna.getState(state)
  let cur: DOMRect | { top: number; bottom: number; left: number }
  try {
    cur = view.coordsAtPos(head)
  } catch {
    return null
  }
  const x = col && col.pos === head ? col.x : cur.left
  const medio = (cur.top + cur.bottom) / 2
  // primero, las demás líneas del mismo párrafo
  const propias = lineasDe(view, lista[i])
  const enEste = abajo ? propias.filter((l) => l.top >= medio) : propias.filter((l) => l.bottom <= medio).reverse()
  if (enEste.length) return { pos: posEnLinea(view, lista[i], enEste[0], x), x }
  // luego, el párrafo siguiente (o el anterior) que no esté dentro de un bloque
  for (let k = abajo ? i + 1 : i - 1; k >= 0 && k < lista.length; k += abajo ? 1 : -1) {
    const ls = lineasDe(view, lista[k])
    if (!ls.length) continue
    const l = abajo ? ls[0] : ls[ls.length - 1]
    return { pos: posEnLinea(view, lista[k], l, x), x }
  }
  return null
}

/** El párrafo siguiente (o el anterior) fuera de bloques, si entre medio hay un bloque. */
function destinoHorizontal(state: EditorState, derecha: boolean): number | null {
  const $h = state.selection.$head
  if (!$h.parent.isTextblock) return null
  const alBorde = derecha ? $h.parentOffset === $h.parent.content.size : $h.parentOffset === 0
  if (!alBorde) return null
  const lista = textoFuera(state.doc)
  const i = lista.findIndex((b) => $h.pos > b.pos && $h.pos < b.pos + b.node.nodeSize)
  if (i < 0) return null
  const j = derecha ? i + 1 : i - 1
  const vecino = lista[j]
  // ¿hay un bloque entre este párrafo y el vecino (o después de este, si no hay vecino)?
  const desde = derecha ? lista[i].pos + lista[i].node.nodeSize : vecino ? vecino.pos + vecino.node.nodeSize : 0
  const hasta = derecha ? (vecino ? vecino.pos : state.doc.content.size) : lista[i].pos
  let hayBloque = false
  state.doc.nodesBetween(desde, hasta, (n) => {
    if (TIPOS_BLOQUE.has(n.type.name)) hayBloque = true
    return !hayBloque
  })
  if (!hayBloque) return null
  if (!vecino) return -1
  return derecha ? vecino.pos + 1 : vecino.pos + vecino.node.nodeSize - 1
}

export const FlechasFuera = Extension.create({
  name: 'flechasFuera',
  // antes que las flechas de los bordes, de las tablas y del paso entre caras
  priority: 1100,

  addProseMirrorPlugins() {
    const editor: Editor = this.editor
    return [
      new Plugin<{ pos: number; x: number } | null>({
        key: claveColumna,
        state: {
          init: () => null,
          apply: (tr, v) => {
            const m = tr.getMeta(claveColumna) as { pos: number; x: number } | null | undefined
            if (m !== undefined) return m
            return tr.selectionSet || tr.docChanged ? null : v
          },
        },
        props: {
          handleKeyDown(view, e) {
            const k = e.key
            if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) return false
            if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return false
            const { state } = view
            const sel = state.selection
            if (!(sel instanceof TextSelection) || claveBorde.getState(state)) return false
            // dentro de un bloque, las flechas son las suyas (y desde adentro sí se sale)
            if (dentroDeBloque(state, sel.head)) return false
            const extender = e.shiftKey
            if (!extender && !sel.empty) return false
            const fijar = (pos: number, col: { pos: number; x: number } | null) => {
              const s = extender ? TextSelection.create(state.doc, sel.anchor, pos) : TextSelection.create(state.doc, pos)
              view.dispatch(state.tr.setSelection(s).setMeta(claveColumna, col).scrollIntoView())
              return true
            }
            if (k === 'ArrowLeft' || k === 'ArrowRight') {
              const d = destinoHorizontal(state, k === 'ArrowRight')
              if (d === null) return false
              // después del bloque no hay más texto en esta cara: se queda (o pasa a la vecina)
              if (d < 0) return extender ? true : pasarACara(editor, 1) || true
              return fijar(d, null)
            }
            const abajo = k === 'ArrowDown'
            const d = destinoVertical(view, abajo)
            if (!d) {
              if (extender) return false
              // no queda texto en esta dirección: si en medio hay un bloque, no se entra; se pasa de cara
              const lista = textoFuera(state.doc)
              const b = lista.find((x) => sel.head > x.pos && sel.head < x.pos + x.node.nodeSize)
              if (!b) return false
              let hayBloque = false
              state.doc.nodesBetween(abajo ? b.pos + b.node.nodeSize : 0, abajo ? state.doc.content.size : b.pos, (n) => {
                if (TIPOS_BLOQUE.has(n.type.name)) hayBloque = true
                return !hayBloque
              })
              if (!hayBloque) return false
              return pasarACara(editor, abajo ? 1 : -1) || true
            }
            return fijar(d.pos, { pos: d.pos, x: d.x })
          },
        },
      }),
    ]
  },
})

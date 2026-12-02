import type { Editor } from '@tiptap/core'
import { ponerAtributos } from './atributosNodo'

/**
 * Acomoda los bloques grandes a un ancho nuevo (José, 2 dic 2026: «al pasar a vertical, que los bloques
 * grandes se acomoden lo mejor posible»). Las imágenes más anchas que la cara se achican (con su alto,
 * si no guardan proporción) y las tablas cuyas columnas suman más que la cara se reparten a escala.
 * Lo que ya cabe no se toca. Es un solo paso: Ctrl+Z lo deshace. Devuelve cuántos bloques cambió.
 */
export function acomodarAncho(ed: Editor, anchoPx: number): number {
  if (ed.isDestroyed || !ed.isEditable || !(anchoPx > 60)) return 0
  const { state } = ed.view
  const tr = state.tr
  let n = 0
  state.doc.descendants((nodo, pos) => {
    if (nodo.type.name === 'figura') {
      const ancho = Number(nodo.attrs.ancho)
      if (ancho > anchoPx) {
        const alto = Number(nodo.attrs.alto)
        ponerAtributos(tr, pos, { ancho: Math.floor(anchoPx), ...(alto && !nodo.attrs.proporcion ? { alto: Math.round((alto * anchoPx) / ancho) } : {}) })
        n++
      }
      return false
    }
    if (nodo.type.name === 'table') {
      // ancho de la tabla = suma de la primera fila (cada celda dice el ancho de sus columnas)
      const fila = nodo.firstChild
      let suma = 0
      fila?.forEach((c) => {
        const cw = c.attrs.colwidth as number[] | null
        suma += cw ? cw.reduce((s, x) => s + (x || 0), 0) : 0
      })
      if (suma > anchoPx) {
        const k = anchoPx / suma
        nodo.descendants((celda, p) => {
          const cw = celda.attrs.colwidth as number[] | null
          if (cw) ponerAtributos(tr, pos + 1 + p, { colwidth: cw.map((x) => Math.max(30, Math.floor((x || 0) * k))) })
          return celda.type.name !== 'tableCell' && celda.type.name !== 'tableHeader'
        })
        n++
      }
      return false
    }
    return true
  })
  if (tr.docChanged) ed.view.dispatch(tr)
  return n
}

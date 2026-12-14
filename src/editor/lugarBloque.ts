import type { Node as PMNode } from '@tiptap/pm/model'
import type { EditorState } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { cajaDe, ponerCaja, tieneCaja, type Lugar } from './extensions/disposicion'
import { bloquearLado, filaDe, ponerFilaCentro, quitarFilaCentro, TIPOS_CENTRO } from './nodos/FilaCentro'

/**
 * Lugar del bloque y candado por lado (José, 13 dic 2026): a la izquierda, al centro o a la derecha, el
 * espacio de al lado se puede usar por defecto (texto, otro bloque, una calculadora…). Ya no hay botones
 * aparte para «escribir al costado» ni para «centro con texto a los lados»: lo hacen los botones de lugar.
 * Cada lado libre tiene su candado: bloqueado, ahí no se escribe y su texto pasa a la línea de abajo.
 */

export type Lado = 'izq' | 'der'
/** Estado del candado de un lado: null si ese lado no tiene espacio (bloque a todo el ancho o pegado al borde). */
export type Candado = { bloqueado: boolean } | null

/** Bloque (o fila) en esa posición: dónde está y si es la fila con texto a los dos lados. */
function datos(doc: PMNode, pos: number) {
  const f = filaDe(doc, pos)
  if (f && f.nodo.childCount === 3) return { fila: f, n: doc.nodeAt(f.bloque) }
  return { fila: null, n: doc.nodeAt(pos) }
}

/** Los dos candados del bloque, según dónde está. */
export function candadosDe(state: EditorState, pos: number): { izq: Candado; der: Candado } {
  const { fila, n } = datos(state.doc, pos)
  if (fila) return { izq: { bloqueado: !!fila.nodo.child(0).attrs.bloqueado }, der: { bloqueado: !!fila.nodo.child(2).attrs.bloqueado } }
  if (!tieneCaja(n)) return { izq: null, der: null }
  const c = cajaDe(n)
  if (c.ancho >= 100) return { izq: null, der: null }
  if (c.lugar === 'izquierda') return { izq: null, der: { bloqueado: !c.costado } }
  if (c.lugar === 'derecha') return { izq: { bloqueado: !c.costado }, der: null }
  // al centro sin fila: los dos lados con candado (si el bloque puede tener texto a los dos lados)
  const puede = TIPOS_CENTRO.includes(n.type.name) && !n.attrs.splitId && state.doc.resolve(pos).depth === 0
  return puede ? { izq: { bloqueado: true }, der: { bloqueado: true } } : { izq: null, der: null }
}

/**
 * Pone el bloque a la izquierda, al centro o a la derecha, con el espacio de al lado libre para escribir.
 * Si ya estaba ahí, no cambia nada (los candados se quedan como estaban).
 */
export function ponerLugar(view: EditorView, pos: number, l: Lugar): boolean {
  if (!view.editable) return false
  const { fila, n } = datos(view.state.doc, pos)
  if (fila) {
    if (l === 'centro') return false
    // sale de la fila y queda a ese lado, con el texto al costado
    quitarFilaCentro(view, fila.bloque)
    // queda seleccionado el bloque (una tabla pasa a tener sus celdas seleccionadas): su posición en la cara
    const $s = view.state.selection.$from
    const q = $s.depth >= 1 ? $s.before(1) : view.state.selection.from
    return ponerCaja(view, q, { lugar: l, costado: true }) != null
  }
  if (!tieneCaja(n)) return false
  const c = cajaDe(n)
  if (c.ancho < 100 && c.lugar === l) return false
  if (l === 'centro') {
    // al centro, con texto a los dos lados; si el bloque no puede (listas, calculadora, bloque partido
    // entre caras), solo al centro
    if (TIPOS_CENTRO.includes(n.type.name) && ponerFilaCentro(view, pos, c.ancho)) return true
    return ponerCaja(view, pos, c.ancho >= 100 ? { ancho: 50, lugar: 'centro', costado: false } : { lugar: 'centro', costado: false }) != null
  }
  return ponerCaja(view, pos, c.ancho >= 100 ? { ancho: 50, lugar: l, costado: true } : { lugar: l, costado: true }) != null
}

/** Pone o quita el candado de un lado del bloque. */
export function alternarCandado(view: EditorView, pos: number, lado: Lado): boolean {
  if (!view.editable) return false
  const actual = candadosDe(view.state, pos)[lado]
  if (!actual) return false
  const { fila, n } = datos(view.state.doc, pos)
  if (fila) return bloquearLado(view, fila.bloque, lado, !actual.bloqueado)
  if (!tieneCaja(n)) return false
  const c = cajaDe(n)
  if (c.lugar === 'centro') {
    // al centro sin fila (los dos con candado): se abre ese lado y el otro sigue con candado
    return ponerFilaCentro(view, pos, c.ancho, lado === 'izq' ? { der: true } : { izq: true })
  }
  // a un lado: el candado es dejar o no que el texto siga al costado (bloqueado, pasa a la línea de abajo)
  return ponerCaja(view, pos, { costado: actual.bloqueado }) != null
}

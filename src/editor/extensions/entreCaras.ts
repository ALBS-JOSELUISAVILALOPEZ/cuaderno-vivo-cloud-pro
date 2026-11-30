import { Extension, type Editor } from '@tiptap/core'
import { Selection } from '@tiptap/pm/state'
import { caraDeEditor, editorDe, pedirFoco } from '../registro'
import { carasDeCuaderno, getStore } from '../../store/useStore'

/** Cara anterior o siguiente del mismo cuaderno (Cara B → Cara A de la hoja siguiente). */
export function caraVecina(caraId: string, delta: 1 | -1): string | null {
  const b = getStore().biblioteca
  const cara = b.caras[caraId]
  const hoja = cara && b.hojas[cara.hojaId]
  if (!hoja) return null
  const caras = carasDeCuaderno(b, hoja.cuadernoId)
  const i = caras.findIndex((c) => c.id === caraId)
  return i < 0 ? null : (caras[i + delta]?.id ?? null)
}

/**
 * Lleva el cursor al final de la cara anterior (delta -1) o al inicio de la siguiente (delta 1).
 * Cada cara tiene su propio editor, así que el paso de una a otra se hace a mano.
 */
export function pasarACara(desde: Editor, delta: 1 | -1): boolean {
  const id = caraDeEditor(desde)
  const dest = id ? caraVecina(id, delta) : null
  if (!dest) return false
  const ed = editorDe(dest)
  if (!ed || ed.isDestroyed) {
    pedirFoco(dest, delta < 0 ? Number.MAX_SAFE_INTEGER : 0)
    document.getElementById(`cara-${dest}`)?.scrollIntoView({ block: 'nearest' })
    return true
  }
  const sel = delta < 0 ? Selection.atEnd(ed.state.doc) : Selection.atStart(ed.state.doc)
  ed.view.dispatch(ed.state.tr.setSelection(sel).scrollIntoView())
  ed.view.focus()
  return true
}

/**
 * Teclas que cruzan de una cara a otra, como en Word:
 * - Retroceso al inicio de la cara (cuando ya no queda nada que borrar ahí) pasa al final de la
 *   cara anterior; si sigues pulsando, sigue borrando allí.
 * - Flecha arriba en la primera línea o flecha izquierda al inicio: final de la cara anterior.
 * - Flecha abajo en la última línea o flecha derecha al final: inicio de la cara siguiente.
 * Prioridad baja: antes actúan las listas, tablas, protocolos, márgenes y el bloque de código.
 */
export const EntreCaras = Extension.create({
  name: 'entreCaras',
  priority: 50,
  addKeyboardShortcuts() {
    const alInicio = () => {
      const { selection, doc } = this.editor.state
      return selection.empty && selection.from <= Selection.atStart(doc).from
    }
    const alFinal = () => {
      const { selection, doc } = this.editor.state
      return selection.empty && selection.to >= Selection.atEnd(doc).to
    }
    /** true si en la dirección dada no queda ninguna línea ni bloque antes de salir de la cara. */
    const bordeVertical = (dir: 'up' | 'down') => {
      const { state, view } = this.editor
      const sel = state.selection
      if (!sel.empty) return false
      const $p = sel.$from
      if ($p.depth === 0) return dir === 'up' ? alInicio() : alFinal()
      if (!view.endOfTextblock(dir)) return false
      const borde = dir === 'up' ? $p.before() : $p.after()
      return Selection.findFrom(state.doc.resolve(borde), dir === 'up' ? -1 : 1) === null
    }
    return {
      Backspace: () => alInicio() && pasarACara(this.editor, -1),
      ArrowLeft: () => alInicio() && pasarACara(this.editor, -1),
      ArrowUp: () => bordeVertical('up') && pasarACara(this.editor, -1),
      ArrowRight: () => alFinal() && pasarACara(this.editor, 1),
      ArrowDown: () => bordeVertical('down') && pasarACara(this.editor, 1),
    }
  },
})

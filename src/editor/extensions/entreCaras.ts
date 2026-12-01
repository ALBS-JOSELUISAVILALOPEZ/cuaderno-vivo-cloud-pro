import { Extension, type Editor } from '@tiptap/core'
import { joinForward } from '@tiptap/pm/commands'
import { Selection } from '@tiptap/pm/state'
import { caraDeEditor, editorDe, pedirFoco } from '../registro'
import { carasDeCuaderno, getStore } from '../../store/useStore'
import { extenderAOtraCara } from '../seleccionCaras'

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
 * Retroceso al inicio de una cara cuya cara anterior termina en un salto de cara: quita el salto
 * (como en Word) y el texto vuelve a subir. El cursor se queda en el mismo texto.
 */
export function quitarSaltoAnterior(desde: Editor): boolean {
  const id = caraDeEditor(desde)
  const ant = id ? caraVecina(id, -1) : null
  const ed = ant ? editorDe(ant) : null
  if (!ed || ed.isDestroyed || !ed.isEditable) return false
  const doc = ed.state.doc
  const ultimo = doc.lastChild
  if (ultimo?.type.name !== 'saltoCara') return false
  const pos = doc.content.size - ultimo.nodeSize
  const tr = ed.state.tr.delete(pos, doc.content.size)
  if (!tr.doc.childCount) tr.insert(0, ed.schema.nodes.paragraph.create())
  ed.view.dispatch(tr)
  return true
}

/**
 * Supr al final de una cara: borra lo que sigue, aunque esté en la cara siguiente (como en Word).
 * El primer bloque de la cara siguiente sube a esta (igual que el paginado, fuera del deshacer)
 * y luego se une con la línea del cursor con un paso normal, que Ctrl+Z sí deshace: así nunca se
 * pierde texto al deshacer.
 */
export function suprimirEntreCaras(desde: Editor): boolean {
  const id = caraDeEditor(desde)
  const dest = id ? caraVecina(id, 1) : null
  const sig = dest ? editorDe(dest) : null
  if (!sig || sig.isDestroyed || !sig.isEditable) return false
  const docS = sig.state.doc
  const primero = docS.firstChild
  if (!primero) return false
  const soloVacio = docS.childCount === 1 && primero.isTextblock && primero.content.size === 0
  if (soloVacio) return true // la cara siguiente está vacía: no hay nada que borrar
  const { state, view } = desde
  // 1) sube el primer bloque (sin entrar al deshacer, como el paginado)
  const nodo = primero.type.schema === state.schema ? primero : state.schema.nodeFromJSON(primero.toJSON())
  const fin = state.doc.content.size
  const sel = state.selection
  const tr = state.tr.insert(fin, nodo)
  tr.setSelection(sel.map(tr.doc, tr.mapping))
  tr.setMeta('addToHistory', false).setMeta('paginacion', true)
  view.dispatch(tr)
  const trS = sig.state.tr
  if (docS.childCount === 1) trS.replaceWith(0, docS.content.size, sig.schema.nodes.paragraph.create())
  else trS.delete(0, primero.nodeSize)
  trS.setMeta('addToHistory', false).setMeta('paginacion', true)
  sig.view.dispatch(trS)
  // 2) Supr normal: junta las dos líneas, borra la línea vacía o marca el bloque (tabla, calculadora…)
  if (nodo.type.name === 'saltoCara') {
    const p = desde.state.doc.content.size - nodo.nodeSize
    desde.view.dispatch(desde.state.tr.delete(p, desde.state.doc.content.size))
    return true
  }
  joinForward(desde.state, desde.view.dispatch, desde.view)
  return true
}

/**
 * Teclas que cruzan de una cara a otra, como en Word:
 * - Retroceso al inicio de la cara (cuando ya no queda nada que borrar ahí) pasa al final de la
 *   cara anterior; si sigues pulsando, sigue borrando allí. Si la cara anterior termina en un salto
 *   de cara, lo quita.
 * - Supr al final de la cara borra lo que sigue en la cara siguiente (une las líneas).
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
    const alFinalHead = () => {
      const { selection, doc } = this.editor.state
      return selection.head >= Selection.atEnd(doc).to
    }
    const alInicioHead = () => {
      const { selection, doc } = this.editor.state
      return selection.head <= Selection.atStart(doc).from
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
      Backspace: () => alInicio() && (quitarSaltoAnterior(this.editor) || pasarACara(this.editor, -1)),
      Delete: () => alFinal() && suprimirEntreCaras(this.editor),
      ArrowLeft: () => alInicio() && pasarACara(this.editor, -1),
      ArrowUp: () => bordeVertical('up') && pasarACara(this.editor, -1),
      ArrowRight: () => alFinal() && pasarACara(this.editor, 1),
      ArrowDown: () => bordeVertical('down') && pasarACara(this.editor, 1),
      // Shift+flechas en el borde de la cara: la selección sigue en la cara vecina
      'Shift-ArrowDown': () => alFinalHead() && extenderAOtraCara(this.editor, 1),
      'Shift-ArrowRight': () => alFinalHead() && extenderAOtraCara(this.editor, 1),
      'Shift-ArrowUp': () => alInicioHead() && extenderAOtraCara(this.editor, -1),
      'Shift-ArrowLeft': () => alInicioHead() && extenderAOtraCara(this.editor, -1),
    }
  },
})

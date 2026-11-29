import type { Editor } from '@tiptap/core'
import { editorActivo, editorDe } from '../../editor/registro'
import { getStore } from '../../store/useStore'
import { dimensionesMm, MM } from '../../lib/paper'

/** Editor donde se inserta: el que tiene el foco o, si no, el de la cara activa. */
export function editorDestino(): Editor | null {
  const ed = editorActivo()
  if (ed && !ed.isDestroyed) return ed
  const id = getStore().ui.caraActivaId
  const e2 = id ? editorDe(id) : undefined
  return e2 && !e2.isDestroyed ? e2 : null
}

/** Id de la cara del editor destino. */
export function caraDestino(): string | null {
  return getStore().ui.caraActivaId
}

/** Ancho útil (px) de una cara: ancho de hoja menos márgenes. */
export function anchoUtilPx(caraId: string | null): number {
  const c = caraId ? getStore().biblioteca.caras[caraId] : undefined
  if (!c) return 600
  const d = dimensionesMm(c.props)
  return Math.max(160, Math.floor((d.w - c.props.margenes.left - c.props.margenes.right) * MM) - 2)
}

/** Texto seleccionado en el editor (vacío si no hay selección). */
export function textoSeleccionado(ed: Editor | null): string {
  if (!ed) return ''
  const { from, to } = ed.state.selection
  return from === to ? '' : ed.state.doc.textBetween(from, to, ' ', ' ')
}

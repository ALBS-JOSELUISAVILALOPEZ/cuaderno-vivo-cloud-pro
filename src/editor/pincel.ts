import type { Editor } from '@tiptap/core'
import { useSyncExternalStore } from 'react'
import { ATTRS_FORMATO_PARRAFO, type FormatoCopiado } from './extensions/atributos'
import { editorActivo } from './registro'

/**
 * Copiar formato (el pincel de Word, José 13 dic 2026): toma el formato de donde está el cursor (o del
 * inicio de lo seleccionado) y lo pone en lo próximo que se seleccione, en esta cara o en otra.
 *  - qué se copia: todo (letra y párrafo), solo la letra o solo el párrafo;
 *  - un clic: se usa una vez; doble clic: queda activo hasta Esc o hasta volver a tocar el pincel.
 */

export type QueCopiar = 'todo' | 'letra' | 'parrafo'
const MARCAS_NO_FORMATO = new Set(['link', 'comentario', 'notaMarginal', 'saltoCara'])

let estado: { formato: FormatoCopiado; fijo: boolean } | null = null
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

export const pincelActivo = () => estado
export function usePincel() {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f)
      return () => oyentes.delete(f)
    },
    () => estado,
  )
}

/** El formato del lugar del cursor (o del inicio de lo seleccionado). */
export function formatoDe(editor: Editor, que: QueCopiar): FormatoCopiado {
  const { state } = editor
  const sel = state.selection
  const $p = sel.$from
  const marcas = (sel.empty ? (state.storedMarks ?? $p.marks()) : (state.doc.resolve(Math.min(sel.from + 1, $p.end())).marks()))
    .filter((m) => !MARCAS_NO_FORMATO.has(m.type.name))
    .map((m) => ({ type: m.type.name, attrs: { ...m.attrs } }))
  const parrafo: Record<string, unknown> = {}
  for (const k of ATTRS_FORMATO_PARRAFO) if (k in $p.parent.attrs) parrafo[k] = $p.parent.attrs[k]
  return { marcas: que === 'parrafo' ? null : marcas, parrafo: que === 'letra' ? null : parrafo }
}

export function cancelarPincel() {
  if (!estado) return
  estado = null
  document.body.classList.remove('cv-pincel')
  document.removeEventListener('mouseup', alSoltar, true)
  document.removeEventListener('keydown', alTecla, true)
  avisar()
}

function alTecla(e: KeyboardEvent) {
  if (e.key === 'Escape') cancelarPincel()
}

function alSoltar(e: MouseEvent) {
  const t = e.target as Element | null
  // solo dentro de una cara (los botones de la barra no lo gastan)
  if (!t?.closest?.('.cv-pm')) return
  setTimeout(() => {
    const ed = editorActivo()
    const f = estado
    if (!ed || ed.isDestroyed || !f || !ed.isEditable) return
    ed.chain().ponerFormatoCopiado(f.formato).run()
    if (!f.fijo) cancelarPincel()
  }, 0)
}

/** Toma el formato y deja el pincel listo (con `fijo`, para varias veces). Si ya estaba activo, se apaga. */
export function tomarPincel(editor: Editor, que: QueCopiar, fijo: boolean) {
  if (estado && !fijo) {
    cancelarPincel()
    return
  }
  cancelarPincel()
  estado = { formato: formatoDe(editor, que), fijo }
  document.body.classList.add('cv-pincel')
  document.addEventListener('mouseup', alSoltar, true)
  document.addEventListener('keydown', alTecla, true)
  avisar()
}

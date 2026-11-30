import type { Editor } from '@tiptap/core'
import { useSyncExternalStore } from 'react'

/**
 * Registro de editores montados (uno por cara) y del editor activo.
 * La barra de herramientas trabaja siempre sobre el editor activo.
 */
const editores = new Map<string, Editor>()
const contenedores = new Map<string, HTMLElement>()
let activoId: string | null = null
const oyentes = new Set<() => void>()

function avisar() {
  oyentes.forEach((f) => f())
}

const caraPorEditor = new WeakMap<Editor, string>()
export const caraDeEditor = (ed: Editor) => caraPorEditor.get(ed)
export function asociarEditor(ed: Editor, caraId: string) {
  caraPorEditor.set(ed, caraId)
}

/** Avisos de "esta cara ya tiene editor": el paginado espera a la hoja nueva antes de mover el texto. */
const alMontar = new Map<string, Array<() => void>>()
export function cuandoSeMonte(caraId: string, fn: () => void) {
  const l = alMontar.get(caraId) ?? []
  l.push(fn)
  alMontar.set(caraId, l)
}

export function registrarEditor(caraId: string, ed: Editor, area: HTMLElement) {
  caraPorEditor.set(ed, caraId)
  editores.set(caraId, ed)
  contenedores.set(caraId, area)
  avisar()
  const fns = alMontar.get(caraId)
  if (fns) {
    alMontar.delete(caraId)
    fns.forEach((f) => f())
  }
}

export function quitarEditor(caraId: string, ed: Editor) {
  if (editores.get(caraId) === ed) {
    editores.delete(caraId)
    contenedores.delete(caraId)
    if (activoId === caraId) activoId = null
    avisar()
  }
}

export const editorDe = (caraId: string) => editores.get(caraId)
export const areaDe = (caraId: string) => contenedores.get(caraId)
export const todosLosEditores = () => editores

export function setEditorActivo(caraId: string | null) {
  if (activoId === caraId) return
  activoId = caraId
  avisar()
}

export const editorActivo = (): Editor | null => (activoId ? (editores.get(activoId) ?? null) : null)
export const idEditorActivo = () => activoId

function suscribir(f: () => void) {
  oyentes.add(f)
  return () => oyentes.delete(f)
}

/** Hook: devuelve el editor activo y se actualiza al cambiar de cara. */
export function useEditorActivo(): Editor | null {
  return useSyncExternalStore(suscribir, editorActivo, editorActivo)
}

/** Hora del último cambio de texto que entra al deshacer (para elegir entre deshacer texto o estructura). */
let ultimaEdicion = 0
export const marcarEdicionTexto = () => {
  ultimaEdicion = Date.now()
}
export const ultimaEdicionTexto = () => ultimaEdicion

/** Foco pendiente: cuando el paginado crea una cara nueva, el cursor la sigue al montarse. */
const focoPendiente = new Map<string, number>()
export const pedirFoco = (caraId: string, pos: number) => focoPendiente.set(caraId, pos)
export function tomarFoco(caraId: string): number | undefined {
  const p = focoPendiente.get(caraId)
  focoPendiente.delete(caraId)
  return p
}

/** Cambios del texto que aún esperan su pausa de escritura para pasar al almacén. */
const pendientes = new Map<string, () => void>()
export const marcarPendiente = (caraId: string, fn: () => void) => pendientes.set(caraId, fn)
export const limpiarPendiente = (caraId: string) => pendientes.delete(caraId)
export function volcarPendientes() {
  const fns = [...pendientes.values()]
  pendientes.clear()
  fns.forEach((f) => f())
}

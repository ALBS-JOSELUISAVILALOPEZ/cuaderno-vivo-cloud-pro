import { Suspense, useSyncExternalStore } from 'react'
import { abrirConversacion, cerrarConversacion, panelAbierto, suscribirConversacion, versionConversacion } from '../lib/conversacion'
import { cargaPerezosa } from './cargaPerezosa'
import { getStore } from '../store/useStore'
import { editorDestino, textoSeleccionado } from './dialogs/util'

// el panel se descarga solo la primera vez que lo abres (la página carga más rápido)
const Panel = cargaPerezosa(() => import('./PanelConversacion').then((m) => m.PanelConversacion), cerrarConversacion)

export function ConversacionPerezosa() {
  useSyncExternalStore(suscribirConversacion, versionConversacion, versionConversacion)
  if (!panelAbierto()) return null
  return (
    <Suspense fallback={null}>
      <Panel />
    </Suspense>
  )
}

/** Abre el panel citando lo que esté seleccionado en la hoja. */
export function abrirConversacionConSeleccion() {
  const ed = editorDestino()
  const t = textoSeleccionado(ed)
  const caraId = getStore().ui.caraActivaId
  abrirConversacion(t.trim() && caraId ? { texto: t, caraId } : null)
}

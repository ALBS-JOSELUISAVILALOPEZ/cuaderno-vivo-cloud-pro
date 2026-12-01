import { lazy, type ComponentType } from 'react'
import { RefreshCw } from 'lucide-react'
import { Modal } from './dialogs/Modal'
import { getStore } from '../store/useStore'
import { guardarAhora } from '../store/persistencia'

/**
 * Carga una ventana grande solo cuando se abre. Si la descarga falla (sin internet, o la app se
 * actualizó en Vercel mientras tenías la pestaña abierta), muestra un aviso con «Recargar» en vez de
 * romper la página. Tus datos no se tocan: se guarda lo pendiente antes de recargar.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function cargaPerezosa<P extends Record<string, any>>(cargar: () => Promise<ComponentType<P>>, alCerrar?: () => void) {
  return lazy(async () => {
    try {
      return { default: await cargar() }
    } catch (e) {
      console.warn('[Cuaderno Vivo] No se pudo descargar una parte de la app:', e)
      const Aviso = () => <AvisoDeCarga alCerrar={alCerrar} />
      return { default: Aviso as unknown as ComponentType<P> }
    }
  })
}

function AvisoDeCarga({ alCerrar }: { alCerrar?: () => void }) {
  const cerrar = () => {
    getStore().cerrarDialogo()
    alCerrar?.()
  }
  const recargar = async () => {
    await guardarAhora().catch(() => undefined)
    location.reload()
  }
  return (
    <Modal
      titulo="No se pudo abrir esta ventana"
      icono={<RefreshCw size={18} />}
      ancho={440}
      onCerrar={cerrar}
      pie={
        <>
          <button className="btn" onClick={cerrar}>
            Cerrar
          </button>
          <button className="btn primario" onClick={() => void recargar()}>
            Recargar la página
          </button>
        </>
      }
    >
      <p>No se pudo descargar esta parte de la app. Puede ser que no haya internet o que la app se haya actualizado mientras la tenías abierta.</p>
      <p className="cv-ayuda">Recargar no borra nada: lo que escribiste ya está guardado.</p>
    </Modal>
  )
}

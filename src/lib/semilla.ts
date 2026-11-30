import { getStore, useStore } from '../store/useStore'
import { PLANTILLA_BIBLIOTECA } from './plantillaBiblioteca'

/**
 * Estructura inicial (solo cuando el navegador no tiene ningún dato): los tomos de la plantilla,
 * con hojas vacías. No lleva contenido de estudio; la guía está en Ayuda › Guía rápida.
 */
export function sembrarBiblioteca() {
  const st = getStore()
  st.aplicarPlantilla(PLANTILLA_BIBLIOTECA)
  useStore.setState({ historial: [], rehacerPila: [] })
  const b = getStore().biblioteca
  const primero = b.tomos[b.tomoIds[0]]?.libroIds[0]
  const cuaderno = primero ? b.libros[primero]?.cuadernoIds[0] : undefined
  if (cuaderno) getStore().abrirCuaderno(cuaderno)
}

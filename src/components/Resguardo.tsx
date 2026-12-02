import { Component, type ReactNode } from 'react'
import { guardarAhora } from '../store/persistencia'

interface Props {
  /** app = toda la aplicación; cara = una sola página (el resto del cuaderno sigue funcionando). */
  tipo: 'app' | 'cara'
  children: ReactNode
}

/**
 * Si algo falla al dibujar, se muestra un aviso en ese lugar en vez de dejar la pantalla en blanco.
 * No toca los datos: lo escrito sigue guardado en el navegador (y en la nube si está conectada).
 */
export class Resguardo extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('[Cuaderno Vivo] Falló al dibujar:', error)
    // Lo pendiente se guarda ya, por si el usuario recarga.
    void guardarAhora().catch(() => undefined)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (this.props.tipo === 'cara')
      return (
        <div className="cv-resguardo-cara" role="alert">
          <strong>Esta cara no se pudo mostrar.</strong>
          <span>Su contenido no se borró. Prueba otra vez o recarga la página.</span>
          <button className="btn" onClick={() => this.setState({ error: null })}>
            Volver a intentar
          </button>
          <small>Detalle: {error.message}</small>
        </div>
      )
    return (
      <div className="cv-aviso-bloqueante" role="alert">
        <div>
          <h2>Algo falló al mostrar la app</h2>
          <p>Tus datos siguen guardados en este navegador (y en la nube si está conectada). Recarga la página para seguir.</p>
          <button className="btn primario" onClick={() => location.reload()}>
            Recargar
          </button>
          <p>
            <small>Detalle: {error.message}</small>
          </p>
        </div>
      </div>
    )
  }
}

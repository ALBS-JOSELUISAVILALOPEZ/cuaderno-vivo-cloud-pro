import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { getStore } from '../../store/useStore'

interface Props {
  titulo: string
  children: React.ReactNode
  pie?: React.ReactNode
  ancho?: number
  onCerrar?: () => void
  icono?: React.ReactNode
}

/** Ventana con ✕, Esc para cerrar y foco dentro. */
export function Modal({ titulo, children, pie, ancho = 520, onCerrar, icono }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const cerrar = onCerrar ?? (() => getStore().cerrarDialogo())
  // Esc usa siempre el «cerrar» más reciente (el de la primera vez podía tener datos viejos)
  const cerrarActual = useRef(cerrar)
  cerrarActual.current = cerrar
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    const primero = caja.current?.querySelector<HTMLElement>('input:not([type=hidden]), textarea, select, button.primario')
    setTimeout(() => primero?.focus(), 20)
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        cerrarActual.current()
      }
      if (e.key === 'Tab' && caja.current) {
        const f = Array.from(caja.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((el) => !el.hasAttribute('disabled'))
        if (!f.length) return
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault()
          f[f.length - 1].focus()
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault()
          f[0].focus()
        }
      }
    }
    window.addEventListener('keydown', tecla, true)
    return () => {
      window.removeEventListener('keydown', tecla, true)
      // El foco vuelve a donde estaba, pero después de que termine la tecla que cerró la ventana
      // (si no, el Enter de "Crear" activaba también el botón que la había abierto) y solo si
      // la acción no puso el foco en otro sitio (por ejemplo, en la hoja).
      setTimeout(() => {
        const a = document.activeElement
        if ((!a || a === document.body) && previo?.isConnected) previo.focus?.()
      }, 0)
    }
  }, [])
  return (
    <div className="cv-velo" onMouseDown={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="cv-modal" role="dialog" aria-modal="true" aria-labelledby="cv-modal-titulo" ref={caja} style={{ width: `min(${ancho}px, calc(100vw - 32px))` }}>
        <div className="cv-modal-cab">
          {icono}
          <h2 id="cv-modal-titulo">{titulo}</h2>
          <button className="btn-icono" onClick={cerrar} aria-label="Cerrar" title="Cerrar (Esc)">
            <X size={18} />
          </button>
        </div>
        <div className="cv-modal-cuerpo">{children}</div>
        {pie && <div className="cv-modal-pie">{pie}</div>}
      </div>
    </div>
  )
}

export function Campo({ etiqueta, children, ayuda, id }: { etiqueta: string; children: React.ReactNode; ayuda?: string; id?: string }) {
  return (
    <div className="cv-campo">
      <label htmlFor={id}>{etiqueta}</label>
      {children}
      {ayuda && <small className="ayuda">{ayuda}</small>}
    </div>
  )
}

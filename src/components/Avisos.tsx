import { useEffect, useState } from 'react'
import { CheckCircle2, Info, AlertTriangle, X, Pencil } from 'lucide-react'
import { useStore, getStore } from '../store/useStore'

/** Aviso breve abajo (se va solo). */
export function Toast() {
  const t = useStore((s) => s.ui.toast)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!t) return
    setVisible(true)
    const ms = t.tipo === 'error' ? Math.max(6000, Math.min(14000, t.texto.length * 80)) : Math.min(7000, 2600 + t.texto.length * 30)
    const h = setTimeout(() => setVisible(false), ms)
    return () => clearTimeout(h)
  }, [t])
  if (!t || !visible) return null
  return (
    <div className={`cv-toast ${t.tipo}`} role={t.tipo === 'error' ? 'alert' : 'status'} aria-live="polite">
      {t.tipo === 'ok' ? <CheckCircle2 size={16} /> : t.tipo === 'error' ? <AlertTriangle size={16} /> : <Info size={16} />}
      <span>{t.texto}</span>
      <button className="btn-icono" aria-label="Cerrar aviso" onClick={() => setVisible(false)}>
        <X size={14} />
      </button>
    </div>
  )
}

interface DatosNota {
  caraId: string
  id: string
  x: number
  y: number
}

/** Al pasar el ratón por un texto con nota al margen se muestra la nota. */
export function TooltipNota() {
  const [d, setD] = useState<DatosNota | null>(null)
  const nota = useStore((s) => (d ? s.biblioteca.caras[d.caraId]?.notas[d.id] : undefined))
  useEffect(() => {
    let salir: ReturnType<typeof setTimeout> | null = null
    const ver = (e: Event) => {
      const det = (e as CustomEvent<{ caraId: string; id: string; el: HTMLElement }>).detail
      if (!det?.id) return
      if (salir) clearTimeout(salir)
      const r = det.el.getBoundingClientRect()
      setD({ caraId: det.caraId, id: det.id, x: Math.min(window.innerWidth - 300, Math.max(8, r.left)), y: r.bottom + 6 })
      const fuera = () => {
        salir = setTimeout(() => setD(null), 350)
        det.el.removeEventListener('mouseleave', fuera)
      }
      det.el.addEventListener('mouseleave', fuera)
    }
    const mantener = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest?.('.cv-tooltip-nota') && salir) clearTimeout(salir)
    }
    window.addEventListener('cv-nota-hover', ver)
    document.addEventListener('mouseover', mantener)
    return () => {
      window.removeEventListener('cv-nota-hover', ver)
      document.removeEventListener('mouseover', mantener)
    }
  }, [])
  if (!d || !nota) return null
  return (
    <div className="cv-tooltip-nota" role="tooltip" style={{ left: d.x, top: Math.min(d.y, window.innerHeight - 140), borderColor: nota.color }} onMouseLeave={() => setD(null)}>
      <div className="cv-tooltip-cab" style={{ background: nota.color }}>
        Nota al margen
        <button className="btn-icono" aria-label="Editar nota" onClick={() => getStore().abrirDialogo('nota', { id: nota.id, caraId: d.caraId })}>
          <Pencil size={13} />
        </button>
      </div>
      <p>{nota.texto || <em>(sin texto)</em>}</p>
    </div>
  )
}

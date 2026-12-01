import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Panel que flota sobre la página. No ocupa sitio dentro de la hoja, así que no empuja el bloque a la
 * cara siguiente ni se corta en el borde de la cara. Se ubica debajo del ancla (o encima si abajo no
 * cabe; si el ancla es muy alta, a su costado), sigue al ancla al desplazarte y se puede arrastrar
 * desde su cabecera (los elementos con la clase cv-arrastre o la cabecera de los paneles de código).
 * Si lo arrastras, se queda donde lo dejes.
 *
 * Oculto (visible=false) sigue montado: lo que tenías a medio llenar no se pierde.
 */
export function Flotante({
  ancla,
  visible = true,
  ancho = 540,
  className = '',
  etiqueta,
  children,
}: {
  /** Elemento junto al que se abre (se pide en cada cálculo: puede cambiar). */
  ancla: () => HTMLElement | null
  visible?: boolean
  ancho?: number
  className?: string
  etiqueta?: string
  children: ReactNode
}) {
  const caja = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number; w: number } | null>(null)
  const movido = useRef<{ left: number; top: number } | null>(null)
  const anclaRef = useRef(ancla)
  anclaRef.current = ancla

  const ubicar = useCallback(() => {
    const c = caja.current
    const el = anclaRef.current()
    if (!c) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const w = Math.min(ancho, vw - 16)
    let nuevo: { left: number; top: number; maxH: number; w: number }
    if (movido.current) {
      const left = Math.max(8, Math.min(movido.current.left, vw - w - 8))
      const top = Math.max(8, Math.min(movido.current.top, vh - 80))
      nuevo = { left, top, maxH: Math.max(160, vh - top - 8), w }
    } else if (!el) {
      return
    } else {
      const r = el.getBoundingClientRect()
      const left = Math.max(8, Math.min(r.left, vw - w - 8))
      const natural = Math.min(c.scrollHeight || 320, vh * 0.8)
      const abajo = vh - r.bottom - 12
      const arriba = r.top - 12
      if (r.bottom < 0 || r.top > vh) {
        // el bloque salió de la pantalla: el panel se va con él
        nuevo = { left, top: r.bottom + 4, maxH: Math.round(vh * 0.6), w }
      } else if (abajo >= Math.min(natural, 300)) {
        nuevo = { left, top: r.bottom + 4, maxH: Math.max(160, abajo), w }
      } else if (arriba >= Math.min(natural, 300)) {
        const maxH = Math.max(160, arriba)
        nuevo = { left, top: Math.max(8, r.top - 4 - Math.min(natural, maxH)), maxH, w }
      } else {
        // ni arriba ni abajo hay sitio (el ancla es alta): a su costado, a la altura de lo visible
        const top = Math.max(8, Math.min(r.top, vh - Math.min(natural, vh - 16) - 8))
        const der = vw - r.right - 12
        const izq = r.left - 12
        const lado = der >= w ? r.right + 8 : izq >= w ? r.left - 8 - w : Math.max(8, Math.min(r.right - w, vw - w - 8))
        nuevo = { left: lado, top, maxH: Math.max(160, vh - top - 8), w }
      }
    }
    setPos((p) =>
      p && Math.abs(p.left - nuevo.left) < 0.5 && Math.abs(p.top - nuevo.top) < 0.5 && Math.abs(p.maxH - nuevo.maxH) < 0.5 && p.w === nuevo.w ? p : nuevo,
    )
  }, [ancho])

  useLayoutEffect(() => {
    if (!visible) return
    ubicar()
    let raf = 0
    const pedir = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0
          ubicar()
        })
    }
    window.addEventListener('scroll', pedir, true)
    window.addEventListener('resize', pedir)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(pedir) : null
    if (caja.current) ro?.observe(caja.current)
    const el = anclaRef.current()
    if (el) ro?.observe(el)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('scroll', pedir, true)
      window.removeEventListener('resize', pedir)
      ro?.disconnect()
    }
  }, [visible, ubicar])

  // arrastrar desde la cabecera
  useEffect(() => {
    const c = caja.current
    if (!c) return
    const abajo = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null
      if (e.button !== 0 || !t?.closest('.cv-arrastre, .cv-cod-panel-cab') || t.closest('button, input, select, textarea, a, label')) return
      const r = c.getBoundingClientRect()
      const dx = e.clientX - r.left
      const dy = e.clientY - r.top
      e.preventDefault()
      const mover = (ev: PointerEvent) => {
        movido.current = { left: ev.clientX - dx, top: ev.clientY - dy }
        ubicar()
      }
      const soltar = () => {
        window.removeEventListener('pointermove', mover)
        window.removeEventListener('pointerup', soltar)
      }
      window.addEventListener('pointermove', mover)
      window.addEventListener('pointerup', soltar)
    }
    c.addEventListener('pointerdown', abajo)
    return () => c.removeEventListener('pointerdown', abajo)
  }, [ubicar])

  return createPortal(
    <div
      ref={caja}
      className={`cv-flotante ${className}`}
      hidden={!visible}
      role="dialog"
      aria-label={etiqueta}
      // antes de ubicarse queda fuera de la pantalla (no invisible: así las casillas pueden tomar el foco)
      style={pos ? { left: pos.left, top: pos.top, maxHeight: pos.maxH, width: pos.w } : { left: -10000, top: 0, width: ancho }}
      // las teclas escritas en el panel no son para la hoja
      onKeyDown={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body,
  )
}

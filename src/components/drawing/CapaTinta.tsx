import { useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import { MM } from '../../lib/paper'
import { uid } from '../../lib/ids'
import type { TrazoTinta } from '../../types'

/** Convierte puntos (mm) en un trazo suave para SVG. */
export function rutaTrazo(puntos: number[]): string {
  if (puntos.length < 3) return ''
  const pts: [number, number][] = []
  for (let i = 0; i < puntos.length; i += 3) pts.push([puntos[i] * MM, puntos[i + 1] * MM])
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]} l0.01,0`
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2
    const my = (pts[i][1] + pts[i + 1][1]) / 2
    d += ` Q${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`
  }
  const u = pts[pts.length - 1]
  d += ` L${u[0].toFixed(1)},${u[1].toFixed(1)}`
  return d
}

function distanciaPuntoTrazo(xMm: number, yMm: number, t: TrazoTinta): number {
  let min = Infinity
  for (let i = 0; i < t.puntos.length; i += 3) {
    const dx = t.puntos[i] - xMm
    const dy = t.puntos[i + 1] - yMm
    min = Math.min(min, Math.hypot(dx, dy))
  }
  return min
}

interface Props {
  caraId: string
  anchoMm: number
  activa: boolean
  pagina: React.RefObject<HTMLDivElement | null>
}

/** Dibujo a mano alzada sobre la cara (lápiz, resaltador, borrador). Se guarda en mm. */
export function CapaTinta({ caraId, activa, pagina }: Props) {
  const trazos = useStore((s) => s.biblioteca.caras[caraId]?.tinta) ?? []
  const herramienta = useStore((s) => s.ui.tinta.herramienta)
  const color = useStore((s) => s.ui.tinta.color)
  const grosor = useStore((s) => s.ui.tinta.grosor)
  const agregar = useStore((s) => s.agregarTrazo)
  const borrar = useStore((s) => s.borrarTrazos)
  const [actual, setActual] = useState<number[] | null>(null)
  const pts = useRef<number[]>([])

  const aMm = (e: React.PointerEvent) => {
    const el = pagina.current!
    const r = el.getBoundingClientRect()
    const esc = r.width / (el.offsetWidth || 1) || 1
    return [(e.clientX - r.left) / esc / MM, (e.clientY - r.top) / esc / MM, e.pressure || 0.5]
  }

  const abajo = (e: React.PointerEvent) => {
    if (!activa) return
    e.preventDefault()
    ;(e.target as Element).setPointerCapture(e.pointerId)
    const p = aMm(e)
    if (herramienta === 'borrador') {
      const quitar = trazos.filter((t) => distanciaPuntoTrazo(p[0], p[1], t) < 3).map((t) => t.id)
      if (quitar.length) borrar(caraId, quitar)
      pts.current = [-1]
      return
    }
    pts.current = [...p]
    setActual([...p])
  }
  const mover = (e: React.PointerEvent) => {
    if (!activa || !pts.current.length) return
    const p = aMm(e)
    if (herramienta === 'borrador') {
      const quitar = trazos.filter((t) => distanciaPuntoTrazo(p[0], p[1], t) < 3).map((t) => t.id)
      if (quitar.length) borrar(caraId, quitar)
      return
    }
    const n = pts.current.length
    if (Math.hypot(p[0] - pts.current[n - 3], p[1] - pts.current[n - 2]) < 0.4) return
    pts.current.push(...p)
    setActual([...pts.current])
  }
  const arriba = () => {
    if (!activa) return
    if (herramienta !== 'borrador' && pts.current.length >= 3) {
      agregar(caraId, {
        id: uid('t'),
        herramienta: herramienta === 'resaltador' ? 'resaltador' : 'lapiz',
        color,
        grosor: herramienta === 'resaltador' ? Math.max(grosor * 4, 8) : grosor,
        puntos: pts.current.map((v) => Math.round(v * 100) / 100),
      })
    }
    pts.current = []
    setActual(null)
  }

  if (!trazos.length && !activa) return null
  const grosorActual = herramienta === 'resaltador' ? Math.max(grosor * 4, 8) : grosor
  return (
    <svg
      className={`cv-tinta ${activa ? 'activa' : ''} herr-${herramienta}`}
      onPointerDown={abajo}
      onPointerMove={mover}
      onPointerUp={arriba}
      onPointerCancel={arriba}
      aria-hidden={!activa}
    >
      {trazos.map((t) => (
        <path key={t.id} d={rutaTrazo(t.puntos)} stroke={t.color} strokeWidth={t.grosor} strokeOpacity={t.herramienta === 'resaltador' ? 0.35 : 1} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {actual && <path d={rutaTrazo(actual)} stroke={color} strokeWidth={grosorActual} strokeOpacity={herramienta === 'resaltador' ? 0.35 : 1} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

import { useEffect, useRef, useState } from 'react'
import { atajoLocal } from '../lib/teclas'
import { ChevronDown } from 'lucide-react'

export interface ItemMenu {
  etiqueta?: string
  icono?: React.ReactNode
  atajo?: string
  accion?: () => void
  deshabilitado?: boolean
  activo?: boolean
  separador?: boolean
  titulo?: string
}

/** Menú desplegable accesible: se cierra con Esc, clic fuera o al elegir. Flechas para moverse. */
export function Menu({
  etiqueta,
  icono,
  items,
  alinear = 'izquierda',
  claseBoton = 'cv-menu-boton',
  tituloBoton,
  fijo = false,
}: {
  etiqueta?: string
  icono?: React.ReactNode
  items: ItemMenu[]
  alinear?: 'izquierda' | 'derecha'
  claseBoton?: string
  tituloBoton?: string
  /** La lista se coloca sobre la pantalla (position: fixed): para menús dentro de paneles con scroll. */
  fijo?: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const [pos, setPos] = useState<React.CSSProperties | undefined>(undefined)
  const caja = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => !caja.current?.contains(e.target as Node) && setAbierto(false)
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setAbierto(false)
        ;(caja.current?.querySelector('button') as HTMLButtonElement | null)?.focus()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const bs = Array.from(lista.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])
        const i = bs.indexOf(document.activeElement as HTMLButtonElement)
        const n = e.key === 'ArrowDown' ? (i + 1) % bs.length : (i - 1 + bs.length) % bs.length
        bs[n]?.focus()
      }
    }
    document.addEventListener('mousedown', fuera)
    window.addEventListener('keydown', tecla, true)
    setTimeout(() => lista.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus(), 10)
    return () => {
      document.removeEventListener('mousedown', fuera)
      window.removeEventListener('keydown', tecla, true)
    }
  }, [abierto])
  return (
    <div className="cv-menu-raiz" ref={caja}>
      <button className={claseBoton} aria-haspopup="menu" aria-expanded={abierto} title={tituloBoton} aria-label={tituloBoton ?? etiqueta} onMouseDown={(e) => e.preventDefault()} onClick={(e) => {
          if (fijo && !abierto) {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
            const abajo = window.innerHeight - r.bottom
            const vertical: React.CSSProperties = abajo < 300 && r.top > abajo ? { bottom: window.innerHeight - r.top + 4, top: 'auto' } : { top: r.bottom + 4 }
            setPos({ position: 'fixed', ...vertical, ...(alinear === 'derecha' ? { right: Math.max(8, window.innerWidth - r.right), left: 'auto' } : { left: Math.max(8, r.left) }) })
          }
          setAbierto(!abierto)
        }}>
        {icono}
        {etiqueta && <span>{etiqueta}</span>}
        {etiqueta && <ChevronDown size={13} />}
      </button>
      {abierto && (
        <div className={`cv-menu-lista ${alinear}`} role="menu" ref={lista} style={fijo ? pos : undefined}>
          {items.map((it, i) =>
            it.separador ? (
              <div key={i} className="cv-menu-sep" role="separator">
                {it.etiqueta && <span>{it.etiqueta}</span>}
              </div>
            ) : (
              <button
                key={i}
                role="menuitem"
                disabled={it.deshabilitado}
                className={it.activo ? 'on' : ''}
                title={it.titulo}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setAbierto(false)
                  it.accion?.()
                }}
              >
                <span className="cv-menu-icono">{it.icono}</span>
                <span className="cv-menu-texto">{it.etiqueta}</span>
                {it.atajo && <kbd>{atajoLocal(it.atajo)}</kbd>}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}

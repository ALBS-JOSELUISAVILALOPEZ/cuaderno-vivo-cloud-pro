import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

/** Tamaños de la lista (los mismos de Word). Se puede escribir cualquier otro entre 8 y 72. */
export const TAMANOS_LISTA = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72]

export const MIN_TAM = 8
export const MAX_TAM = 72

/** Convierte lo escrito («14», «10,5», «12.5») en un tamaño válido, o null si no sirve. */
export function leerTamano(texto: string): number | null {
  const n = parseFloat(texto.replace(',', '.').trim())
  if (!Number.isFinite(n)) return null
  const r = Math.round(n * 2) / 2
  return r >= MIN_TAM && r <= MAX_TAM ? r : null
}

const mostrar = (n: number) => (Number.isInteger(n) ? String(n) : String(n).replace('.', ','))

/**
 * Casilla de tamaño de letra: se puede escribir el número y pulsar Enter, o abrir la lista con la flecha.
 * Solo se aplica al pulsar Enter o al elegir de la lista (no mientras se escribe), así no salta el foco.
 */
export function SelectorTamano({ valor, deshabilitado, onElegir, onSalir }: { valor: number; deshabilitado?: boolean; onElegir: (n: number) => void; onSalir?: () => void }) {
  const [texto, setTexto] = useState(mostrar(valor))
  const [editando, setEditando] = useState(false)
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const mostrado = editando ? texto : mostrar(valor)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => !caja.current?.contains(e.target as Node) && setAbierto(false)
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false)
    document.addEventListener('mousedown', fuera)
    window.addEventListener('keydown', tecla)
    // deja a la vista el tamaño actual
    lista.current?.querySelector<HTMLElement>('.on')?.scrollIntoView({ block: 'nearest' })
    return () => {
      document.removeEventListener('mousedown', fuera)
      window.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  const aplicar = () => {
    const n = leerTamano(texto)
    setEditando(false)
    if (n != null) onElegir(n)
  }

  return (
    <div className="cv-tam-combo" ref={caja}>
      <input
        className="cv-tam"
        type="text"
        inputMode="decimal"
        aria-label="Tamaño de letra (solo la selección o el cursor)"
        title="Tamaño de letra: escribe un número de 8 a 72 y pulsa Enter, o elige uno de la lista. Se aplica solo a lo seleccionado o a lo que escribas desde el cursor."
        disabled={deshabilitado}
        value={mostrado}
        onFocus={(e) => {
          setTexto(mostrar(valor))
          setEditando(true)
          e.currentTarget.select()
        }}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => setEditando(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            aplicar()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            setEditando(false)
            setTexto(mostrar(valor))
            onSalir?.() // vuelve al texto sin cambiar nada
          } else if (e.key === 'ArrowDown' && e.altKey) {
            e.preventDefault()
            setAbierto(true)
          }
        }}
      />
      <button
        type="button"
        className="btn-herr flecha"
        title="Lista de tamaños"
        aria-label="Lista de tamaños"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        disabled={deshabilitado}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setAbierto((a) => !a)}
      >
        <ChevronDown size={12} />
      </button>
      {abierto && (
        <div className="cv-menu-listas cv-menu-tamanos" role="listbox" aria-label="Tamaños" ref={lista}>
          {TAMANOS_LISTA.map((t) => (
            <button
              key={t}
              type="button"
              role="option"
              aria-selected={t === valor}
              className={t === valor ? 'on' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setAbierto(false)
                setEditando(false)
                onElegir(t)
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

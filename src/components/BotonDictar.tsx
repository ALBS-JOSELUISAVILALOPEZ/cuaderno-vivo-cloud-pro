import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { dictar, hayDictado } from '../lib/voz'
import { getStore } from '../store/useStore'

/** Botón para dictar dentro de una casilla de texto: lo que dices se agrega al final. */
export function BotonDictar({ alTexto, etiqueta = 'Dictar' }: { alTexto: (t: string) => void; etiqueta?: string }) {
  const [activo, setActivo] = useState(false)
  const parar = useRef<(() => void) | null>(null)
  const destino = useRef(alTexto)
  destino.current = alTexto
  useEffect(() => () => parar.current?.(), [])
  if (!hayDictado()) return null
  const alternar = () => {
    if (activo) {
      parar.current?.()
      parar.current = null
      setActivo(false)
      return
    }
    const p = dictar(
      (t) => destino.current(t),
      (error) => {
        parar.current = null
        setActivo(false)
        if (error) getStore().avisar(error, 'error')
      },
    )
    if (p) {
      parar.current = p
      setActivo(true)
    }
  }
  return (
    <button type="button" className={`btn ${activo ? 'activo' : ''}`} onClick={alternar} aria-pressed={activo} title={activo ? 'Parar el dictado' : 'Dictar con el micrófono (Chrome y Edge)'}>
      {activo ? <MicOff size={14} /> : <Mic size={14} />} {activo ? 'Parar' : etiqueta}
    </button>
  )
}

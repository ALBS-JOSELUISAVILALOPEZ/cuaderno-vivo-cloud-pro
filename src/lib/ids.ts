import { customAlphabet } from 'nanoid'

const gen = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 12)

export const uid = (prefijo: string) => `${prefijo}_${gen()}`

export const ahora = () => Date.now()

export function formatoHora(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function formatoFecha(ts: number): string {
  return new Date(ts).toLocaleString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

/** Letra de la cara según su posición: 0 → A, 1 → B … 25 → Z, 26 → AA */
export function letraCara(i: number): string {
  let s = ''
  let n = i
  do {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return s
}

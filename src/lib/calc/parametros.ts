/**
 * Parámetros y utilidades comunes de las calculadoras laborales de Perú. Los valores son editables
 * en cada calculadora: verifica siempre la norma o el convenio vigente.
 *   UIT 2026 = S/ 5 500 (D.S. 301-2025-EF)
 *   RMV = S/ 1 130 (D.S. 006-2024-TR, desde el 1-1-2025)
 *   Jornales de construcción civil 2026 (convenio FTCCP–CAPECO firmado el 5-12-2025):
 *   operario S/ 89.30, oficial S/ 69.75, peón S/ 62.80
 */
export const PARAMETROS = {
  uit: 5500,
  rmv: 1130,
  asignacionFamiliarPct: 10,
} as const

type V = number | string | boolean | undefined

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
export const num = (v: V, d = 0) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : v ? 1 : 0
  return Number.isFinite(n) ? n : d
}
export const bool = (v: V) => v === true || v === 'true' || v === 1 || v === '1'

export function soles(n: number): string {
  return 'S/ ' + r2(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

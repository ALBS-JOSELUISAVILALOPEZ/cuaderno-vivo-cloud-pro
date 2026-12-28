/**
 * Parámetros y utilidades comunes de las calculadoras laborales de Perú. Los valores son editables
 * en cada calculadora: verifica siempre la norma o el convenio vigente.
 *   UIT 2026 = S/ 5 500 (D.S. 301-2025-EF)
 *   RMV = S/ 1 230 (D.S. 015-2026-TR, art. 1.2, desde el 1-10-2026); antes, S/ 1 130 (ver RMV_POR_FECHA)
 *   Jornales de construcción civil 2026 (convenio FTCCP–CAPECO firmado el 5-12-2025):
 *   operario S/ 89.30, oficial S/ 69.75, peón S/ 62.80
 */
/**
 * RMV por fecha de inicio, de la más nueva a la más antigua. Al salir una nueva, se agrega arriba.
 * El segundo tramo del D.S. 015-2026-TR (S/ 1 300) no tiene fecha: espera otro decreto supremo en 2027.
 */
export const RMV_POR_FECHA = [
  { desde: '2026-10-01', monto: 1230, norma: 'D.S. 015-2026-TR' },
  { desde: '2025-01-01', monto: 1130, norma: 'D.S. 006-2024-TR' },
] as const

export const PARAMETROS = {
  uit: 5500,
  rmv: RMV_POR_FECHA[0].monto,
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

/** RMV que regía en esa fecha (sin dato para fechas anteriores a la primera de la lista). */
export function rmvEn(fecha: Date): number | undefined {
  const d = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
  return RMV_POR_FECHA.find((t) => d >= t.desde)?.monto
}

/** Campo RMV de las calculadoras: la etiqueta dice qué monto corresponde a cada periodo, también en la hoja. */
export const campoRMV = {
  id: 'rmv',
  etiqueta: 'RMV (S/): 1 230 desde 10/2026; antes, 1 130',
  tipo: 'numero' as const,
  defecto: PARAMETROS.rmv as number,
  paso: 1,
  ayuda: 'Usa la del periodo que calculas: S/ 1 230 desde el 1-10-2026 (D.S. 015-2026-TR); S/ 1 130 del 1-1-2025 al 30-9-2026.',
}

import type { Ejercicio, EstadoEjercicio, ProgresoEjercicio } from './tipos'
import { EJ_SQL } from './ejSql'
import { EJ_EXCEL } from './ejExcel'
import { EJ_LEG, EJ_M365, EJ_PBI, EJ_PP, EJ_PROC } from './ejOtros'
import { conDistractores } from './distractores'

export * from './tipos'

/** Todos los ejercicios, por ficha y de menor a mayor nivel. */
export const EJERCICIOS: Ejercicio[] = [...EJ_EXCEL, ...EJ_PBI, ...EJ_SQL, ...EJ_PP, ...EJ_M365, ...EJ_PROC, ...EJ_LEG].map(conDistractores)

export const FICHAS_EJERCICIOS: { id: string; nombre: string }[] = [
  { id: 'excel', nombre: 'Excel' },
  { id: 'pbi', nombre: 'Power BI' },
  { id: 'sql', nombre: 'SQL Server' },
  { id: 'pp', nombre: 'Power Platform' },
  { id: 'm365', nombre: 'M365 y Active Directory' },
  { id: 'proc', nombre: 'Procesos y requerimientos' },
  { id: 'leg-pe', nombre: 'Legislación laboral (Perú)' },
]

export const ejercicio = (id: string) => EJERCICIOS.find((e) => e.id === id)
export const ejerciciosDe = (ficha: string) => EJERCICIOS.filter((e) => e.ficha === ficha).sort((a, z) => a.nivel - z.nivel)

const ESTADOS: EstadoEjercicio[] = ['nuevo', 'pausa', 'solo', 'guiado', 'mal']
const num = (x: unknown, def = 0) => (Number.isFinite(Number(x)) ? Number(x) : def)

/** Lo guardado, sin romper si viene incompleto de la nube o de un respaldo. */
export function progresosValidos(x: unknown): ProgresoEjercicio[] {
  if (!Array.isArray(x)) return []
  const out: ProgresoEjercicio[] = []
  for (const p of x) {
    if (!p || typeof p !== 'object' || typeof (p as ProgresoEjercicio).id !== 'string') continue
    const q = p as Partial<ProgresoEjercicio> & { id: string }
    const charla = Array.isArray(q.charla) ? q.charla.filter((m) => m && (m.de === 'yo' || m.de === 'ia') && typeof m.texto === 'string').slice(-60) : undefined
    out.push({
      id: q.id,
      estado: ESTADOS.includes(q.estado as EstadoEjercicio) ? (q.estado as EstadoEjercicio) : 'nuevo',
      ...(typeof q.borrador === 'string' ? { borrador: q.borrador.slice(0, 20_000) } : {}),
      ...(q.paso !== undefined ? { paso: Math.max(0, Math.round(num(q.paso))) } : {}),
      intentos: Math.max(0, Math.round(num(q.intentos))),
      seg: Math.max(0, Math.round(num(q.seg))),
      inicio: num(q.inicio),
      fecha: num(q.fecha),
      ...(charla?.length ? { charla } : {}),
      ...(Number.isInteger(q.semilla) && (q.semilla as number) > 0 ? { semilla: q.semilla } : {}),
    })
  }
  return out
}

/** Resumen de una ficha: cuántos hay por nivel y cuántos resolviste solo o con guía. */
export function avanceFicha(ficha: string, progresos: ProgresoEjercicio[]) {
  const de = new Map(progresos.map((p) => [p.id, p]))
  const lista = ejerciciosDe(ficha)
  const porNivel: Record<number, { total: number; solo: number; guiado: number }> = {}
  for (const e of lista) {
    const n = (porNivel[e.nivel] ??= { total: 0, solo: 0, guiado: 0 })
    n.total += 1
    const st = de.get(e.id)?.estado
    if (st === 'solo') n.solo += 1
    if (st === 'guiado') n.guiado += 1
  }
  return { total: lista.length, solo: lista.filter((e) => de.get(e.id)?.estado === 'solo').length, porNivel }
}

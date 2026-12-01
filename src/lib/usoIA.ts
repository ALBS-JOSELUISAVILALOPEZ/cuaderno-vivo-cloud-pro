import { leerClave, escribirClave } from './storage'

/**
 * Contador de consultas a la IA de este equipo: hoy, esta semana (desde el lunes) y este mes.
 * Avisa cerca del límite que pongas, pero deja seguir.
 */

export interface LimitesUso {
  dia: number
  semana: number
  mes: number
}
export const LIMITES_DEFECTO: LimitesUso = { dia: 100, semana: 500, mes: 1500 }

export interface RegistroUso {
  /** «2026-12-01» → consultas de ese día (se guardan los últimos 62 días). */
  dias: Record<string, number>
}

export type Periodo = keyof LimitesUso
export const NOMBRE_PERIODO: Record<Periodo, string> = { dia: 'hoy', semana: 'esta semana', mes: 'este mes' }

const clave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Consultas de hoy, de esta semana (lunes a domingo) y de este mes. */
export function contarUso(r: RegistroUso | undefined, ahora = Date.now()): LimitesUso {
  const hoy = new Date(ahora)
  const lunes = new Date(hoy)
  lunes.setHours(0, 0, 0, 0)
  lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7))
  const primero = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
  const kHoy = clave(hoy)
  const kLunes = clave(lunes)
  const kPrimero = clave(primero)
  let dia = 0
  let semana = 0
  let mes = 0
  for (const [k, n] of Object.entries(r?.dias ?? {})) {
    if (!Number.isFinite(n) || k > kHoy) continue
    if (k === kHoy) dia += n
    if (k >= kLunes) semana += n
    if (k >= kPrimero) mes += n
  }
  return { dia, semana, mes }
}

/** Suma una consulta y quita los días de hace más de 62 días. */
export function sumarUso(r: RegistroUso | undefined, ahora = Date.now()): RegistroUso {
  const k = clave(new Date(ahora))
  const limite = clave(new Date(ahora - 62 * 86_400_000))
  const dias: Record<string, number> = {}
  for (const [d, n] of Object.entries(r?.dias ?? {})) if (d >= limite && Number.isFinite(n)) dias[d] = n
  dias[k] = (dias[k] ?? 0) + 1
  return { dias }
}

/**
 * Aviso al pasar el 80 % o el 100 % de un límite (o cada 10 consultas más allá del límite).
 * Devuelve null si no hay que avisar.
 */
export function avisoDeUso(antes: LimitesUso, despues: LimitesUso, limites: LimitesUso): string | null {
  for (const p of ['dia', 'semana', 'mes'] as Periodo[]) {
    const lim = limites[p]
    if (!lim || lim <= 0) continue
    const a = antes[p]
    const d = despues[p]
    if (d > lim && (a <= lim || Math.floor((d - lim) / 10) > Math.floor((a - lim) / 10)))
      return `Pasaste tu límite de ${lim} consultas ${NOMBRE_PERIODO[p]} (llevas ${d}). Puedes seguir; cámbialo en Ajustes › IA.`
    const umbral = Math.ceil(lim * 0.8)
    if (a < umbral && d >= umbral) return `Llevas ${d} de ${lim} consultas ${NOMBRE_PERIODO[p]}: te quedan ${Math.max(0, lim - d)}.`
  }
  return null
}

export const leerUso = async () => (await leerClave<RegistroUso>('ia:uso')) ?? { dias: {} }

type Oyente = () => void
const oyentes = new Set<Oyente>()
export function suscribirUso(f: Oyente) {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

/** Anota una consulta hecha y avisa si se acerca o pasa un límite. */
export async function anotarConsulta(limites: LimitesUso | undefined, avisar: (t: string) => void): Promise<void> {
  try {
    const r = await leerUso()
    const antes = contarUso(r)
    const nuevo = sumarUso(r)
    await escribirClave('ia:uso', nuevo)
    const aviso = avisoDeUso(antes, contarUso(nuevo), limites ?? LIMITES_DEFECTO)
    if (aviso) avisar(aviso)
    oyentes.forEach((f) => f())
  } catch {
    /* el contador nunca impide usar la IA */
  }
}

import type { CalculoGuardado } from '../../types'
import { getStore } from '../../store/useStore'
import { leerClave, escribirClave } from '../storage'
import { uid } from '../ids'
import { CALCULADORAS, calcularSeguro, calculadora, entradasPorDefecto, type Entradas } from './laboral'

/**
 * Historial de cálculos: cada cálculo guardado lleva un nombre («CTS mayo Transensa obras»), la fecha
 * y la hora. Vive en la biblioteca (se guarda en este equipo y en la nube, en su propia fila).
 */

export const MAX_HISTORIAL = 300
const CLAVE_LOCAL_ANTIGUA = 'calc:historial'

export const historialCalc = (): CalculoGuardado[] => getStore().biblioteca.meta.historialCalc ?? []

const poner = (lista: CalculoGuardado[]) => getStore().setMeta({ historialCalc: lista.slice(0, MAX_HISTORIAL) })

/** Total del cálculo (si la calculadora tiene uno). */
export function totalDe(tipo: string, entradas: Entradas): number | undefined {
  const r = calcularSeguro(calculadora(tipo), entradas)
  return r.total && Number.isFinite(r.total.valor) ? r.total.valor : undefined
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** Nombre que se propone al guardar: «CTS diciembre 2026» (lo cambias por el tuyo). */
export function nombrePropuesto(tipo: string, fecha = new Date()): string {
  return `${calculadora(tipo).corto} ${MESES[fecha.getMonth()]} ${fecha.getFullYear()}`
}

export function guardarCalculo(tipo: string, entradas: Entradas, nombre?: string): CalculoGuardado {
  const def = calculadora(tipo)
  const e = { ...entradasPorDefecto(def), ...entradas }
  const nuevo: CalculoGuardado = {
    id: uid('hc'),
    tipo: def.id,
    nombre: (nombre ?? '').trim() || nombrePropuesto(def.id),
    fecha: Date.now(),
    entradas: e,
    total: totalDe(def.id, e),
  }
  poner([nuevo, ...historialCalc()])
  return nuevo
}

export function renombrarCalculo(id: string, nombre: string) {
  const n = nombre.trim()
  if (!n) return
  poner(historialCalc().map((h) => (h.id === id ? { ...h, nombre: n } : h)))
}

export function borrarCalculo(id: string) {
  poner(historialCalc().filter((h) => h.id !== id))
}

/** Devuelve un cálculo borrado a su lugar (para «Deshacer»). */
export function devolverCalculo(h: CalculoGuardado) {
  if (historialCalc().some((x) => x.id === h.id)) return
  poner([...historialCalc(), h].sort((a, z) => z.fecha - a.fecha))
}

export const existeCalculadora = (tipo: string) => CALCULADORAS.some((c) => c.id === tipo)

let migrado = false
/** El historial antiguo vivía solo en este navegador: se pasa al de la biblioteca una vez. */
export async function migrarHistorialLocal(): Promise<void> {
  if (migrado) return
  migrado = true
  const viejos = await leerClave<{ id: string; tipo: string; entradas: Entradas; fecha: number }[]>(CLAVE_LOCAL_ANTIGUA)
  if (!Array.isArray(viejos) || !viejos.length) return
  const actuales = historialCalc()
  const ya = new Set(actuales.map((h) => h.id))
  const nuevos: CalculoGuardado[] = viejos
    .filter((v) => v && typeof v.tipo === 'string' && !ya.has(v.id))
    .map((v) => ({
      id: v.id,
      tipo: v.tipo,
      nombre: `${calculadora(v.tipo).corto} (guardado antes)`,
      fecha: Number(v.fecha) || Date.now(),
      entradas: v.entradas ?? {},
      total: existeCalculadora(v.tipo) ? totalDe(v.tipo, { ...entradasPorDefecto(calculadora(v.tipo)), ...v.entradas }) : undefined,
    }))
  if (nuevos.length) poner([...actuales, ...nuevos].sort((a, z) => z.fecha - a.fecha))
  await escribirClave(CLAVE_LOCAL_ANTIGUA, [])
}

/** «Lunes, 1 de diciembre de 2026» */
export const diaLargo = (t: number) => {
  const d = new Date(t).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return d.charAt(0).toUpperCase() + d.slice(1)
}
/** «11:33 a. m.» */
export const horaCorta = (t: number) => new Date(t).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' })

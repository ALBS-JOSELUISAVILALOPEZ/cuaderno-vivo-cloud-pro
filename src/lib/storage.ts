import { createStore, del, get, keys, set, setMany, delMany } from 'idb-keyval'
import type { JSONContent } from '@tiptap/core'
import type { Biblioteca, Contenidos, Snapshot } from '../types'
import { ahora, formatoFecha, uid } from './ids'

/**
 * Guardado local (sin internet). Usa IndexedDB y, si el navegador lo bloquea
 * (ventana privada, vista previa), cae a localStorage y por último a memoria.
 *
 * Claves:
 *   biblioteca        → estructura completa (tomos … caras, sin el texto)
 *   c:<caraId>        → contenido de una cara (documento del editor)
 *   snap:<id>         → foto completa (versión) con nombre
 *   ui                → preferencias de la interfaz
 *   ajustes           → ajustes (Supabase, IA, autor)
 */

type Motor = 'indexeddb' | 'localstorage' | 'memoria'

const PREFIJO_LS = 'cvcp:'
let motor: Motor = 'indexeddb'
let idb: ReturnType<typeof createStore> | null = null
const memoria = new Map<string, unknown>()

async function probarIDB(): Promise<boolean> {
  try {
    if (typeof indexedDB === 'undefined') return false
    idb = createStore('cuaderno-vivo-cloud-pro', 'datos')
    await set('__prueba', 1, idb)
    await del('__prueba', idb)
    return true
  } catch {
    idb = null
    return false
  }
}

function probarLS(): boolean {
  try {
    localStorage.setItem(PREFIJO_LS + '__prueba', '1')
    localStorage.removeItem(PREFIJO_LS + '__prueba')
    return true
  } catch {
    return false
  }
}

let iniciado: Promise<Motor> | null = null
export function iniciarAlmacen(): Promise<Motor> {
  if (!iniciado) {
    iniciado = (async () => {
      if (await probarIDB()) motor = 'indexeddb'
      else if (probarLS()) motor = 'localstorage'
      else motor = 'memoria'
      return motor
    })()
  }
  return iniciado
}

export const motorActual = () => motor

async function leer<T>(k: string): Promise<T | undefined> {
  await iniciarAlmacen()
  try {
    if (motor === 'indexeddb' && idb) return (await get(k, idb)) as T | undefined
    if (motor === 'localstorage') {
      const v = localStorage.getItem(PREFIJO_LS + k)
      return v == null ? undefined : (JSON.parse(v) as T)
    }
  } catch {
    /* se intenta memoria */
  }
  return memoria.get(k) as T | undefined
}

async function escribirVarios(pares: [string, unknown][]): Promise<void> {
  await iniciarAlmacen()
  if (!pares.length) return
  if (motor === 'indexeddb' && idb) {
    await setMany(pares, idb)
    return
  }
  if (motor === 'localstorage') {
    for (const [k, v] of pares) localStorage.setItem(PREFIJO_LS + k, JSON.stringify(v))
    return
  }
  for (const [k, v] of pares) memoria.set(k, v)
}

async function borrarVarios(ks: string[]): Promise<void> {
  await iniciarAlmacen()
  if (!ks.length) return
  try {
    if (motor === 'indexeddb' && idb) return await delMany(ks, idb)
    if (motor === 'localstorage') return ks.forEach((k) => localStorage.removeItem(PREFIJO_LS + k))
  } catch {
    /* nada */
  }
  ks.forEach((k) => memoria.delete(k))
}

async function todasLasClaves(): Promise<string[]> {
  await iniciarAlmacen()
  try {
    if (motor === 'indexeddb' && idb) return (await keys(idb)).map(String)
    if (motor === 'localstorage') {
      const out: string[] = []
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k?.startsWith(PREFIJO_LS)) out.push(k.slice(PREFIJO_LS.length))
      }
      return out
    }
  } catch {
    /* nada */
  }
  return [...memoria.keys()]
}

// ───────────────────────── Biblioteca y contenidos ─────────────────────────

export async function cargarTodo(): Promise<{ biblioteca: Biblioteca; contenidos: Contenidos } | null> {
  const b = await leer<Biblioteca>('biblioteca')
  if (!b || !b.caras) return null
  const ids = Object.keys(b.caras)
  const contenidos: Contenidos = {}
  await Promise.all(
    ids.map(async (id) => {
      const c = await leer<JSONContent>('c:' + id)
      if (c) contenidos[id] = c
    }),
  )
  return { biblioteca: b, contenidos }
}

/** Guarda la estructura y los contenidos de las caras indicadas. Borra los de caras eliminadas. */
export async function guardar(b: Biblioteca, contenidos: Contenidos, carasSucias: string[], estructura: boolean): Promise<void> {
  const pares: [string, unknown][] = []
  const borrar: string[] = []
  for (const id of carasSucias) {
    if (b.caras[id] && contenidos[id]) pares.push(['c:' + id, contenidos[id]])
    else if (!b.caras[id]) borrar.push('c:' + id)
  }
  if (estructura || carasSucias.length) pares.push(['biblioteca', b])
  await escribirVarios(pares)
  await borrarVarios(borrar)
}

/** Reescribe todo (importar / restaurar). */
export async function guardarTodo(b: Biblioteca, contenidos: Contenidos): Promise<void> {
  const ks = await todasLasClaves()
  const sobran = ks.filter((k) => k.startsWith('c:') && !b.caras[k.slice(2)])
  const pares: [string, unknown][] = [['biblioteca', b]]
  for (const id of Object.keys(b.caras)) pares.push(['c:' + id, contenidos[id] ?? { type: 'doc', content: [{ type: 'paragraph' }] }])
  await escribirVarios(pares)
  await borrarVarios(sobran)
}

// ───────────────────────── Versiones (snapshots) ─────────────────────────

export interface MetaSnapshot {
  id: string
  nombre: string
  fecha: number
  auto: boolean
  caras: number
}

export async function listarSnapshots(): Promise<MetaSnapshot[]> {
  const lista = (await leer<MetaSnapshot[]>('snaps')) ?? []
  return [...lista].sort((a, b) => b.fecha - a.fecha)
}

export async function crearSnapshot(nombre: string, b: Biblioteca, contenidos: Contenidos, auto = false): Promise<MetaSnapshot> {
  const snap: Snapshot = {
    id: uid('snap'),
    nombre: nombre.trim() || `Versión ${formatoFecha(ahora())}`,
    fecha: ahora(),
    auto,
    biblioteca: JSON.parse(JSON.stringify(b)),
    contenidos: JSON.parse(JSON.stringify(contenidos)),
  }
  const meta: MetaSnapshot = { id: snap.id, nombre: snap.nombre, fecha: snap.fecha, auto, caras: Object.keys(b.caras).length }
  let lista = (await leer<MetaSnapshot[]>('snaps')) ?? []
  lista.push(meta)
  // Se conservan las 15 automáticas más recientes; las manuales no se borran solas.
  const autos = lista.filter((m) => m.auto).sort((a, b2) => b2.fecha - a.fecha)
  const sobran = autos.slice(15).map((m) => m.id)
  lista = lista.filter((m) => !sobran.includes(m.id))
  await escribirVarios([
    ['snap:' + snap.id, snap],
    ['snaps', lista],
  ])
  await borrarVarios(sobran.map((id) => 'snap:' + id))
  return meta
}

export async function leerSnapshot(id: string): Promise<Snapshot | undefined> {
  return leer<Snapshot>('snap:' + id)
}

export async function renombrarSnapshot(id: string, nombre: string): Promise<void> {
  const lista = (await leer<MetaSnapshot[]>('snaps')) ?? []
  const m = lista.find((x) => x.id === id)
  const s = await leer<Snapshot>('snap:' + id)
  if (!m || !s) return
  m.nombre = nombre
  s.nombre = nombre
  await escribirVarios([
    ['snaps', lista],
    ['snap:' + id, s],
  ])
}

export async function borrarSnapshot(id: string): Promise<void> {
  const lista = ((await leer<MetaSnapshot[]>('snaps')) ?? []).filter((m) => m.id !== id)
  await escribirVarios([['snaps', lista]])
  await borrarVarios(['snap:' + id])
}

// ───────────────────────── Preferencias y ajustes ─────────────────────────

export async function leerClave<T>(k: string): Promise<T | undefined> {
  return leer<T>(k)
}
export async function escribirClave(k: string, v: unknown): Promise<void> {
  await escribirVarios([[k, v]])
}

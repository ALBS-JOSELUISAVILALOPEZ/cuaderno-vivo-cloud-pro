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

/** estricto: si el navegador falla al leer, se avisa con un error en vez de responder «no hay nada». */
async function leer<T>(k: string, estricto = false): Promise<T | undefined> {
  await iniciarAlmacen()
  try {
    if (motor === 'indexeddb' && idb) return (await get(k, idb)) as T | undefined
    if (motor === 'localstorage') {
      const v = localStorage.getItem(PREFIJO_LS + k)
      return v == null ? undefined : (JSON.parse(v) as T)
    }
  } catch (e) {
    if (estricto) throw e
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

/**
 * Carga la biblioteca guardada. null = este navegador no tiene nada todavía (primera vez).
 * Si el navegador FALLA al leer, lanza un error: antes ese fallo parecía «no hay nada», la app
 * sembraba una biblioteca nueva y la guardaba encima de la tuya (y luego la nube la copiaba).
 */
export async function cargarTodo(): Promise<{ biblioteca: Biblioteca; contenidos: Contenidos } | null> {
  const b = await leer<Biblioteca>('biblioteca', true)
  if (!b || !b.caras) return null
  const ids = Object.keys(b.caras)
  const contenidos: Contenidos = {}
  await Promise.all(
    ids.map(async (id) => {
      const c = await leer<JSONContent>('c:' + id, true)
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
  /** Huellas de las imágenes que la versión guarda aparte (las versiones antiguas las llevan dentro). */
  imagenes?: string[]
}

/*
 * Las imágenes de las versiones se guardan una sola vez cada una (clave img:<huella>) y la versión
 * lleva solo la referencia. Antes, cada una de las 15 versiones automáticas repetía todas las imágenes
 * del cuaderno: con muchas capturas el navegador se llenaba y cada versión trababa la página.
 */
const REF_IMG = 'snapimg:'
type NodoJSON = { type?: string; attrs?: Record<string, unknown>; content?: NodoJSON[] }

async function huellaTexto(t: string): Promise<string | null> {
  try {
    if (!globalThis.crypto?.subtle) return null
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
    return [...new Uint8Array(d)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}

/** Aplica f al src de cada figura; copia solo los nodos que cambian. */
async function cambiarFiguras(doc: NodoJSON, f: (src: string) => Promise<string>): Promise<NodoJSON> {
  let out = doc
  if (doc.type === 'figura' && typeof doc.attrs?.src === 'string') {
    const nuevo = await f(doc.attrs.src)
    if (nuevo !== doc.attrs.src) out = { ...doc, attrs: { ...doc.attrs, src: nuevo } }
  }
  if (Array.isArray(doc.content)) {
    const hijos: NodoJSON[] = []
    for (const h of doc.content) hijos.push(await cambiarFiguras(h, f))
    if (hijos.some((h, i) => h !== doc.content![i])) out = { ...out, content: hijos }
  }
  return out
}

async function separarImagenes(contenidos: Contenidos): Promise<{ contenidos: Contenidos; imagenes: Map<string, string> }> {
  const imagenes = new Map<string, string>()
  const huellas = new Map<string, string | null>()
  const out: Contenidos = {}
  for (const [id, doc] of Object.entries(contenidos)) {
    out[id] = (await cambiarFiguras(doc as NodoJSON, async (src) => {
      if (!src.startsWith('data:') || src.length < 1024) return src
      let h = huellas.get(src)
      if (h === undefined) {
        h = await huellaTexto(src)
        huellas.set(src, h)
      }
      if (!h) return src
      imagenes.set(h, src)
      return REF_IMG + h
    })) as JSONContent
  }
  return { contenidos: out, imagenes }
}

async function juntarImagenes(contenidos: Contenidos): Promise<Contenidos> {
  const cache = new Map<string, string | undefined>()
  const out: Contenidos = {}
  for (const [id, doc] of Object.entries(contenidos)) {
    out[id] = (await cambiarFiguras(doc as NodoJSON, async (src) => {
      if (!src.startsWith(REF_IMG)) return src
      const h = src.slice(REF_IMG.length)
      if (!cache.has(h)) cache.set(h, await leer<string>('img:' + h))
      return cache.get(h) ?? src
    })) as JSONContent
  }
  return out
}

/** Borra las imágenes que ya no usa ninguna versión. */
async function limpiarImagenesSueltas(lista: MetaSnapshot[]): Promise<void> {
  const usadas = new Set(lista.flatMap((m) => m.imagenes ?? []))
  const sueltas = (await todasLasClaves()).filter((k) => k.startsWith('img:') && !usadas.has(k.slice(4)))
  await borrarVarios(sueltas)
}

/* Las operaciones con versiones van de una en una (así la limpieza nunca borra una imagen recién guardada). */
let colaVersiones: Promise<unknown> = Promise.resolve()
function enCola<T>(f: () => Promise<T>): Promise<T> {
  const r = colaVersiones.then(f, f)
  colaVersiones = r.catch(() => undefined)
  return r
}

export async function listarSnapshots(): Promise<MetaSnapshot[]> {
  const lista = (await leer<MetaSnapshot[]>('snaps')) ?? []
  return [...lista].sort((a, b) => b.fecha - a.fecha)
}

export function crearSnapshot(nombre: string, b: Biblioteca, contenidos: Contenidos, auto = false): Promise<MetaSnapshot> {
  return enCola(async () => {
    const sep = await separarImagenes(contenidos)
    const snap: Snapshot = {
      id: uid('snap'),
      nombre: nombre.trim() || `Versión ${formatoFecha(ahora())}`,
      fecha: ahora(),
      auto,
      // El estado de la app no se modifica nunca en su sitio (cada cambio crea objetos nuevos) y el
      // navegador copia al guardar: no hace falta otra copia, que con muchas imágenes trababa la página.
      biblioteca: b,
      contenidos: sep.contenidos,
    }
    const meta: MetaSnapshot = { id: snap.id, nombre: snap.nombre, fecha: snap.fecha, auto, caras: Object.keys(b.caras).length, imagenes: [...sep.imagenes.keys()] }
    let lista = (await leer<MetaSnapshot[]>('snaps')) ?? []
    lista.push(meta)
    // Se conservan las 15 automáticas más recientes; las manuales no se borran solas.
    const autos = lista.filter((m) => m.auto).sort((a, b2) => b2.fecha - a.fecha)
    const sobran = autos.slice(15).map((m) => m.id)
    lista = lista.filter((m) => !sobran.includes(m.id))
    // Primero las imágenes nuevas, luego la versión que las usa y la lista: nunca queda una versión sin sus imágenes.
    const ya = new Set((await todasLasClaves()).filter((k) => k.startsWith('img:')))
    await escribirVarios([...sep.imagenes].filter(([h]) => !ya.has('img:' + h)).map(([h, src]) => ['img:' + h, src] as [string, unknown]))
    await escribirVarios([
      ['snap:' + snap.id, snap],
      ['snaps', lista],
    ])
    await borrarVarios(sobran.map((id) => 'snap:' + id))
    if (sobran.length) await limpiarImagenesSueltas(lista)
    return meta
  })
}

export async function leerSnapshot(id: string): Promise<Snapshot | undefined> {
  const s = await leer<Snapshot>('snap:' + id)
  if (!s) return s
  return { ...s, contenidos: await juntarImagenes(s.contenidos) }
}

export function renombrarSnapshot(id: string, nombre: string): Promise<void> {
  return enCola(() => renombrar(id, nombre))
}
async function renombrar(id: string, nombre: string): Promise<void> {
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

export function borrarSnapshot(id: string): Promise<void> {
  return enCola(async () => {
    const lista = ((await leer<MetaSnapshot[]>('snaps')) ?? []).filter((m) => m.id !== id)
    await escribirVarios([['snaps', lista]])
    await borrarVarios(['snap:' + id])
    await limpiarImagenesSueltas(lista)
  })
}

// ───────────────────────── Preferencias y ajustes ─────────────────────────

export async function leerClave<T>(k: string): Promise<T | undefined> {
  return leer<T>(k)
}
export async function escribirClave(k: string, v: unknown): Promise<void> {
  await escribirVarios([[k, v]])
}

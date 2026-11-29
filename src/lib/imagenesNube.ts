import type { SupabaseClient } from '@supabase/supabase-js'
import type { Contenidos } from '../types'

/**
 * Imágenes en Supabase Storage (bucket privado "cv-imagenes", migración 0004).
 *
 * En este equipo cada imagen sigue dentro de su cara (data URL), así el cuaderno funciona sin internet.
 * Al subir a la nube, cada imagen se guarda aparte como archivo `{usuario}/{huella}.{ext}` y en la fila
 * de la cara solo queda la referencia `cvimg:{huella}.{ext}`. Al bajar se hace lo contrario; las que ya
 * están en este equipo no se vuelven a descargar. La huella es el SHA-256 de los bytes, así que la misma
 * imagen nunca se sube dos veces.
 *
 * Si el bucket todavía no existe (falta pegar el SQL) o no hay permiso, las imágenes siguen yendo dentro
 * de la fila como antes: la sincronización nunca se rompe por esto.
 */

export const BUCKET_IMAGENES = 'cv-imagenes'
const PREFIJO = 'cvimg:'
const EXT: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/svg+xml': 'svg' }
const MIME: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]))

export type EstadoImagenes = 'sin-probar' | 'en-storage' | 'dentro-de-la-base'
let estado: EstadoImagenes = 'sin-probar'
let motivo = ''
export const estadoImagenes = () => ({ estado, motivo })

/** Rutas ya subidas (o ya presentes) en esta sesión. */
const enNube = new Set<string>()
/** data URL -> nombre de archivo (huella.ext), calculado una vez por sesión. */
const nombres = new Map<string, string>()

type Nodo = { type?: string; attrs?: Record<string, unknown>; content?: Nodo[]; [k: string]: unknown }

export const esReferencia = (src: unknown): src is string => typeof src === 'string' && src.startsWith(PREFIJO)

function decodificar(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(dataUrl)
  if (!m || !EXT[m[1]]) return null
  if (!m[2]) {
    // SVG sin base64
    return { mime: m[1], bytes: new TextEncoder().encode(decodeURIComponent(m[3])) }
  }
  const bin = atob(m[3])
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return { mime: m[1], bytes }
}

async function huella(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer)
  return [...new Uint8Array(d)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function nombreDe(dataUrl: string): Promise<{ nombre: string; mime: string; bytes: Uint8Array } | null> {
  const dec = decodificar(dataUrl)
  if (!dec) return null
  const conocido = nombres.get(dataUrl)
  if (conocido) return { nombre: conocido, ...dec }
  const nombre = `${await huella(dec.bytes)}.${EXT[dec.mime]}`
  nombres.set(dataUrl, nombre)
  return { nombre, ...dec }
}

/** Aplica f al src de cada figura del documento; copia solo lo que cambia. */
async function mapearFiguras<T>(doc: T, f: (src: string) => Promise<string>): Promise<T> {
  const visitar = async (n: Nodo): Promise<Nodo> => {
    let out = n
    if (n.type === 'figura' && typeof n.attrs?.src === 'string') {
      const nuevo = await f(n.attrs.src)
      if (nuevo !== n.attrs.src) out = { ...n, attrs: { ...n.attrs, src: nuevo } }
    }
    if (Array.isArray(n.content)) {
      const hijos = await Promise.all(n.content.map(visitar))
      if (hijos.some((h, i) => h !== n.content![i])) out = { ...out, content: hijos }
    }
    return out
  }
  if (!doc || typeof doc !== 'object') return doc
  return (await visitar(doc as unknown as Nodo)) as unknown as T
}

function hayFiguras(doc: unknown, prueba: (src: string) => boolean): boolean {
  const n = doc as Nodo | null
  if (!n || typeof n !== 'object') return false
  if (n.type === 'figura' && typeof n.attrs?.src === 'string' && prueba(n.attrs.src)) return true
  return Array.isArray(n.content) && n.content.some((h) => hayFiguras(h, prueba))
}

/** Antes de subir una cara: sus imágenes van a Storage y en la fila queda la referencia. */
export async function sacarImagenes<T>(doc: T, sb: SupabaseClient, uid: string): Promise<T> {
  if (estado === 'dentro-de-la-base' || !globalThis.crypto?.subtle) return doc
  if (!hayFiguras(doc, (s) => s.startsWith('data:image/'))) return doc
  return mapearFiguras(doc, async (src) => {
    if (!src.startsWith('data:image/') || estado === 'dentro-de-la-base') return src
    const info = await nombreDe(src)
    if (!info) return src
    const ruta = `${uid}/${info.nombre}`
    if (!enNube.has(ruta)) {
      const { error } = await sb.storage
        .from(BUCKET_IMAGENES)
        .upload(ruta, info.bytes, { contentType: info.mime, upsert: false, cacheControl: '31536000' })
      if (error && !/already exists|duplicate/i.test(error.message)) {
        const st = Number((error as { statusCode?: string | number; status?: number }).statusCode ?? (error as { status?: number }).status ?? 0)
        if (/fetch|network/i.test(error.message) && !st) throw new Error(`No se pudo subir una imagen: ${error.message}`)
        // Sin bucket o sin permiso: se sigue como antes, con la imagen dentro de la fila.
        estado = 'dentro-de-la-base'
        motivo = error.message
        return src
      }
      enNube.add(ruta)
      estado = 'en-storage'
      motivo = ''
    }
    return PREFIJO + info.nombre
  })
}

/** Imágenes que ya están en este equipo, por nombre (para no descargarlas otra vez). */
export async function imagenesLocales(contenidos: Contenidos): Promise<Map<string, string>> {
  const mapa = new Map<string, string>()
  for (const doc of Object.values(contenidos)) {
    if (!hayFiguras(doc, (s) => s.startsWith('data:image/'))) continue
    await mapearFiguras(doc, async (src) => {
      if (src.startsWith('data:image/')) {
        const info = await nombreDe(src)
        if (info) mapa.set(info.nombre, src)
      }
      return src
    })
  }
  return mapa
}

async function aDataURL(b: Blob, mime: string): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${mime};base64,${btoa(bin)}`
}

/** Al bajar una cara: cambia cada referencia por la imagen (de este equipo o descargada). */
export async function ponerImagenes<T>(doc: T, sb: SupabaseClient, uid: string, locales: () => Promise<Map<string, string>>): Promise<T> {
  if (!hayFiguras(doc, esReferencia)) return doc
  const mapa = await locales()
  return mapearFiguras(doc, async (src) => {
    if (!esReferencia(src)) return src
    const nombre = src.slice(PREFIJO.length)
    const local = mapa.get(nombre)
    if (local) return local
    const { data, error } = await sb.storage.from(BUCKET_IMAGENES).download(`${uid}/${nombre}`)
    if (error || !data) return src
    const url = await aDataURL(data, MIME[nombre.split('.').pop() ?? ''] ?? data.type)
    mapa.set(nombre, url)
    nombres.set(url, nombre)
    enNube.add(`${uid}/${nombre}`)
    estado = 'en-storage'
    return url
  })
}

/** Solo para pruebas. */
export function _reiniciarImagenes() {
  estado = 'sin-probar'
  motivo = ''
  enNube.clear()
  nombres.clear()
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { escribirClave, leerClave } from './storage'

/**
 * Conexión opcional con Supabase. La app funciona completa sin internet;
 * si hay URL y clave pública (anon) se puede sincronizar la biblioteca.
 * Orden: ajustes guardados en este navegador → variables VITE_SUPABASE_* →
 * variables NEXT_PUBLIC_SUPABASE_* (las que pone la integración de Supabase en Vercel).
 */
export interface AjustesNube {
  url: string
  clave: string
}

/**
 * Ninguna llamada a la nube espera para siempre: con internet inestable una petición podía quedarse
 * colgada y la sincronización se quedaba «Subiendo…» sin terminar. A los 60 s se corta y se reintenta luego.
 */
export const LIMITE_NUBE_MS = 60_000
export const fetchConLimite: typeof fetch = (entrada, init = {}) => {
  const limite = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(LIMITE_NUBE_MS) : undefined
  if (!limite) return fetch(entrada, init)
  const propia = init.signal
  const signal = propia && 'any' in AbortSignal ? AbortSignal.any([propia, limite]) : (propia ?? limite)
  return fetch(entrada, { ...init, signal })
}

let cliente: SupabaseClient | null = null
let config: AjustesNube | null = null

export async function iniciarNube(): Promise<SupabaseClient | null> {
  const guardado = await leerClave<AjustesNube>('ajustes:nube')
  const env = import.meta.env
  const url = guardado?.url || env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || ''
  const clave =
    guardado?.clave ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  return configurar(url, clave, false)
}

export async function configurar(url: string, clave: string, guardar = true): Promise<SupabaseClient | null> {
  const u = url.trim()
  const k = clave.trim()
  if (guardar) await escribirClave('ajustes:nube', { url: u, clave: k })
  if (!u || !k || !/^https:\/\//.test(u)) {
    cliente = null
    config = null
    return null
  }
  if (config && config.url === u && config.clave === k && cliente) return cliente
  cliente = createClient(u, k, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cvcp-auth' }, global: { fetch: fetchConLimite } })
  config = { url: u, clave: k }
  return cliente
}

export const nube = () => cliente
export const ajustesNube = () => config

import type { Biblioteca, Cara, Contenidos } from '../types'
import { nube } from './supabase'
import { escribirClave, leerClave } from './storage'
import { bibliotecaVacia } from '../store/useStore'

/**
 * Sincronización con la tabla public.cv_nodes (migración 0003).
 * Cada tomo, libro, cuaderno, hoja y cara es una fila; las caras llevan su contenido.
 * Regla: si solo cambió un lado, gana ese lado; si cambiaron los dos, se pregunta.
 */

interface Fila {
  id: string
  kind: 'tomo' | 'libro' | 'cuaderno' | 'hoja' | 'cara' | 'meta'
  parent_id: string | null
  position: number
  title: string
  data: Record<string, unknown>
  content: unknown
  deleted: boolean
  updated_at?: string
}

interface EstadoSync {
  ultimaRemota: string | null
  ultimaLocal: number
  ids: string[]
  /** Huella de cada fila tal como quedó en la nube: permite subir solo lo que cambió. */
  firmas?: Record<string, string>
}

async function estado(): Promise<EstadoSync> {
  return (await leerClave<EstadoSync>('sync:estado')) ?? { ultimaRemota: null, ultimaLocal: 0, ids: [] }
}

/** ¿Este navegador ya sincronizó alguna vez? */
export async function yaSincronizo(): Promise<boolean> {
  return !!(await estado()).ultimaRemota
}

/**
 * Huella de una fila. Las caras cambian su "actualizado" con cada tecla o propiedad,
 * así que no hace falta comparar el contenido entero; el resto de filas son pequeñas.
 */
export function firma(f: Fila): string {
  if (f.kind === 'cara') return `${f.parent_id}|${f.position}|${f.title}|${String((f.data as { actualizado?: number }).actualizado ?? '')}`
  return JSON.stringify([f.kind, f.parent_id, f.position, f.title, f.data])
}

function firmasDe(filas: Fila[]): Record<string, string> {
  const r: Record<string, string> = {}
  for (const f of filas) r[f.id] = firma(f)
  return r
}

/* Las operaciones con la nube van de una en una (el botón y la sincronización automática comparten esta cola). */
let cola: Promise<unknown> = Promise.resolve()
export function enSerie<T>(f: () => Promise<T>): Promise<T> {
  const r = cola.then(f, f)
  cola = r.catch(() => undefined)
  return r
}

export function aFilas(b: Biblioteca, c: Contenidos): Fila[] {
  const filas: Fila[] = [{ id: 'meta', kind: 'meta', parent_id: null, position: 0, title: 'meta', data: { ...b.meta, version: b.version }, content: null, deleted: false }]
  b.tomoIds.forEach((tid, i) => {
    const t = b.tomos[tid]
    filas.push({ id: tid, kind: 'tomo', parent_id: null, position: i, title: t.titulo, data: { creado: t.creado }, content: null, deleted: false })
    t.libroIds.forEach((lid, j) => {
      const l = b.libros[lid]
      filas.push({ id: lid, kind: 'libro', parent_id: tid, position: j, title: l.titulo, data: { creado: l.creado }, content: null, deleted: false })
      l.cuadernoIds.forEach((cid, k) => {
        const cu = b.cuadernos[cid]
        filas.push({ id: cid, kind: 'cuaderno', parent_id: lid, position: k, title: cu.titulo, data: { tipo: cu.tipo, creado: cu.creado }, content: null, deleted: false })
        cu.hojaIds.forEach((hid, m) => {
          const h = b.hojas[hid]
          filas.push({ id: hid, kind: 'hoja', parent_id: cid, position: m, title: h.titulo, data: { autoCreada: !!h.autoCreada, creado: h.creado }, content: null, deleted: false })
          h.caraIds.forEach((caraId, n) => {
            const { id: _i, hojaId: _h, titulo, ...resto } = b.caras[caraId]
            void _i
            void _h
            filas.push({ id: caraId, kind: 'cara', parent_id: hid, position: n, title: titulo, data: resto as Record<string, unknown>, content: c[caraId] ?? null, deleted: false })
          })
        })
      })
    })
  })
  return filas
}

export function deFilas(filas: Fila[]): { biblioteca: Biblioteca; contenidos: Contenidos } {
  const b = bibliotecaVacia()
  const c: Contenidos = {}
  const vivas = filas.filter((f) => !f.deleted)
  const hijos = (kind: Fila['kind'], padre: string | null) => vivas.filter((f) => f.kind === kind && f.parent_id === padre).sort((a, z) => a.position - z.position)
  const meta = vivas.find((f) => f.kind === 'meta')
  if (meta) b.meta = { ...b.meta, ...(meta.data as Biblioteca['meta']) }
  for (const t of hijos('tomo', null)) {
    b.tomos[t.id] = { id: t.id, titulo: t.title, libroIds: [], creado: Number(t.data.creado) || Date.now() }
    b.tomoIds.push(t.id)
    for (const l of hijos('libro', t.id)) {
      b.libros[l.id] = { id: l.id, tomoId: t.id, titulo: l.title, cuadernoIds: [], creado: Number(l.data.creado) || Date.now() }
      b.tomos[t.id].libroIds.push(l.id)
      for (const cu of hijos('cuaderno', l.id)) {
        b.cuadernos[cu.id] = { id: cu.id, libroId: l.id, titulo: cu.title, tipo: cu.data.tipo === 'estructurado' ? 'estructurado' : 'sesion', hojaIds: [], creado: Number(cu.data.creado) || Date.now() }
        b.libros[l.id].cuadernoIds.push(cu.id)
        for (const h of hijos('hoja', cu.id)) {
          b.hojas[h.id] = { id: h.id, cuadernoId: cu.id, titulo: h.title, caraIds: [], autoCreada: h.data.autoCreada ? true : undefined, creado: Number(h.data.creado) || Date.now() }
          b.cuadernos[cu.id].hojaIds.push(h.id)
          for (const ca of hijos('cara', h.id)) {
            b.caras[ca.id] = { ...(ca.data as unknown as Cara), id: ca.id, hojaId: h.id, titulo: ca.title }
            b.hojas[h.id].caraIds.push(ca.id)
            c[ca.id] = (ca.content as Contenidos[string]) ?? { type: 'doc', content: [{ type: 'paragraph' }] }
          }
        }
      }
    }
  }
  return { biblioteca: b, contenidos: c }
}

/** Último cambio local (estructura o texto de cualquier cara). */
export function ultimoCambioLocal(b: Biblioteca): number {
  let m = b.meta.actualizado
  for (const c of Object.values(b.caras)) if (c.actualizado > m) m = c.actualizado
  return m
}

export async function usuarioActual() {
  const sb = nube()
  if (!sb) return null
  const { data } = await sb.auth.getUser()
  return data.user ?? null
}

/**
 * Sube la biblioteca. Con soloCambios sube únicamente las filas cuya huella cambió desde la
 * última sincronización. Con reemplazar, además marca como borrado en la nube todo lo que
 * no existe en este equipo (para "Conservar lo de este equipo").
 */
export async function subir(b: Biblioteca, c: Contenidos, opciones: { soloCambios?: boolean; reemplazar?: boolean } = {}): Promise<number> {
  const sb = nube()
  if (!sb) throw new Error('Configura Supabase en Ajustes › Nube.')
  const user = await usuarioActual()
  if (!user) throw new Error('Inicia sesión para sincronizar.')
  const est = await estado()
  const filas = aFilas(b, c)
  const actuales = new Set(filas.map((f) => f.id))
  const firmas = firmasDe(filas)
  const previas = opciones.soloCambios && !opciones.reemplazar ? est.firmas : undefined
  const cambiadas = previas ? filas.filter((f) => previas[f.id] !== firmas[f.id]) : filas
  const ahoraIso = new Date().toISOString()
  const lote = cambiadas.map((f) => ({ ...f, user_id: user.id, updated_at: ahoraIso }))
  for (let i = 0; i < lote.length; i += 100) {
    const { error } = await sb.from('cv_nodes').upsert(lote.slice(i, i + 100), { onConflict: 'user_id,id' })
    if (error) throw new Error(error.message)
  }
  // Lo que ya no existe aquí se marca como borrado (sin tocar su tipo ni su contenido).
  let borrar = est.ids.filter((id) => !actuales.has(id))
  if (opciones.reemplazar) {
    const { data, error } = await sb.from('cv_nodes').select('id').eq('deleted', false)
    if (error) throw new Error(error.message)
    borrar = [...new Set([...borrar, ...(data ?? []).map((f) => String(f.id)).filter((id) => !actuales.has(id))])]
  }
  for (let i = 0; i < borrar.length; i += 100) {
    const { error } = await sb.from('cv_nodes').update({ deleted: true, updated_at: ahoraIso }).in('id', borrar.slice(i, i + 100))
    if (error) throw new Error(error.message)
  }
  const max = await ultimaRemota()
  await escribirClave('sync:estado', { ultimaRemota: max, ultimaLocal: ultimoCambioLocal(b), ids: [...actuales], firmas } satisfies EstadoSync)
  return cambiadas.length + borrar.length
}

async function ultimaRemota(): Promise<string | null> {
  const sb = nube()
  if (!sb) return null
  const { data, error } = await sb.from('cv_nodes').select('updated_at').order('updated_at', { ascending: false }).limit(1)
  if (error) throw new Error(error.message)
  return (data?.[0]?.updated_at as string | undefined) ?? null
}

/** Lee la biblioteca de la nube sin tocar el estado de sincronización. */
export async function leerNube(): Promise<{ biblioteca: Biblioteca; contenidos: Contenidos }> {
  const sb = nube()
  if (!sb) throw new Error('Configura Supabase en Ajustes › Nube.')
  const filas: Fila[] = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from('cv_nodes').select('id,kind,parent_id,position,title,data,content,deleted,updated_at').range(desde, desde + 999)
    if (error) throw new Error(error.message)
    filas.push(...((data ?? []) as Fila[]))
    if (!data || data.length < 1000) break
  }
  return deFilas(filas)
}

export async function bajar(): Promise<{ biblioteca: Biblioteca; contenidos: Contenidos }> {
  const r = await leerNube()
  const filas = aFilas(r.biblioteca, r.contenidos)
  await escribirClave('sync:estado', {
    ultimaRemota: await ultimaRemota(),
    ultimaLocal: ultimoCambioLocal(r.biblioteca),
    ids: filas.map((f) => f.id),
    firmas: firmasDe(filas),
  } satisfies EstadoSync)
  return r
}

export type DecisionSync = 'nada' | 'subir' | 'bajar' | 'conflicto'

/** ¿Qué hay que hacer? Compara los cambios de cada lado desde la última sincronización. */
export async function decidir(b: Biblioteca): Promise<DecisionSync> {
  const est = await estado()
  const remota = await ultimaRemota()
  const cambioLocal = ultimoCambioLocal(b) > est.ultimaLocal
  const cambioRemoto = !!remota && remota !== est.ultimaRemota
  if (!remota) return 'subir'
  if (cambioLocal && cambioRemoto) return 'conflicto'
  if (cambioLocal) return 'subir'
  if (cambioRemoto) return 'bajar'
  return 'nada'
}

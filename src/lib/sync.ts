import type { Biblioteca, Cara, Contenidos, TipoCuaderno } from '../types'
import { nube } from './supabase'
import { escribirClave, leerClave } from './storage'
import { bibliotecaVacia, getStore } from '../store/useStore'
import { imagenesLocales, ponerImagenes, sacarImagenes } from './imagenesNube'
import { AppAntigua, ESQUEMA_APP } from './sanear'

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

/** Huella rápida y barata de un texto (FNV-1a doble); no es criptográfica. */
function resumen(t: string): string {
  let a = 0x811c9dc5
  let b = 0x01000193 ^ t.length
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i)
    a = Math.imul(a ^ c, 16777619)
    b = Math.imul(b ^ c, 2246822519)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}

/**
 * Huella del contenido real de una cara (sin la hora de "actualizado"). Se usa cuando la huella
 * rápida cambió: si la paginación movió texto y lo devolvió, el contenido es el mismo y no se sube.
 */
export function firmaCompleta(f: Fila): string {
  if (f.kind !== 'cara') return firma(f)
  const { actualizado: _a, ...resto } = f.data as { actualizado?: number }
  void _a
  return `${f.parent_id}|${f.position}|${f.title}|${resumen(JSON.stringify(resto))}|${resumen(JSON.stringify(f.content ?? null))}`
}

const SEP = '\u0001'

/** Compara con lo que ya está en la nube y devuelve las filas a subir y las huellas nuevas. */
function cambios(filas: Fila[], previas: Record<string, string> | undefined): { cambiadas: Fila[]; firmas: Record<string, string> } {
  const firmas: Record<string, string> = {}
  const cambiadas: Fila[] = []
  for (const f of filas) {
    const rapida = firma(f)
    const prev = previas?.[f.id]
    if (f.kind !== 'cara') {
      firmas[f.id] = rapida
      if (prev !== rapida) cambiadas.push(f)
      continue
    }
    const [prevRapida, prevCompleta] = prev?.split(SEP) ?? []
    if (prev && prevRapida === rapida) {
      firmas[f.id] = prev
      continue
    }
    const completa = firmaCompleta(f)
    firmas[f.id] = rapida + SEP + completa
    if (prevCompleta !== completa) cambiadas.push(f)
  }
  return { cambiadas, firmas }
}

function firmasDe(filas: Fila[]): Record<string, string> {
  return cambios(filas, undefined).firmas
}

/* Las operaciones con la nube van de una en una (el botón y la sincronización automática comparten esta cola). */
let cola: Promise<unknown> = Promise.resolve()
export function enSerie<T>(f: () => Promise<T>): Promise<T> {
  const r = cola.then(f, f)
  cola = r.catch(() => undefined)
  return r
}

/** Fila aparte para el historial de las calculadoras: la fila «meta» sigue siendo chica y se sube solo lo que cambió. */
export const ID_HIST_CALC = 'historial-calc'
/** Fila aparte para el historial de los cuestionarios con IA. */
export const ID_HIST_CUEST = 'historial-cuest'
/** Fila aparte para las fichas de Mis niveles. */
export const ID_MIS_NIVELES = 'mis-niveles'
/** Fila aparte para el avance en los ejercicios de Mis niveles. */
export const ID_EJERCICIOS = 'ejercicios'

/** Listas de la meta que van en su propia fila (cada una se sube solo cuando cambia). */
const FILAS_APARTE = [
  { id: ID_HIST_CALC, clave: 'historialCalc', titulo: 'historial de calculadoras', posicion: 1 },
  { id: ID_HIST_CUEST, clave: 'historialCuestionarios', titulo: 'historial de cuestionarios', posicion: 2 },
  { id: ID_MIS_NIVELES, clave: 'misNiveles', titulo: 'mis niveles', posicion: 3 },
  { id: ID_EJERCICIOS, clave: 'progresoEjercicios', titulo: 'ejercicios', posicion: 4 },
] as const
const IDS_APARTE = new Set<string>(FILAS_APARTE.map((f) => f.id))

export function aFilas(b: Biblioteca, c: Contenidos): Fila[] {
  const meta: Record<string, unknown> = { ...b.meta }
  for (const f of FILAS_APARTE) delete meta[f.clave]
  const filas: Fila[] = [{ id: 'meta', kind: 'meta', parent_id: null, position: 0, title: 'meta', data: { ...meta, version: b.version, esquema: ESQUEMA_APP }, content: null, deleted: false }]
  // cada una lleva «esquema»: una app anterior que la lea primero también se detiene y pide recargar
  for (const f of FILAS_APARTE) {
    const lista = b.meta[f.clave]
    if (lista) filas.push({ id: f.id, kind: 'meta', parent_id: null, position: f.posicion, title: f.titulo, data: { esquema: ESQUEMA_APP, lista }, content: null, deleted: false })
  }
  b.tomoIds.forEach((tid, i) => {
    const t = b.tomos[tid]
    filas.push({ id: tid, kind: 'tomo', parent_id: null, position: i, title: t.titulo, data: { creado: t.creado, ...(t.descripcion ? { descripcion: t.descripcion } : {}) }, content: null, deleted: false })
    t.libroIds.forEach((lid, j) => {
      const l = b.libros[lid]
      filas.push({ id: lid, kind: 'libro', parent_id: tid, position: j, title: l.titulo, data: { creado: l.creado, ...(l.descripcion ? { descripcion: l.descripcion } : {}) }, content: null, deleted: false })
      l.cuadernoIds.forEach((cid, k) => {
        const cu = b.cuadernos[cid]
        filas.push({ id: cid, kind: 'cuaderno', parent_id: lid, position: k, title: cu.titulo, data: { tipo: cu.tipo, creado: cu.creado, ...(cu.descripcion ? { descripcion: cu.descripcion } : {}) }, content: null, deleted: false })
        cu.hojaIds.forEach((hid, m) => {
          const h = b.hojas[hid]
          filas.push({ id: hid, kind: 'hoja', parent_id: cid, position: m, title: h.titulo, data: { autoCreada: !!h.autoCreada, creado: h.creado, ...(h.tipos?.length ? { tipos: h.tipos } : {}), ...(h.desborde ? { desborde: h.desborde } : {}) }, content: null, deleted: false })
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

const tiposDe = (f: Fila): { tipos?: TipoCuaderno[] } => {
  const t = Array.isArray(f.data.tipos) ? (['estructurado', 'sesion'] as const).filter((x) => (f.data.tipos as unknown[]).includes(x)) : []
  return t.length ? { tipos: [...t] } : {}
}
const desc = (f: Fila) => (typeof f.data.descripcion === 'string' && f.data.descripcion ? { descripcion: f.data.descripcion } : {})

export function deFilas(filas: Fila[]): { biblioteca: Biblioteca; contenidos: Contenidos } {
  const b = bibliotecaVacia()
  const c: Contenidos = {}
  const vivas = filas.filter((f) => !f.deleted)
  const hijos = (kind: Fila['kind'], padre: string | null) => vivas.filter((f) => f.kind === kind && f.parent_id === padre).sort((a, z) => a.position - z.position)
  const meta = vivas.find((f) => f.id === 'meta') ?? vivas.find((f) => f.kind === 'meta' && !IDS_APARTE.has(f.id))
  if (meta) {
    const resto: Record<string, unknown> = { ...meta.data }
    delete resto.esquema
    for (const f of FILAS_APARTE) delete resto[f.clave]
    b.meta = { ...b.meta, ...(resto as Partial<Biblioteca['meta']>) }
  }
  for (const f of FILAS_APARTE) {
    const fila = vivas.find((x) => x.id === f.id)
    if (fila && Array.isArray(fila.data.lista)) (b.meta as Record<string, unknown>)[f.clave] = fila.data.lista
  }
  for (const t of hijos('tomo', null)) {
    b.tomos[t.id] = { id: t.id, titulo: t.title, libroIds: [], creado: Number(t.data.creado) || Date.now(), ...desc(t) }
    b.tomoIds.push(t.id)
    for (const l of hijos('libro', t.id)) {
      b.libros[l.id] = { id: l.id, tomoId: t.id, titulo: l.title, cuadernoIds: [], creado: Number(l.data.creado) || Date.now(), ...desc(l) }
      b.tomos[t.id].libroIds.push(l.id)
      for (const cu of hijos('cuaderno', l.id)) {
        b.cuadernos[cu.id] = { id: cu.id, libroId: l.id, titulo: cu.title, tipo: cu.data.tipo === 'estructurado' ? 'estructurado' : 'sesion', hojaIds: [], creado: Number(cu.data.creado) || Date.now(), ...desc(cu) }
        b.libros[l.id].cuadernoIds.push(cu.id)
        for (const h of hijos('hoja', cu.id)) {
          b.hojas[h.id] = { id: h.id, cuadernoId: cu.id, titulo: h.title, caraIds: [], autoCreada: h.data.autoCreada ? true : undefined, creado: Number(h.data.creado) || Date.now(), ...tiposDe(h), ...(h.data.desborde === 'caras' || h.data.desborde === 'hoja' ? { desborde: h.data.desborde } : {}) }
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
  // Una pestaña con la app anterior no sube nada encima de datos de una versión más nueva.
  const { data: metaNube, error: errMeta } = await sb.from('cv_nodes').select('data').eq('id', 'meta').eq('deleted', false).limit(1)
  if (errMeta) throw new Error(errMeta.message)
  if (esquemaDe(metaNube?.[0]?.data) > ESQUEMA_APP) throw new AppAntigua()
  const est = await estado()
  const filas = aFilas(b, c)
  const actuales = new Set(filas.map((f) => f.id))
  const previas = opciones.soloCambios && !opciones.reemplazar ? est.firmas : undefined
  const r = cambios(filas, previas)
  const firmas = r.firmas
  const cambiadas = previas ? r.cambiadas : filas
  // Lo que ya no existe aquí se marca como borrado en la nube (sin tocar su tipo ni su contenido).
  let borrar = est.ids.filter((id) => !actuales.has(id))
  if (opciones.reemplazar) {
    const { data, error } = await sb.from('cv_nodes').select('id').eq('deleted', false)
    if (error) throw new Error(error.message)
    borrar = [...new Set([...borrar, ...(data ?? []).map((f) => String(f.id)).filter((id) => !actuales.has(id))])]
  }
  // Freno de seguridad: la subida automática nunca borra de golpe gran parte de la nube; lo confirmas tú.
  if (opciones.soloCambios && !opciones.reemplazar && esBorradoMasivo(borrar.length, est.ids.length)) throw new BorradoMasivo(borrar.length)
  const ahoraIso = new Date().toISOString()
  // Las imágenes de cada cara van aparte, a Supabase Storage; en la fila queda la referencia.
  const lote = []
  for (const f of cambiadas) lote.push({ ...f, content: f.kind === 'cara' ? await sacarImagenes(f.content, sb, user.id) : f.content, user_id: user.id, updated_at: ahoraIso })
  for (let i = 0; i < lote.length; i += 100) {
    const { error } = await sb.from('cv_nodes').upsert(lote.slice(i, i + 100), { onConflict: 'user_id,id' })
    if (error) throw new Error(error.message)
  }
  for (let i = 0; i < borrar.length; i += 100) {
    const { error } = await sb.from('cv_nodes').update({ deleted: true, updated_at: ahoraIso }).in('id', borrar.slice(i, i + 100))
    if (error) throw new Error(error.message)
  }
  const max = await ultimaRemota()
  await escribirClave('sync:estado', { ultimaRemota: max, ultimaLocal: ultimoCambioLocal(b), ids: [...actuales], firmas } satisfies EstadoSync)
  return cambiadas.length + borrar.length
}

/** ¿Borrar estos elementos de la nube es «mucho de golpe»? (20 o más y más de la cuarta parte). */
export const esBorradoMasivo = (n: number, total: number) => n >= 20 && n > total * 0.25

export class BorradoMasivo extends Error {
  constructor(public cuantos: number) {
    super(`Se iban a borrar de la nube ${cuantos} elementos de golpe (tomos, libros, cuadernos, hojas o caras). Si los quitaste tú, elige «Conservar lo de este equipo»; si no, «Conservar lo de la nube».`)
  }
}

/** Versión del formato con que se subieron los datos (1 si no la dice). */
export const esquemaDe = (data: unknown): number => Number((data as { esquema?: unknown } | null | undefined)?.esquema ?? 1) || 1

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
  if (esquemaDe(filas.find((f) => f.kind === 'meta' && !f.deleted)?.data) > ESQUEMA_APP) throw new AppAntigua()
  // Las referencias a imágenes se cambian por la imagen: la de este equipo si ya está, o se descarga.
  const uid = (await sb.auth.getSession()).data.session?.user.id
  if (uid) {
    let locales: Promise<Map<string, string>> | null = null
    const deEsteEquipo = () => (locales ??= imagenesLocales(getStore().contenidos))
    for (const f of filas) if (f.kind === 'cara' && !f.deleted) f.content = await ponerImagenes(f.content, sb, uid, deEsteEquipo)
  }
  return deFilas(filas)
}

export async function bajar(): Promise<{ biblioteca: Biblioteca; contenidos: Contenidos }> {
  const r = await leerNube()
  await registrarBajada(r)
  return r
}

/** Deja anotado que este equipo quedó igual a la nube (después de cargar lo bajado). */
export async function registrarBajada(r: { biblioteca: Biblioteca; contenidos: Contenidos }): Promise<void> {
  const filas = aFilas(r.biblioteca, r.contenidos)
  await escribirClave('sync:estado', {
    ultimaRemota: await ultimaRemota(),
    ultimaLocal: ultimoCambioLocal(r.biblioteca),
    ids: filas.map((f) => f.id),
    firmas: firmasDe(filas),
  } satisfies EstadoSync)
}

export type DecisionSync = 'nada' | 'subir' | 'bajar' | 'conflicto'

/** ¿Qué hay que hacer? Compara los cambios de cada lado desde la última sincronización. */
export async function decidir(b: Biblioteca, c: Contenidos = getStore().contenidos): Promise<DecisionSync> {
  const est = await estado()
  const remota = await ultimaRemota()
  let cambioLocal = ultimoCambioLocal(b) > est.ultimaLocal
  const cambioRemoto = !!remota && remota !== est.ultimaRemota
  if (!remota) return 'subir'
  // La hora cambió, pero ¿cambió algo de verdad? (p. ej. la paginación reacomodó y dejó todo igual)
  if (cambioLocal && est.firmas) {
    const filas = aFilas(b, c)
    const ids = new Set(filas.map((f) => f.id))
    if (!cambios(filas, est.firmas).cambiadas.length && !est.ids.some((id) => !ids.has(id))) cambioLocal = false
  }
  if (cambioLocal && cambioRemoto) return 'conflicto'
  if (cambioLocal) return 'subir'
  if (cambioRemoto) return 'bajar'
  return 'nada'
}

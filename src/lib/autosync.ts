import { create } from 'zustand'
import type { Subscription } from '@supabase/supabase-js'
import { getStore, useStore } from '../store/useStore'
import { guardarAhora } from '../store/persistencia'
import { crearSnapshot, escribirClave, guardarTodo, leerClave } from './storage'
import { nube } from './supabase'
import { BorradoMasivo, decidir, enSerie, leerNube, registrarBajada, subir, ultimoCambioLocal, yaSincronizo, type DecisionSync } from './sync'
import { estaPausada } from './pausa'
import { volcarPendientes } from '../editor/registro'
import { AppAntigua } from './sanear'
import { esVistaPrevia } from './entorno'

/**
 * Sincronización automática con Supabase.
 * - Unos segundos después de guardar en el navegador, sube a la nube solo lo que cambió.
 * - Al abrir la app, al volver a la pestaña y cada pocos minutos mira si otro equipo cambió algo
 *   y, si aquí no hay cambios sin subir, lo baja (lo anterior queda en Versiones).
 * - Si cambiaron los dos lados, no decide sola: avisa y espera a que elijas en Archivo › Nube.
 */

/** apagada = no hay nube configurada; sin-sesion = falta entrar; manual = la automática está apagada. */
export type EstadoNube = 'apagada' | 'sin-sesion' | 'manual' | 'al-dia' | 'pendiente' | 'subiendo' | 'bajando' | 'conflicto' | 'sin-conexion' | 'error'
const INACTIVOS: EstadoNube[] = ['apagada', 'sin-sesion', 'manual']

interface InfoNube {
  estado: EstadoNube
  /** Hora de la última sincronización correcta en esta sesión. */
  hora: number | null
  mensaje?: string
  /** Preferencia del usuario (Ajustes › Nube). */
  automatica: boolean
}

export const useNube = create<InfoNube>(() => ({ estado: 'apagada', hora: null, automatica: true }))
const poner = (estado: EstadoNube, extra: Partial<InfoNube> = {}) => useNube.setState({ estado, mensaje: undefined, ...extra })

const ESPERA_MS = 6_000 // tras el último guardado local
const ESPERA_MAX_MS = 30_000 // si se sigue escribiendo sin parar
const REVISION_MS = 3 * 60_000 // mirar si otro equipo cambió algo

let iniciada = false
let avisoAppAntigua = false
let temporizador: ReturnType<typeof setTimeout> | null = null
let primeraPendiente = 0
let clienteVigilado: unknown = null
let suscripcion: Subscription | null = null

async function haySesion(): Promise<boolean> {
  const sb = nube()
  if (!sb) return false
  const { data } = await sb.auth.getSession()
  return !!data.session
}

/** Se escribió en este equipo mientras se bajaba la nube: no se reemplaza nada y se decide de nuevo. */
export class EscribisteMientrasBajaba extends Error {
  constructor() {
    super('Escribiste mientras se bajaban los cambios de la nube; no se reemplazó nada.')
  }
}

/**
 * Baja la nube y la carga en la app; antes guarda lo de aquí como versión.
 * Con respetarLoNuevo (la sincronización automática), si mientras se descargaba escribiste algo
 * aquí, no se reemplaza: así no se pierde lo que tecleaste en esos segundos.
 */
export async function traerDeLaNube(opciones: { respetarLoNuevo?: boolean } = {}): Promise<number> {
  await guardarAhora()
  const s = getStore()
  const marca = ultimoCambioLocal(s.biblioteca)
  await crearSnapshot('Antes de bajar de la nube', s.biblioteca, s.contenidos, true)
  const r = await leerNube()
  // Lo que se tecleó durante la descarga pasa al almacén ya (sin esperar la pausa de escritura).
  volcarPendientes()
  if (opciones.respetarLoNuevo && ultimoCambioLocal(getStore().biblioteca) > marca) throw new EscribisteMientrasBajaba()
  getStore().cargar(r.biblioteca, r.contenidos, { cuadernoId: getStore().ui.cuadernoId })
  await guardarTodo(r.biblioteca, r.contenidos)
  await registrarBajada(r)
  return Object.keys(r.biblioteca.caras).length
}

/**
 * Sube lo de este equipo. Con reemplazar (elegir "Conservar lo de este equipo"),
 * lo que había en la nube se guarda antes aquí como versión y la nube queda igual a este equipo.
 */
export async function llevarALaNube(reemplazar: boolean): Promise<number> {
  await guardarAhora()
  if (reemplazar && (await yaSincronizo().catch(() => false))) {
    const r = await leerNube()
    if (Object.keys(r.biblioteca.caras).length) await crearSnapshot('Lo que había en la nube', r.biblioteca, r.contenidos, true)
  }
  const s = getStore()
  return subir(s.biblioteca, s.contenidos, { reemplazar })
}

/** Después de elegir en el diálogo qué conservar, la sincronización automática sigue. */
export function marcarAlDia() {
  poner(useNube.getState().automatica ? 'al-dia' : 'manual', { hora: Date.now() })
}

/**
 * Un ciclo de sincronización. Devuelve lo que se decidió.
 * manual = lo pidió el usuario con el botón (funciona aunque la automática esté apagada).
 */
export function sincronizarAhora(manual = false): Promise<DecisionSync | 'sin-sesion' | 'apagada'> {
  if (temporizador) {
    clearTimeout(temporizador)
    temporizador = null
  }
  primeraPendiente = 0
  return enSerie(async () => {
    const { automatica, estado } = useNube.getState()
    // Pestaña en pausa: la activa es otra y es la que sincroniza.
    if (estaPausada()) return 'nada' as const
    if (!(await haySesion().catch(() => false))) {
      poner(nube() ? 'sin-sesion' : 'apagada')
      return 'sin-sesion' as const
    }
    if (!manual && !automatica) {
      poner('manual')
      return 'apagada' as const
    }
    // Con un conflicto abierto solo se sigue cuando el usuario elige (o pulsa Sincronizar).
    if (!manual && estado === 'conflicto') return 'conflicto' as const
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      poner('sin-conexion')
      return 'nada' as const
    }
    try {
      await guardarAhora()
      const d = await decidir(getStore().biblioteca)
      if (d === 'subir') {
        poner('subiendo', { hora: useNube.getState().hora })
        const s = getStore()
        await subir(s.biblioteca, s.contenidos, { soloCambios: true })
      } else if (d === 'bajar') {
        poner('bajando', { hora: useNube.getState().hora })
        let n: number
        try {
          n = await traerDeLaNube({ respetarLoNuevo: !manual })
        } catch (e) {
          if (!(e instanceof EscribisteMientrasBajaba)) throw e
          // Ahora cambiaron los dos lados: en la próxima vuelta se pregunta cuál conservar.
          poner('pendiente', { hora: useNube.getState().hora })
          programar()
          return 'nada' as const
        }
        if (!manual) getStore().avisar(`Se trajeron de la nube los cambios hechos en otro equipo (${n} caras). Lo anterior quedó en Versiones.`, 'info')
      } else if (d === 'conflicto') {
        poner('conflicto')
        if (!manual) getStore().avisar('Hay cambios aquí y en la nube. Abre Archivo › Nube (Supabase)… y elige cuál conservar.', 'error')
        return d
      }
      poner(useNube.getState().automatica ? 'al-dia' : 'manual', { hora: Date.now() })
      return d
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e)
      if (e instanceof BorradoMasivo) {
        // No se subió nada: se espera a que elijas en Archivo › Nube.
        poner('conflicto', { mensaje })
        if (!manual) getStore().avisar(mensaje, 'error')
        return 'conflicto' as const
      }
      poner(navigator.onLine === false ? 'sin-conexion' : 'error', { mensaje })
      if (e instanceof AppAntigua && !avisoAppAntigua) {
        avisoAppAntigua = true
        getStore().avisar(mensaje, 'error')
      }
      if (manual) throw e
      return 'nada' as const
    }
  })
}

/** Tras cada guardado local: espera unos segundos de calma y sube. */
function programar() {
  const { automatica, estado } = useNube.getState()
  if (!automatica || INACTIVOS.includes(estado) || estado === 'conflicto') return
  if (!primeraPendiente) primeraPendiente = Date.now()
  if (temporizador) clearTimeout(temporizador)
  if (estado === 'al-dia' || estado === 'error' || estado === 'sin-conexion') poner('pendiente', { hora: useNube.getState().hora })
  const espera = Date.now() - primeraPendiente > ESPERA_MAX_MS ? 0 : ESPERA_MS
  temporizador = setTimeout(() => void sincronizarAhora(), espera)
}

/** Vigila el inicio y cierre de sesión del cliente actual (cambia si se edita la URL). */
export function vigilarSesion() {
  const sb = nube()
  if (sb === clienteVigilado) return
  suscripcion?.unsubscribe()
  suscripcion = null
  clienteVigilado = sb
  if (!sb) {
    poner('apagada')
    return
  }
  const { data } = sb.auth.onAuthStateChange((evento) => {
    // Las llamadas a Supabase no se hacen dentro de este aviso (lo recomienda supabase-js).
    if (evento === 'SIGNED_IN' || evento === 'INITIAL_SESSION') setTimeout(() => void sincronizarAhora(), 0)
    if (evento === 'SIGNED_OUT') setTimeout(() => poner('sin-sesion', { hora: null }), 0)
  })
  suscripcion = data.subscription
}

/** En la vista previa la preferencia se guarda aparte y empieza apagada. */
const clavePreferencia = () => (esVistaPrevia() ? 'ajustes:nube-auto-pruebas' : 'ajustes:nube-auto')

export async function fijarAutomatica(v: boolean) {
  useNube.setState({ automatica: v })
  await escribirClave(clavePreferencia(), v)
  if (v) void sincronizarAhora()
  else {
    if (temporizador) clearTimeout(temporizador)
    temporizador = null
    poner('manual')
  }
}

export async function iniciarSincronizacion() {
  const pref = await leerClave<boolean>(clavePreferencia()).catch(() => undefined)
  useNube.setState({ automatica: esVistaPrevia() ? pref === true : pref !== false })
  vigilarSesion()
  if (iniciada) return
  iniciada = true
  useStore.subscribe((s, prev) => {
    const g = s.ui.guardado
    if (g !== prev.ui.guardado && g.estado === 'guardado' && prev.ui.guardado.estado !== 'guardado') programar()
  })
  document.addEventListener('visibilitychange', () => {
    // Al salir de la pestaña se sube lo pendiente; al volver se mira si otro equipo cambió algo.
    if (!INACTIVOS.includes(useNube.getState().estado)) void sincronizarAhora()
  })
  window.addEventListener('online', () => {
    if (!INACTIVOS.includes(useNube.getState().estado)) void sincronizarAhora()
  })
  setInterval(() => {
    if (document.visibilityState === 'visible' && !INACTIVOS.includes(useNube.getState().estado)) void sincronizarAhora()
  }, REVISION_MS)
}

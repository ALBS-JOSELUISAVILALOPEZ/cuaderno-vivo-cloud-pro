import { useStore, getStore } from './useStore'
import { crearSnapshot, escribirClave, guardar } from '../lib/storage'
import { ahora } from '../lib/ids'
import { estaPausada } from '../lib/pausa'

/**
 * Autoguardado: cada cambio marca la cara (o la estructura) como pendiente.
 * Se escribe a los 700 ms de la última tecla, y como máximo cada 4 s mientras
 * se sigue escribiendo. Antes de cerrar la pestaña se fuerza el guardado.
 */
let temporizador: ReturnType<typeof setTimeout> | null = null
let primeraPendiente = 0
let guardando: Promise<void> | null = null
let ultimaFotoAuto = ahora()
let cambiosDesdeFoto = 0

let reintento: ReturnType<typeof setTimeout> | null = null
let ultimoGuardado = 0
/** Cuándo terminó la última escritura en el almacén (0 = ninguna en esta pestaña). */
export const ultimoGuardadoEn = () => ultimoGuardado
let fallosSeguidos = 0

export async function guardarAhora(): Promise<void> {
  // «while»: si dos llamadas esperaban la misma escritura, la segunda espera también a la primera
  while (guardando) await guardando
  // Otra pestaña es la activa: guardar aquí pisaría lo suyo.
  if (estaPausada()) return
  // Las caras que el editor tiene abiertas vuelcan su último estado antes de guardar.
  volcarEditores?.()
  const s = getStore()
  const ids = [...s.sucios]
  const estructura = s.estructuraSucia
  if (!ids.length && !estructura) return
  const s2 = getStore()
  const ids2 = [...s2.sucios]
  s2.marcarGuardado('guardando')
  guardando = (async () => {
    try {
      await guardar(s2.biblioteca, s2.contenidos, ids2, s2.estructuraSucia || estructura)
      ultimoGuardado = Date.now()
      // Solo se marcan como guardadas las caras que no cambiaron durante la escritura.
      const s3 = getStore()
      const limpias = ids2.filter((id) => s3.contenidos[id] === s2.contenidos[id] && s3.biblioteca.caras[id] === s2.biblioteca.caras[id])
      s3.limpiarSucios(limpias, s3.biblioteca === s2.biblioteca)
      getStore().marcarGuardado(getStore().sucios.size ? 'pendiente' : 'guardado')
      cambiosDesdeFoto += ids2.length || 1
      fallosSeguidos = 0
      await fotoAutomaticaSiToca()
    } catch (e) {
      getStore().marcarGuardado('error', e instanceof Error ? e.message : String(e))
      // Si el navegador no pudo escribir, se vuelve a intentar solo (5 s, 10 s, 20 s… hasta 1 min),
      // aunque no se escriba nada más: lo pendiente no se queda «en el aire».
      fallosSeguidos++
      if (reintento) clearTimeout(reintento)
      reintento = setTimeout(() => {
        reintento = null
        const st = getStore()
        if (st.sucios.size || st.estructuraSucia) void guardarAhora()
      }, Math.min(60_000, 5_000 * 2 ** (fallosSeguidos - 1)))
    } finally {
      guardando = null
      primeraPendiente = 0
    }
  })()
  await guardando
}

async function fotoAutomaticaSiToca() {
  // Una versión automática cada 10 minutos de trabajo con cambios.
  if (ahora() - ultimaFotoAuto < 10 * 60 * 1000 || cambiosDesdeFoto < 5) return
  const s = getStore()
  await crearSnapshot('', s.biblioteca, s.contenidos, true)
  ultimaFotoAuto = ahora()
  cambiosDesdeFoto = 0
}

/** Lo registra el gestor de editores para volcar el contenido pendiente. */
let volcarEditores: (() => void) | null = null
export function registrarVolcado(fn: () => void) {
  volcarEditores = fn
}

function programar() {
  if (!primeraPendiente) primeraPendiente = ahora()
  if (temporizador) clearTimeout(temporizador)
  const espera = ahora() - primeraPendiente > 4000 ? 0 : 700
  temporizador = setTimeout(() => {
    temporizador = null
    void guardarAhora()
  }, espera)
}

let iniciado = false
export function iniciarAutoguardado() {
  if (iniciado) return
  iniciado = true
  useStore.subscribe((s, prev) => {
    if (!s.cargado || estaPausada()) return
    if (s.sucios !== prev.sucios || s.estructuraSucia !== prev.estructuraSucia) {
      if (s.sucios.size || s.estructuraSucia) programar()
    }
    if (s.ui.tema !== prev.ui.tema || s.ui.zoom !== prev.ui.zoom || s.ui.cuadernoId !== prev.ui.cuadernoId || s.ui.vista !== prev.ui.vista || s.ui.sidebarAbierto !== prev.ui.sidebarAbierto || s.ui.panel !== prev.ui.panel || s.ui.barrasOcultas !== prev.ui.barrasOcultas || s.ui.comentariosLado !== prev.ui.comentariosLado || s.ui.revisarCodigo !== prev.ui.revisarCodigo) {
      void escribirClave('ui', {
        tema: s.ui.tema,
        zoom: s.ui.zoom,
        cuadernoId: s.ui.cuadernoId,
        caraActivaId: s.ui.caraActivaId,
        vista: s.ui.vista,
        sidebarAbierto: s.ui.sidebarAbierto,
        panel: s.ui.panel,
        barrasOcultas: s.ui.barrasOcultas,
        comentariosLado: s.ui.comentariosLado,
        revisarCodigo: s.ui.revisarCodigo,
      })
    }
  })
  const alCerrar = (e: BeforeUnloadEvent) => {
    const s = getStore()
    if (!estaPausada() && (s.sucios.size || s.estructuraSucia)) {
      void guardarAhora()
      e.preventDefault()
    }
  }
  window.addEventListener('beforeunload', alCerrar)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void guardarAhora()
  })
}

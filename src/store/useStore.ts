import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { enableMapSet, isDraft, original } from 'immer'
import type { JSONContent } from '@tiptap/core'
import type {
  Alcance,
  Biblioteca,
  Cara,
  Contenidos,
  Cuaderno,
  Hoja,
  HiloComentario,
  Libro,
  ModoCara,
  NivelNodo,
  NotaMarginal,
  Orientacion,
  PropsCara,
  TipoCuaderno,
  Tomo,
  TrazoTinta,
} from '../types'
import { ahora, letraCara, uid } from '../lib/ids'
import { PROPS_DEFECTO } from '../lib/paper'
import { buscarCuadernoAnterior, buscarLibro, cuadernoDe, normalizarNombre, type PlantillaTomo, type ResumenPlantilla } from '../lib/plantillaBiblioteca'

/** Celular o ventana angosta: el panel lateral se superpone a la hoja. */
export const pantallaAngosta = () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 980px)').matches === true

enableMapSet()

export const DOC_VACIO: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] }

export type Panel = 'biblioteca' | 'indice' | 'buscar' | 'notas' | 'comentarios' | 'tags' | 'versiones'
export type Tema = 'oscuro' | 'claro'
export type HerramientaTinta = 'lapiz' | 'resaltador' | 'borrador'

export interface Dialogo {
  tipo: string
  datos?: Record<string, unknown>
}

export interface IrA {
  caraId: string
  /** posición del documento a seleccionar (opcional) */
  pos?: number
  /** texto a resaltar/seleccionar (opcional) */
  texto?: string
  /** id de encabezado/ancla (opcional) */
  ancla?: string
  /** rango exacto a seleccionar (búsqueda) */
  desde?: number
  hasta?: number
  ts: number
}

export interface UIState {
  cuadernoId: string | null
  caraActivaId: string | null
  panel: Panel
  sidebarAbierto: boolean
  zoom: number
  tema: Tema
  vista: 'continua' | 'doble'
  lectura: boolean
  /** pantalla completa, solo las hojas, flechas para avanzar */
  presentacion: boolean
  /** En pantallas angostas la barra de formato se muestra solo si se pide. */
  barraMovil: boolean
  /** Barras de arriba ocultas: aparecen al llevar el mouse al borde superior (Ctrl+F1). */
  barrasOcultas: boolean
  /** Dónde se ven los comentarios de cada cara: en una franja a su derecha, a su izquierda, o solo en el panel. */
  comentariosLado: 'derecha' | 'izquierda' | 'ocultos'
  /** Revisar el código mientras se escribe (subrayado, ⚠ y autocompletar). */
  revisarCodigo: boolean
  tinta: { activa: boolean; herramienta: HerramientaTinta; color: string; grosor: number }
  guardado: { estado: 'guardado' | 'guardando' | 'pendiente' | 'error'; hora: number; mensaje?: string }
  dialogo: Dialogo | null
  irA: IrA | null
  busqueda: string
  toast: { id: number; texto: string; tipo: 'ok' | 'error' | 'info' } | null
}

interface EntradaHistorial {
  etiqueta: string
  biblioteca: Biblioteca
  contenidos: Contenidos
  /** Cuándo se hizo el cambio (para decidir si Ctrl+Z deshace texto o estructura). */
  hora?: number
}

export interface Estado {
  biblioteca: Biblioteca
  contenidos: Contenidos
  /** contador por cara: sube cuando el contenido cambia desde fuera del editor */
  versiones: Record<string, number>
  sucios: Set<string>
  estructuraSucia: boolean
  historial: EntradaHistorial[]
  rehacerPila: EntradaHistorial[]
  ui: UIState
  cargado: boolean
}

export interface OpcionesNuevaHoja {
  cuadernoId: string
  despuesDeHojaId?: string | null
  modoA?: ModoCara
  modoB?: ModoCara
  ambasCaras?: boolean
  orientacion?: Orientacion
  heredarDeCaraId?: string | null
  titulo?: string
  autoCreada?: boolean
  contenidoA?: JSONContent
  /** no apilar en el historial de deshacer (lo hace quien llama) */
  silencioso?: boolean
}

export interface OpcionesNuevaCara {
  hojaId: string
  despuesDeCaraId?: string | null
  modo?: ModoCara
  orientacion?: Orientacion
  heredarDeCaraId?: string | null
  titulo?: string
  enlazada?: boolean
  contenido?: JSONContent
}

export const bibliotecaVacia = (): Biblioteca => ({
  version: 1,
  meta: { creado: ahora(), actualizado: ahora(), autor: 'José Luis Ávila López' },
  tomoIds: [],
  tomos: {},
  libros: {},
  cuadernos: {},
  hojas: {},
  caras: {},
})

function clonar<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T
}

export function nuevaCaraObj(hojaId: string, indice: number, props: PropsCara, modo: ModoCara): Cara {
  return {
    id: uid('cara'),
    hojaId,
    titulo: `Cara ${letraCara(indice)}`,
    temas: [],
    tags: [],
    props: clonar(props),
    modo,
    notas: {},
    comentarios: {},
    tinta: [],
    actualizado: ahora(),
  }
}

/** Lista plana de caras de un cuaderno, en orden de lectura. */
export function carasDeCuaderno(b: Biblioteca, cuadernoId: string): Cara[] {
  const c = b.cuadernos[cuadernoId]
  if (!c) return []
  const out: Cara[] = []
  for (const hid of c.hojaIds) {
    const h = b.hojas[hid]
    if (!h) continue
    for (const cid of h.caraIds) {
      const cara = b.caras[cid]
      if (cara) out.push(cara)
    }
  }
  return out
}

/** Ruta completa de una cara: tomo, libro, cuaderno, hoja. */
export function rutaDeCara(b: Biblioteca, caraId: string) {
  const cara = b.caras[caraId]
  const hoja = cara ? b.hojas[cara.hojaId] : undefined
  const cuaderno = hoja ? b.cuadernos[hoja.cuadernoId] : undefined
  const libro = cuaderno ? b.libros[cuaderno.libroId] : undefined
  const tomo = libro ? b.tomos[libro.tomoId] : undefined
  return { cara, hoja, cuaderno, libro, tomo }
}

/** Numeración: cara n.º (en el cuaderno) y hoja n.º */
export function numeracion(b: Biblioteca, caraId: string): { cara: number; hoja: number; letra: number } {
  const { hoja, cuaderno } = rutaDeCara(b, caraId)
  if (!hoja || !cuaderno) return { cara: 0, hoja: 0, letra: 0 }
  let n = 0
  for (const hid of cuaderno.hojaIds) {
    const h = b.hojas[hid]
    if (!h) continue
    for (const cid of h.caraIds) {
      n++
      if (cid === caraId) return { cara: n, hoja: cuaderno.hojaIds.indexOf(hid) + 1, letra: h.caraIds.indexOf(cid) }
    }
  }
  return { cara: 0, hoja: 0, letra: 0 }
}

/** Ids de caras dentro de un alcance a partir de una cara de referencia. */
export function carasEnAlcance(b: Biblioteca, caraId: string, alcance: Alcance): string[] {
  const { cara, hoja, cuaderno, libro, tomo } = rutaDeCara(b, caraId)
  if (!cara) return []
  const deCuaderno = (cid: string) => carasDeCuaderno(b, cid).map((c) => c.id)
  const deLibro = (lid: string) => (b.libros[lid]?.cuadernoIds ?? []).flatMap(deCuaderno)
  const deTomo = (tid: string) => (b.tomos[tid]?.libroIds ?? []).flatMap(deLibro)
  switch (alcance) {
    case 'cara':
      return [cara.id]
    case 'hoja':
      return hoja ? [...hoja.caraIds] : [cara.id]
    case 'cuaderno':
      return cuaderno ? deCuaderno(cuaderno.id) : [cara.id]
    case 'libro':
      return libro ? deLibro(libro.id) : [cara.id]
    case 'tomo':
      return tomo ? deTomo(tomo.id) : [cara.id]
    case 'global':
      return b.tomoIds.flatMap(deTomo)
  }
}

const uiInicial = (): UIState => ({
  cuadernoId: null,
  caraActivaId: null,
  panel: 'biblioteca',
  sidebarAbierto: true,
  zoom: 1,
  tema: 'oscuro',
  vista: 'continua',
  lectura: false,
  presentacion: false,
  barraMovil: false,
  barrasOcultas: false,
  comentariosLado: 'derecha',
  revisarCodigo: true,
  tinta: { activa: false, herramienta: 'lapiz', color: '#1d4ed8', grosor: 2 },
  guardado: { estado: 'guardado', hora: ahora() },
  dialogo: null,
  irA: null,
  busqueda: '',
  toast: null,
})

let toastSeq = 0

export interface Acciones {
  cargar: (b: Biblioteca, c: Contenidos, ui?: Partial<UIState>) => void
  setUI: (p: Partial<UIState>) => void
  abrirDialogo: (tipo: string, datos?: Record<string, unknown>) => void
  cerrarDialogo: () => void
  avisar: (texto: string, tipo?: 'ok' | 'error' | 'info') => void
  irA: (caraId: string, extra?: Omit<IrA, 'caraId' | 'ts'>) => void
  abrirCuaderno: (cuadernoId: string) => void

  crearTomo: (titulo?: string) => string
  crearLibro: (tomoId: string, titulo?: string) => string
  crearCuaderno: (libroId: string, titulo?: string, tipo?: TipoCuaderno) => string
  crearHoja: (o: OpcionesNuevaHoja) => { hojaId: string; caraIds: string[] }
  crearCara: (o: OpcionesNuevaCara) => string
  /**
   * Añade la estructura de la plantilla sin borrar lo que ya existe y, si se indica, quita los tomos
   * de ejemplo. Lo que una plantilla anterior puso con otro nombre o en otro libro se renombra o se
   * mueve con todo lo escrito (ver `antes` y `antesEn`). Todo en un solo paso de deshacer.
   */
  aplicarPlantilla: (plantilla: PlantillaTomo[], quitarTomoIds?: string[]) => ResumenPlantilla & { quitados: number }
  renombrar: (nivel: NivelNodo, id: string, titulo: string) => void
  setTipoCuaderno: (id: string, tipo: TipoCuaderno) => void
  /** Tipos de una hoja (estructurado, exploratorio o ambos). Vacío: vuelve al tipo del cuaderno. */
  setTiposHoja: (hojaId: string, tipos: TipoCuaderno[]) => void
  /** Prólogo de un tomo, libro o cuaderno; vacío lo quita. */
  setDescripcion: (nivel: 'tomo' | 'libro' | 'cuaderno', id: string, texto: string) => void
  mover: (nivel: NivelNodo, id: string, delta: -1 | 1) => void
  moverA: (nivel: NivelNodo, id: string, nuevoPadreId: string, indice?: number) => void
  eliminar: (nivel: NivelNodo, id: string) => void
  duplicar: (nivel: NivelNodo, id: string) => string | null
  intercambiarCaras: (hojaId: string) => void
  /** quita una hoja creada por el paginado que quedó vacía (sin pasar por deshacer) */
  quitarHojaAuto: (hojaId: string) => void

  setContenido: (caraId: string, doc: JSONContent) => void
  reemplazarContenido: (caraId: string, doc: JSONContent) => void
  actualizarCara: (caraId: string, patch: Partial<Cara>) => void
  aplicarProps: (caraId: string, valores: Partial<PropsCara>, alcance: Alcance) => number
  setModo: (caraId: string, modo: ModoCara, altoBloqueadoMm?: number) => void

  guardarNota: (caraId: string, nota: NotaMarginal) => void
  borrarNota: (caraId: string, notaId: string) => void
  guardarHilo: (caraId: string, hilo: HiloComentario) => void
  borrarHilo: (caraId: string, hiloId: string) => void
  agregarTrazo: (caraId: string, t: TrazoTinta) => void
  borrarTrazos: (caraId: string, ids?: string[]) => void

  marcarGuardado: (estado: UIState['guardado']['estado'], mensaje?: string) => void
  limpiarSucios: (ids: string[], estructura: boolean) => void
  deshacerEstructura: () => boolean
  rehacerEstructura: () => boolean
  setMeta: (patch: Partial<Biblioteca['meta']>) => void
}

export type Store = Estado & Acciones

/** Guarda una foto de la estructura (y contenidos) para poder deshacer acciones de la biblioteca. */
/** Valor original (sin proxies de immer) para guardar fotos baratas y seguras. */
function base<T>(x: T): T {
  return isDraft(x) ? (original(x) as T) : x
}

function apilar(s: Estado, etiqueta: string) {
  s.historial.push({ etiqueta, biblioteca: clonar(base(s.biblioteca)), contenidos: { ...base(s.contenidos) }, hora: Date.now() })
  if (s.historial.length > 30) s.historial.shift()
  s.rehacerPila = []
}

function tocar(s: Estado) {
  s.biblioteca.meta.actualizado = ahora()
  s.estructuraSucia = true
  s.ui.guardado = { estado: 'pendiente', hora: s.ui.guardado.hora }
}

function hijosDe(b: Biblioteca, nivel: NivelNodo, padreId: string): string[] | null {
  switch (nivel) {
    case 'tomo':
      return b.tomoIds
    case 'libro':
      return b.tomos[padreId]?.libroIds ?? null
    case 'cuaderno':
      return b.libros[padreId]?.cuadernoIds ?? null
    case 'hoja':
      return b.cuadernos[padreId]?.hojaIds ?? null
    case 'cara':
      return b.hojas[padreId]?.caraIds ?? null
  }
}

function padreDe(b: Biblioteca, nivel: NivelNodo, id: string): string {
  switch (nivel) {
    case 'tomo':
      return ''
    case 'libro':
      return b.libros[id]?.tomoId ?? ''
    case 'cuaderno':
      return b.cuadernos[id]?.libroId ?? ''
    case 'hoja':
      return b.hojas[id]?.cuadernoId ?? ''
    case 'cara':
      return b.caras[id]?.hojaId ?? ''
  }
}

function borrarCaraRec(s: Estado, id: string) {
  delete s.biblioteca.caras[id]
  delete s.contenidos[id]
  s.sucios.add(id)
}
function borrarHojaRec(s: Estado, id: string) {
  const h = s.biblioteca.hojas[id]
  if (!h) return
  h.caraIds.forEach((c) => borrarCaraRec(s, c))
  delete s.biblioteca.hojas[id]
}
function borrarCuadernoRec(s: Estado, id: string) {
  const c = s.biblioteca.cuadernos[id]
  if (!c) return
  c.hojaIds.forEach((h) => borrarHojaRec(s, h))
  delete s.biblioteca.cuadernos[id]
}
function borrarLibroRec(s: Estado, id: string) {
  const l = s.biblioteca.libros[id]
  if (!l) return
  l.cuadernoIds.forEach((c) => borrarCuadernoRec(s, c))
  delete s.biblioteca.libros[id]
}
function borrarTomoRec(s: Estado, id: string) {
  const t = s.biblioteca.tomos[id]
  if (!t) return
  t.libroIds.forEach((l) => borrarLibroRec(s, l))
  delete s.biblioteca.tomos[id]
}

/** Renumera los títulos automáticos "Cara A/B/C…" de una hoja según su orden. */
function renumerarCaras(s: Estado, hojaId: string) {
  const h = s.biblioteca.hojas[hojaId]
  if (!h) return
  h.caraIds.forEach((cid, i) => {
    const c = s.biblioteca.caras[cid]
    if (c && /^Cara [A-Z]+$/.test(c.titulo)) c.titulo = `Cara ${letraCara(i)}`
  })
}

function primeraCaraDeCuaderno(b: Biblioteca, cuadernoId: string): string | null {
  const c = b.cuadernos[cuadernoId]
  for (const hid of c?.hojaIds ?? []) {
    const h = b.hojas[hid]
    if (h && h.caraIds.length) return h.caraIds[0]
  }
  return null
}

function primerCuadernoDe(b: Biblioteca): string | null {
  for (const tid of b.tomoIds) {
    for (const lid of b.tomos[tid]?.libroIds ?? []) {
      const cid = b.libros[lid]?.cuadernoIds[0]
      if (cid) return cid
    }
  }
  return null
}

export const useStore = create<Store>()(
  immer((set, get) => ({
    biblioteca: bibliotecaVacia(),
    contenidos: {},
    versiones: {},
    sucios: new Set<string>(),
    estructuraSucia: false,
    historial: [],
    rehacerPila: [],
    ui: uiInicial(),
    cargado: false,

    cargar: (b, c, ui) =>
      set((s) => {
        s.biblioteca = b
        s.contenidos = c
        s.versiones = {}
        Object.keys(b.caras).forEach((id) => (s.versiones[id] = (s.versiones[id] ?? 0) + 1))
        s.sucios = new Set()
        s.estructuraSucia = false
        s.historial = []
        s.rehacerPila = []
        s.ui = { ...s.ui, ...(ui ?? {}) }
        if (!s.ui.cuadernoId || !b.cuadernos[s.ui.cuadernoId]) s.ui.cuadernoId = primerCuadernoDe(b)
        if (!s.ui.caraActivaId || !b.caras[s.ui.caraActivaId]) {
          s.ui.caraActivaId = s.ui.cuadernoId ? primeraCaraDeCuaderno(b, s.ui.cuadernoId) : null
        }
        s.cargado = true
      }),

    setUI: (p) =>
      set((s) => {
        Object.assign(s.ui, p)
      }),

    abrirDialogo: (tipo, datos) =>
      set((s) => {
        s.ui.dialogo = { tipo, datos }
      }),
    cerrarDialogo: () =>
      set((s) => {
        s.ui.dialogo = null
      }),

    avisar: (texto, tipo = 'ok') =>
      set((s) => {
        s.ui.toast = { id: ++toastSeq, texto, tipo }
      }),

    irA: (caraId, extra) =>
      set((s) => {
        const { cuaderno } = rutaDeCara(s.biblioteca, caraId)
        if (cuaderno) s.ui.cuadernoId = cuaderno.id
        s.ui.caraActivaId = caraId
        s.ui.irA = { caraId, ...(extra ?? {}), ts: ahora() }
        if (pantallaAngosta()) s.ui.sidebarAbierto = false
      }),

    abrirCuaderno: (cuadernoId) =>
      set((s) => {
        s.ui.cuadernoId = cuadernoId
        const primera = primeraCaraDeCuaderno(s.biblioteca, cuadernoId)
        s.ui.caraActivaId = primera
        if (primera) s.ui.irA = { caraId: primera, ts: ahora() }
        if (pantallaAngosta()) s.ui.sidebarAbierto = false
      }),

    crearTomo: (titulo) => {
      const id = uid('tomo')
      set((s) => {
        apilar(s, 'Crear tomo')
        const t: Tomo = { id, titulo: titulo || `Tomo ${s.biblioteca.tomoIds.length + 1}`, libroIds: [], creado: ahora() }
        s.biblioteca.tomos[id] = t
        s.biblioteca.tomoIds.push(id)
        tocar(s)
      })
      return id
    },

    crearLibro: (tomoId, titulo) => {
      const id = uid('libro')
      set((s) => {
        const t = s.biblioteca.tomos[tomoId]
        if (!t) return
        apilar(s, 'Crear libro')
        const l: Libro = { id, tomoId, titulo: titulo || `Libro ${t.libroIds.length + 1}`, cuadernoIds: [], creado: ahora() }
        s.biblioteca.libros[id] = l
        t.libroIds.push(id)
        tocar(s)
      })
      return id
    },

    crearCuaderno: (libroId, titulo, tipo = 'sesion') => {
      const id = uid('cuad')
      set((s) => {
        const l = s.biblioteca.libros[libroId]
        if (!l) return
        apilar(s, 'Crear cuaderno')
        const c: Cuaderno = {
          id,
          libroId,
          titulo: titulo || `Cuaderno ${l.cuadernoIds.length + 1}`,
          tipo,
          hojaIds: [],
          creado: ahora(),
        }
        s.biblioteca.cuadernos[id] = c
        l.cuadernoIds.push(id)
        tocar(s)
      })
      // Todo cuaderno nace con una hoja (Cara A y Cara B) en paginado.
      get().crearHoja({ cuadernoId: id, ambasCaras: true, silencioso: true })
      return id
    },

    crearHoja: (o) => {
      const hojaId = uid('hoja')
      const caraIds: string[] = []
      set((s) => {
        const cuad = s.biblioteca.cuadernos[o.cuadernoId]
        if (!cuad) return
        if (!o.autoCreada && !o.silencioso) apilar(s, 'Crear hoja')
        const base = o.heredarDeCaraId ? s.biblioteca.caras[o.heredarDeCaraId] : undefined
        const props: PropsCara = clonar(base?.props ?? PROPS_DEFECTO)
        // La orientación se hereda de la cara anterior salvo que se indique otra.
        if (o.orientacion) props.orientacion = o.orientacion
        const hoja: Hoja = {
          id: hojaId,
          cuadernoId: cuad.id,
          titulo: o.titulo ?? '',
          caraIds: [],
          autoCreada: o.autoCreada || undefined,
          creado: ahora(),
        }
        const n = o.ambasCaras === false ? 1 : 2
        for (let i = 0; i < n; i++) {
          const cara = nuevaCaraObj(hojaId, i, props, (i === 0 ? o.modoA : o.modoB) ?? 'paginado')
          if (i > 0 || o.autoCreada) cara.enlazada = true
          s.biblioteca.caras[cara.id] = cara
          s.contenidos[cara.id] = i === 0 && o.contenidoA ? o.contenidoA : clonar(DOC_VACIO)
          s.versiones[cara.id] = 1
          s.sucios.add(cara.id)
          hoja.caraIds.push(cara.id)
          caraIds.push(cara.id)
        }
        s.biblioteca.hojas[hojaId] = hoja
        const idx = o.despuesDeHojaId ? cuad.hojaIds.indexOf(o.despuesDeHojaId) : -1
        if (idx >= 0) cuad.hojaIds.splice(idx + 1, 0, hojaId)
        else cuad.hojaIds.push(hojaId)
        tocar(s)
      })
      return { hojaId, caraIds }
    },

    crearCara: (o) => {
      let nuevaId = ''
      set((s) => {
        const hoja = s.biblioteca.hojas[o.hojaId]
        if (!hoja) return
        if (!o.enlazada) apilar(s, 'Crear cara')
        const base = o.heredarDeCaraId
          ? s.biblioteca.caras[o.heredarDeCaraId]
          : s.biblioteca.caras[hoja.caraIds[hoja.caraIds.length - 1]]
        const props: PropsCara = clonar(base?.props ?? PROPS_DEFECTO)
        if (o.orientacion) props.orientacion = o.orientacion
        const idx = o.despuesDeCaraId ? hoja.caraIds.indexOf(o.despuesDeCaraId) : -1
        const pos = idx >= 0 ? idx + 1 : hoja.caraIds.length
        const cara = nuevaCaraObj(hoja.id, pos, props, o.modo ?? 'paginado')
        if (o.titulo) cara.titulo = o.titulo
        if (o.enlazada) cara.enlazada = true
        s.biblioteca.caras[cara.id] = cara
        s.contenidos[cara.id] = o.contenido ?? clonar(DOC_VACIO)
        s.versiones[cara.id] = 1
        s.sucios.add(cara.id)
        hoja.caraIds.splice(pos, 0, cara.id)
        renumerarCaras(s, hoja.id)
        nuevaId = cara.id
        tocar(s)
      })
      return nuevaId
    },

    aplicarPlantilla: (plantilla, quitarTomoIds = []) => {
      const r = { tomos: 0, libros: 0, cuadernos: 0, renombrados: 0, movidos: 0, quitados: 0 }
      const igual = (a: string | undefined, b: string) => normalizarNombre(a) === normalizarNombre(b)
      set((s) => {
        const b = s.biblioteca
        let apilado = false
        const marcar = () => {
          if (!apilado) apilar(s, 'Plantilla de la Biblioteca')
          apilado = true
        }
        // Primero se quitan los tomos de ejemplo indicados (quedan en la foto para deshacer).
        for (const id of quitarTomoIds) {
          const i = b.tomoIds.indexOf(id)
          if (i < 0) continue
          marcar()
          b.tomoIds.splice(i, 1)
          borrarTomoRec(s, id)
          r.quitados++
        }
        for (const pt of plantilla) {
          let tomo = b.tomoIds.map((id) => b.tomos[id]).find((t) => t && igual(t.titulo, pt.titulo))
          if (!tomo) {
            marcar()
            const id = uid('tomo')
            b.tomos[id] = { id, titulo: pt.titulo, libroIds: [], creado: ahora(), ...(pt.descripcion ? { descripcion: pt.descripcion } : {}) }
            b.tomoIds.push(id)
            tomo = b.tomos[id]
            r.tomos++
          }
          for (const pl of pt.libros) {
            const hallado = buscarLibro(b, tomo.libroIds, pl)
            let libro = hallado ? b.libros[hallado.id] : undefined
            if (libro && hallado?.renombrar) {
              // La plantilla anterior le daba otro nombre: se renombra, con todo lo que tiene dentro.
              marcar()
              libro.titulo = pl.titulo
              r.renombrados++
            }
            if (!libro) {
              marcar()
              const id = uid('libro')
              b.libros[id] = { id, tomoId: tomo.id, titulo: pl.titulo, cuadernoIds: [], creado: ahora(), ...(pl.descripcion ? { descripcion: pl.descripcion } : {}) }
              tomo.libroIds.push(id)
              libro = b.libros[id]
              r.libros++
            }
            for (const entrada of pl.cuadernos) {
              const nc = cuadernoDe(entrada)
              if (libro.cuadernoIds.some((id) => igual(b.cuadernos[id]?.titulo, nc.titulo))) continue
              const anterior = buscarCuadernoAnterior(b, pt, tomo.libroIds, nc)
              if (anterior) {
                // La plantilla anterior lo ponía en otro libro del tomo: se mueve con sus hojas, no se copia.
                marcar()
                const origen = b.libros[b.cuadernos[anterior].libroId]
                origen.cuadernoIds.splice(origen.cuadernoIds.indexOf(anterior), 1)
                libro.cuadernoIds.push(anterior)
                b.cuadernos[anterior].libroId = libro.id
                r.movidos++
                continue
              }
              marcar()
              const cid = uid('cuad')
              const hojaId = uid('hoja')
              const hoja: Hoja = { id: hojaId, cuadernoId: cid, titulo: '', caraIds: [], creado: ahora() }
              ;[0, 1].forEach((i) => {
                const cara = nuevaCaraObj(hojaId, i, PROPS_DEFECTO, 'paginado')
                if (i > 0) cara.enlazada = true
                b.caras[cara.id] = cara
                s.contenidos[cara.id] = clonar(DOC_VACIO)
                s.versiones[cara.id] = 1
                s.sucios.add(cara.id)
                hoja.caraIds.push(cara.id)
              })
              b.hojas[hojaId] = hoja
              b.cuadernos[cid] = { id: cid, libroId: libro.id, titulo: nc.titulo, tipo: pt.tipo, hojaIds: [hojaId], creado: ahora(), ...(nc.descripcion ? { descripcion: nc.descripcion } : {}) }
              libro.cuadernoIds.push(cid)
              r.cuadernos++
            }
          }
        }
        if (!s.ui.cuadernoId || !b.cuadernos[s.ui.cuadernoId]) s.ui.cuadernoId = primerCuadernoDe(b)
        if (!s.ui.caraActivaId || !b.caras[s.ui.caraActivaId]) s.ui.caraActivaId = s.ui.cuadernoId ? primeraCaraDeCuaderno(b, s.ui.cuadernoId) : null
        if (apilado) tocar(s)
      })
      return r
    },

    renombrar: (nivel, id, titulo) =>
      set((s) => {
        const b = s.biblioteca
        const nodo =
          nivel === 'tomo'
            ? b.tomos[id]
            : nivel === 'libro'
              ? b.libros[id]
              : nivel === 'cuaderno'
                ? b.cuadernos[id]
                : nivel === 'hoja'
                  ? b.hojas[id]
                  : b.caras[id]
        if (!nodo) return
        apilar(s, 'Renombrar')
        nodo.titulo = titulo
        if (nivel === 'cara') s.sucios.add(id)
        tocar(s)
      }),

    setDescripcion: (nivel, id, texto) =>
      set((s) => {
        const b = s.biblioteca
        const nodo = nivel === 'tomo' ? b.tomos[id] : nivel === 'libro' ? b.libros[id] : b.cuadernos[id]
        if (!nodo) return
        const limpio = texto.trim()
        if ((nodo.descripcion ?? '') === limpio) return
        apilar(s, 'Descripción')
        if (limpio) nodo.descripcion = limpio
        else delete nodo.descripcion
        tocar(s)
      }),

    setTipoCuaderno: (id, tipo) =>
      set((s) => {
        const c = s.biblioteca.cuadernos[id]
        if (!c) return
        c.tipo = tipo
        tocar(s)
      }),

    setTiposHoja: (hojaId, tipos) =>
      set((s) => {
        const h = s.biblioteca.hojas[hojaId]
        if (!h) return
        const orden: TipoCuaderno[] = ['estructurado', 'sesion']
        const limpios = orden.filter((t) => tipos.includes(t))
        if (limpios.length) h.tipos = limpios
        else delete h.tipos
        tocar(s)
      }),

    mover: (nivel, id, delta) =>
      set((s) => {
        const arr = hijosDe(s.biblioteca, nivel, padreDe(s.biblioteca, nivel, id))
        if (!arr) return
        const i = arr.indexOf(id)
        const j = i + delta
        if (i < 0 || j < 0 || j >= arr.length) return
        apilar(s, 'Mover')
        ;[arr[i], arr[j]] = [arr[j], arr[i]]
        if (nivel === 'cara') renumerarCaras(s, padreDe(s.biblioteca, 'cara', id))
        tocar(s)
      }),

    moverA: (nivel, id, nuevoPadreId, indice) =>
      set((s) => {
        const b = s.biblioteca
        if (nivel === 'tomo') {
          const i = b.tomoIds.indexOf(id)
          if (i < 0) return
          apilar(s, 'Mover')
          b.tomoIds.splice(i, 1)
          b.tomoIds.splice(indice ?? b.tomoIds.length, 0, id)
          tocar(s)
          return
        }
        const viejoPadre = padreDe(b, nivel, id)
        const origen = hijosDe(b, nivel, viejoPadre)
        const destino = hijosDe(b, nivel, nuevoPadreId)
        if (!origen || !destino) return
        apilar(s, 'Mover')
        const i = origen.indexOf(id)
        if (i >= 0) origen.splice(i, 1)
        const pos = indice === undefined ? destino.length : Math.min(Math.max(0, indice), destino.length)
        destino.splice(pos, 0, id)
        if (nivel === 'libro') b.libros[id].tomoId = nuevoPadreId
        if (nivel === 'cuaderno') b.cuadernos[id].libroId = nuevoPadreId
        if (nivel === 'hoja') b.hojas[id].cuadernoId = nuevoPadreId
        if (nivel === 'cara') {
          b.caras[id].hojaId = nuevoPadreId
          s.sucios.add(id)
          renumerarCaras(s, viejoPadre)
          renumerarCaras(s, nuevoPadreId)
        }
        tocar(s)
      }),

    eliminar: (nivel, id) =>
      set((s) => {
        const b = s.biblioteca
        const padre = padreDe(b, nivel, id)
        const arr = hijosDe(b, nivel, padre)
        if (!arr) return
        apilar(s, 'Eliminar')
        const i = arr.indexOf(id)
        if (i >= 0) arr.splice(i, 1)
        if (nivel === 'tomo') borrarTomoRec(s, id)
        if (nivel === 'libro') borrarLibroRec(s, id)
        if (nivel === 'cuaderno') borrarCuadernoRec(s, id)
        if (nivel === 'hoja') borrarHojaRec(s, id)
        if (nivel === 'cara') {
          borrarCaraRec(s, id)
          renumerarCaras(s, padre)
        }
        // Si el cuaderno abierto desapareció, abrir el primero disponible.
        if (s.ui.cuadernoId && !b.cuadernos[s.ui.cuadernoId]) s.ui.cuadernoId = primerCuadernoDe(b)
        if (s.ui.caraActivaId && !b.caras[s.ui.caraActivaId]) {
          s.ui.caraActivaId = s.ui.cuadernoId ? primeraCaraDeCuaderno(b, s.ui.cuadernoId) : null
        }
        tocar(s)
      }),

    duplicar: (nivel, id) => {
      let nuevo: string | null = null
      set((s) => {
        const b = s.biblioteca
        apilar(s, 'Duplicar')
        const copiarCara = (cid: string, hojaId: string): string => {
          const c = clonar(b.caras[cid])
          const nid = uid('cara')
          c.id = nid
          c.hojaId = hojaId
          c.actualizado = ahora()
          b.caras[nid] = c
          s.contenidos[nid] = clonar(s.contenidos[cid] ?? DOC_VACIO)
          s.versiones[nid] = 1
          s.sucios.add(nid)
          return nid
        }
        const copiarHoja = (hid: string, cuadernoId: string): string => {
          const h = b.hojas[hid]
          const nid = uid('hoja')
          b.hojas[nid] = { ...clonar(h), id: nid, cuadernoId, caraIds: [] }
          b.hojas[nid].caraIds = h.caraIds.map((c) => copiarCara(c, nid))
          return nid
        }
        const copiarCuaderno = (cid: string, libroId: string): string => {
          const c = b.cuadernos[cid]
          const nid = uid('cuad')
          b.cuadernos[nid] = { ...clonar(c), id: nid, libroId, hojaIds: [] }
          b.cuadernos[nid].hojaIds = c.hojaIds.map((h) => copiarHoja(h, nid))
          return nid
        }
        const copiarLibro = (lid: string, tomoId: string): string => {
          const l = b.libros[lid]
          const nid = uid('libro')
          b.libros[nid] = { ...clonar(l), id: nid, tomoId, cuadernoIds: [] }
          b.libros[nid].cuadernoIds = l.cuadernoIds.map((c) => copiarCuaderno(c, nid))
          return nid
        }
        const copiarTomo = (tid: string): string => {
          const t = b.tomos[tid]
          const nid = uid('tomo')
          b.tomos[nid] = { ...clonar(t), id: nid, libroIds: [] }
          b.tomos[nid].libroIds = t.libroIds.map((l) => copiarLibro(l, nid))
          return nid
        }
        const padre = padreDe(b, nivel, id)
        const arr = hijosDe(b, nivel, padre)
        if (!arr) return
        let nid = ''
        if (nivel === 'tomo') nid = copiarTomo(id)
        if (nivel === 'libro') nid = copiarLibro(id, padre)
        if (nivel === 'cuaderno') nid = copiarCuaderno(id, padre)
        if (nivel === 'hoja') nid = copiarHoja(id, padre)
        if (nivel === 'cara') nid = copiarCara(id, padre)
        const nodo =
          nivel === 'tomo'
            ? b.tomos[nid]
            : nivel === 'libro'
              ? b.libros[nid]
              : nivel === 'cuaderno'
                ? b.cuadernos[nid]
                : nivel === 'hoja'
                  ? b.hojas[nid]
                  : b.caras[nid]
        if (nodo && nivel !== 'cara') nodo.titulo = `${nodo.titulo || 'Sin título'} (copia)`
        arr.splice(arr.indexOf(id) + 1, 0, nid)
        if (nivel === 'cara') renumerarCaras(s, padre)
        nuevo = nid
        tocar(s)
      })
      return nuevo
    },

    intercambiarCaras: (hojaId) =>
      set((s) => {
        const h = s.biblioteca.hojas[hojaId]
        if (!h || h.caraIds.length < 2) return
        apilar(s, 'Intercambiar caras')
        ;[h.caraIds[0], h.caraIds[1]] = [h.caraIds[1], h.caraIds[0]]
        renumerarCaras(s, hojaId)
        tocar(s)
      }),

    quitarHojaAuto: (hojaId) =>
      set((s) => {
        const h = s.biblioteca.hojas[hojaId]
        if (!h || !h.autoCreada) return
        const c = s.biblioteca.cuadernos[h.cuadernoId]
        if (c) c.hojaIds = c.hojaIds.filter((x) => x !== hojaId)
        borrarHojaRec(s, hojaId)
        if (s.ui.caraActivaId && !s.biblioteca.caras[s.ui.caraActivaId]) s.ui.caraActivaId = c ? primeraCaraDeCuaderno(s.biblioteca, c.id) : null
        tocar(s)
      }),

    setContenido: (caraId, doc) =>
      set((s) => {
        if (!s.biblioteca.caras[caraId]) return
        s.contenidos[caraId] = doc
        s.biblioteca.caras[caraId].actualizado = ahora()
        s.sucios.add(caraId)
        s.ui.guardado = { estado: 'pendiente', hora: s.ui.guardado.hora }
      }),

    reemplazarContenido: (caraId, doc) =>
      set((s) => {
        if (!s.biblioteca.caras[caraId]) return
        s.contenidos[caraId] = doc
        s.versiones[caraId] = (s.versiones[caraId] ?? 0) + 1
        s.biblioteca.caras[caraId].actualizado = ahora()
        s.sucios.add(caraId)
        s.ui.guardado = { estado: 'pendiente', hora: s.ui.guardado.hora }
      }),

    actualizarCara: (caraId, patch) =>
      set((s) => {
        const c = s.biblioteca.caras[caraId]
        if (!c) return
        Object.assign(c, patch)
        c.actualizado = ahora()
        s.sucios.add(caraId)
        tocar(s)
      }),

    aplicarProps: (caraId, valores, alcance) => {
      let n = 0
      set((s) => {
        const ids = carasEnAlcance(s.biblioteca, caraId, alcance)
        if (ids.length > 1) apilar(s, 'Aplicar propiedades')
        for (const id of ids) {
          const c = s.biblioteca.caras[id]
          if (!c) continue
          c.props = { ...c.props, ...clonar(valores) }
          if (valores.margenes) c.props.margenes = { ...valores.margenes }
          c.actualizado = ahora()
          s.sucios.add(id)
          n++
        }
        tocar(s)
      })
      return n
    },

    setModo: (caraId, modo, altoBloqueadoMm) =>
      set((s) => {
        const c = s.biblioteca.caras[caraId]
        if (!c) return
        c.modo = modo
        if (modo === 'paginado') c.altoBloqueadoMm = altoBloqueadoMm
        else delete c.altoBloqueadoMm
        s.sucios.add(caraId)
        tocar(s)
      }),

    guardarNota: (caraId, nota) =>
      set((s) => {
        const c = s.biblioteca.caras[caraId]
        if (!c) return
        c.notas[nota.id] = nota
        s.sucios.add(caraId)
        tocar(s)
      }),
    borrarNota: (caraId, notaId) =>
      set((s) => {
        const c = s.biblioteca.caras[caraId]
        if (!c) return
        delete c.notas[notaId]
        s.sucios.add(caraId)
        tocar(s)
      }),
    guardarHilo: (caraId, hilo) =>
      set((s) => {
        const c = s.biblioteca.caras[caraId]
        if (!c) return
        c.comentarios[hilo.id] = hilo
        s.sucios.add(caraId)
        tocar(s)
      }),
    borrarHilo: (caraId, hiloId) =>
      set((s) => {
        const c = s.biblioteca.caras[caraId]
        if (!c) return
        delete c.comentarios[hiloId]
        s.sucios.add(caraId)
        tocar(s)
      }),
    agregarTrazo: (caraId, t) =>
      set((s) => {
        const c = s.biblioteca.caras[caraId]
        if (!c) return
        c.tinta.push(t)
        s.sucios.add(caraId)
        tocar(s)
      }),
    borrarTrazos: (caraId, ids) =>
      set((s) => {
        const c = s.biblioteca.caras[caraId]
        if (!c) return
        if (!ids) apilar(s, 'Borrar dibujo')
        c.tinta = ids ? c.tinta.filter((t) => !ids.includes(t.id)) : []
        s.sucios.add(caraId)
        tocar(s)
      }),

    marcarGuardado: (estado, mensaje) =>
      set((s) => {
        s.ui.guardado = { estado, hora: estado === 'guardado' ? ahora() : s.ui.guardado.hora, mensaje }
      }),

    limpiarSucios: (ids, estructura) =>
      set((s) => {
        ids.forEach((id) => s.sucios.delete(id))
        if (estructura) s.estructuraSucia = false
      }),

    deshacerEstructura: () => {
      const s0 = get()
      const e = s0.historial[s0.historial.length - 1]
      if (!e) return false
      set((s) => {
        const actual: EntradaHistorial = { etiqueta: e.etiqueta, biblioteca: clonar(base(s.biblioteca)), contenidos: { ...base(s.contenidos) }, hora: e.hora }
        s.historial.pop()
        s.rehacerPila.push(actual)
        restaurarEntrada(s, e)
      })
      get().avisar(`Deshecho: ${e.etiqueta}`, 'info')
      return true
    },

    setMeta: (patch) =>
      set((s) => {
        Object.assign(s.biblioteca.meta, patch)
        tocar(s)
      }),

    rehacerEstructura: () => {
      const s0 = get()
      const e = s0.rehacerPila[s0.rehacerPila.length - 1]
      if (!e) return false
      set((s) => {
        const actual: EntradaHistorial = { etiqueta: e.etiqueta, biblioteca: clonar(base(s.biblioteca)), contenidos: { ...base(s.contenidos) }, hora: Date.now() }
        s.rehacerPila.pop()
        s.historial.push(actual)
        restaurarEntrada(s, e)
      })
      get().avisar(`Rehecho: ${e.etiqueta}`, 'info')
      return true
    },
  })),
)

function restaurarEntrada(s: Estado, e: EntradaHistorial) {
  const antes = new Set(Object.keys(s.biblioteca.caras))
  const contAntes = base(s.contenidos)
  s.biblioteca = clonar(e.biblioteca)
  // Solo vuelve el texto de las caras que reaparecen. Las que siguen existiendo conservan lo que
  // escribiste después (ningún cambio de estructura toca el texto; antes, deshacer «Crear hoja»
  // devolvía todas las caras a como estaban en ese momento).
  for (const id of Object.keys(s.biblioteca.caras)) {
    if (!antes.has(id)) {
      s.contenidos[id] = e.contenidos[id] ?? clonar(DOC_VACIO)
      s.versiones[id] = (s.versiones[id] ?? 0) + 1
    } else if (contAntes[id] === undefined) s.contenidos[id] = clonar(DOC_VACIO)
    s.sucios.add(id)
  }
  for (const id of antes) if (!s.biblioteca.caras[id]) {
    delete s.contenidos[id]
    s.sucios.add(id)
  }
  if (s.ui.cuadernoId && !s.biblioteca.cuadernos[s.ui.cuadernoId]) s.ui.cuadernoId = primerCuadernoDe(s.biblioteca)
  if (s.ui.caraActivaId && !s.biblioteca.caras[s.ui.caraActivaId])
    s.ui.caraActivaId = s.ui.cuadernoId ? primeraCaraDeCuaderno(s.biblioteca, s.ui.cuadernoId) : null
  tocar(s)
}

export const getStore = () => useStore.getState()

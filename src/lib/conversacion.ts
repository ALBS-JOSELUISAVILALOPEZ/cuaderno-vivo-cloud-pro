import { defVersion, VERSION_DEFECTO } from './protocolo'
import { leerClave, escribirClave } from './storage'

/**
 * Conversación con la IA: preguntas libres, con o sin tus apuntes como contexto, con modos de
 * tutor. La conversación vive en este equipo; «Pasar a la cara» la deja en tus hojas.
 */

export type ModoTutor = 'libre' | 'explicame' | 'preguntame' | 'protocolo' | 'entrevista' | 'feynman'

export const MODOS_TUTOR: { id: ModoTutor; nombre: string; detalle: string; pista: string }[] = [
  { id: 'libre', nombre: 'Pregunta libre', detalle: 'Preguntas lo que quieras y la IA responde.', pista: 'Escribe tu pregunta…' },
  { id: 'explicame', nombre: 'Explícame (tema nuevo)', detalle: 'Para temas que no sabes (p. ej. SQL desde cero): explica en pasos cortos y te pregunta para ver si entendiste.', pista: 'Ej.: Quiero aprender SQL desde cero' },
  { id: 'preguntame', nombre: 'Pregúntame primero (ya lo sé)', detalle: 'Para temas que ya sabes (inglés, Excel, Power BI): te pide explicarlo con tus palabras y sube de nivel hasta encontrar dónde fallas.', pista: 'Ej.: Excel: BUSCARV y BUSCARX' },
  { id: 'protocolo', nombre: 'Explicación en 6 partes', detalle: 'Responde con tu protocolo de 6 partes y termina con una pregunta de control.', pista: 'Ej.: Explícame la CTS' },
  { id: 'entrevista', nombre: 'Entrevista simulada', detalle: 'La IA es el entrevistador de RR. HH.: una pregunta a la vez, y después de cada respuesta te dice qué mejorar.', pista: 'Ej.: Entrevista de analista de compensaciones (teoría) o de Excel y SQL (herramientas)' },
  { id: 'feynman', nombre: 'Técnica Feynman', detalle: 'Tú explicas el tema como a un niño; la IA pregunta donde hay huecos y al final te dice qué repasar.', pista: 'Ej.: Te explico qué es la gratificación' },
]

export type ContextoConv = 'ninguno' | 'seleccion' | 'cara' | 'hoja' | 'cuaderno' | 'libro' | 'tomo' | 'global'

export interface Citado {
  texto: string
  caraId: string
}

export interface Mensaje {
  id: string
  rol: 'yo' | 'ia'
  texto: string
  hora: number
  /** Nombre de la IA que respondió. */
  ia?: string
  citado?: Citado
}

export interface Conversacion {
  id: string
  titulo: string
  creada: number
  modo: ModoTutor
  mensajes: Mensaje[]
}

const BASE =
  'Eres el tutor personal de un profesional de RR. HH. de Perú (legislación laboral peruana, planillas, administración de personal, gestión del talento, Oracle HCM, SAP, Excel, Power BI, SQL, PL/SQL). Su nivel real: Excel y Power BI intermedio, SQL básico; no lo infles. Escribe en español claro y háblale de tú. Si das una cifra, plazo o norma que pueda haber cambiado, agrega «(verifica)». Funciones de Excel: en español y entre paréntesis en inglés.'

function instruccionModo(modo: ModoTutor, versionProtocolo?: string): string {
  switch (modo) {
    case 'explicame':
      return 'Modo «Explícame»: el tema es nuevo para él. Enséñalo desde cero en pasos cortos (máximo 12 líneas por mensaje), con un ejemplo cotidiano y uno de RR. HH. Termina cada mensaje con UNA pregunta corta para comprobar que entendió y espera su respuesta antes de avanzar. Si responde mal, explícalo de otra forma; si responde bien, pasa al siguiente paso.'
    case 'preguntame':
      return 'Modo «Pregúntame primero»: él ya sabe algo del tema. No expliques al inicio: pídele que lo explique con sus palabras. Evalúa su respuesta (qué está bien, qué falta, qué está mal) y hazle una pregunta un nivel más difícil. Sube de nivel (básico → intermedio → avanzado → experto) hasta que falle; cuando falle, enséñale ese punto con un ejemplo y vuelve a preguntar en ese nivel. Una pregunta a la vez. Empieza cada mensaje con el nivel actual entre corchetes, por ejemplo [Nivel: intermedio].'
    case 'protocolo': {
      const v = defVersion(versionProtocolo ?? VERSION_DEFECTO)
      return `Modo «Explicación en 6 partes»: responde usando este protocolo, con cada parte como título (##) en este orden:\n${v.partes.map((p) => `${p.num} ${p.titulo}`).join('\n')}\nEn la parte de implementación incluye: ${v.filas.map((f) => f.etiqueta).join(', ')}. No inventes normas ni cifras. Al final agrega «**Pregunta de control:**» con una sola pregunta para comprobar que entendió, y espera su respuesta; cuando responda, corrígela.`
    }
    case 'entrevista':
      return 'Modo «Entrevista simulada»: eres el entrevistador de un proceso de selección (RR. HH.: administración de personal, recursos humanos, gestión del talento; o herramientas: Excel, Power BI, SQL, PL/SQL, SAP, Oracle HCM, Talana, según lo que él pida). Haz UNA pregunta a la vez, como en una entrevista real (también preguntas de casos y de comportamiento). Después de cada respuesta: puntaje del 1 al 5, qué estuvo bien, qué mejorar, y cómo lo diría un candidato fuerte (2 a 4 líneas); luego haz la siguiente pregunta.'
    case 'feynman':
      return 'Modo «Técnica Feynman»: él te explicará un tema como si tú fueras un niño de 12 años. Responde como ese niño curioso: haz preguntas sencillas justo donde su explicación use jerga, salte pasos o tenga huecos (máximo 2 preguntas por mensaje). Cuando él diga que terminó, dale un resumen: qué explicó bien, qué huecos encontraste y qué debería repasar.'
    default:
      return 'Responde su pregunta de forma directa y útil. Si la pregunta es amplia, da primero la respuesta corta y luego el detalle.'
  }
}

const etiqueta = (m: Mensaje) => (m.rol === 'yo' ? 'Alumno' : 'Tutor')
export const LIMITE_CHARLA = 40_000

/** Arma el pedido a la IA con el modo, los apuntes, lo citado y la conversación (lo más reciente si es muy larga). */
export function instruccionConversacion(o: { modo: ModoTutor; mensajes: Mensaje[]; material?: string; versionProtocolo?: string; internet?: boolean }): string {
  const partes: string[] = [BASE, instruccionModo(o.modo, o.versionProtocolo)]
  if (o.internet) partes.push('Puedes buscar en internet para responder; prefiere fuentes oficiales (gob.pe, SUNAFIL, MTPE, documentación de Oracle, Microsoft, SAP) y menciona de dónde sale cada dato.')
  if (o.material?.trim())
    partes.push(`Estos son sus APUNTES (marcados [C1], [C2]…). Úsalos como base y, si dices algo que no está en ellos, aclara que viene de ti.\nAPUNTES:\n"""\n${o.material.trim()}\n"""`)
  // lo más reciente cabe entero; lo antiguo se omite si no cabe
  const lineas: string[] = []
  let largo = 0
  for (let i = o.mensajes.length - 1; i >= 0; i--) {
    const m = o.mensajes[i]
    const cita = m.citado ? `\n(Citó de sus apuntes: «${m.citado.texto.slice(0, 4000)}»)` : ''
    const l = `${etiqueta(m)}: ${m.texto}${cita}`
    if (largo + l.length > LIMITE_CHARLA && lineas.length) {
      lineas.unshift('(mensajes anteriores omitidos por largo)')
      break
    }
    lineas.unshift(l)
    largo += l.length
  }
  partes.push(`CONVERSACIÓN:\n${lineas.join('\n\n')}`)
  partes.push('Responde como Tutor al último mensaje del Alumno. Usa Markdown sencillo (## títulos, viñetas, **negrita**, tablas o bloques de código si ayudan). No repitas la conversación ni escribas «Tutor:» al inicio.')
  return partes.join('\n\n')
}

/** Título de una conversación: su primera pregunta, corta. */
export function tituloDe(mensajes: Mensaje[]): string {
  const p = mensajes.find((m) => m.rol === 'yo')?.texto.replace(/\s+/g, ' ').trim() ?? ''
  return p ? (p.length > 60 ? p.slice(0, 59) + '…' : p) : 'Conversación nueva'
}

/* ------------------------------------------------------------------ HTML seguro */

const PERMITIDAS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'CODE', 'PRE', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'A', 'HR', 'SUP', 'SUB'])
const QUITAR = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'LINK', 'META', 'BASE', 'NOSCRIPT', 'IMG', 'VIDEO', 'AUDIO', 'SOURCE'])

/** Deja solo etiquetas de texto seguras (sin scripts, estilos, eventos ni enlaces javascript:). */
export function sanearHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]*>/g, '')
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const limpiar = (n: Element) => {
    for (const h of Array.from(n.children)) {
      if (QUITAR.has(h.tagName)) {
        h.remove()
        continue
      }
      limpiar(h)
      if (!PERMITIDAS.has(h.tagName)) {
        h.replaceWith(...Array.from(h.childNodes))
        continue
      }
      for (const at of Array.from(h.attributes)) {
        const ok = h.tagName === 'A' && at.name === 'href' && /^https?:\/\//i.test(at.value.trim())
        if (!ok) h.removeAttribute(at.name)
      }
      if (h.tagName === 'A') {
        h.setAttribute('target', '_blank')
        h.setAttribute('rel', 'noopener noreferrer')
      }
    }
  }
  limpiar(doc.body)
  return doc.body.innerHTML
}

/* ------------------------------------------------------------------ estado (panel) */

export const MAX_CONVERSACIONES = 30
export const MAX_MENSAJES = 300

interface Guardado {
  actual: string | null
  lista: Conversacion[]
}

let abierto = false
let datos: Guardado = { actual: null, lista: [] }
let cargado = false
const oyentes = new Set<() => void>()
let version = 0
const avisar = () => {
  version++
  oyentes.forEach((f) => f())
}
export const suscribirConversacion = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}
export const versionConversacion = () => version
export const panelAbierto = () => abierto

/** Texto que se cita al abrir (lo seleccionado en la hoja). */
let citaPendiente: Citado | null = null
export const tomarCita = () => {
  const c = citaPendiente
  citaPendiente = null
  return c
}

export async function cargarConversaciones(): Promise<void> {
  if (cargado) return
  const g = await leerClave<Guardado>('ia:conversaciones').catch(() => undefined)
  if (cargado) return
  if (g && Array.isArray(g.lista)) {
    // si ya empezaste a escribir antes de que terminara de cargar, se juntan (no se pierde nada)
    const previas = g.lista.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.mensajes))
    const nuevas = datos.lista.filter((c) => !previas.some((p) => p.id === c.id))
    datos = { actual: datos.actual ?? g.actual ?? null, lista: [...nuevas, ...previas].slice(0, MAX_CONVERSACIONES) }
  }
  cargado = true
  if (porGuardar) guardar()
  else avisar()
}

let espera: ReturnType<typeof setTimeout> | null = null
let porGuardar = false
function guardar() {
  avisar()
  // antes de leer lo guardado no se escribe (se borrarían las conversaciones anteriores)
  if (!cargado) {
    porGuardar = true
    return
  }
  porGuardar = false
  if (espera) clearTimeout(espera)
  espera = setTimeout(() => {
    espera = null
    void escribirClave('ia:conversaciones', datos).catch(() => undefined)
  }, 300)
}

export function abrirConversacion(cita?: Citado | null) {
  abierto = true
  if (cita?.texto.trim()) citaPendiente = { texto: cita.texto.trim().slice(0, 8000), caraId: cita.caraId }
  void cargarConversaciones()
  avisar()
}
export function cerrarConversacion() {
  abierto = false
  avisar()
}

export const conversaciones = () => datos.lista
export const conversacionActual = (): Conversacion | null => datos.lista.find((c) => c.id === datos.actual) ?? null

export function nuevaConversacion(modo: ModoTutor, id: string): Conversacion {
  const c: Conversacion = { id, titulo: 'Conversación nueva', creada: Date.now(), modo, mensajes: [] }
  // una conversación vacía anterior se reemplaza (no se llena la lista de vacías)
  datos = { actual: c.id, lista: [c, ...datos.lista.filter((x) => x.mensajes.length)].slice(0, MAX_CONVERSACIONES) }
  guardar()
  return c
}

export function elegirConversacion(id: string) {
  if (!datos.lista.some((c) => c.id === id)) return
  datos = { ...datos, actual: id }
  guardar()
}

export function cambiarConversacion(id: string, f: (c: Conversacion) => Conversacion) {
  datos = {
    ...datos,
    lista: datos.lista.map((c) => {
      if (c.id !== id) return c
      const n = f(c)
      return { ...n, mensajes: n.mensajes.slice(-MAX_MENSAJES), titulo: n.titulo === 'Conversación nueva' || !n.titulo ? tituloDe(n.mensajes) : n.titulo }
    }),
  }
  guardar()
}

export function borrarConversacion(id: string) {
  datos = { actual: datos.actual === id ? null : datos.actual, lista: datos.lista.filter((c) => c.id !== id) }
  guardar()
}

/** Para pruebas: vuelve al estado inicial. */
export function _reiniciarConversaciones(cargadoInicial = true) {
  abierto = false
  datos = { actual: null, lista: [] }
  cargado = cargadoInicial
  porGuardar = false
  citaPendiente = null
}

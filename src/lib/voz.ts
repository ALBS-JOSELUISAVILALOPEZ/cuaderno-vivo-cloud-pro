/** Dictado por voz y lectura en voz alta con las herramientas del propio navegador (sin servidor). */

interface ResultadoVoz {
  isFinal: boolean
  0: { transcript: string }
}
interface EventoVoz {
  resultIndex: number
  results: ArrayLike<ResultadoVoz>
}
interface Reconocedor {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: EventoVoz) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type Ctor = new () => Reconocedor

function ctor(): Ctor | null {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const hayDictado = () => !!ctor()
export const hayLectura = () => typeof window !== 'undefined' && 'speechSynthesis' in window

let actual: Reconocedor | null = null

/** Empieza a dictar; cada frase terminada llega a `alTexto`. Devuelve una función para parar. */
export function dictar(alTexto: (t: string) => void, alTerminar: (error?: string) => void): (() => void) | null {
  const C = ctor()
  if (!C) return null
  actual?.stop()
  const r = new C()
  r.lang = 'es-PE'
  r.continuous = true
  r.interimResults = false
  r.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]
      if (res.isFinal) alTexto(res[0].transcript.trim())
    }
  }
  r.onerror = (e) => alTerminar(e.error === 'not-allowed' ? 'El navegador no dio permiso para usar el micrófono.' : e.error === 'no-speech' ? undefined : `Dictado: ${e.error}`)
  r.onend = () => {
    if (actual === r) actual = null
    alTerminar()
  }
  actual = r
  r.start()
  return () => r.stop()
}

/** Preferencias de lectura (Leer en voz alta…). */
export interface PrefVoz {
  /** voiceURI de la voz elegida; vacío = la primera en español. */
  voz: string
  velocidad: number
  volumen: number
  tono: number
}
export const PREF_VOZ: PrefVoz = { voz: '', velocidad: 1, volumen: 1, tono: 1 }

let pref: PrefVoz = { ...PREF_VOZ }
export const prefVoz = () => pref
export function fijarPrefVoz(p: Partial<PrefVoz>) {
  pref = { ...pref, ...p }
}

export const vocesDisponibles = (): SpeechSynthesisVoice[] => (hayLectura() ? speechSynthesis.getVoices() : [])

// Nombres de voces de Windows, Edge, Chrome, macOS y Android en español (los navegadores no dicen si es de mujer o de hombre).
const MUJERES = /female|mujer|helena|sabina|laura|elvira|dalia|camila|paloma|elena|m[oó]nica|paulina|luc[ií]a|ximena|salom[eé]|valentina|larissa|sof[ií]a|francisca|catalina|renata|karla|marta|beatriz|mar[ií]a|abril|irene|triana|vera|estrella|esperanza|tatiana|yolanda|andrea|teresa|isabela|google español/i
const HOMBRES = /\bmale\b|hombre|pablo|ra[uú]l|jorge|[aá]lvaro|alonso|gonzalo|jos[eé]|emilio|mateo|gerardo|tom[aá]s|lorenzo|diego|juan|carlos|andr[eé]s|\balex\b|mario|sergio|sa[uú]l|nicol[aá]s|ricardo|rodrigo|liberto|arnau|dar[ií]o|federico|guillermo|jaime|manuel|luciano|enrique|eduardo|mart[ií]n/i

/** Mujer u hombre según el nombre de la voz (null si no se sabe). */
export function generoDeVoz(v: SpeechSynthesisVoice): 'mujer' | 'hombre' | null {
  if (/female/i.test(v.name)) return 'mujer'
  if (HOMBRES.test(v.name)) return 'hombre'
  if (MUJERES.test(v.name)) return 'mujer'
  return null
}

function vozElegida(): SpeechSynthesisVoice | undefined {
  const voces = vocesDisponibles()
  return (
    (pref.voz ? voces.find((v) => v.voiceURI === pref.voz) : undefined) ??
    voces.find((v) => v.lang === 'es-PE') ??
    voces.find((v) => v.lang.startsWith('es-4')) ??
    voces.find((v) => v.lang.startsWith('es'))
  )
}

export type EstadoVoz = 'parado' | 'leyendo' | 'pausado'
let estado: EstadoVoz = 'parado'
const oyentes = new Set<() => void>()
function fijarEstado(e: EstadoVoz) {
  if (estado === e) return
  estado = e
  oyentes.forEach((f) => f())
}
export const estadoVoz = () => estado
export function suscribirVoz(f: () => void) {
  oyentes.add(f)
  return () => {
    oyentes.delete(f)
  }
}
let lectura = 0

/** Lee un texto en voz alta con la voz, velocidad, volumen y tono elegidos. */
export function leerEnVoz(texto: string, alTerminar?: () => void, ajustes: Partial<PrefVoz> = {}): boolean {
  if (!hayLectura() || !texto.trim()) return false
  speechSynthesis.cancel()
  const p = { ...pref, ...ajustes }
  const voz = vozElegida()
  // Frases cortas: algunos navegadores cortan textos largos.
  const trozos = (texto.replace(/\s+/g, ' ').match(/[^.!?¿¡]{1,220}[.!?]?/g) ?? [texto]).map((t) => t.trim()).filter(Boolean)
  const esta = ++lectura
  trozos.forEach((t, i) => {
    const u = new SpeechSynthesisUtterance(t)
    u.lang = voz?.lang ?? 'es-PE'
    if (voz) u.voice = voz
    u.rate = p.velocidad
    u.volume = p.volumen
    u.pitch = p.tono
    if (i === trozos.length - 1)
      u.onend = () => {
        if (esta !== lectura) return
        fijarEstado('parado')
        alTerminar?.()
      }
    speechSynthesis.speak(u)
  })
  fijarEstado('leyendo')
  return true
}

export function pararVoz() {
  lectura++
  if (hayLectura()) speechSynthesis.cancel()
  fijarEstado('parado')
}
export function pausarVoz() {
  if (!hayLectura() || estado !== 'leyendo') return
  speechSynthesis.pause()
  fijarEstado('pausado')
}
export function reanudarVoz() {
  if (!hayLectura() || estado !== 'pausado') return
  speechSynthesis.resume()
  fijarEstado('leyendo')
}

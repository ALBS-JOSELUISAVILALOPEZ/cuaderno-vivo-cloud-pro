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

/** Lee un texto en voz alta (voz en español si existe). */
export function leerEnVoz(texto: string, alTerminar?: () => void): boolean {
  if (!hayLectura() || !texto.trim()) return false
  speechSynthesis.cancel()
  const voces = speechSynthesis.getVoices()
  const voz = voces.find((v) => v.lang === 'es-PE') ?? voces.find((v) => v.lang.startsWith('es-4')) ?? voces.find((v) => v.lang.startsWith('es'))
  // Frases cortas: algunos navegadores cortan textos largos.
  const trozos = texto.replace(/\s+/g, ' ').match(/[^.!?¿¡]{1,220}[.!?]?/g) ?? [texto]
  trozos.forEach((t, i) => {
    const u = new SpeechSynthesisUtterance(t.trim())
    u.lang = voz?.lang ?? 'es-PE'
    if (voz) u.voice = voz
    u.rate = 1
    if (i === trozos.length - 1 && alTerminar) u.onend = alTerminar
    speechSynthesis.speak(u)
  })
  return true
}

export function pararVoz() {
  if (hayLectura()) speechSynthesis.cancel()
}

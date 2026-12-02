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
  /** voiceURI de la voz elegida; vacío = automática según el idioma del texto. */
  voz: string
  velocidad: number
  volumen: number
  tono: number
  /** Voz preferida para cada idioma («es», «en»…) cuando la voz es automática. */
  vozPorIdioma?: Record<string, string>
  /** Acento de cada idioma («en» → «en-US»); se usa si no elegiste una voz exacta. */
  acento?: Record<string, string>
  /** Voz de mujer u hombre para cada idioma; se usa si no elegiste una voz exacta. */
  generoPorIdioma?: Record<string, 'mujer' | 'hombre'>
}
export const PREF_VOZ: PrefVoz = { voz: '', velocidad: 1, volumen: 1, tono: 1 }

let pref: PrefVoz = { ...PREF_VOZ }
export const prefVoz = () => pref
export function fijarPrefVoz(p: Partial<PrefVoz>) {
  pref = { ...pref, ...p }
  avisarLectura()
}

export const vocesDisponibles = (): SpeechSynthesisVoice[] => (hayLectura() ? speechSynthesis.getVoices() : [])

// Nombres de voces de Windows, Edge, Chrome, macOS y Android (los navegadores no dicen si es de mujer o de hombre).
const MUJERES =
  /female|mujer|helena|sabina|laura|elvira|dalia|camila|paloma|elena|m[oó]nica|paulina|luc[ií]a|ximena|salom[eé]|valentina|larissa|sof[ií]a|francisca|catalina|renata|karla|marta|beatriz|mar[ií]a|abril|irene|triana|vera|estrella|esperanza|tatiana|yolanda|andrea|teresa|isabela|google español|\bava\b|emma|jenny|aria\b|michelle|sonia|libby|natasha|samantha|zira|susan|hazel|karen|moira|tessa|fiona|allison|nancy|\bjane\b|\bsara\b|amber|ashley|cora|elizabeth|ana\b|clara|francisca|thalita|vit[oó]ria|denise|vivienne|seraphina|amala|katja|isabella|elsa|google us english|google uk english female/i
const HOMBRES =
  /\bmale\b|hombre|pablo|ra[uú]l|jorge|[aá]lvaro|alonso|gonzalo|jos[eé]|emilio|mateo|gerardo|tom[aá]s|lorenzo|diego|juan|carlos|andr[eé]s|\balex\b|mario|sergio|sa[uú]l|nicol[aá]s|ricardo|rodrigo|liberto|arnau|dar[ií]o|federico|guillermo|jaime|manuel|luciano|enrique|eduardo|mart[ií]n|\bguy\b|andrew|brian|christopher|\beric\b|roger|steffan|\bryan\b|thomas|david|\bmark\b|george|daniel|james|william|liam|davis|\btony\b|jason|antonio|henri|remy|florian|conrad|killian|giuseppe|diego/i

/** Mujer u hombre según el nombre de la voz (null si no se sabe). */
export function generoDeVoz(v: SpeechSynthesisVoice): 'mujer' | 'hombre' | null {
  if (/\bfemale\b/i.test(v.name)) return 'mujer'
  if (/\bmale\b/i.test(v.name)) return 'hombre'
  if (MUJERES.test(v.name)) return 'mujer'
  if (HOMBRES.test(v.name)) return 'hombre'
  return null
}

/** Voces que leen bien varios idiomas con el mismo acento (p. ej. las «Multilingual» de Edge). */
export const esMultilingue = (v: SpeechSynthesisVoice) => /multiling/i.test(v.name)
/** «es», «en», «pt»… */
export const idiomaDeVoz = (v: SpeechSynthesisVoice) => v.lang.slice(0, 2).toLowerCase()

export const NOMBRES_IDIOMA: Record<string, string> = {
  es: 'Español',
  en: 'Inglés',
  pt: 'Portugués',
  fr: 'Francés',
  it: 'Italiano',
  de: 'Alemán',
  ru: 'Ruso',
  ko: 'Coreano',
  ja: 'Japonés',
  zh: 'Chino',
  ar: 'Árabe',
  hi: 'Hindi',
  nl: 'Neerlandés',
  pl: 'Polaco',
  tr: 'Turco',
}

const PALABRAS: Record<string, RegExp> = {
  es: /\b(el|la|los|las|de|del|que|y|en|un|una|por|para|con|se|es|al|lo|su|como|más|pero|sus|le|ya|o|este|sí|porque|esta|entre|cuando|muy|sin|sobre|también|me|hasta|hay|donde|quien|desde|todo|nos|durante|todos|uno|les|ni|contra|otros|ese|eso|ante|ellos|e|esto|mí|antes|algunos|qué|unos|yo|otro|otras|otra|él|tanto|esa|estos|mucho|quienes|nada|muchos|cual|poco|ella|estar|estas|algunas|algo|nosotros)\b/g,
  en: /\b(the|of|and|to|in|is|you|that|it|he|was|for|on|are|as|with|his|they|at|be|this|have|from|or|one|had|by|word|but|not|what|all|were|we|when|your|can|said|there|use|an|each|which|she|do|how|their|if|will|up|other|about|out|many|then|them|these|so|some|her|would|make|like|him|into|time|has|look|two|more|write|go|see|number|no|way|could|people|my|than|first|been|call|who|its|now|find|long|down|day|did|get|come|made|may|part)\b/g,
  pt: /\b(o|a|os|as|de|do|da|dos|das|que|e|em|um|uma|para|com|não|por|mais|se|no|na|nos|nas|como|mas|foi|ao|ele|ela|são|seu|sua|ou|quando|muito|já|também|só|pelo|pela|até|isso|entre|depois|sem|mesmo|aos|seus|quem|nas|me|esse|eles|você|essa|num|nem|suas|meu|às|minha|numa|pelos|elas|qual|nós|lhe|deles|essas|esses|pelas|este|dele|tu|te|vocês|vos|lhes|meus|minhas|teu|tua|teus|tuas|nosso|nossa|nossos|nossas|dela|delas|esta|estes|estas|aquele|aquela|aqueles|aquelas|isto|aquilo|estou|está|estamos|estão)\b/g,
  fr: /\b(le|la|les|de|des|du|et|à|un|une|il|elle|est|en|que|qui|dans|ce|pas|pour|sur|au|avec|se|ne|son|sa|ses|plus|par|nous|vous|ils|elles|mais|ou|comme|tout|aux|cette|été|être|fait|leur|leurs|sont|ont|y|bien|aussi)\b/g,
  it: /\b(il|lo|la|i|gli|le|di|del|della|che|e|è|in|un|una|per|con|non|si|al|alla|dei|delle|come|più|ma|sono|ha|anche|nel|nella|questo|questa|quando|molto|essere|fatto|loro|tutto|dove|perché)\b/g,
  de: /\b(der|die|das|und|ist|nicht|ein|eine|zu|den|dem|von|mit|sich|des|auf|für|im|auch|es|an|als|wie|noch|nach|bei|aus|wird|hat|sind|oder|aber|vor|zur|zum|wenn|nur|dass|kann|sie|wir|ich|er)\b/g,
}

/** Idioma de un texto («es», «en», «pt», «fr», «it», «de»), por sus palabras más comunes. */
export function detectarIdioma(texto: string): string {
  const muestra = texto.slice(0, 4000).toLowerCase()
  let mejor = 'es'
  let max = 0
  for (const [id, re] of Object.entries(PALABRAS)) {
    const n = muestra.match(re)?.length ?? 0
    if (n > max) {
      max = n
      mejor = id
    }
  }
  return mejor
}

/** Nombre del país o región de un acento («en-US» → «Estados Unidos»). */
export const REGIONES: Record<string, string> = {
  'en-US': 'Estados Unidos',
  'en-GB': 'Reino Unido',
  'en-AU': 'Australia',
  'en-CA': 'Canadá',
  'en-IN': 'India',
  'en-IE': 'Irlanda',
  'en-NZ': 'Nueva Zelanda',
  'en-ZA': 'Sudáfrica',
  'en-SG': 'Singapur',
  'en-PH': 'Filipinas',
  'es-PE': 'Perú',
  'es-MX': 'México',
  'es-ES': 'España',
  'es-US': 'Estados Unidos',
  'es-419': 'Latinoamérica',
  'es-AR': 'Argentina',
  'es-CO': 'Colombia',
  'es-CL': 'Chile',
  'es-VE': 'Venezuela',
  'es-EC': 'Ecuador',
  'es-BO': 'Bolivia',
  'es-UY': 'Uruguay',
  'pt-BR': 'Brasil',
  'pt-PT': 'Portugal',
  'fr-FR': 'Francia',
  'fr-CA': 'Canadá',
}
/** «en_US» o «en-us» → «en-US». */
export const normalizarLang = (l: string) => {
  const [a, b] = l.replace('_', '-').split('-')
  return b ? `${a.toLowerCase()}-${b.length === 2 ? b.toUpperCase() : b}` : a.toLowerCase()
}
/** Acentos que tienen voz en este navegador para un idioma, con su nombre. */
export function acentosDe(idioma: string, voces = vocesDisponibles()): { lang: string; nombre: string }[] {
  const vistos = [...new Set(voces.filter((v) => idiomaDeVoz(v) === idioma && !esMultilingue(v)).map((v) => normalizarLang(v.lang)))]
  return vistos.map((lang) => ({ lang, nombre: REGIONES[lang] ?? lang })).sort((a, z) => a.nombre.localeCompare(z.nombre, 'es'))
}

const LANG_DE: Record<string, string> = { es: 'es-PE', en: 'en-US', pt: 'pt-BR', fr: 'fr-FR', it: 'it-IT', de: 'de-DE', ru: 'ru-RU', ko: 'ko-KR', ja: 'ja-JP', zh: 'zh-CN', ar: 'ar-SA', hi: 'hi-IN', nl: 'nl-NL', pl: 'pl-PL', tr: 'tr-TR' }

/** La mejor voz para un idioma: la que elegiste para ese idioma, o una «Natural» u «Online», o la primera. */
export function mejorVozPara(idioma: string): SpeechSynthesisVoice | undefined {
  const voces = vocesDisponibles()
  const elegida = pref.vozPorIdioma?.[idioma]
  if (elegida) {
    const v = voces.find((x) => x.voiceURI === elegida)
    if (v) return v
  }
  const del = voces.filter((v) => idiomaDeVoz(v) === idioma)
  const acento = pref.acento?.[idioma]
  const genero = pref.generoPorIdioma?.[idioma]
  const lang = (v: SpeechSynthesisVoice) => normalizarLang(v.lang)
  const puntos = (v: SpeechSynthesisVoice) =>
    // lo que elegiste pesa más que todo lo demás
    (acento && lang(v) === acento ? 40 : 0) +
    (genero && generoDeVoz(v) === genero ? 20 : 0) +
    (idioma === 'es' && lang(v) === 'es-PE' ? 8 : 0) +
    (idioma === 'es' && /es-(419|US|MX)/i.test(v.lang) ? 4 : 0) +
    // el inglés, por defecto, con acento de Estados Unidos
    (idioma === 'en' && lang(v) === 'en-US' ? 6 : 0) +
    (/natural|online|neural/i.test(v.name) ? 3 : 0) +
    (v.localService ? 0 : 1)
  return del.sort((a, z) => puntos(z) - puntos(a))[0]
}

/** ¿La voz automática cumple con el acento y el tipo de voz que pediste? (para avisar si no hay) */
export function cumpleEleccion(idioma: string, v: SpeechSynthesisVoice | undefined): { acento: boolean; genero: boolean } {
  const acento = pref.acento?.[idioma]
  const genero = pref.generoPorIdioma?.[idioma]
  return { acento: !acento || (!!v && normalizarLang(v.lang) === acento), genero: !genero || (!!v && generoDeVoz(v) === genero) }
}

function vozPara(idioma: string): SpeechSynthesisVoice | undefined {
  const voces = vocesDisponibles()
  if (pref.voz) {
    const v = voces.find((x) => x.voiceURI === pref.voz)
    if (v) return v
  }
  return mejorVozPara(idioma) ?? voces.find((v) => v.lang.startsWith('es'))
}

// ───────────────────────── Lectura con posición (para el control flotante) ─────────────────────────

export type EstadoVoz = 'parado' | 'leyendo' | 'pausado'

/** Lo que se está leyendo: el texto, por dónde va (letra) y el idioma. */
export interface Lectura {
  estado: EstadoVoz
  texto: string
  /** Posición (en letras) de la palabra que se está leyendo. */
  pos: number
  /** Fin de esa palabra (para resaltarla). */
  finPalabra: number
  idioma: string
  /** Nombre de la voz que está leyendo. */
  voz: string
  /** ¿Se muestra el control flotante? */
  visible: boolean
}

let lec: Lectura = { estado: 'parado', texto: '', pos: 0, finPalabra: 0, idioma: 'es', voz: '', visible: false }
const oyentes = new Set<() => void>()
function avisarLectura() {
  oyentes.forEach((f) => f())
}
function poner(p: Partial<Lectura>) {
  lec = { ...lec, ...p }
  avisarLectura()
  if ('pos' in p || 'texto' in p) recordar()
}

// ───────────────────────── Dónde se quedó la lectura (sobrevive a cerrar la app) ─────────────────────────

const CLAVE_LECTURA = 'cv:lectura'
/** Textos más largos no se guardan (el almacenamiento del navegador es chico). */
const MAX_GUARDADO = 300_000
let temporizador: ReturnType<typeof setTimeout> | null = null
function recordar() {
  if (temporizador) return
  temporizador = setTimeout(() => {
    temporizador = null
    try {
      if (!lec.texto || lec.texto.length > MAX_GUARDADO) return
      localStorage.setItem(CLAVE_LECTURA, JSON.stringify({ texto: lec.texto, pos: lec.pos, idioma: lec.idioma, cuando: Date.now() }))
    } catch {
      /* sin almacenamiento: solo se recuerda mientras la app esté abierta */
    }
  }, 800)
}
/** La última lectura y dónde se quedó (null si terminó o no hay). */
export function lecturaGuardada(): { texto: string; pos: number; idioma: string; cuando: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_LECTURA) || 'null')
    if (!v || typeof v.texto !== 'string' || !Number.isFinite(v.pos)) return null
    return v.pos > 0 && v.pos < v.texto.trim().length ? v : null
  } catch {
    return null
  }
}
/** Un pedacito del texto alrededor de una posición (para mostrar «te quedaste en…»). */
export function fragmentoEn(texto: string, pos: number, largo = 60): string {
  const ini = inicioPalabra(texto, pos)
  let fin = Math.min(texto.length, ini + largo)
  const corte = texto.lastIndexOf(' ', fin)
  if (fin < texto.length && corte > ini + 20) fin = corte
  return texto.slice(ini, fin).replace(/\s+/g, ' ').trim() + (fin < texto.length ? '…' : '')
}
export const lecturaActual = () => lec
export const estadoVoz = () => lec.estado
export function suscribirVoz(f: () => void) {
  oyentes.add(f)
  return () => {
    oyentes.delete(f)
  }
}

/** Muestra u oculta el control flotante de lectura. */
export function mostrarLector(visible = true) {
  poner({ visible })
}

let turno = 0
let enCurso: SpeechSynthesisUtterance | null = null
let alAcabar: (() => void) | undefined

/** Tramos de hasta ~220 letras que terminan en un fin de frase o de línea (algunos navegadores cortan textos largos). */
export function tramosDeLectura(texto: string, desde: number): { ini: number; fin: number }[] {
  const out: { ini: number; fin: number }[] = []
  const n = texto.length
  let i = Math.max(0, desde)
  while (i < n) {
    while (i < n && /\s/.test(texto[i])) i++
    if (i >= n) break
    let fin = Math.min(n, i + 220)
    if (fin < n) {
      const tramo = texto.slice(i, fin)
      let corte = -1
      for (let k = tramo.length - 1; k > 40; k--) {
        const c = tramo[k]
        if (c === '\n' || ('.!?;'.includes(c) && /\s/.test(tramo[k + 1] ?? ' '))) {
          corte = k + 1
          break
        }
      }
      if (corte < 0) {
        const s = tramo.lastIndexOf(' ')
        corte = s > 40 ? s : tramo.length
      }
      fin = i + corte
    }
    // un salto de línea dentro del tramo también corta (cada párrafo se lee aparte)
    const salto = texto.indexOf('\n', i)
    if (salto > i && salto < fin) fin = salto
    out.push({ ini: i, fin })
    i = fin
  }
  return out
}

/** Inicio de la palabra en la que cae una posición. */
export function inicioPalabra(texto: string, pos: number): number {
  let p = Math.max(0, Math.min(pos, texto.length))
  while (p > 0 && !/\s/.test(texto[p - 1])) p--
  return p
}
const finDePalabra = (texto: string, pos: number) => {
  let p = pos
  while (p < texto.length && !/\s/.test(texto[p])) p++
  return p
}

function hablarDesde(desde: number) {
  const esta = ++turno
  if (hayLectura()) speechSynthesis.cancel()
  const texto = lec.texto
  const tramos = tramosDeLectura(texto, desde)
  if (!tramos.length) {
    poner({ estado: 'parado', pos: texto.length, finPalabra: texto.length })
    alAcabar?.()
    return
  }
  const voz = vozPara(lec.idioma)
  poner({ estado: 'leyendo', voz: voz?.name ?? '' })
  let k = 0
  const siguiente = () => {
    if (esta !== turno) return
    if (k >= tramos.length) {
      enCurso = null
      poner({ estado: 'parado', pos: texto.length, finPalabra: texto.length })
      const f = alAcabar
      alAcabar = undefined
      f?.()
      return
    }
    const { ini, fin } = tramos[k++]
    // mismo largo que el original: las posiciones de las palabras coinciden
    const u = new SpeechSynthesisUtterance(texto.slice(ini, fin).replace(/\s/g, ' '))
    u.lang = voz?.lang ?? LANG_DE[lec.idioma] ?? 'es-PE'
    if (voz) u.voice = voz
    u.rate = pref.velocidad
    u.volume = pref.volumen
    u.pitch = pref.tono
    u.onstart = () => {
      if (esta === turno) poner({ pos: ini, finPalabra: finDePalabra(texto, ini) })
    }
    u.onboundary = (e) => {
      if (esta !== turno || (e.name && e.name !== 'word')) return
      const p = ini + e.charIndex
      poner({ pos: p, finPalabra: e.charLength ? p + e.charLength : finDePalabra(texto, p) })
    }
    u.onend = siguiente
    u.onerror = (e) => {
      if (esta !== turno) return
      if (e.error === 'interrupted' || e.error === 'canceled') return
      siguiente()
    }
    enCurso = u
    speechSynthesis.speak(u)
  }
  // tras cancel(), algunos navegadores necesitan un instante antes de volver a hablar
  setTimeout(siguiente, 30)
}

/**
 * Lee un texto desde una posición, con la voz, velocidad, volumen y tono elegidos. Lleva la cuenta
 * de por dónde va (para resaltar la palabra y retomar desde cualquier parte).
 */
export function leerTexto(texto: string, desde = 0, opciones: { idioma?: string; alTerminar?: () => void; mostrar?: boolean } = {}): boolean {
  if (!hayLectura() || !texto.trim()) return false
  alAcabar = opciones.alTerminar
  const p = inicioPalabra(texto, desde)
  poner({ texto, pos: p, finPalabra: finDePalabra(texto, p), idioma: opciones.idioma ?? detectarIdioma(texto), ...(opciones.mostrar !== undefined ? { visible: opciones.mostrar } : {}) })
  hablarDesde(p)
  return true
}

/** Vuelve a cargar la última lectura en el control, en la palabra donde se quedó (sin leerla). */
export function retomarGuardada(): boolean {
  const g = lecturaGuardada()
  if (!g) return false
  const p = inicioPalabra(g.texto, g.pos)
  poner({ texto: g.texto, pos: p, finPalabra: finDePalabra(g.texto, p), idioma: g.idioma || detectarIdioma(g.texto) })
  return true
}

/** Pone un texto en el control (sin leerlo). */
export function cargarTexto(texto: string, idioma?: string) {
  pararVoz()
  poner({ texto, pos: 0, finPalabra: finDePalabra(texto, 0), idioma: idioma ?? detectarIdioma(texto) })
}

/** Sigue leyendo desde otra parte del mismo texto (clic en el texto, aunque sea dentro de una palabra). */
export function irA(pos: number) {
  if (!lec.texto) return
  const p = inicioPalabra(lec.texto, pos)
  if (lec.estado === 'pausado') {
    poner({ pos: p, finPalabra: finDePalabra(lec.texto, p) })
    return
  }
  poner({ pos: p, finPalabra: finDePalabra(lec.texto, p) })
  hablarDesde(p)
}

/** Cambia velocidad, volumen, tono o voz mientras lee: sigue desde la palabra en que iba. */
export function cambiarEnVivo(p: Partial<PrefVoz>) {
  fijarPrefVoz(p)
  if (lec.estado === 'leyendo') hablarDesde(inicioPalabra(lec.texto, lec.pos))
}

/** Lee un texto (sin control de posición): «Probar la voz» y lecturas cortas. */
export function leerEnVoz(texto: string, alTerminar?: () => void, ajustes: Partial<PrefVoz> = {}): boolean {
  if (Object.keys(ajustes).length) fijarPrefVoz(ajustes)
  return leerTexto(texto, 0, { alTerminar })
}

export function pararVoz() {
  turno++
  alAcabar = undefined
  enCurso = null
  if (hayLectura()) speechSynthesis.cancel()
  poner({ estado: 'parado' })
}
/** Pausa: se detiene y recuerda la palabra (retomar con «Seguir» empieza desde ella). */
export function pausarVoz() {
  if (!hayLectura() || lec.estado !== 'leyendo') return
  turno++
  speechSynthesis.cancel()
  poner({ estado: 'pausado' })
}
export function reanudarVoz() {
  if (!hayLectura() || lec.estado !== 'pausado') return
  hablarDesde(inicioPalabra(lec.texto, lec.pos))
}
/** Para que no lo recoja el recolector de basura antes de terminar (algunos navegadores lo hacen). */
export const utteranceEnCurso = () => enCurso

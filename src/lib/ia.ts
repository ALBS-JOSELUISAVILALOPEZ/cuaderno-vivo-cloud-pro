import { leerClave, escribirClave } from './storage'
import { defVersion, VERSION_DEFECTO } from './protocolo'

/**
 * Asistente IA (experimental). Dos caminos:
 * 1) Sin clave: se copia la instrucción, la pegas en Claude y pegas aquí la respuesta.
 * 2) Con tu clave de API guardada en este navegador: la app llama a Claude directamente.
 */
export type AccionIA = 'protocolo' | 'resumir' | 'traducir' | 'preguntas' | 'sencillo'

/** Idiomas a los que se puede traducir. */
export const IDIOMAS: { id: string; nombre: string; nota?: string }[] = [
  { id: 'es-PE', nombre: 'Español (Perú)', nota: 'con los términos laborales de Perú' },
  { id: 'en', nombre: 'Inglés' },
  { id: 'pt-BR', nombre: 'Portugués (Brasil)' },
  { id: 'fr', nombre: 'Francés' },
  { id: 'it', nombre: 'Italiano' },
  { id: 'de', nombre: 'Alemán' },
  { id: 'ru', nombre: 'Ruso' },
  { id: 'ko', nombre: 'Coreano' },
  { id: 'ja', nombre: 'Japonés' },
  { id: 'zh-CN', nombre: 'Chino (simplificado)' },
  { id: 'ar', nombre: 'Árabe' },
  { id: 'hi', nombre: 'Hindi' },
  { id: 'nl', nombre: 'Neerlandés' },
  { id: 'pl', nombre: 'Polaco' },
  { id: 'tr', nombre: 'Turco' },
]

export interface OpcionesIA {
  /** Idioma de destino al traducir (id de IDIOMAS). */
  idioma?: string
}

export const ACCIONES_IA: { id: AccionIA; nombre: string; detalle: string }[] = [
  { id: 'protocolo', nombre: 'Reestructurar en las 6 partes', detalle: 'Reparte tu texto en el protocolo sin inventar contenido.' },
  { id: 'resumir', nombre: 'Resumir', detalle: 'Ideas clave en viñetas, con tus mismas palabras.' },
  { id: 'preguntas', nombre: 'Generar preguntas de repaso', detalle: 'Preguntas y respuestas para estudiar (pasan a Repaso).' },
  { id: 'sencillo', nombre: 'Explicar más sencillo', detalle: 'Versión simple con un ejemplo cotidiano.' },
  { id: 'traducir', nombre: 'Traducir a otro idioma', detalle: 'Inglés, portugués, francés, italiano, alemán, ruso, coreano y más. Conserva formato, cifras y nombres de normas.' },
]

const DEF = defVersion(VERSION_DEFECTO)
const partes = DEF.partes.map((p) => `${p.num} ${p.titulo}`).join('\n')

export function instruccion(accion: AccionIA, texto: string, opciones: OpcionesIA = {}): string {
  const base = 'Trabajas sobre apuntes de estudio de un profesional de RR. HH. en Perú (legislación laboral, nóminas, Oracle HCM, análisis de datos). No inventes datos, cifras ni normas que no estén en el texto. Responde en español salvo que se pida traducir.'
  const cuerpo = `\n\nTEXTO:\n"""\n${texto}\n"""`
  switch (accion) {
    case 'protocolo':
      return `${base}\n\nReparte el TEXTO en estas partes, usando sus mismas frases (puedes reordenarlas, no reescribirlas). Si el texto no trae nada para una parte, deja esa parte vacía. Escribe cada parte con su número al inicio de línea exactamente así:\n${partes}\n\nEn la parte 5 escribe una línea por dimensión con el formato "Dimensión: lineamiento" para: ${DEF.filas.map((f) => f.etiqueta).join(', ')}.\nSi el texto trae preguntas de cierre, escríbelas en la parte 6 (${DEF.pregunta.titulo}), una por línea; si no trae, no escribas la parte 6.${cuerpo}`
    case 'resumir':
      return `${base}\n\nResume el TEXTO en viñetas cortas con las ideas clave, en el mismo orden y con sus mismos términos.${cuerpo}`
    case 'preguntas':
      return `${base}\n\nGenera de 5 a 10 preguntas de repaso sobre el TEXTO. Formato estricto, una por bloque:\nP: pregunta\nR: respuesta breve tomada del texto${cuerpo}`
    case 'sencillo':
      return `${base}\n\nExplica el TEXTO de forma sencilla, como a alguien que recién empieza, y termina con un ejemplo cotidiano (de la casa, el mercado o el trabajo).${cuerpo}`
    case 'traducir': {
      const idioma = IDIOMAS.find((i) => i.id === opciones.idioma) ?? IDIOMAS[1]
      if (idioma.id === 'es-PE') return `Traduce al español de Perú el TEXTO conservando formato y cifras, con los términos laborales que se usan en Perú. Responde solo con la traducción.${cuerpo}`
      return `Traduce al ${idioma.nombre.toLowerCase()} el TEXTO conservando formato (títulos, viñetas, tablas), cifras y fórmulas. Deja entre paréntesis el nombre original en español de las normas peruanas y de los términos legales que no tengan equivalente exacto. Responde solo con la traducción.${cuerpo}`
    }
  }
}

/** Pares pregunta/respuesta de una respuesta con formato "P: … / R: …". */
export function parsearPreguntas(texto: string): { p: string; r: string }[] {
  const out: { p: string; r: string }[] = []
  let actual: { p: string; r: string } | null = null
  for (const l of texto.replace(/\r/g, '').split('\n')) {
    const m = l.match(/^\s*(?:\d+[.)]\s*)?(P|R|Pregunta|Respuesta)\s*[:：]\s*(.*)$/i)
    if (m) {
      const k = m[1][0].toUpperCase()
      if (k === 'P') {
        if (actual) out.push(actual)
        actual = { p: m[2].trim(), r: '' }
      } else if (actual) actual.r = (actual.r ? actual.r + ' ' : '') + m[2].trim()
    } else if (actual && l.trim()) {
      if (actual.r) actual.r += ' ' + l.trim()
      else actual.p += ' ' + l.trim()
    }
  }
  if (actual) out.push(actual)
  return out.filter((x) => x.p)
}

export interface AjustesIA {
  clave: string
}

export const leerAjustesIA = () => leerClave<AjustesIA>('ajustes:ia')
export const guardarAjustesIA = (a: AjustesIA) => escribirClave('ajustes:ia', a)

/** Llama a Claude con la clave del usuario (solo si la configuró). */
export async function pedirAClaude(clave: string, accion: AccionIA, texto: string, opciones: OpcionesIA = {}): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: clave, dangerouslyAllowBrowser: true })
  try {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: accion === 'protocolo' ? 'medium' : 'low' },
      messages: [{ role: 'user', content: instruccion(accion, texto, opciones) }],
    })
    if (r.stop_reason === 'refusal') throw new Error('Claude no quiso responder a este texto. Prueba con otro fragmento.')
    const salida = r.content
      .filter((b): b is Extract<typeof b, { type: 'text' }> => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim()
    if (!salida) throw new Error('La respuesta llegó vacía.')
    if (r.stop_reason === 'max_tokens') return `${salida}\n\n[La respuesta se cortó por largo: usa un fragmento más corto.]`
    return salida
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('La clave de API no es válida. Revísala en Ajustes › IA.')
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('Tu clave no tiene permiso para este modelo.')
    if (e instanceof Anthropic.RateLimitError) throw new Error('Demasiadas solicitudes seguidas. Espera un momento y vuelve a intentar.')
    if (e instanceof Anthropic.APIConnectionError) throw new Error('No hay conexión con Claude (revisa internet).')
    if (e instanceof Anthropic.APIError) throw new Error(`Claude respondió con un error (${e.status ?? 'sin código'}).`)
    throw e
  }
}

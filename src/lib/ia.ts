import type ClaudeT from '@anthropic-ai/sdk'
import { leerClave, escribirClave } from './storage'
import { nube } from './supabase'
import { defVersion, VERSION_DEFECTO } from './protocolo'
import { anotarConsulta, type LimitesUso } from './usoIA'

/**
 * Asistente IA con varias IAs (Claude, ChatGPT, Gemini). Tres caminos:
 * 1) Con las claves guardadas en el servidor (Vercel): la app llama a /api/ia con tu sesión.
 * 2) Con tu clave de API guardada en este navegador: la app llama a la IA directamente.
 * 3) Sin clave: se copia la instrucción, la pegas en la IA y pegas aquí la respuesta.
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

/* ------------------------------------------------------------------ varias IAs */

export type ProveedorIA = 'claude' | 'chatgpt' | 'gemini'
export type Esfuerzo = 'low' | 'medium' | 'high'

export const PROVEEDORES: { id: ProveedorIA; nombre: string; empresa: string; modelo: string; pista: string; pagina: string; abrir: string }[] = [
  { id: 'claude', nombre: 'Claude', empresa: 'Anthropic', modelo: 'claude-opus-5-5', pista: 'sk-ant-…', pagina: 'https://console.anthropic.com/settings/keys', abrir: 'https://claude.ai/new' },
  { id: 'chatgpt', nombre: 'ChatGPT', empresa: 'OpenAI', modelo: 'gpt-6.2-astra', pista: 'sk-…', pagina: 'https://platform.openai.com/api-keys', abrir: 'https://chatgpt.com/' },
  { id: 'gemini', nombre: 'Gemini', empresa: 'Google', modelo: 'gemini-3.8-flash', pista: 'AIza…', pagina: 'https://aistudio.google.com/apikey', abrir: 'https://gemini.google.com/app' },
]
export const proveedor = (id: ProveedorIA) => PROVEEDORES.find((p) => p.id === id) ?? PROVEEDORES[0]

export interface AjustesIA {
  /** IA que se usa si no se elige otra. */
  proveedor: ProveedorIA
  /** «servidor»: las claves están guardadas en Vercel (recomendado); «navegador»: en este navegador. */
  via: 'servidor' | 'navegador'
  claves: Partial<Record<ProveedorIA, string>>
  /** Modelo de cada IA (se puede cambiar si la empresa retira el que viene por defecto). */
  modelos: Partial<Record<ProveedorIA, string>>
  /** Consultas por día, semana y mes antes de avisar (se puede seguir). */
  limites?: LimitesUso
}

const AJUSTES_IA_DEFECTO: AjustesIA = { proveedor: 'claude', via: 'servidor', claves: {}, modelos: {} }

/** Lee los ajustes y convierte los de antes ({ clave }) al formato nuevo sin perder la clave. */
export async function leerAjustesIA(): Promise<AjustesIA> {
  const a = await leerClave<Partial<AjustesIA> & { clave?: string }>('ajustes:ia').catch(() => undefined)
  if (!a) return { ...AJUSTES_IA_DEFECTO }
  const claves = { ...(a.claves ?? {}) }
  if (a.clave && !claves.claude) claves.claude = a.clave
  const via = a.via ?? (a.clave ? 'navegador' : 'servidor')
  const prov = PROVEEDORES.some((p) => p.id === a.proveedor) ? (a.proveedor as ProveedorIA) : 'claude'
  const lim = a.limites
  const limites = lim && [lim.dia, lim.semana, lim.mes].every((n) => Number.isFinite(n) && n >= 0) ? { dia: lim.dia, semana: lim.semana, mes: lim.mes } : undefined
  return { proveedor: prov, via, claves, modelos: { ...(a.modelos ?? {}) }, ...(limites ? { limites } : {}) }
}
export const guardarAjustesIA = (a: AjustesIA) => escribirClave('ajustes:ia', a)

export const modeloDe = (a: AjustesIA, p: ProveedorIA) => a.modelos[p]?.trim() || proveedor(p).modelo

/** ¿Se puede pedir la respuesta directamente (sin copiar y pegar)? */
export function puedePedir(a: AjustesIA, p: ProveedorIA): boolean {
  return a.via === 'servidor' || !!a.claves[p]?.trim()
}

const LIMITE_PROMPT = 120_000

/**
 * Pide una respuesta a la IA elegida, con las claves del servidor (Vercel) o con la clave guardada
 * en este navegador. Devuelve solo el texto.
 */
export async function pedirIA(prompt: string, opciones: { proveedor?: ProveedorIA; esfuerzo?: Esfuerzo; internet?: boolean } = {}): Promise<string> {
  const a = await leerAjustesIA()
  const p = opciones.proveedor ?? a.proveedor
  const esfuerzo = opciones.esfuerzo ?? 'low'
  const internet = !!opciones.internet
  if (prompt.length > LIMITE_PROMPT) throw new Error(`El texto es muy largo (${prompt.length.toLocaleString('es-PE')} letras). Usa un fragmento de menos de ${LIMITE_PROMPT.toLocaleString('es-PE')}.`)
  if (internet && p !== 'claude') throw new Error('La búsqueda en internet funciona solo con Claude por ahora.')
  const modelo = modeloDe(a, p)
  let texto: string
  if (a.via === 'servidor') texto = await pedirAlServidor(p, prompt, esfuerzo, a.modelos[p]?.trim() || undefined, internet)
  else {
    const clave = a.claves[p]?.trim()
    if (!clave) throw new Error(`Falta tu clave de ${proveedor(p).nombre}. Guárdala en Ajustes › IA, o elige «En el servidor».`)
    if (p === 'claude') texto = await pedirClaudeNavegador(clave, modelo, prompt, esfuerzo, internet)
    else if (p === 'chatgpt') texto = await pedirOpenAI(clave, modelo, prompt)
    else texto = await pedirGemini(clave, modelo, prompt)
  }
  void anotarConsulta(a.limites, (t) => void import('../store/useStore').then(({ getStore }) => getStore().avisar(t, 'info')))
  return texto
}

async function pedirAlServidor(p: ProveedorIA, prompt: string, esfuerzo: Esfuerzo, modelo?: string, internet = false): Promise<string> {
  const sb = nube()
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : undefined
  if (!token) throw new Error('Para usar la IA guardada en el servidor, entra a tu cuenta en Archivo › Nube (o guarda una clave en este navegador en Ajustes › IA).')
  let r: Response
  try {
    r = await fetch('/api/ia', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ proveedor: p, prompt, esfuerzo, modelo, ...(internet ? { internet: true } : {}) }),
      signal: AbortSignal.timeout(295_000),
    })
  } catch (e) {
    if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) throw new Error('La IA tardó demasiado en responder. Prueba con un fragmento más corto.')
    throw new Error('No hay conexión con el servidor de la app (revisa internet).')
  }
  const tipo = r.headers.get('content-type') ?? ''
  if (!tipo.includes('application/json')) throw new Error('El servidor de IA no está disponible en esta dirección (funciona en la página publicada en Vercel). Puedes guardar una clave en este navegador en Ajustes › IA.')
  const j = (await r.json().catch(() => ({}))) as { texto?: string; error?: string }
  if (!r.ok || !j.texto) throw new Error(j.error || `El servidor respondió con un error (${r.status}).`)
  return j.texto
}

/** Qué claves tiene el servidor (sin mostrarlas). null si no hay servidor (vista local o archivo). */
export async function clavesDelServidor(): Promise<Record<ProveedorIA, boolean> | null> {
  try {
    const r = await fetch('/api/ia', { signal: AbortSignal.timeout(10_000) })
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('application/json')) return null
    return (await r.json()) as Record<ProveedorIA, boolean>
  } catch {
    return null
  }
}

async function pedirClaudeNavegador(clave: string, modelo: string, prompt: string, esfuerzo: Esfuerzo, internet = false): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: clave, dangerouslyAllowBrowser: true, timeout: 290_000, maxRetries: 1 })
  try {
    const mensajes: ClaudeT.Beta.BetaMessageParam[] = [{ role: 'user', content: prompt }]
    const bloques: ClaudeT.Beta.BetaContentBlock[] = []
    let r: ClaudeT.Beta.BetaMessage | undefined
    // con búsqueda en internet, una respuesta larga puede venir «en pausa»: se le pide seguir (máximo 3 veces)
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      r = await client.beta.messages.create({
        model: modelo,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: esfuerzo },
        ...(internet ? { tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 5 }] } : {}),
        messages: mensajes,
      })
      bloques.push(...r.content)
      if (r.stop_reason !== 'pause_turn') break
      mensajes.splice(1, mensajes.length - 1, { role: 'assistant', content: bloques.slice() })
    }
    if (!r) throw new Error('Claude no respondió.')
    if (r.stop_reason === 'refusal') throw new Error('Claude no quiso responder a este texto. Prueba con otro fragmento.')
    const salida = textoConFuentes(bloques as BloqueClaude[])
    if (!salida) throw new Error('La respuesta llegó vacía.')
    if (r.stop_reason === 'pause_turn') return `${salida}\n\n[La búsqueda tomó demasiado tiempo: la respuesta puede estar incompleta. Pide que siga.]`
    if (r.stop_reason === 'max_tokens') return `${salida}\n\n[La respuesta se cortó por largo: usa un fragmento más corto.]`
    return salida
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('La clave de Claude no es válida. Revísala en Ajustes › IA.')
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('Tu clave de Claude no tiene permiso para este modelo.')
    if (e instanceof Anthropic.NotFoundError) throw new Error(`El modelo «${modelo}» no existe. Cámbialo en Ajustes › IA.`)
    if (e instanceof Anthropic.RateLimitError) throw new Error('Demasiadas solicitudes seguidas. Espera un momento y vuelve a intentar.')
    if (e instanceof Anthropic.APIConnectionError) throw new Error('No hay conexión con Claude (revisa internet).')
    if (e instanceof Anthropic.APIError) throw new Error(`Claude respondió con un error (${e.status ?? 'sin código'}).`)
    throw e
  }
}

/** Lo mínimo que se lee de un bloque de la respuesta de Claude. */
interface BloqueClaude {
  type: string
  text?: string
  citations?: { type: string; url?: string; title?: string | null }[] | null
}

/** Texto de la respuesta y, si buscó en internet, la lista de fuentes citadas al final. */
export function textoConFuentes(bloques: BloqueClaude[]): string {
  const fuentes = new Map<string, string>()
  const texto = bloques
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => {
      for (const c of b.citations ?? []) if (c.type === 'web_search_result_location' && c.url && /^https?:\/\//.test(c.url) && !fuentes.has(c.url)) fuentes.set(c.url, c.title || c.url)
      return b.text!
    })
    .join('')
    .trim()
  if (!fuentes.size) return texto
  return `${texto}\n\n**Fuentes (internet):**\n${[...fuentes].map(([url, t]) => `- [${t.replace(/[[\]]/g, '')}](${url})`).join('\n')}`
}

/** OpenAI (ChatGPT) por su API de respuestas (/v1/responses). */
async function pedirOpenAI(clave: string, modelo: string, prompt: string): Promise<string> {
  const r = await llamar('ChatGPT', 'https://api.openai.com/v1/responses', { authorization: `Bearer ${clave}` }, { model: modelo, input: prompt, max_output_tokens: 16000 })
  const j = r as { output?: { type?: string; content?: { type?: string; text?: string }[] }[]; status?: string; incomplete_details?: { reason?: string } }
  const texto = (j.output ?? [])
    .flatMap((o) => (o.type === 'message' ? (o.content ?? []) : []))
    .filter((c) => c.type === 'output_text' && c.text)
    .map((c) => c.text)
    .join('\n')
    .trim()
  if (!texto) throw new Error('ChatGPT devolvió una respuesta vacía.')
  return j.status === 'incomplete' && j.incomplete_details?.reason === 'max_output_tokens' ? `${texto}\n\n[La respuesta se cortó por largo: usa un fragmento más corto.]` : texto
}

/** Google Gemini (generateContent). */
async function pedirGemini(clave: string, modelo: string, prompt: string): Promise<string> {
  const r = await llamar('Gemini', `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, { 'x-goog-api-key': clave }, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens: 16000 },
  })
  const j = r as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } }
  if (j.promptFeedback?.blockReason) throw new Error('Gemini no quiso responder a este texto. Prueba con otro fragmento.')
  const c = j.candidates?.[0]
  const texto = (c?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim()
  if (!texto) throw new Error(c?.finishReason === 'SAFETY' ? 'Gemini no quiso responder a este texto.' : 'Gemini devolvió una respuesta vacía.')
  return c?.finishReason === 'MAX_TOKENS' ? `${texto}\n\n[La respuesta se cortó por largo: usa un fragmento más corto.]` : texto
}

async function llamar(nombre: string, url: string, cabeceras: Record<string, string>, cuerpo: unknown): Promise<unknown> {
  let r: Response
  try {
    r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...cabeceras }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(290_000) })
  } catch {
    throw new Error(`No hay conexión con ${nombre} (revisa internet).`)
  }
  const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } | string }
  if (!r.ok) {
    const msg = typeof j.error === 'string' ? j.error : (j.error?.message ?? '')
    if (r.status === 401 || r.status === 403) throw new Error(`La clave de ${nombre} no es válida o no tiene permiso. Revísala en Ajustes › IA.`)
    if (r.status === 404) throw new Error(`El modelo no existe en ${nombre}. Cámbialo en Ajustes › IA. ${msg}`.trim())
    if (r.status === 429) throw new Error(`${nombre}: demasiadas solicitudes o sin saldo. Espera un momento o revisa tu cuenta.`)
    throw new Error(`${nombre} respondió con un error (${r.status}). ${msg}`.trim())
  }
  return j
}

/** Compatibilidad: pide con las opciones de una acción del asistente. */
export async function pedirAccion(accion: AccionIA, texto: string, opciones: OpcionesIA & { proveedor?: ProveedorIA } = {}): Promise<string> {
  return pedirIA(instruccion(accion, texto, opciones), { proveedor: opciones.proveedor, esfuerzo: accion === 'protocolo' ? 'medium' : 'low' })
}

/* ------------------------------------------------------------------ arreglar código */

const NOMBRE_LENGUAJE: Record<string, string> = { excel: 'fórmulas de Excel', dax: 'DAX (Power BI)', python: 'Python', sql: 'SQL', plsql: 'PL/SQL de Oracle', typescript: 'TypeScript', javascript: 'JavaScript', json: 'JSON', cpp: 'C++', r: 'R', vbnet: 'VBA de Excel', java: 'Java', csharp: 'C#', css: 'CSS', xml: 'HTML/XML', bash: 'Bash' }

export function instruccionArreglo(lenguaje: string, codigo: string, errores: { linea: number; que: string; hacer: string }[]): string {
  const nombre = NOMBRE_LENGUAJE[lenguaje] ?? lenguaje
  const extra =
    lenguaje === 'excel'
      ? ' Conserva el idioma de las funciones (si están en español, déjalas en español) y el separador que usa (coma o punto y coma).'
      : lenguaje === 'dax'
        ? ' Las funciones DAX van en inglés.'
        : ''
  const lista = errores.length ? `\n\nProblemas que marcó el verificador de la app:\n${errores.map((e) => `- Línea ${e.linea}: ${e.que} (${e.hacer})`).join('\n')}` : ''
  return `Eres profesor de ${nombre} y ayudas a un profesional de RR. HH. de Perú que está aprendiendo. Corrige su código para que funcione, cambiando lo mínimo: conserva sus nombres, su orden y sus comentarios; no agregues funciones nuevas que no hagan falta.${extra}${lista}

Responde exactamente así:
1. El código corregido completo, dentro de un solo bloque \`\`\`${lenguaje}.
2. Debajo, en español sencillo, una lista corta de lo que cambiaste y por qué (para que aprenda).

CÓDIGO:
\`\`\`${lenguaje}
${codigo}
\`\`\``
}

/** Separa el código corregido (primer bloque \`\`\`) de la explicación. */
export function separarArreglo(respuesta: string): { codigo: string; explicacion: string } {
  const m = respuesta.match(/```[^\n]*\n([\s\S]*?)```/)
  if (!m) return { codigo: respuesta.trim(), explicacion: '' }
  return { codigo: m[1].replace(/\n$/, ''), explicacion: (respuesta.slice(0, m.index) + respuesta.slice(m.index! + m[0].length)).trim() }
}

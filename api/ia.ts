import Anthropic from '@anthropic-ai/sdk'

/**
 * IA del servidor (Vercel). Las claves viven en las variables de entorno del proyecto, nunca en el
 * navegador: ANTHROPIC_API_KEY (Claude), OPENAI_API_KEY (ChatGPT) y GEMINI_API_KEY (Gemini).
 * Solo responde a quien entra con su cuenta de Supabase y cuyo correo está en IA_CORREOS_PERMITIDOS.
 *
 * GET  /api/ia → qué claves están guardadas (true/false, sin mostrarlas).
 * POST /api/ia { proveedor, prompt, esfuerzo?, modelo?, internet? } con «Authorization: Bearer <sesión>» → { texto }.
 * internet: true deja que Claude busque en la web (y agrega las fuentes al final).
 */
type Proveedor = 'claude' | 'chatgpt' | 'gemini'
type Esfuerzo = 'low' | 'medium' | 'high'

const LIMITE_PROMPT = 120_000
const MODELOS: Record<Proveedor, string> = { claude: 'claude-opus-5-5', chatgpt: 'gpt-6.2-astra', gemini: 'gemini-3.8-flash' }
const POR_MINUTO = 20

class Fallo extends Error {
  constructor(
    public status: number,
    mensaje: string,
  ) {
    super(mensaje)
  }
}

const responder = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })

const env = (...nombres: string[]) => nombres.map((n) => process.env[n]?.trim()).find((v) => v) ?? ''

export function GET() {
  return responder(200, { claude: !!env('ANTHROPIC_API_KEY'), chatgpt: !!env('OPENAI_API_KEY'), gemini: !!env('GEMINI_API_KEY', 'GOOGLE_API_KEY') })
}

/** Correo de la sesión de Supabase (se pregunta a Supabase; el token no se decodifica a mano). */
async function correoDeSesion(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  const url = env('VITE_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/$/, '')
  const anon = env('VITE_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
  if (!token || !url || !anon) return null
  try {
    const r = await fetch(`${url}/auth/v1/user`, { headers: { authorization: `Bearer ${token}`, apikey: anon }, signal: AbortSignal.timeout(10_000) })
    if (!r.ok) return null
    const u = (await r.json()) as { email?: string }
    return u.email ? u.email.toLowerCase() : null
  } catch {
    return null
  }
}

// límite simple por correo (por instancia): evita gastar de más por un error o un bucle
const usos = new Map<string, number[]>()
function dentroDelLimite(correo: string): boolean {
  const ahora = Date.now()
  const lista = (usos.get(correo) ?? []).filter((t) => ahora - t < 60_000)
  if (lista.length >= POR_MINUTO) return false
  lista.push(ahora)
  usos.set(correo, lista)
  return true
}

export async function POST(req: Request) {
  let cuerpo: { proveedor?: unknown; prompt?: unknown; esfuerzo?: unknown; modelo?: unknown; internet?: unknown }
  try {
    cuerpo = (await req.json()) as typeof cuerpo
  } catch {
    return responder(400, { error: 'Solicitud inválida.' })
  }
  const proveedor = cuerpo.proveedor as Proveedor
  if (!['claude', 'chatgpt', 'gemini'].includes(proveedor)) return responder(400, { error: 'IA desconocida.' })
  const prompt = typeof cuerpo.prompt === 'string' ? cuerpo.prompt : ''
  if (!prompt.trim()) return responder(400, { error: 'No hay texto para enviar.' })
  if (prompt.length > LIMITE_PROMPT) return responder(413, { error: `El texto es muy largo (máximo ${LIMITE_PROMPT.toLocaleString('es-PE')} letras).` })
  const esfuerzo: Esfuerzo = cuerpo.esfuerzo === 'medium' || cuerpo.esfuerzo === 'high' ? cuerpo.esfuerzo : 'low'
  const modelo = typeof cuerpo.modelo === 'string' && /^[\w.:-]{1,80}$/.test(cuerpo.modelo) ? cuerpo.modelo : MODELOS[proveedor]
  const internet = cuerpo.internet === true
  if (internet && proveedor !== 'claude') return responder(400, { error: 'La búsqueda en internet funciona solo con Claude por ahora.' })

  const permitidos = env('IA_CORREOS_PERMITIDOS')
    .split(/[,;\s]+/)
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean)
  if (!permitidos.length) return responder(503, { error: 'Falta configurar IA_CORREOS_PERMITIDOS en Vercel (tu correo), para que nadie más use tus claves.' })
  const correo = await correoDeSesion(req)
  if (!correo) return responder(401, { error: 'Tu sesión venció o no entraste. Entra de nuevo en Archivo › Nube.' })
  if (!permitidos.includes(correo)) return responder(403, { error: 'Tu cuenta no está en la lista de correos permitidos para la IA (IA_CORREOS_PERMITIDOS en Vercel).' })
  if (!dentroDelLimite(correo)) return responder(429, { error: 'Muchas solicitudes seguidas. Espera un minuto.' })

  try {
    const texto = proveedor === 'claude' ? await claude(prompt, modelo, esfuerzo, internet) : proveedor === 'chatgpt' ? await openai(prompt, modelo) : await gemini(prompt, modelo)
    return responder(200, { texto })
  } catch (e) {
    if (e instanceof Fallo) return responder(e.status, { error: e.message })
    console.error('[api/ia]', proveedor, e)
    return responder(502, { error: 'La IA no respondió. Intenta de nuevo en un momento.' })
  }
}

/** Texto de la respuesta y, si buscó en internet, la lista de fuentes citadas al final. */
function textoConFuentes(bloques: Anthropic.Beta.BetaContentBlock[]): string {
  const fuentes = new Map<string, string>()
  const texto = bloques
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => {
      for (const c of b.citations ?? []) if (c.type === 'web_search_result_location' && c.url && /^https?:\/\//.test(c.url) && !fuentes.has(c.url)) fuentes.set(c.url, c.title || c.url)
      return b.text
    })
    .join('')
    .trim()
  if (!fuentes.size) return texto
  return `${texto}\n\n**Fuentes (internet):**\n${[...fuentes].map(([url, t]) => `- [${t.replace(/[[\]]/g, '')}](${url})`).join('\n')}`
}

async function claude(prompt: string, modelo: string, esfuerzo: Esfuerzo, internet = false): Promise<string> {
  const apiKey = env('ANTHROPIC_API_KEY')
  if (!apiKey) throw new Fallo(503, 'No hay clave de Claude en Vercel (ANTHROPIC_API_KEY).')
  // Sin esperar para siempre: se corta antes del límite de la función de Vercel (300 s).
  const client = new Anthropic({ apiKey, timeout: 280_000, maxRetries: 1 })
  try {
    const mensajes: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: prompt }]
    const herramientas: Anthropic.Beta.BetaToolUnion[] | undefined = internet ? [{ type: 'web_search_20260209', name: 'web_search', max_uses: 5 }] : undefined
    let r: Anthropic.Beta.BetaMessage | undefined
    const bloques: Anthropic.Beta.BetaContentBlock[] = []
    // con búsqueda en internet, una respuesta larga puede venir «en pausa»: se le pide seguir (máximo 3 veces),
    // siempre dentro de los 300 s que Vercel da a la función
    const inicio = Date.now()
    let cortada = false
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      const resta = 285_000 - (Date.now() - inicio)
      if (resta < 15_000) {
        cortada = true
        break
      }
      r = await client.beta.messages
        .stream({
          model: modelo,
          max_tokens: 16000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          output_config: { effort: esfuerzo },
          ...(herramientas ? { tools: herramientas } : {}),
          messages: mensajes,
        }, { timeout: resta, maxRetries: vuelta === 0 ? 1 : 0 })
        .finalMessage()
      bloques.push(...r.content)
      if (r.stop_reason !== 'pause_turn') break
      mensajes.splice(1, mensajes.length - 1, { role: 'assistant', content: bloques.slice() })
    }
    if (!r) throw new Fallo(502, 'Claude no respondió.')
    if (r.stop_reason === 'refusal') throw new Fallo(422, 'Claude no quiso responder a este texto. Prueba con otro fragmento.')
    const salida = textoConFuentes(bloques)
    if (!salida) throw new Fallo(502, 'Claude devolvió una respuesta vacía.')
    if (cortada || r.stop_reason === 'pause_turn') return `${salida}\n\n[La búsqueda tomó demasiado tiempo: la respuesta puede estar incompleta. Pide que siga.]`
    return r.stop_reason === 'max_tokens' ? `${salida}\n\n[La respuesta se cortó por largo: usa un fragmento más corto.]` : salida
  } catch (e) {
    if (e instanceof Fallo) throw e
    if (e instanceof Anthropic.AuthenticationError) throw new Fallo(502, 'La clave de Claude guardada en Vercel no es válida.')
    if (e instanceof Anthropic.PermissionDeniedError) throw new Fallo(502, 'La clave de Claude no tiene permiso para este modelo.')
    if (e instanceof Anthropic.NotFoundError) throw new Fallo(400, `El modelo «${modelo}» no existe. Cámbialo en Ajustes › IA.`)
    if (e instanceof Anthropic.RateLimitError) throw new Fallo(429, 'Claude: demasiadas solicitudes o sin saldo. Espera un momento o revisa tu cuenta.')
    if (e instanceof Anthropic.APIError) throw new Fallo(502, `Claude respondió con un error (${e.status ?? 'sin código'}).`)
    throw e
  }
}

async function llamar(nombre: string, url: string, cabeceras: Record<string, string>, cuerpo: unknown): Promise<unknown> {
  let r: Response
  try {
    r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...cabeceras }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(280_000) })
  } catch {
    throw new Fallo(504, `${nombre} no respondió a tiempo.`)
  }
  const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } | string }
  if (!r.ok) {
    const msg = typeof j.error === 'string' ? j.error : (j.error?.message ?? '')
    if (r.status === 401 || r.status === 403) throw new Fallo(502, `La clave de ${nombre} guardada en Vercel no es válida o no tiene permiso.`)
    if (r.status === 404) throw new Fallo(400, `El modelo no existe en ${nombre}. Cámbialo en Ajustes › IA. ${msg}`.trim())
    if (r.status === 429) throw new Fallo(429, `${nombre}: demasiadas solicitudes o sin saldo.`)
    throw new Fallo(502, `${nombre} respondió con un error (${r.status}). ${msg}`.trim())
  }
  return j
}

async function openai(prompt: string, modelo: string): Promise<string> {
  const clave = env('OPENAI_API_KEY')
  if (!clave) throw new Fallo(503, 'No hay clave de ChatGPT en Vercel (OPENAI_API_KEY).')
  const j = (await llamar('ChatGPT', 'https://api.openai.com/v1/responses', { authorization: `Bearer ${clave}` }, { model: modelo, input: prompt, max_output_tokens: 16000 })) as {
    output?: { type?: string; content?: { type?: string; text?: string }[] }[]
    status?: string
    incomplete_details?: { reason?: string }
  }
  const texto = (j.output ?? [])
    .flatMap((o) => (o.type === 'message' ? (o.content ?? []) : []))
    .filter((c) => c.type === 'output_text' && c.text)
    .map((c) => c.text)
    .join('\n')
    .trim()
  if (!texto) throw new Fallo(502, 'ChatGPT devolvió una respuesta vacía.')
  return j.status === 'incomplete' && j.incomplete_details?.reason === 'max_output_tokens' ? `${texto}\n\n[La respuesta se cortó por largo: usa un fragmento más corto.]` : texto
}

async function gemini(prompt: string, modelo: string): Promise<string> {
  const clave = env('GEMINI_API_KEY', 'GOOGLE_API_KEY')
  if (!clave) throw new Fallo(503, 'No hay clave de Gemini en Vercel (GEMINI_API_KEY).')
  const j = (await llamar('Gemini', `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, { 'x-goog-api-key': clave }, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens: 16000 },
  })) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } }
  if (j.promptFeedback?.blockReason) throw new Fallo(422, 'Gemini no quiso responder a este texto.')
  const c = j.candidates?.[0]
  const texto = (c?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim()
  if (!texto) throw new Fallo(502, c?.finishReason === 'SAFETY' ? 'Gemini no quiso responder a este texto.' : 'Gemini devolvió una respuesta vacía.')
  return c?.finishReason === 'MAX_TOKENS' ? `${texto}\n\n[La respuesta se cortó por largo: usa un fragmento más corto.]` : texto
}

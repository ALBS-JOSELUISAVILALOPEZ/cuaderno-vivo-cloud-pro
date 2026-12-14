import type { JSONContent } from '@tiptap/core'

/**
 * Protocolo de 6 partes, en las tres versiones que usa José (texto suyo, sin agregar partes):
 *  - «emoji-erp»: la de íconos, con «Oracle HCM u otras ERP» en la matriz.
 *  - «emoji-oracle»: la de íconos, solo con Oracle HCM.
 *  - «original»: la primera, con la implementación larga (5.1 a 5.22).
 * El punto 6 (preguntas de cierre y mis respuestas) es opcional: se agrega o se quita según el tema.
 */
export type VersionProtocolo = 'emoji-erp' | 'emoji-oracle' | 'original'

export interface DefParte {
  num: string
  icono: string
  titulo: string
  /** Rótulo que agrupa (solo en la versión original: «1. Explicación clásica» sobre 1.1 y 1.2). */
  grupo?: string
}

export interface FilaMatriz {
  etiqueta: string
  /** Formas de reconocerla al pegar un texto (además de su número y su nombre). */
  alias?: RegExp
}

export interface DefProtocolo {
  id: VersionProtocolo
  nombre: string
  detalle: string
  /** Partes de la 1.1 a la 5 (la 6 va aparte porque es opcional). */
  partes: DefParte[]
  pregunta: DefParte
  filas: FilaMatriz[]
}

const emoji = (erp: string): DefParte[] => [
  { num: '1.1', icono: '💡', titulo: 'Explicación sencilla + ejemplo cotidiano' },
  { num: '1.2', icono: '🍒', titulo: 'La "cereza del pastel": El dato técnico o legal diferenciador + ejemplo' },
  { num: '2', icono: '📐', titulo: 'Explicación técnica: Norma legal, fórmulas (inglés/español) y estructura ERP' },
  { num: '3', icono: '📝', titulo: 'Anotaciones y matices' },
  { num: '4', icono: '✏️', titulo: 'Subrayado: La frase clave expresada en tus propias palabras' },
  { num: '5', icono: '🛠️', titulo: `Matriz de Implementación: Excel (sin hardcoding), ${erp}, SQL, Power BI, Legislación y Soft Skills` },
]

const filasEmoji = (erp: string): FilaMatriz[] => [
  { etiqueta: 'Excel', alias: /^excel/ },
  { etiqueta: erp, alias: /^(oracle|apex|hcm|erp|sap|otras? erp)/ },
  { etiqueta: 'SQL', alias: /^sql/ },
  { etiqueta: 'Power BI', alias: /^power ?bi/ },
  { etiqueta: 'Legislación', alias: /^legislacion/ },
  { etiqueta: 'Soft Skills', alias: /^soft ?skills?/ },
]

const IMPLEMENTACION_ORIGINAL = [
  'Sistemas de RR.HH. (varios sistemas y softwares y páginas se utilizan)',
  'Sistema ERP de Administración de Personal/Recursos Humanos/Gestión del Talento Humano',
  'Excel',
  'Power Query',
  'Power Pivot',
  'Power Automate',
  'Power App',
  'Power BI',
  'SQL',
  'Habilidades blandas y duras',
  'Competencias laborales, técnicas y formación',
  'Legislación laboral',
  'Flujos y procesos de administración de personal',
  'Flujos y procesos de gestión de talento humano',
  'Niveles de gestión operativo y analítico y estratégico',
  'Productividad y Efectividad',
  'Marca Empleadora',
  'Indicadores',
  'OKR',
  'CRM',
  'GitHub/Control de Versiones',
  'Scrum/Metodologías Ágiles',
]

export const VERSIONES_PROTOCOLO: DefProtocolo[] = [
  {
    id: 'emoji-erp',
    nombre: 'Con íconos · Oracle HCM u otras ERP',
    detalle: 'Matriz: Excel (sin hardcoding), Oracle HCM u otras ERP, SQL, Power BI, Legislación y Soft Skills.',
    partes: emoji('Oracle HCM u otras ERP'),
    pregunta: { num: '6', icono: '❓', titulo: 'Preguntas de cierre y mis respuestas' },
    filas: filasEmoji('Oracle HCM u otras ERP'),
  },
  {
    id: 'emoji-oracle',
    nombre: 'Con íconos · Oracle HCM',
    detalle: 'Matriz: Excel (sin hardcoding), Oracle HCM, SQL, Power BI, Legislación y Soft Skills.',
    partes: emoji('Oracle HCM'),
    pregunta: { num: '6', icono: '❓', titulo: 'Preguntas de cierre y mis respuestas' },
    filas: filasEmoji('Oracle HCM'),
  },
  {
    id: 'original',
    nombre: 'Original · implementación larga',
    detalle: 'Explicación clásica e implementación del 5.1 al 5.22 (sistemas de RR. HH., ERP, Excel, Power Query… OKR, CRM, GitHub, Scrum).',
    partes: [
      { num: '1.1', icono: '', grupo: '1. Explicación clásica', titulo: 'Explicación meramente (Explicación clásica y además ejemplo clásico)' },
      { num: '1.2', icono: '', titulo: 'Cereza del pastel (Explicación y además ejemplo)' },
      { num: '2', icono: '', titulo: 'Explicación técnica' },
      { num: '3', icono: '', titulo: 'Anotación (Dependiendo del tema) aparte justificación' },
      { num: '4', icono: '', titulo: 'Subrayado (Dependiendo del tema) aparte justificación' },
      { num: '5', icono: '', titulo: 'Implementación' },
    ],
    pregunta: { num: '6', icono: '', titulo: 'Preguntas de cierre y mis respuestas' },
    filas: IMPLEMENTACION_ORIGINAL.map((t, i) => ({ etiqueta: `5.${i + 1} ${t}` })),
  },
]

/**
 * Desde el 2 dic 2026 queda una sola versión: la original, con la implementación larga (José). Las otras dos
 * siguen definidas solo para mostrar y editar bien los protocolos que ya se insertaron con ellas.
 */
export const VERSION_DEFECTO: VersionProtocolo = 'original'

export function defVersion(v?: string | null): DefProtocolo {
  return VERSIONES_PROTOCOLO.find((d) => d.id === v) ?? VERSIONES_PROTOCOLO.find((d) => d.id === VERSION_DEFECTO)!
}

/** Partes con las que se crearon los protocolos antes de las versiones (para mostrarlos igual que siempre). */
const PARTES_LEGADO: DefParte[] = [
  { num: '1.1', icono: '💡', titulo: 'Explicación sencilla + ejemplo cotidiano' },
  { num: '1.2', icono: '🍒', titulo: 'La cereza del pastel' },
  { num: '2', icono: '📐', titulo: 'Explicación técnica' },
  { num: '3', icono: '📝', titulo: 'Anotaciones y matices' },
  { num: '4', icono: '✏️', titulo: 'Subrayado (frase clave en tus palabras)' },
  { num: '5', icono: '🛠️', titulo: 'Matriz de Implementación' },
  { num: '6', icono: '❓', titulo: 'Pregunta de cierre' },
]

/** Rótulo de una parte: el que guarda el propio nodo o, en protocolos antiguos, el de siempre. */
export function infoParte(num: string, attrs?: { titulo?: unknown; icono?: unknown; grupo?: unknown }): DefParte {
  if (attrs && typeof attrs.titulo === 'string' && attrs.titulo) {
    return { num, icono: typeof attrs.icono === 'string' ? attrs.icono : '', titulo: attrs.titulo, grupo: typeof attrs.grupo === 'string' && attrs.grupo ? attrs.grupo : undefined }
  }
  return PARTES_LEGADO.find((p) => p.num === num) ?? { num, icono: '', titulo: '' }
}

export const rotuloParte = (p: DefParte) => `${p.icono ? `${p.icono} ` : ''}${p.num} ${p.titulo}`.trim()

/** Texto del punto 6 en los protocolos antiguos (se ignora en Repaso). */
export const PREGUNTA_CIERRE = 'Ahora bien: ¿Qué pasaría si…?'

const parrafo = (texto?: string): JSONContent => (texto ? { type: 'paragraph', content: [{ type: 'text', text: texto }] } : { type: 'paragraph' })

/**
 * Párrafo con rótulo en negrita. El espacio final va sin negrita: lo que escribes después del
 * rótulo («Respuesta: …») sale en letra normal.
 */
const conRotulo = (rotulo: string, texto = ''): JSONContent => {
  const negrita = rotulo.trimEnd()
  const resto = rotulo.slice(negrita.length) + texto
  return {
    type: 'paragraph',
    content: [{ type: 'text', text: negrita, marks: [{ type: 'bold' }] }, ...(resto ? [{ type: 'text', text: resto }] : [])],
  }
}

export const ROTULO_PREGUNTA = (n: number) => `Pregunta ${n}: `
export const ROTULO_RESPUESTA = 'Mi respuesta: '

/** Rótulos de la repregunta: la pregunta (en uno o más párrafos) y luego la respuesta. */
export const ROTULO_REPREGUNTA = '❓ Repregunta: '
export const ROTULO_RESPUESTA_REPREGUNTA = 'Respuesta: '
export const ES_ROTULO_REPREGUNTA = /^\s*(?:❓\s*)?¿?\s*repregunta\s*\??\s*:\s*/i
export const ES_ROTULO_RESPUESTA = /^\s*(?:mi\s+)?respuesta\s*:\s*/i

/** Un par «Pregunta n» / «Mi respuesta» para el punto 6. */
export function parPregunta(n: number): JSONContent[] {
  return [conRotulo(ROTULO_PREGUNTA(n)), conRotulo(ROTULO_RESPUESTA)]
}

/** `rotulo: 'nodo'`: el subtítulo va como texto editable dentro de la parte (protocoloGrupo / protocoloRotulo). */
export const attrsParte = (p: DefParte) => ({ parte: p.num, titulo: p.titulo, icono: p.icono || null, grupo: p.grupo ?? null, rotulo: 'nodo' })

/** Subtítulos editables al inicio de una parte: el grupo («1. Explicación clásica») si lo hay y el rótulo de la parte. */
export function cabeceraParte(p: DefParte): JSONContent[] {
  const texto = (t: string) => (t ? [{ type: 'text', text: t }] : [])
  return [...(p.grupo ? [{ type: 'protocoloGrupo', content: texto(p.grupo) }] : []), { type: 'protocoloRotulo', content: texto(rotuloParte(p)) }]
}

/**
 * Rótulos que tuvo el punto 3 hasta el 2 dic 2026 (viñetas «Nota / excepción» y «Matiz», y «Justificación»).
 * Se siguen reconociendo en los protocolos ya escritos.
 */
export const ROTULOS_ANOTACION = ['Nota / excepción: ', 'Matiz: ', 'Justificación: '] as const
/**
 * Puntos 3 y 4: una línea vacía para el texto y debajo «Justificación:» (José, 2 dic 2026). Sin viñetas
 * fijas: una nota o un matiz pueden ocupar un párrafo entero, no una línea.
 */
export const ROTULO_JUSTIFICACION = 'Justificación: '
const PARTES_CON_JUSTIFICACION = ['3', '4']

const celda = (tipo: 'tableCell' | 'tableHeader', texto: string, ancho: number): JSONContent => ({
  type: tipo,
  attrs: { colwidth: [ancho] },
  content: [parrafo(texto)],
})

/**
 * Filas de la parte 5 que van en este protocolo: las elegidas (José, 13 dic 2026: cada protocolo usa solo las que
 * aplican), más cualquier fila que traiga un valor pegado, para no perder texto. Sin elección, todas las de la versión.
 */
export function filasElegidas(version: VersionProtocolo, elegidas?: string[], valores: Partial<Record<string, string>> = {}): string[] {
  const todas = defVersion(version).filas.map((f) => f.etiqueta)
  if (!elegidas) return todas
  const conValor = Object.keys(valores).filter((k) => (valores[k] ?? '').trim())
  const quedan = [...elegidas, ...conValor.filter((k) => !elegidas.includes(k))]
  // en el orden de la versión; las filas propias van al final, en el orden en que se agregaron
  return [...todas.filter((t) => quedan.includes(t)), ...quedan.filter((t) => !todas.includes(t))]
}

/** Tabla vertical de la parte 5: una fila por dimensión elegida (o todas las de la versión). */
export function tablaMatriz(version: VersionProtocolo = VERSION_DEFECTO, valores: Partial<Record<string, string>> = {}, anchoPx = 560, elegidas?: string[]): JSONContent {
  const filas = filasElegidas(version, elegidas, valores).map((etiqueta) => ({ etiqueta }))
  const a1 = Math.round(anchoPx * (version === 'original' ? 0.42 : 0.3))
  const a2 = Math.max(120, anchoPx - a1)
  return {
    type: 'table',
    attrs: { densidad: 'normal', borde: 'solido', alineacion: 'left' },
    content: [
      { type: 'tableRow', content: [celda('tableHeader', 'Dimensión', a1), celda('tableHeader', 'Aplicación y lineamiento', a2)] },
      ...filas.map((f) => ({
        type: 'tableRow',
        content: [celda('tableCell', f.etiqueta, a1), celda('tableCell', valores[f.etiqueta] ?? '', a2)],
      })),
    ],
  }
}

export interface ContenidoProtocolo {
  titulo: string
  /** Líneas de cada parte, por su número («1.1», «2»… «6»). */
  partes: Partial<Record<string, string[]>>
  /** Valores de la parte 5, por la etiqueta de su fila. */
  matriz?: Partial<Record<string, string>>
  version?: VersionProtocolo
  /** Pares pregunta/respuesta vacíos del punto 6. 0 o nada = sin punto 6 (salvo que el texto pegado lo traiga). */
  preguntas?: number
  /** Filas de la parte 5 (etiquetas). Nada = todas las de la versión. */
  filas?: string[]
}

/** Cuerpo del punto 6: lo pegado, o tantos pares pregunta/respuesta como se pidan. */
function cuerpoPregunta(lineas: string[], n: number): JSONContent[] {
  if (lineas.length) return lineas.map((l) => parrafo(l))
  return Array.from({ length: Math.max(1, n) }, (_, i) => parPregunta(i + 1)).flat()
}

/** Cuerpo de los puntos 3 y 4: el texto (o una línea vacía) y debajo «Justificación:», si no la trae ya. */
function cuerpoConJustificacion(lineas: string[]): JSONContent[] {
  const yaLaTrae = lineas.some((l) => /^\s*\**\s*justificaci[oó]n\b/i.test(l))
  const texto = lineas.length ? lineas.map((l) => parrafo(l)) : [parrafo()]
  return yaLaTrae ? texto : [...texto, conRotulo(ROTULO_JUSTIFICACION)]
}

/** Nodo protocolo listo para insertar. Las partes vacías quedan con un párrafo vacío. */
export function nodoProtocolo(c: ContenidoProtocolo, anchoPx = 560): JSONContent {
  const def = defVersion(c.version)
  const lineas6 = c.partes['6'] ?? []
  const con6 = lineas6.length > 0 || (c.preguntas ?? 0) > 0
  return {
    type: 'protocolo',
    attrs: { version: def.id },
    content: [
      { type: 'protocoloTitulo', content: c.titulo ? [{ type: 'text', text: c.titulo }] : [] },
      ...def.partes.flatMap((p) => {
        const lineas = c.partes[p.num] ?? []
        let cuerpo: JSONContent[]
        if (p.num === '5') {
          // sin ninguna fila elegida no hay tabla; y si tampoco hay texto, no va la parte 5 (José, 13 dic 2026)
          const sinFilas = filasElegidas(def.id, c.filas, c.matriz).length === 0
          if (sinFilas && !lineas.length) return []
          cuerpo = sinFilas ? [] : [tablaMatriz(def.id, c.matriz, anchoPx - 40, c.filas)]
          if (lineas.length) cuerpo.push(...lineas.map((l) => parrafo(l)))
        } else if (PARTES_CON_JUSTIFICACION.includes(p.num) && def.id === 'original') {
          cuerpo = cuerpoConJustificacion(lineas)
        } else {
          cuerpo = lineas.length ? lineas.map((l) => parrafo(l)) : [parrafo()]
        }
        return [{ type: 'protocoloParte', attrs: attrsParte(p), content: [...cabeceraParte(p), ...cuerpo] }]
      }),
      ...(con6
        ? [{ type: 'protocoloParte', attrs: attrsParte(def.pregunta), content: [...cabeceraParte(def.pregunta), ...cuerpoPregunta(lineas6, c.preguntas ?? 0)] }]
        : []),
    ],
  }
}

/**
 * Repregunta: «❓ Repregunta:» (la pregunta puede seguir en varios párrafos), «Respuesta:» y, si es
 * con estructura, el protocolo debajo. Los rótulos son texto normal: se pueden editar o borrar.
 */
export function nodoRepregunta(titulo = '', tipo: 'libre' | 'protocolo' = 'libre', anchoPx = 560, version?: VersionProtocolo): JSONContent {
  const content: JSONContent[] = [conRotulo(ROTULO_REPREGUNTA, titulo), conRotulo(ROTULO_RESPUESTA_REPREGUNTA)]
  if (tipo === 'protocolo') content.push(nodoProtocolo({ titulo: '', partes: {}, version }, anchoPx - 30))
  return { type: 'repregunta', attrs: { tipo }, content }
}

// ───────────────────────── Pegar un protocolo ya hecho ─────────────────────────

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/** Número de la parte al inicio de la línea: «1.1», «1.1*», «2.-», «3)», «4.»… */
const num = (n: string) => `(?:${n.replace('.', '\\.')}(?!\\.?\\d)[.)*]*\\s*[-–:.*]*\\s*)`

const REGLAS: [string, RegExp][] = [
  ['1.1', new RegExp(`^(?:💡\\s*)?${num('1.1')}?(?:💡\\s*)?explicacion (?:sencilla|meramente)[^:]*:?`)],
  ['1.2', new RegExp(`^(?:🍒\\s*)?${num('1.2')}?(?:🍒\\s*)?"?(?:la )?"?cereza del pastel[^:]*:?`)],
  ['2', new RegExp(`^(?:📐\\s*)?${num('2')}?(?:📐\\s*)?explicacion tecnica[^:]*:?`)],
  ['3', new RegExp(`^(?:📝\\s*)?${num('3')}?(?:📝\\s*)?anotacion(?:es)?(?: y matices)?[^:]*:?`)],
  ['4', new RegExp(`^(?:✏️?\\s*)?${num('4')}?(?:✏️?\\s*)?subrayado[^:]*:?`)],
  ['5', new RegExp(`^(?:🛠️?\\s*)?${num('5')}?(?:🛠️?\\s*)?(?:matriz(?: de implementacion)?|implementacion)[^:]*:?`)],
  ['6', new RegExp(`^(?:❓\\s*)?(?:${num('6')}(?:❓\\s*)?preguntas?|(?:${num('6')})?(?:❓\\s*)?(?:preguntas? de cierre|ahora bien))[^:]*:?`)],
]

/** «1.- Explicación clásica:» de la versión original: solo agrupa a 1.1 y 1.2. */
const GRUPO_CLASICA = new RegExp(`^${num('1')}?explicacion clasica\\s*:?\\s*$`)

/** Lo que dice cada rótulo después de los dos puntos («El dato técnico o legal…»): si viene en el pegado, no es contenido. */
const DESCRIPTORES = [
  ...new Set(
    VERSIONES_PROTOCOLO.flatMap((v) => v.partes)
      .map((p) => p.titulo.split(':').slice(1).join(':'))
      .filter(Boolean)
      .map((t) => normalizar(t).replace(/[.\s]+$/, '').trim()),
  ),
]
const esDescriptor = (t: string) => {
  const n = normalizar(t).replace(/[.\s]+$/, '').trim()
  return !!n && DESCRIPTORES.some((d) => n === d || n.startsWith(d))
}

const ORDEN = ['1.1', '1.2', '2', '3', '4', '5', '6']

/** Solo el número de la parte en su línea («2», «2.», «3)», «💡 1.1»…), sin el nombre. */
const SOLO_NUMERO = /^(?:[^\p{L}\p{N}]*\s*)?(1\.1|1\.2|2|3|4|5|6)(?!\.?\d)\s*[.):*\-–]*\s*$/u
/** «1.1 texto…» o «1.2: texto…»: los números con decimal no se confunden con una lista numerada. */
const DECIMAL_Y_TEXTO = /^(?:[^\p{L}\p{N}]*\s*)?(1\.1|1\.2)(?!\.?\d)\s*[.):*\-–]*\s+(.+)$/u

/** Reconoce el inicio de una parte por su número, su ícono o su nombre. */
function detectarParte(linea: string): { num: string; resto: string; solo?: boolean } | 'grupo' | null {
  const l = linea.trim().replace(/^[#>*\-\s]+/, '').replace(/\*\*/g, '')
  const n = normalizar(l)
  if (GRUPO_CLASICA.test(n)) return 'grupo'
  const solo = l.match(SOLO_NUMERO)
  if (solo) return { num: solo[1], resto: '', solo: true }
  for (const [nro, re] of REGLAS) {
    const m = n.match(re)
    if (m) {
      if (nro === '6' && n.startsWith('ahora bien')) return { num: nro, resto: l }
      // El resto de la línea (después de los dos puntos) es contenido de la parte.
      const idx = l.indexOf(':')
      const resto = idx >= 0 && idx < l.length - 1 && m[0].includes(':') ? l.slice(idx + 1).trim() : ''
      return { num: nro, resto: esDescriptor(resto) ? '' : resto }
    }
  }
  // «1.1 Una empresa paga…»: el número sin el nombre de la parte
  const dec = l.match(DECIMAL_Y_TEXTO)
  if (dec) return { num: dec[1], resto: dec[2].trim() }
  return null
}

function detectarFila(linea: string, def: DefProtocolo): { etiqueta: string; valor: string } | null {
  let l = linea.trim().replace(/^[-*•\s]+/, '').replace(/\*\*/g, '')
  // fila de tabla markdown: | Excel | texto |
  if (l.startsWith('|')) {
    const celdas = l
      .split('|')
      .map((x) => x.trim())
      .filter(Boolean)
    if (celdas.length >= 2) l = `${celdas[0]}: ${celdas.slice(1).join(' ')}`
  }
  const n = normalizar(l)
  // «5.3* Excel: …» (versión original, por número)
  const pn = n.match(/^5\.(\d{1,2})(?!\d)[.)*]*\s*/)
  if (pn) {
    const fila = def.filas[Number(pn[1]) - 1]
    if (!fila) return null
    const resto = l.slice(pn[0].length)
    const dp = resto.search(/[:|–]/)
    return { etiqueta: fila.etiqueta, valor: dp >= 0 ? resto.slice(dp + 1).replace(/^\s*[-–]?\s*/, '').trim() : '' }
  }
  for (const f of def.filas) {
    const nombre = normalizar(f.etiqueta.replace(/^5\.\d+\s*/, '').split('(')[0].trim())
    const m = f.alias ? n.match(f.alias) : n.startsWith(nombre) ? [nombre] : null
    if (!m) continue
    const resto = l.slice(m[0].length)
    const dp = resto.search(/[:|\-–]/)
    if (dp < 0 || resto.slice(0, dp).trim().split(/\s+/).length > 4) continue
    return { etiqueta: f.etiqueta, valor: resto.slice(dp + 1).replace(/^\**\s*/, '').trim() }
  }
  return null
}

/** Convierte un texto pegado (de Claude, Gemini o tus apuntes) en las partes de la versión elegida. */
export function parsearProtocolo(texto: string, version: VersionProtocolo = VERSION_DEFECTO): ContenidoProtocolo {
  const def = defVersion(version)
  const lineas = texto.replace(/\r/g, '').split('\n')
  const out: ContenidoProtocolo = { titulo: '', partes: {}, matriz: {}, version: def.id }
  let actual: string | null = null
  for (const bruta of lineas) {
    const linea = bruta.trimEnd()
    if (!linea.trim()) continue
    if (/^\s*\|?\s*:?-{3,}/.test(linea)) continue // separador de tabla markdown
    // dentro del punto 6, «Pregunta 2: …» es contenido, no una parte nueva
    let p: ReturnType<typeof detectarParte> = actual === '6' && /^\s*\**\s*preguntas?\s*\d/i.test(linea) ? null : detectarParte(linea)
    // un número solo en su línea abre una parte solo si va después de la actual (un «2» suelto dentro
    // de la parte 3 es contenido, no la parte 2)
    if (p && p !== 'grupo' && p.solo && actual && ORDEN.indexOf(p.num) <= ORDEN.indexOf(actual)) p = null
    if (p === 'grupo') continue
    if (p) {
      actual = p.num
      out.partes[actual] = out.partes[actual] ?? []
      if (p.resto) out.partes[actual]!.push(p.resto)
      continue
    }
    if (!actual) {
      // Lo que viene antes de la primera parte es el título.
      const t = linea.replace(/^[#\s*]+/, '').replace(/\*\*/g, '').trim()
      if (!out.titulo && t) out.titulo = t
      else if (t) out.partes['1.1'] = [...(out.partes['1.1'] ?? []), t]
      continue
    }
    if (actual === '5') {
      const d = detectarFila(linea, def)
      if (d) {
        out.matriz![d.etiqueta] = d.valor
        continue
      }
      if (/^\s*\|?\s*dimension/i.test(normalizar(linea))) continue
    }
    out.partes[actual]!.push(linea.replace(/^\s*[-*•]\s+/, '• ').replace(/\*\*/g, ''))
  }
  return out
}

/**
 * Contenido desde un campo por parte (lo que José pega en cada casilla del formulario). Si una
 * casilla trae también el rótulo de la parte («1.1 Explicación sencilla:…»), el rótulo se quita.
 * En la parte 5, las líneas que empiezan con el nombre de una fila de la matriz («Excel: …») van a
 * su fila; las demás quedan como texto debajo de la matriz.
 */
export function contenidoDesdeCampos(titulo: string, campos: Partial<Record<string, string>>, version: VersionProtocolo = VERSION_DEFECTO): ContenidoProtocolo {
  const def = defVersion(version)
  const out: ContenidoProtocolo = { titulo: titulo.trim(), partes: {}, matriz: {}, version: def.id }
  for (const p of [...def.partes, def.pregunta]) {
    const texto = campos[p.num] ?? ''
    const lineas = texto.replace(/\r/g, '').split('\n').map((l) => l.trimEnd())
    while (lineas.length && !lineas[0].trim()) lineas.shift()
    while (lineas.length && !lineas[lineas.length - 1].trim()) lineas.pop()
    if (!lineas.length) continue
    // rótulo pegado junto con el contenido
    const r = detectarParte(lineas[0])
    if (r && r !== 'grupo' && r.num === p.num) {
      lineas.shift()
      if (r.resto) lineas.unshift(r.resto)
    }
    const propias: string[] = []
    for (const linea of lineas) {
      if (!linea.trim()) continue
      if (p.num === '5') {
        const d = detectarFila(linea, def)
        if (d) {
          out.matriz![d.etiqueta] = d.valor
          continue
        }
        if (/^\s*\|?\s*:?-{3,}/.test(linea) || /^\s*\|?\s*dimension/i.test(normalizar(linea))) continue
      }
      propias.push(linea.replace(/^\s*[-*•]\s+/, '• ').replace(/\*\*/g, ''))
    }
    if (propias.length) out.partes[p.num] = propias
  }
  return out
}

// ───────────────────────── Filas de implementación recordadas ─────────────────────────

const CLAVE_FILAS = 'cv-filas-implementacion'

/** Las filas de la parte 5 que se eligieron la última vez (en este equipo). Null = todas. */
export function filasRecordadas(): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_FILAS) ?? 'null')
    return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : null
  } catch {
    return null
  }
}

export function recordarFilas(filas: string[] | null) {
  try {
    if (filas) localStorage.setItem(CLAVE_FILAS, JSON.stringify(filas))
    else localStorage.removeItem(CLAVE_FILAS)
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
}

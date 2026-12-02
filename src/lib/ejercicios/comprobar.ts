import type { Comprobacion, Ejercicio, ResultadoComprobacion } from './tipos'
import { TABLAS_SQL, type TablaSQL } from './datosSql'
import urlMotor from '../../../node_modules/alasql/dist/alasql.min.js?url'

/* ───────────── Fórmulas (Excel, DAX, Power Fx) ───────────── */

/** Nombres de funciones de Excel en español → inglés (así una fórmula en cualquiera de los dos vale). */
const ES_EN: Record<string, string> = {
  SUMA: 'SUM', PROMEDIO: 'AVERAGE', CONTAR: 'COUNT', CONTARA: 'COUNTA', 'CONTAR.BLANCO': 'COUNTBLANK',
  'CONTAR.SI': 'COUNTIF', 'CONTAR.SI.CONJUNTO': 'COUNTIFS', 'SUMAR.SI': 'SUMIF', 'SUMAR.SI.CONJUNTO': 'SUMIFS',
  'PROMEDIO.SI': 'AVERAGEIF', 'PROMEDIO.SI.CONJUNTO': 'AVERAGEIFS', SI: 'IF', 'SI.ERROR': 'IFERROR', 'SI.CONJUNTO': 'IFS',
  'SI.ND': 'IFNA', Y: 'AND', O: 'OR', NO: 'NOT', BUSCARX: 'XLOOKUP', BUSCARV: 'VLOOKUP', BUSCARH: 'HLOOKUP', BUSCAR: 'LOOKUP',
  INDICE: 'INDEX', COINCIDIR: 'MATCH', COINCIDIRX: 'XMATCH', FILTRAR: 'FILTER', UNICOS: 'UNIQUE', ORDENAR: 'SORT',
  ORDENARPOR: 'SORTBY', SECUENCIA: 'SEQUENCE', REDONDEAR: 'ROUND', 'REDONDEAR.MENOS': 'ROUNDDOWN', 'REDONDEAR.MAS': 'ROUNDUP',
  ENTERO: 'INT', TEXTO: 'TEXT', FECHA: 'DATE', HOY: 'TODAY', AHORA: 'NOW', ANO: 'YEAR', MES: 'MONTH', DIA: 'DAY',
  SIFECHA: 'DATEDIF', 'DIAS.LAB': 'NETWORKDAYS', 'DIAS.LAB.INTL': 'NETWORKDAYS.INTL', 'DIA.LAB': 'WORKDAY', 'FRAC.ANO': 'YEARFRAC',
  'FIN.MES': 'EOMONTH', 'FECHA.MES': 'EDATE', CONCATENAR: 'CONCATENATE', UNIRCADENAS: 'TEXTJOIN', IZQUIERDA: 'LEFT',
  DERECHA: 'RIGHT', EXTRAE: 'MID', LARGO: 'LEN', MAYUSC: 'UPPER', MINUSC: 'LOWER', NOMPROPIO: 'PROPER', ESPACIOS: 'TRIM',
  SUSTITUIR: 'SUBSTITUTE', HALLAR: 'SEARCH', ENCONTRAR: 'FIND', VALOR: 'VALUE', SUMAPRODUCTO: 'SUMPRODUCT', ESBLANCO: 'ISBLANK',
  ESERROR: 'ISERROR', ESNUMERO: 'ISNUMBER', ELEGIR: 'CHOOSE', DESREF: 'OFFSET', INDIRECTO: 'INDIRECT', JERARQUIA: 'RANK',
  'JERARQUIA.EQV': 'RANK.EQ', SUBTOTALES: 'SUBTOTAL', AGREGAR: 'AGGREGATE', TRANSPONER: 'TRANSPOSE', APILARV: 'VSTACK',
  ELEGIRCOLS: 'CHOOSECOLS',
}
const EN_ES: Record<string, string> = Object.fromEntries(Object.entries(ES_EN).map(([es, en]) => [en, es]))

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Parte el texto en trozos de código y de texto entre comillas (lo de adentro no se toca igual). */
function trozos(f: string): { cod: boolean; t: string }[] {
  const out: { cod: boolean; t: string }[] = []
  let i = 0
  while (i < f.length) {
    const q = f.indexOf('"', i)
    if (q < 0) {
      out.push({ cod: true, t: f.slice(i) })
      break
    }
    if (q > i) out.push({ cod: true, t: f.slice(i, q) })
    // "" dentro de un texto es una comilla escrita
    let fin = q + 1
    while (fin < f.length) {
      if (f[fin] === '"' && f[fin + 1] === '"') fin += 2
      else if (f[fin] === '"') break
      else fin++
    }
    out.push({ cod: false, t: f.slice(q, fin + 1) })
    i = fin + 1
  }
  return out
}

/** Forma común de una fórmula para compararla con las válidas. */
export function normalizarFormula(f: string, lenguaje: 'excel' | 'dax' | 'powerfx', dolar = false): string {
  let s = f.trim()
  if (lenguaje === 'dax') {
    // «Total Sueldos = SUM(...)» o «Total Sueldos := ...»: el nombre de la medida no se compara
    const m = /^[^=()[\]"']+?:?=(?!=)/.exec(s)
    if (m && !/[<>!]$/.test(m[0].slice(0, -1))) s = s.slice(m[0].length)
  }
  s = s.replace(/^\s*=/, '')
  let out = trozos(s)
    .map(({ cod, t }) => {
      let x = sinTildes(t).toUpperCase()
      if (!cod) return x
      x = x.replace(/\s+/g, '').replace(/;/g, ',').replace(/_XLFN\./g, '').replace(/@/g, '')
      if (lenguaje === 'excel') {
        x = x.replace(/([A-Z][A-Z0-9.]*)\(/g, (all, nombre: string) => (ES_EN[nombre] ? ES_EN[nombre] + '(' : all))
        x = x.replace(/\bVERDADERO\b/g, 'TRUE').replace(/\bFALSO\b/g, 'FALSE')
      }
      if (lenguaje === 'dax') x = x.replace(/'([^']+)'\[/g, '$1[')
      if (!dolar) x = x.replace(/\$/g, '')
      return x
    })
    .join('')
  // en Excel, un número decimal con coma (0,05) ya pasó a «0.05»? No: la coma separa argumentos.
  out = out.replace(/\s+/g, '')
  return out
}

const funcionesDe = (norm: string) => [...new Set([...norm.replace(/"[^"]*"/g, '').matchAll(/([A-Z][A-Z0-9.]*)\(/g)].map((m) => m[1]))]

/** Nombre para mostrar: en Excel, «BUSCARX (XLOOKUP)». */
const nombreFuncion = (en: string, lenguaje: string) => (lenguaje === 'excel' && EN_ES[en] ? `${EN_ES[en]} (${en})` : en)

function parentesisBalanceados(f: string): boolean {
  let n = 0
  for (const { cod, t } of trozos(f)) {
    if (!cod) continue
    for (const c of t) {
      if (c === '(') n++
      else if (c === ')') n--
      if (n < 0) return false
    }
  }
  return n === 0
}

export function comprobarFormula(respuesta: string, c: Extract<Comprobacion, { tipo: 'formula' }>): ResultadoComprobacion {
  const r = respuesta.trim()
  if (!r) return { ok: false, mensaje: 'Escribe tu fórmula primero.' }
  if ((r.match(/"/g) ?? []).length % 2) return { ok: false, mensaje: 'Te falta cerrar unas comillas (").' }
  if (!parentesisBalanceados(r)) return { ok: false, mensaje: 'Los paréntesis no cuadran: cada «(» necesita su «)».' }
  const tuya = normalizarFormula(r, c.lenguaje, c.dolar)
  for (const a of c.aceptadas) {
    if (a.startsWith('re:')) {
      if (new RegExp(a.slice(3)).test(tuya)) return { ok: true, mensaje: '¡Bien! Tu fórmula es correcta.' }
    } else if (normalizarFormula(a, c.lenguaje, c.dolar) === tuya) return { ok: true, mensaje: '¡Bien! Tu fórmula es correcta.' }
  }
  // Pistas: qué funciones faltan o sobran comparando con la primera forma válida
  const base = c.aceptadas.find((a) => !a.startsWith('re:')) ?? ''
  const esperadas = funcionesDe(normalizarFormula(base, c.lenguaje, c.dolar))
  const usadas = funcionesDe(tuya)
  const pistas: string[] = []
  const validas = new Set(c.aceptadas.flatMap((a) => (a.startsWith('re:') ? [...a.matchAll(/([A-Z][A-Z0-9.]*)\\?\(/g)].map((m) => m[1]) : funcionesDe(normalizarFormula(a, c.lenguaje, c.dolar)))))
  const ajenas = usadas.filter((f) => !validas.has(f))
  const faltan = ajenas.length || !usadas.length ? esperadas.filter((f) => !usadas.includes(f)) : []
  if (faltan.length && ajenas.length) pistas.push(`Usaste ${ajenas.map((f) => nombreFuncion(f, c.lenguaje)).join(', ')}; aquí conviene ${faltan.map((f) => nombreFuncion(f, c.lenguaje)).join(', ')}.`)
  else if (faltan.length) pistas.push(`Te falta usar ${faltan.map((f) => nombreFuncion(f, c.lenguaje)).join(', ')}.`)
  else if (ajenas.length) pistas.push(`${ajenas.map((f) => nombreFuncion(f, c.lenguaje)).join(', ')} no hace falta aquí.`)
  else pistas.push('Las funciones son las correctas: revisa los rangos, el orden de los argumentos y los criterios.')
  if (c.dolar && !r.includes('$')) pistas.push('Ojo con las referencias: al copiar la fórmula, ¿qué celda tiene que quedar fija?')
  return { ok: false, mensaje: `Todavía no. ${pistas.join(' ')}`, nota: 'Comparo tu fórmula con las formas válidas que conozco. Si crees que la tuya también vale, pide a la IA que la revise.' }
}

/* ───────────── Opciones y orden ───────────── */

export function comprobarOpcion(elegidas: number[], c: Extract<Comprobacion, { tipo: 'opcion' }>): ResultadoComprobacion {
  if (!elegidas.length) return { ok: false, mensaje: 'Elige una opción primero.' }
  const bien = new Set(c.correctas)
  const ok = elegidas.length === bien.size && elegidas.every((i) => bien.has(i))
  if (ok) return { ok, mensaje: '¡Bien! Es la respuesta correcta.' }
  if (c.correctas.length > 1) {
    const aciertos = elegidas.filter((i) => bien.has(i)).length
    return { ok, mensaje: `Todavía no: acertaste ${aciertos} de ${c.correctas.length} y marcaste ${elegidas.length - aciertos} que no van.` }
  }
  const i = elegidas[0]
  return { ok, mensaje: `Todavía no.${c.porque?.[i] ? ' ' + c.porque[i] : ''}` }
}

/**
 * Variante difícil: `elegidas` son posiciones en [...pasos, ...distractores], en el orden que las pusiste.
 * Dice cuántas están en su lugar, cuáles no van (y por qué) y cuántas faltan.
 */
export function comprobarArmado(elegidas: number[], c: Extract<Comprobacion, { tipo: 'orden' }>): ResultadoComprobacion {
  const n = c.pasos.length
  const ok = elegidas.length === n && elegidas.every((x, i) => x === i)
  if (ok) return { ok, mensaje: '¡Bien! Elegiste los pasos que van y en su orden.' }
  const sobran = elegidas.filter((x) => x >= n).map((x) => c.distractores?.[x - n]).filter((d): d is { t: string; porque: string } => !!d)
  const faltan = n - elegidas.filter((x) => x < n).length
  const enSuLugar = elegidas.filter((x, i) => x === i).length
  const partes = [`${enSuLugar} de ${n} pasos están en su lugar.`]
  if (faltan) partes.push(faltan === 1 ? 'Falta 1 paso que sí va.' : `Faltan ${faltan} pasos que sí van.`)
  for (const d of sobran) partes.push(`«${d.t}» no va: ${d.porque}`)
  return { ok, mensaje: `Todavía no. ${partes.join(' ')}` }
}

export function comprobarOrden(orden: number[], c: Extract<Comprobacion, { tipo: 'orden' }>): ResultadoComprobacion {
  const enSuLugar = orden.filter((p, i) => p === i).length
  const ok = enSuLugar === c.pasos.length && orden.length === c.pasos.length
  return ok ? { ok, mensaje: '¡Bien! Ese es el orden.' } : { ok, mensaje: `Todavía no: ${enSuLugar} de ${c.pasos.length} pasos están en su lugar.` }
}

/* ───────────── SQL (se ejecuta de verdad sobre las tablas de práctica) ───────────── */

const TIPOS_SQL = new Set(['INT', 'INTEGER', 'VARCHAR', 'NVARCHAR', 'CHAR', 'NCHAR', 'STRING', 'DATE', 'DATETIME', 'DATETIME2', 'DECIMAL', 'NUMERIC', 'FLOAT', 'MONEY', 'BIT', 'NUMBER', 'REAL', 'SMALLINT', 'BIGINT', 'TEXT', 'TIME'])

export interface PreparadoSQL {
  sql?: string
  error?: string
  nota?: string
}

/**
 * Deja la consulta lista para el motor de práctica (AlaSQL, que se parece a SQL Server pero no es igual):
 * quita comentarios, «dbo.», cambia ISNULL por COALESCE y pone los alias entre corchetes (así «AS total» no
 * choca con palabras reservadas del motor). Solo se permiten consultas (SELECT o WITH).
 */
export function prepararSQL(texto: string): PreparadoSQL {
  let s = texto
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .trim()
    .replace(/;+\s*$/, '')
    .trim()
  if (!s) return { error: 'Escribe tu consulta primero.' }
  if (s.includes(';')) return { error: 'Escribe una sola consulta (sin «;» en medio).' }
  if (!/^(SELECT|WITH)\b/i.test(s)) return { error: 'En esta práctica solo se ejecutan consultas que empiezan con SELECT o WITH (no se modifican las tablas).' }
  if (/(=|<>|!=)\s*NULL\b/i.test(s) || /\bNULL\s*(=|<>|!=)/i.test(s)) return { error: 'En SQL Server, «= NULL» nunca es verdadero (ni «<> NULL»). Para preguntar si algo está vacío se usa IS NULL o IS NOT NULL.' }
  let nota: string | undefined
  if (/\bOVER\s*\(/i.test(s)) nota = 'Las funciones de ventana (OVER) no se calculan bien en este motor de práctica: si el resultado no cuadra, pide a la IA que revise tu consulta.'
  s = s.replace(/\bdbo\./gi, '').replace(/\bISNULL\s*\(/gi, 'COALESCE(')
  s = s.replace(/\bAS\s+(?:\[([^\]]+)\]|"([^"]+)"|'([^']+)'|([A-Za-z_À-ſ][\wÀ-ſ]*))/g, (all, b?: string, d?: string, q?: string, w?: string) => {
    const nombre = b ?? d ?? q ?? w ?? ''
    if (w && TIPOS_SQL.has(w.toUpperCase())) return all
    return `AS [${nombre}]`
  })
  return { sql: s, nota }
}

type Alasql = typeof import('alasql')
let motor: Promise<Alasql> | null = null
/**
 * El motor se carga solo al primer ejercicio de SQL (pesa ~550 KB). En el navegador se usa su versión
 * para navegador como un script aparte: empaquetado con el resto de la app falla («require is not defined»).
 */
const cargarMotor = () =>
  (motor ??=
    typeof document === 'undefined'
      ? // fuera del navegador (pruebas): el paquete normal, sin que Vite lo meta en la app
        (import(/* @vite-ignore */ ['ala', 'sql'].join('')) as Promise<unknown>).then((m) => (m as { default?: Alasql }).default ?? (m as Alasql))
      : new Promise<Alasql>((ok, mal) => {
          const w = window as unknown as { alasql?: Alasql }
          if (w.alasql) return ok(w.alasql)
          const s = document.createElement('script')
          s.src = urlMotor
          s.async = true
          s.onload = () => (w.alasql ? ok(w.alasql) : mal(new Error('No se pudo iniciar el motor de práctica de SQL.')))
          s.onerror = () => {
            motor = null
            mal(new Error('No se pudo cargar el motor de práctica de SQL (revisa tu conexión y vuelve a intentar).'))
          }
          document.head.appendChild(s)
        }))

export interface TablaResultado {
  columnas: string[]
  filas: unknown[][]
}

/** Ejecuta la consulta en una base nueva con las tablas de práctica (las de la variante, si las hay). */
export async function correrSQL(texto: string, tablas: TablaSQL[] = TABLAS_SQL): Promise<TablaResultado & { nota?: string }> {
  const p = prepararSQL(texto)
  if (p.error || !p.sql) throw new Error(p.error)
  const alasql = await cargarMotor()
  const db = new alasql.Database() as unknown as { exec: (sql: string) => unknown; tables: Record<string, { data: Record<string, unknown>[] }> }
  for (const t of tablas) {
    db.exec(`CREATE TABLE ${t.nombre} (${t.columnas.map((c) => `${c.nombre} ${c.tipo}`).join(', ')})`)
    db.tables[t.nombre].data = t.filas.map((f) => Object.fromEntries(t.columnas.map((c, i) => [c.nombre, f[i]])))
  }
  let crudo: unknown
  try {
    crudo = db.exec(p.sql)
  } catch (e) {
    const m = e instanceof Error ? e.message.split('\n')[0] : String(e)
    throw new Error(`No se pudo ejecutar: ${traducirError(m)}`)
  }
  if (!Array.isArray(crudo)) throw new Error('La consulta no devolvió filas.')
  const filasObj = crudo as Record<string, unknown>[]
  const columnas: string[] = []
  for (const f of filasObj) for (const k of Object.keys(f)) if (!columnas.includes(k)) columnas.push(k)
  return { columnas, filas: filasObj.map((f) => columnas.map((c) => (f[c] === undefined ? null : f[c]))), nota: p.nota }
}

function traducirError(m: string): string {
  const t = /Table does not exist: (\w+)/.exec(m)
  if (t) return `no existe la tabla «${t[1]}». Las tablas son: ${TABLAS_SQL.map((x) => x.nombre).join(', ')}.`
  const c = /Column does not exist: (\w+)/i.exec(m)
  if (c) return `no existe la columna «${c[1]}».`
  if (/Parse error/i.test(m)) return 'hay un error de escritura (una coma, un paréntesis o una palabra mal puesta).'
  return m
}

const valorComparable = (v: unknown) => {
  if (v === null || v === undefined) return null
  if (typeof v === 'number') return Math.round(v * 100) / 100
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  const n = typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : NaN
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : String(v).trim()
}
const claveFila = (f: unknown[]) => JSON.stringify(f.map(valorComparable))

export async function comprobarSQL(texto: string, c: Extract<Comprobacion, { tipo: 'sql' }>, tablas: TablaSQL[] = TABLAS_SQL): Promise<ResultadoComprobacion> {
  let tuyo: TablaResultado & { nota?: string }
  try {
    tuyo = await correrSQL(texto, tablas)
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : String(e), nota: 'Este motor de práctica se parece a SQL Server pero no es igual. Si crees que tu consulta está bien, pide a la IA que la revise.' }
  }
  const esperado = await correrSQL(c.modelo, tablas)
  const base = { tuyo, esperado, ...(tuyo.nota ? { nota: tuyo.nota } : {}) }
  if (tuyo.columnas.length !== esperado.columnas.length)
    return { ok: false, mensaje: `Tu consulta devuelve ${tuyo.columnas.length} ${tuyo.columnas.length === 1 ? 'columna' : 'columnas'} y se esperaban ${esperado.columnas.length}. Revisa qué pones después de SELECT.`, ...base }
  if (tuyo.filas.length !== esperado.filas.length)
    return { ok: false, mensaje: `Tu consulta devuelve ${tuyo.filas.length} ${tuyo.filas.length === 1 ? 'fila' : 'filas'} y se esperaban ${esperado.filas.length}. Revisa los filtros (WHERE, HAVING) y las uniones (JOIN).`, ...base }
  const a = tuyo.filas.map(claveFila)
  const b = esperado.filas.map(claveFila)
  const mismas = [...a].sort().join('|') === [...b].sort().join('|')
  if (!mismas) return { ok: false, mensaje: 'Tiene la cantidad correcta de filas y columnas, pero los valores no coinciden. Revisa las columnas, las condiciones y los cálculos (y que las columnas vayan en el orden del enunciado).', ...base }
  if (c.orden && a.join('|') !== b.join('|')) return { ok: false, mensaje: 'Las filas son las correctas pero están en otro orden: revisa el ORDER BY (ASC o DESC).', ...base }
  return { ok: true, mensaje: '¡Bien! Tu consulta da el resultado correcto.', ...base }
}

/* ───────────── Casos con IA ───────────── */

export type Veredicto = 'CORRECTO' | 'PARCIAL' | 'INCORRECTO' | 'ENTENDIDO' | 'SIGUE'

/** Lee la primera línea «VEREDICTO: …» de la IA y devuelve el resto como explicación. */
export function leerVeredicto(texto: string): { veredicto: Veredicto | null; resto: string } {
  const m = /^\s*\**\s*VEREDICTO\s*:\s*\**\s*(CORRECTO|PARCIAL|INCORRECTO|ENTENDIDO|SIGUE)\b\**\s*/i.exec(texto)
  if (!m) return { veredicto: null, resto: texto.trim() }
  return { veredicto: m[1].toUpperCase() as Veredicto, resto: texto.slice(m[0].length).trim() }
}

const REGLAS_IA = `Reglas:
- Escribe en español sencillo, para alguien que está aprendiendo.
- No inventes normas, artículos, cifras ni funciones. Si la pauta trae un dato marcado «verifica», dilo así. Si no estás seguro de algo, dilo.
- La pauta la escribió el profesor de memoria: si ves en ella un error, avísalo con tu sustento.`

/** Primera corrección de un caso (o de una respuesta que no se pudo comprobar sola). */
export function instruccionCaso(e: Ejercicio, respuesta: string, enviar: boolean): string {
  const pauta = e.check.tipo === 'ia' ? e.check.pauta : ''
  return `Eres un tutor que corrige un ejercicio del curso «${e.titulo}».
${REGLAS_IA}

Enunciado: ${e.enunciado}
${e.caso ? `Contexto: ${e.caso}\n` : ''}Pauta de corrección (lo que debe tener una buena respuesta): ${pauta}

Respuesta del estudiante:
"""
${respuesta}
"""

Empieza tu respuesta con una línea que diga exactamente «VEREDICTO: CORRECTO», «VEREDICTO: PARCIAL» o «VEREDICTO: INCORRECTO».
${
  enviar
    ? `Después:
- Si es CORRECTO: felicita en una línea y explica por qué está bien y qué se puede agregar para que sea excelente.
- Si es PARCIAL o INCORRECTO: di qué está bien y qué falta o está mal, sin dar todavía la respuesta completa. Luego explícalo con este formato de 6 partes:
  1.1 Explicación clásica (qué es, con un ejemplo clásico)
  1.2 Cereza del pastel (otra forma de verlo, con imaginación y un ejemplo cotidiano)
  2 Explicación técnica (norma, fórmula o dato duro, con su fuente)
  3 Anotaciones (lo importante, con su justificación)
  4 Subrayado (las palabras clave)
  5 Implementación (cómo se aplica a este caso, paso a paso)
  6 Pregunta de cierre: UNA pregunta para que el estudiante responda con sus palabras y demuestre que lo entendió.`
    : `Después, en 2 a 4 líneas, di qué está bien y qué falta, sin dar la respuesta completa (el estudiante solo quiere saber si va bien).`
}`
}

/** Siguiente turno de la conversación del caso: evalúa la nueva respuesta o responde la duda. */
export function instruccionSeguimiento(e: Ejercicio, charla: { de: 'yo' | 'ia'; texto: string }[]): string {
  const pauta = e.check.tipo === 'ia' ? e.check.pauta : ''
  const hilo = charla.map((m) => `${m.de === 'yo' ? 'ESTUDIANTE' : 'TUTOR'}: ${m.texto}`).join('\n\n')
  return `Eres un tutor que guía a un estudiante en el ejercicio «${e.titulo}».
${REGLAS_IA}

Enunciado: ${e.enunciado}
${e.caso ? `Contexto: ${e.caso}\n` : ''}Pauta: ${pauta}

Conversación hasta ahora:
${hilo}

Responde al último mensaje del estudiante. Empieza con una línea «VEREDICTO: ENTENDIDO» si con sus respuestas ya demostró que domina el caso, o «VEREDICTO: SIGUE» si todavía no (o si solo hizo una pregunta).
- Si hizo una pregunta, respóndela con ejemplos.
- Si respondió tu pregunta, corrígela con amabilidad y precisión.
- Si todavía no lo domina, termina con UNA nueva pregunta, más fácil o desde otro ángulo.
- Si ya lo domina, resume en 3 líneas lo que aprendió e invítalo a preguntar más o a terminar.`
}

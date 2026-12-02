import type { Comprobacion, Ejercicio, TablaDatos } from './tipos'
import { entrada, usadas, type Argumento, type EntradaGlosario, type Lenguaje } from './glosario'
import { TABLAS_SQL, type TablaSQL } from './datosSql'

/**
 * Explicación palabra por palabra de una respuesta (José, 2 dic 2026: «pusiste X porque…»).
 *
 * Fórmulas (Excel, DAX, Power Fx): cada función con su para qué, cada argumento con el lugar que ocupa
 * y qué es lo que pusiste ahí (en Excel, qué columna y qué filas de los datos son esas celdas), cada
 * operador y cada «$». SQL: cláusula por cláusula, con lo que es cada columna en las tablas de práctica.
 * No inventa: lo que no reconoce lo deja sin explicar en vez de adivinar.
 */

export interface LineaExplicacion {
  /** El trozo de la respuesta. */
  parte: string
  /** Por qué va ahí (sigue a «Pusiste X…»). */
  porque: string
  /** 0 = lo de afuera; 1, 2… lo que va dentro. */
  nivel: number
}

/* ───────────── Fórmulas ───────────── */

type Tok =
  | { k: 'str' | 'num' | 'ref' | 'col' | 'med' | 'id' | 'op' | 'sep' | 'lp' | 'rp'; t: string }
  | { k: 'fn'; t: string; nombre: string }

const RE_REF = /^\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?|^\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}(?![A-Za-z0-9(])/
const LETRA = 'A-Za-zÁÉÍÓÚÑáéíóúñÜü_'

function tokens(f: string, lenguaje: Lenguaje): Tok[] {
  const out: Tok[] = []
  // con «;» en la fórmula, la coma es decimal (Excel en español); si no, separa argumentos
  const puntoYComa = /;/.test(f.replace(/"[^"]*"/g, ''))
  let i = 0
  while (i < f.length) {
    const r = f.slice(i)
    let m: RegExpMatchArray | null
    if (/^\s/.test(r)) {
      i++
      continue
    }
    if ((m = r.match(/^"(?:[^"]|"")*"?/))) out.push({ k: 'str', t: m[0] })
    else if ((m = r.match(new RegExp(`^([${LETRA}][${LETRA}0-9.]*)\\s*\\(`)))) out.push({ k: 'fn', t: m[1], nombre: m[1] })
    else if (lenguaje === 'excel' && (m = r.match(RE_REF))) out.push({ k: 'ref', t: m[0] })
    else if ((m = r.match(new RegExp(`^(?:'[^']+'|[${LETRA}][${LETRA}0-9]*)\\[[^\\]]+\\]`)))) out.push({ k: 'col', t: m[0] })
    else if ((m = r.match(/^\[[^\]]+\]/))) out.push({ k: 'med', t: m[0] })
    else if ((m = r.match(puntoYComa ? /^\d+(?:[.,]\d+)?%?/ : /^\d+(?:\.\d+)?%?/))) out.push({ k: 'num', t: m[0] })
    else if ((m = r.match(new RegExp(`^(?:'[^']+'|[${LETRA}][${LETRA}0-9.]*)`)))) out.push({ k: 'id', t: m[0] })
    else if ((m = r.match(/^(<=|>=|<>|[=<>+\-*/&^])/))) out.push({ k: 'op', t: m[0] })
    else if (r[0] === ';' || r[0] === ',') out.push({ k: 'sep', t: r[0] })
    else if (r[0] === '(') out.push({ k: 'lp', t: '(' })
    else if (r[0] === ')') out.push({ k: 'rp', t: ')' })
    else {
      i++
      continue
    }
    // la función se lleva también su «(»
    i += m ? m[0].length : 1
  }
  return out
}

type Nodo = { k: 'hoja'; tok: Tok } | { k: 'fn'; nombre: string; args: Nodo[][]; texto: string } | { k: 'grupo'; items: Nodo[]; texto: string }

const textoDe = (n: Nodo): string => (n.k === 'hoja' ? n.tok.t : n.texto)
const textoSec = (s: Nodo[]): string =>
  s
    .map(textoDe)
    .join(' ')
    .replace(/\s*([:;,()])\s*/g, '$1')
    .replace(/;/g, '; ')
    .replace(/\(\s+/g, '(')
    .trim()

function arbol(toks: Tok[]): Nodo[] {
  let i = 0
  const secuencia = (hasta: 'fin' | 'rp' | 'arg'): Nodo[] => {
    const s: Nodo[] = []
    while (i < toks.length) {
      const t = toks[i]
      if (t.k === 'rp' && hasta !== 'fin') break
      if (t.k === 'sep' && hasta === 'arg') break
      i++
      if (t.k === 'fn') {
        const args: Nodo[][] = []
        if (toks[i]?.k === 'rp') i++
        else {
          for (;;) {
            args.push(secuencia('arg'))
            const sig = toks[i]
            if (!sig) break
            i++
            if (sig.k === 'rp') break
          }
        }
        s.push({ k: 'fn', nombre: t.nombre, args, texto: `${t.nombre}(${args.map(textoSec).join('; ')})` })
      } else if (t.k === 'lp') {
        const items = secuencia('rp')
        if (toks[i]?.k === 'rp') i++
        s.push({ k: 'grupo', items, texto: `(${textoSec(items)})` })
      } else if (t.k !== 'rp' && t.k !== 'sep') s.push({ k: 'hoja', tok: t })
    }
    return s
  }
  return secuencia('fin')
}

/* Celdas de Excel → qué son en los datos del ejercicio */

const numCol = (l: string) => [...l.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)
const limpiarTitulo = (t: string) => t.replace(/\s*\([^)]*\)\s*$/, '')

function tablaEn(datos: TablaDatos[], col: number, fila: number) {
  for (const t of datos) {
    const m = t.desde?.match(/^([A-Z]+)(\d+)$/i)
    if (!m) continue
    const c0 = numCol(m[1])
    const f0 = Number(m[2])
    if (col >= c0 && col < c0 + t.columnas.length && fila >= f0 && fila <= f0 + t.filas.length) return { t, c0, f0 }
  }
  return null
}

function dolares(ref: string, hayDolar: boolean): string {
  const m = ref.match(/^(\$?)[A-Z]+(\$?)\d+/i)
  if (!m) return ''
  const [, c, f] = m
  if (c && f) return ' Con $ en la columna y en la fila: no cambia al copiar la fórmula.'
  if (f) return ' Con $ solo en la fila: al copiar hacia abajo la fila no cambia.'
  if (c) return ' Con $ solo en la columna: al copiar hacia los lados la columna no cambia.'
  return hayDolar ? ' Sin $: al copiar la fórmula, esta referencia se mueve.' : ''
}

/** Qué es una celda o un rango en los datos del ejercicio. */
export function queEsCelda(ref: string, datos: TablaDatos[] | undefined): string {
  const limpio = ref.replace(/\$/g, '').toUpperCase()
  const m = limpio.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/)
  if (!m) {
    const col = limpio.match(/^([A-Z]+):([A-Z]+)$/)
    return col ? `las columnas ${col[1]} a ${col[2]} completas` : ''
  }
  const c1 = numCol(m[1])
  const f1 = Number(m[2])
  const sitio = datos ? tablaEn(datos, c1, f1) : null
  if (!m[3]) {
    if (!sitio) return `la celda ${limpio} (fuera de las tablas de datos)`
    const { t, c0, f0 } = sitio
    const col = t.columnas[c1 - c0]
    if (f1 === f0) return `la celda ${limpio} de «${limpiarTitulo(t.titulo)}», que dice «${col}»`
    const fila = t.filas[f1 - f0 - 1]
    const iNombre = t.columnas.findIndex((x) => /^nombre/i.test(x))
    const quien = iNombre >= 0 && iNombre !== c1 - c0 ? ` de ${fila[iNombre]}` : ''
    return `«${col}»${quien} (fila ${f1} de ${limpiarTitulo(t.titulo)}): ${fila[c1 - c0] ?? 'vacía'}`
  }
  const c2 = numCol(m[3])
  const f2 = Number(m[4])
  if (!sitio) return `el rango ${limpio} (fuera de las tablas de datos)`
  const { t, c0, f0 } = sitio
  const ultima = f0 + t.filas.length
  const filas = f1 === f0 + 1 && f2 === ultima ? 'todas las filas de datos, sin el encabezado' : f1 === f0 && f2 === ultima ? 'con el encabezado incluido' : `filas ${f1} a ${f2}`
  const cols = c1 === c2 ? `la columna «${t.columnas[c1 - c0]}»` : `las columnas «${t.columnas[c1 - c0]}» a «${t.columnas[c2 - c0] ?? m[3]}»`
  return `${cols} de ${limpiarTitulo(t.titulo)} (${filas})`
}

const OPS: Record<string, string> = {
  '=': 'compara: pide que lo de la izquierda sea igual a lo de la derecha',
  '<>': 'compara: distinto de',
  '>=': 'compara: mayor o igual que',
  '<=': 'compara: menor o igual que',
  '>': 'compara: mayor que',
  '<': 'compara: menor que',
  '+': 'suma',
  '-': 'resta (o vuelve negativo el número que sigue)',
  '*': 'multiplica',
  '/': 'divide',
  '&': 'une dos textos en uno',
  '^': 'eleva a una potencia',
}

const PALABRAS: Record<string, string> = {
  VERDADERO: 'verdadero (sí)',
  TRUE: 'verdadero (sí)',
  FALSO: 'falso (no)',
  FALSE: 'falso (no)',
  YEAR: 'el intervalo en años',
  QUARTER: 'el intervalo en trimestres',
  MONTH: 'el intervalo en meses',
  DAY: 'el intervalo en días',
}

interface Ctx {
  lenguaje: Lenguaje
  datos?: TablaDatos[]
  hayDolar: boolean
}

function queEsHoja(tok: Tok, ctx: Ctx, enRol = false): string {
  const t = tok.t
  switch (tok.k) {
    case 'ref':
      return `es ${queEsCelda(t, ctx.datos)}.${dolares(t, ctx.hayDolar)}`
    case 'col': {
      const m = t.match(/^'?([^'[]+)'?\[([^\]]+)\]$/)
      return m ? `es la columna ${m[2]} de la tabla ${m[1]}.` : 'es una columna.'
    }
    case 'med':
      return `es la medida ${t}: un cálculo que ya existe en el modelo y se reutiliza.`
    case 'str': {
      const v = t.replace(/^"|"$/g, '').replace(/""/g, '"')
      const c = v.match(/^(<=|>=|<>|=|<|>)\s*(.*)$/)
      if (c) return `es una condición escrita como texto: ${OPS[c[1]].replace('compara: ', '').replace('pide que lo de la izquierda sea igual a lo de la derecha', 'igual a')} ${c[2]}.`
      return `es el texto «${v}»: los textos van entre comillas para que no se confundan con nombres o funciones.`
    }
    case 'num':
      return `es el número ${t}, escrito tal cual en la fórmula.`
    case 'op':
      return OPS[t] ? `${OPS[t]}.` : ''
    case 'id': {
      const p = PALABRAS[t.toUpperCase()]
      if (p) return `es ${p}.`
      if (/^ThisRecord\./i.test(t)) return `es la columna ${t.slice(11)} del registro que se está revisando.`
      if (ctx.lenguaje === 'dax') return `es la tabla ${t}.`
      if (ctx.lenguaje === 'powerfx') return enRol ? `es ${t.replace(/'/g, '')}.` : `es la columna ${t.replace(/'/g, '')} de cada registro.`
      return ''
    }
    default:
      return ''
  }
}

/** El argumento que ocupa el lugar i (los últimos se repiten: rango2, criterio2…). */
function argumento(e: EntradaGlosario | undefined, i: number): Argumento | undefined {
  const a = e?.args
  if (!a?.length) return undefined
  if (i < a.length) return a[i]
  const ult = a[a.length - 1]
  const pen = a[a.length - 2]
  // pares que se repiten (rango2; criterio2)
  if (pen?.opcional && ult.opcional && /\d$/.test(pen.nombre) && /\d$/.test(ult.nombre)) return (i - a.length) % 2 === 0 ? pen : ult
  return ult.opcional ? ult : undefined
}

function explicarSecuencia(s: Nodo[], nivel: number, ctx: Ctx, out: LineaExplicacion[]) {
  for (const n of s) {
    if (n.k === 'fn') explicarFuncion(n, nivel, ctx, out)
    else if (n.k === 'grupo') {
      out.push({ parte: n.texto, porque: 'los paréntesis hacen que esto se calcule primero.', nivel })
      explicarSecuencia(n.items, nivel + 1, ctx, out)
    } else {
      const p = queEsHoja(n.tok, ctx)
      if (p) out.push({ parte: n.tok.t, porque: p, nivel })
    }
  }
}

function explicarFuncion(n: Extract<Nodo, { k: 'fn' }>, nivel: number, ctx: Ctx, out: LineaExplicacion[]) {
  const e = entrada(n.nombre, ctx.lenguaje)
  const enIngles = !!e?.ingles && e.ingles.toUpperCase() === n.nombre.toUpperCase() && e.ingles.toUpperCase() !== e.nombre.toUpperCase()
  const ingles = !e?.ingles || e.ingles.toUpperCase() === e.nombre.toUpperCase() ? '' : enIngles ? ` (en español, ${e.nombre})` : ` (en inglés, ${e.ingles})`
  out.push({ parte: n.nombre, porque: e ? `${e.paraQue}${ingles}.` : 'es una función que no está en el glosario: revísala en la ayuda de Microsoft.', nivel })
  n.args.forEach((arg, i) => {
    if (!arg.length) return
    const rol = argumento(e, i)
    const lugar = rol ? `va en «${rol.nombre}» (${rol.que})` : `es el argumento ${i + 1}`
    if (arg.length === 1 && arg[0].k === 'hoja') {
      const q = queEsHoja(arg[0].tok, ctx, true)
      out.push({ parte: arg[0].tok.t, porque: `${lugar}${q ? `: ${q.charAt(0).toLowerCase()}${q.slice(1)}` : '.'}`, nivel: nivel + 1 })
      return
    }
    out.push({ parte: textoSec(arg), porque: `${lugar}.`, nivel: nivel + 1 })
    explicarSecuencia(arg, nivel + 2, ctx, out)
  })
}

export function explicarFormula(texto: string, lenguaje: Exclude<Lenguaje, 'sql'>, datos?: TablaDatos[]): LineaExplicacion[] {
  const out: LineaExplicacion[] = []
  let f = texto.trim()
  if (!f) return out
  if (lenguaje === 'excel' && f.startsWith('=')) {
    out.push({ parte: '=', porque: 'toda fórmula de Excel empieza con =; sin él, Excel lo toma como texto.', nivel: 0 })
    f = f.slice(1)
  } else if (lenguaje === 'dax') {
    // «Nombre de la medida = …»
    const m = f.match(/^([^=()[\]"]+?)\s*=(?!=)\s*/)
    if (m && !/^\s*$/.test(m[1])) {
      out.push({ parte: `${m[1].trim()} =`, porque: 'es el nombre de la medida: lo que va antes del = es como se llamará en el informe.', nivel: 0 })
      f = f.slice(m[0].length)
    }
  }
  const ctx: Ctx = { lenguaje, datos, hayDolar: lenguaje === 'excel' && f.includes('$') }
  explicarSecuencia(arbol(tokens(f, lenguaje)), 0, ctx, out)
  return out
}

/* ───────────── SQL ───────────── */

const CLAUSULAS = /\b(SELECT|FROM|(?:INNER\s+|LEFT\s+(?:OUTER\s+)?|RIGHT\s+(?:OUTER\s+)?|FULL\s+(?:OUTER\s+)?)?JOIN|ON|WHERE|GROUP\s+BY|HAVING|ORDER\s+BY)\b/gi

/** Parte en trozos de primer nivel (fuera de comillas y paréntesis) con una expresión regular de cortes. */
function cortesArriba(sql: string, re: RegExp): { clave: string; resto: string }[] {
  const out: { clave: string; resto: string }[] = []
  // marca qué posiciones están dentro de comillas o paréntesis
  const dentro: boolean[] = []
  let prof = 0
  let com = false
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i]
    if (c === "'") com = !com
    if (!com && c === '(') prof++
    dentro[i] = com || prof > 0
    if (!com && c === ')') prof = Math.max(0, prof - 1)
  }
  const marcas: { i: number; clave: string }[] = []
  for (const m of sql.matchAll(re)) if (!dentro[m.index ?? 0]) marcas.push({ i: m.index ?? 0, clave: m[0] })
  marcas.forEach((m, k) => out.push({ clave: m.clave.replace(/\s+/g, ' ').toUpperCase(), resto: sql.slice(m.i + m.clave.length, marcas[k + 1]?.i ?? sql.length).trim() }))
  return out
}

/** Separa por comas de primer nivel. */
function porComas(t: string): string[] {
  const out: string[] = []
  let prof = 0
  let com = false
  let ini = 0
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (c === "'") com = !com
    else if (!com && c === '(') prof++
    else if (!com && c === ')') prof--
    else if (!com && prof === 0 && c === ',') {
      out.push(t.slice(ini, i).trim())
      ini = i + 1
    }
  }
  out.push(t.slice(ini).trim())
  return out.filter(Boolean)
}

interface CtxSQL {
  /** las tablas de práctica */
  t: TablaSQL[]
  /** alias o nombre → tabla */
  tablas: Map<string, string>
  /** nombres puestos con AS en el SELECT */
  alias: Set<string>
}

function queEsColumna(c: string, ctx: CtxSQL): string {
  const m = c.trim().match(/^(?:(\w+)\.)?(\w+|\*)$/)
  if (!m) return ''
  const [, alias, col] = m
  if (col === '*') return alias ? `todas las columnas de ${ctx.tablas.get(alias.toLowerCase()) ?? alias}` : 'todas las columnas'
  const candidatas = alias ? [ctx.tablas.get(alias.toLowerCase())] : [...new Set(ctx.tablas.values())]
  for (const nombre of candidatas) {
    const t = ctx.t.find((x) => x.nombre === nombre)
    const cc = t?.columnas.find((x) => x.nombre.toLowerCase() === col.toLowerCase())
    if (t && cc) return `la columna ${cc.nombre} de ${t.nombre} (${cc.que.charAt(0).toLowerCase()}${cc.que.slice(1)})`
  }
  return ''
}

/** Qué es un valor: una columna, un total (COUNT, SUM…), una subconsulta o lo escrito tal cual (números y textos). */
function queEsValor(v: string, ctx: CtxSQL): string {
  const t = v.trim()
  if (/^'.*'$/.test(t) || /^-?\d+(\.\d+)?$/.test(t)) return t
  if (/^\(\s*SELECT\b/i.test(t)) return `lo que da la subconsulta entre paréntesis ${t} (se calcula aparte para cada fila)`
  const agg = t.match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\((.*)\)$/i)
  if (agg) {
    const f = agg[1].toUpperCase()
    if (f === 'COUNT') return agg[2].trim() === '*' ? 'la cantidad de filas' : `la cantidad de valores no vacíos de ${queEsColumna(agg[2], ctx) || agg[2]}`
    const q = { SUM: 'la suma de', AVG: 'el promedio de', MIN: 'el valor más chico de', MAX: 'el valor más grande de' }[f as 'SUM']
    return `${q} ${queEsColumna(agg[2], ctx) || agg[2]}`
  }
  if (ctx.alias.has(t.toLowerCase())) return `la columna «${t}» que nombraste con AS`
  return queEsColumna(t, ctx) || t
}

function condicion(c: string, ctx: CtxSQL): string {
  const t = c.trim()
  let m: RegExpMatchArray | null
  if ((m = t.match(/^(.+?)\s+IS\s+(NOT\s+)?NULL$/i))) return `${queEsValor(m[1], ctx)} ${m[2] ? 'no está vacía' : 'está vacía (NULL)'}; con = NULL no funcionaría.`
  if ((m = t.match(/^(.+?)\s+(NOT\s+)?BETWEEN\s+(.+?)\s+AND\s+(.+)$/i))) return `${queEsValor(m[1], ctx)} ${m[2] ? 'no ' : ''}está entre ${m[3]} y ${m[4]} (incluye los dos).`
  if ((m = t.match(/^(.+?)\s+(NOT\s+)?LIKE\s+(.+)$/i))) return `${queEsValor(m[1], ctx)} ${m[2] ? 'no ' : ''}se parece a ${m[3]} (% = cualquier texto; _ = un carácter).`
  if ((m = t.match(/^(.+?)\s+(NOT\s+)?IN\s*\((.+)\)$/i))) return `${queEsValor(m[1], ctx)} ${m[2] ? 'no ' : ''}es uno de estos: ${m[3]}.`
  if ((m = t.match(/^(.+?)\s*(<=|>=|<>|!=|=|<|>)\s*(.+)$/))) {
    const op = { '<=': 'menor o igual que', '>=': 'mayor o igual que', '<>': 'distinto de', '!=': 'distinto de', '=': 'igual a', '<': 'menor que', '>': 'mayor que' }[m[2]]
    return `${queEsValor(m[1], ctx)} es ${op} ${queEsValor(m[3], ctx)}.`
  }
  return ''
}

/** Condiciones unidas con AND / OR (sin cortar el AND de un BETWEEN). */
function condiciones(t: string): { une?: string; c: string }[] {
  const partes = t.split(/\s+(AND|OR)\s+/i)
  const out: { une?: string; c: string }[] = [{ c: partes[0] }]
  for (let k = 1; k < partes.length; k += 2) {
    const une = partes[k].toUpperCase()
    const ult = out[out.length - 1]
    if (une === 'AND' && /\bBETWEEN\s+\S+$/i.test(ult.c)) ult.c += ` AND ${partes[k + 1]}`
    else out.push({ une, c: partes[k + 1] })
  }
  return out
}

function itemSelect(it: string, ctx: CtxSQL, nivel: number, out: LineaExplicacion[]) {
  const alias = it.match(/^(.*?)\s+AS\s+(\w+)$/i)
  const expr = (alias ? alias[1] : it).trim()
  const nombre = alias ? ` y AS ${alias[2]} le pone a la columna el nombre «${alias[2]}»` : ''
  const caso = expr.match(/^CASE\s+(.*)\s+END$/is)
  if (caso) {
    out.push({ parte: alias ? it : expr, porque: `${entrada('CASE', 'sql')!.paraQue}${nombre}.`, nivel })
    for (const w of caso[1].matchAll(/WHEN\s+(.+?)\s+THEN\s+(.+?)(?=\s+WHEN\s|\s+ELSE\s|$)/gis)) out.push({ parte: `WHEN ${w[1]} THEN ${w[2]}`, porque: `si ${condicion(w[1], ctx).replace(/\.$/, '') || w[1]}, pone ${w[2]}. Se revisa en orden: el primer WHEN que se cumple gana.`, nivel: nivel + 1 })
    const els = caso[1].match(/ELSE\s+(.+)$/is)
    if (els) out.push({ parte: `ELSE ${els[1]}`, porque: `si no se cumple ningún WHEN, pone ${els[1]}.`, nivel: nivel + 1 })
    return
  }
  const agg = expr.match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(/i)
  if (agg) {
    const e = entrada(agg[1], 'sql')
    out.push({ parte: alias ? it : expr, porque: `${e ? e.paraQue : 'calcula un total'}: aquí, ${queEsValor(expr, ctx)}${nombre}.`, nivel })
    return
  }
  const q = queEsValor(expr, ctx)
  out.push({ parte: alias ? it : expr, porque: `${q === expr ? 'es lo que quieres ver' : `es ${q}`}${nombre}.`, nivel })
}

export function explicarSQL(sql: string, tablas: TablaSQL[] = TABLAS_SQL): LineaExplicacion[] {
  const out: LineaExplicacion[] = []
  const t = sql.replace(/\s+/g, ' ').replace(/;\s*$/, '').trim()
  if (!t) return out
  const partes = cortesArriba(t, CLAUSULAS)
  // primero los alias de las tablas (FROM empleados e, JOIN areas AS a)
  const ctx: CtxSQL = { t: tablas, tablas: new Map(), alias: new Set() }
  for (const m of t.matchAll(/\bAS\s+(\w+)/gi)) ctx.alias.add(m[1].toLowerCase())
  for (const p of partes) {
    if (p.clave === 'FROM' || p.clave.endsWith('JOIN')) {
      const m = p.resto.match(/^(\w+)(?:\s+(?:AS\s+)?(\w+))?/i)
      if (m) {
        const nombre = tablas.find((x) => x.nombre.toLowerCase() === m[1].toLowerCase())?.nombre ?? m[1]
        ctx.tablas.set(m[1].toLowerCase(), nombre)
        if (m[2] && !/^(WHERE|ON|INNER|LEFT|RIGHT|FULL|JOIN|GROUP|ORDER|HAVING)$/i.test(m[2])) ctx.tablas.set(m[2].toLowerCase(), nombre)
      }
    }
  }
  const g = (nombre: string) => entrada(nombre, 'sql')?.paraQue ?? ''
  for (const p of partes) {
    const linea = `${p.clave} ${p.resto}`.trim()
    switch (true) {
      case p.clave === 'SELECT': {
        let resto = p.resto
        const top = resto.match(/^TOP\s*\(?\s*(\d+)\s*\)?\s*/i)
        out.push({ parte: 'SELECT', porque: `${g('SELECT')}.`, nivel: 0 })
        if (top) {
          out.push({ parte: top[0].trim(), porque: `${g('TOP')}: aquí, ${top[1] === '1' ? 'solo la primera' : `las ${top[1]} primeras`}.`, nivel: 1 })
          resto = resto.slice(top[0].length)
        }
        const dist = resto.match(/^DISTINCT\s+/i)
        if (dist) {
          out.push({ parte: 'DISTINCT', porque: 'quita las filas repetidas del resultado.', nivel: 1 })
          resto = resto.slice(dist[0].length)
        }
        for (const it of porComas(resto)) itemSelect(it, ctx, 1, out)
        break
      }
      case p.clave === 'FROM': {
        const m = p.resto.match(/^(\w+)(?:\s+(?:AS\s+)?(\w+))?/i)
        const tb = tablas.find((x) => x.nombre.toLowerCase() === m?.[1].toLowerCase())
        out.push({ parte: linea, porque: `${g('FROM')}: ${m?.[1] ?? ''}${tb ? ` (${tb.descripcion.split('.')[0].toLowerCase()})` : ''}.${m?.[2] ? ` «${m[2]}» es su alias: un nombre corto para escribir ${m[2]}.columna.` : ''}`, nivel: 0 })
        break
      }
      case p.clave.endsWith('JOIN'): {
        const tipo = p.clave.startsWith('LEFT') ? 'LEFT JOIN' : p.clave.startsWith('INNER') || p.clave === 'JOIN' ? 'INNER JOIN' : ''
        const m = p.resto.match(/^(\w+)(?:\s+(?:AS\s+)?(\w+))?/i)
        out.push({ parte: linea, porque: `${tipo ? g(tipo) : 'unes otra tabla'}.${p.clave === 'JOIN' ? ' JOIN solo es lo mismo que INNER JOIN.' : ''}${m?.[2] ? ` «${m[2]}» es el alias de ${m[1]}.` : ''}`, nivel: 0 })
        break
      }
      case p.clave === 'ON': {
        const c = condicion(p.resto, ctx)
        out.push({ parte: linea, porque: `${g('ON')}${c ? `: ${c}` : '.'}`, nivel: 0 })
        break
      }
      case p.clave === 'WHERE' || p.clave === 'HAVING': {
        out.push({ parte: p.clave, porque: `${g(p.clave)}.`, nivel: 0 })
        for (const { une, c } of condiciones(p.resto)) {
          const q = condicion(c, ctx)
          const quedan = p.clave === 'WHERE' ? 'solo quedan las filas donde' : 'solo quedan los grupos donde'
          out.push({ parte: `${une ? `${une} ` : ''}${c}`, porque: `${une === 'AND' ? 'además (deben cumplirse las dos), ' : une === 'OR' ? 'o bien (basta con que se cumpla una), ' : ''}${q ? `${quedan} ${q}` : 'es la condición.'}`, nivel: 1 })
        }
        break
      }
      case p.clave === 'GROUP BY': {
        const cols = porComas(p.resto)
        out.push({ parte: linea, porque: `${g('GROUP BY')}: un grupo por cada valor de ${cols.map((c) => queEsColumna(c, ctx) || c).join(' y de ')}.`, nivel: 0 })
        break
      }
      case p.clave === 'ORDER BY': {
        out.push({ parte: 'ORDER BY', porque: `${g('ORDER BY')}.`, nivel: 0 })
        for (const it of porComas(p.resto)) {
          const m = it.match(/^(.*?)(?:\s+(ASC|DESC))?$/i)
          const desc = m?.[2]?.toUpperCase() === 'DESC'
          out.push({ parte: it, porque: `por ${queEsValor(m?.[1] ?? it, ctx)}, ${desc ? 'de mayor a menor (DESC)' : `de menor a mayor${m?.[2] ? '' : ' (ASC es el orden si no pones nada)'}`}.`, nivel: 1 })
        }
        break
      }
    }
  }
  return out
}

/* ───────────── Para un ejercicio ───────────── */

/** La explicación de una respuesta escrita (fórmula o consulta); vacía si es de elegir u ordenar. */
export function explicarRespuesta(c: Comprobacion, texto: string, datos?: TablaDatos[], tablas?: TablaSQL[]): LineaExplicacion[] {
  if (c.tipo === 'sql') return explicarSQL(texto, tablas)
  if (c.tipo === 'formula') return explicarFormula(texto, c.lenguaje, datos)
  return []
}

/** La respuesta modelo escrita (la primera forma aceptada que no es una expresión regular). */
export const modeloDe = (c: Comprobacion): string => (c.tipo === 'sql' ? c.modelo : c.tipo === 'formula' ? (c.aceptadas.find((a) => !a.startsWith('re:')) ?? '') : '')

const lenguajeDe = (c: Comprobacion): Lenguaje | null => (c.tipo === 'sql' ? 'sql' : c.tipo === 'formula' ? c.lenguaje : null)

/**
 * La teoría del ejercicio: las funciones y cláusulas que hacen falta (de la respuesta y de los pasos),
 * para presentarlas antes de empezar sin dar la respuesta.
 */
export function teoriaDe(e: Ejercicio): EntradaGlosario[] {
  const out: EntradaGlosario[] = []
  for (const c of [e.check, ...e.pasos.map((p) => p.check)]) {
    const l = lenguajeDe(c)
    if (!l) continue
    for (const x of usadas(modeloDe(c), l)) if (!out.includes(x)) out.push(x)
  }
  return out
}

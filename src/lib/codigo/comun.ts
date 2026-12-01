import type { Diagnostico } from './tipos'

export interface ConfigLexico {
  /** Comillas de texto, p. ej. ['"', "'"]. */
  comillas: string[]
  /** Cómo se escribe una comilla dentro del texto: con barra (\") o duplicada (""). */
  escape: 'barra' | 'doble'
  /** Python: ''' y """. */
  triples?: boolean
  /** JavaScript/TypeScript: `plantillas ${…}`. */
  plantilla?: boolean
  /** Comentarios de una línea, p. ej. ['//'] o ['#']. */
  lineaComentario?: string[]
  /** Comentarios de bloque, p. ej. [['/*', '*\/']]. */
  bloqueComentario?: [string, string][]
  /** JavaScript: reconocer /expresiones regulares/. */
  regex?: boolean
  /** Corchetes que cuentan como pares (por defecto (), [] y {}). */
  pares?: string
  /** Nombres entre delimitadores que no se mezclan con los pares: DAX [Columna], SQL [col] o `col`. */
  delimitados?: [string, string][]
}

export interface Lexico {
  /** El texto con el contenido de textos y comentarios cambiado por espacios (mismas posiciones). */
  limpio: string
  /** Rangos de texto entre comillas [desde, hasta). */
  cadenas: [number, number][]
  diagnosticos: Diagnostico[]
}

export const NOMBRE_PAR: Record<string, string> = { '(': 'paréntesis', '[': 'corchete', '{': 'llave', ')': 'paréntesis', ']': 'corchete', '}': 'llave' }
const CIERRA: Record<string, string> = { '(': ')', '[': ']', '{': '}' }
const ABRE: Record<string, string> = { ')': '(', ']': '[', '}': '{' }

export function lineaCol(texto: string, pos: number): { linea: number; col: number } {
  let linea = 1
  let ini = 0
  for (let i = 0; i < pos && i < texto.length; i++) if (texto[i] === '\n') {
    linea++
    ini = i + 1
  }
  return { linea, col: pos - ini + 1 }
}

/** Palabra (o símbolo) que hay justo antes de una posición, para dar contexto en los mensajes. */
export function palabraAntes(limpio: string, pos: number): string {
  const m = limpio.slice(Math.max(0, pos - 60), pos).match(/([A-Za-zÁÉÍÓÚÑáéíóúñ_][\w.ÁÉÍÓÚÑáéíóúñ]*)\s*$/)
  return m ? m[1] : ''
}

/** Distancia de edición contando como 1 el cambio de dos letras vecinas (FORM ↔ FROM). */
export function damerau(a: string, b: string): number {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[m][n]
}

/** El más parecido y a qué distancia está. */
export function parecido(nombre: string, lista: Iterable<string>): { nombre: string; dist: number } | null {
  const n = nombre.toUpperCase()
  let mejor: string | null = null
  let dist = Infinity
  for (const x of lista) {
    const d = damerau(n, x.toUpperCase())
    if (d < dist || (d === dist && mejor && Math.abs(x.length - n.length) < Math.abs(mejor.length - n.length))) {
      dist = d
      mejor = x
    }
  }
  return mejor === null ? null : { nombre: mejor, dist }
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[n]
}

/** El nombre más parecido de la lista (o null si ninguno se parece lo suficiente). */
export function masParecido(nombre: string, lista: Iterable<string>): string | null {
  const n = nombre.toUpperCase()
  let mejor: string | null = null
  let dist = Infinity
  for (const x of lista) {
    const d = levenshtein(n, x.toUpperCase())
    if (d < dist) {
      dist = d
      mejor = x
    }
  }
  const tope = n.length <= 4 ? 1 : n.length <= 8 ? 2 : 3
  return mejor && dist <= tope ? mejor : null
}

/**
 * Recorre el código: separa textos y comentarios, y revisa que cada comilla, paréntesis, corchete
 * y llave abierta se cierre (y que no sobre ninguna). Sirve para todos los lenguajes.
 */
export function analizarLexico(texto: string, cfg: ConfigLexico, nombreLenguaje: string): Lexico {
  const out = texto.split('')
  const cadenas: [number, number][] = []
  const diagnosticos: Diagnostico[] = []
  const pila: { c: string; pos: number }[] = []
  const pares = cfg.pares ?? '()[]{}'
  const tapar = (a: number, b: number) => {
    for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '
  }
  let ultimoSignificativo = ''
  let i = 0
  while (i < texto.length) {
    const c = texto[i]
    // comentarios de línea
    const lc = cfg.lineaComentario?.find((t) => texto.startsWith(t, i))
    if (lc) {
      const fin = texto.indexOf('\n', i)
      const f = fin < 0 ? texto.length : fin
      tapar(i, f)
      i = f
      continue
    }
    const bc = cfg.bloqueComentario?.find(([a]) => texto.startsWith(a, i))
    if (bc) {
      const fin = texto.indexOf(bc[1], i + bc[0].length)
      if (fin < 0) {
        diagnosticos.push({
          desde: i,
          hasta: Math.min(texto.length, i + bc[0].length),
          severidad: 'error',
          que: `El comentario que empieza con «${bc[0]}» no se cierra.`,
          porque: `Todo lo que viene después se toma como comentario, así que ${nombreLenguaje} no lo ejecuta.`,
          como: `Un comentario de bloque empieza con «${bc[0]}» y termina con «${bc[1]}». Ejemplo: ${bc[0]} nota ${bc[1]}`,
          hacer: `Escribe «${bc[1]}» donde termina tu comentario.`,
        })
        tapar(i, texto.length)
        break
      }
      tapar(i, fin + bc[1].length)
      i = fin + bc[1].length
      continue
    }
    // textos entre comillas
    if (cfg.triples && (texto.startsWith('"""', i) || texto.startsWith("'''", i))) {
      const t = texto.slice(i, i + 3)
      const fin = texto.indexOf(t, i + 3)
      if (fin < 0) {
        diagnosticos.push(cadenaSinCerrar(i, 3, t, nombreLenguaje))
        tapar(i + 3, texto.length)
        cadenas.push([i, texto.length])
        break
      }
      tapar(i + 3, fin)
      cadenas.push([i, fin + 3])
      i = fin + 3
      ultimoSignificativo = '"'
      continue
    }
    if (cfg.plantilla && c === '`') {
      let j = i + 1
      while (j < texto.length && texto[j] !== '`') j += texto[j] === '\\' ? 2 : 1
      if (j >= texto.length) {
        diagnosticos.push(cadenaSinCerrar(i, 1, '`', nombreLenguaje))
        tapar(i + 1, texto.length)
        cadenas.push([i, texto.length])
        break
      }
      tapar(i + 1, j)
      cadenas.push([i, j + 1])
      i = j + 1
      ultimoSignificativo = '"'
      continue
    }
    if (cfg.regex && c === '/' && texto[i + 1] !== '/' && texto[i + 1] !== '*' && (ultimoSignificativo === '' || '(,=:[!&|?{};+-*%<>~^'.includes(ultimoSignificativo))) {
      let j = i + 1
      let clase = false
      while (j < texto.length && texto[j] !== '\n') {
        if (texto[j] === '\\') j++
        else if (texto[j] === '[') clase = true
        else if (texto[j] === ']') clase = false
        else if (texto[j] === '/' && !clase) break
        j++
      }
      if (j < texto.length && texto[j] === '/') {
        tapar(i + 1, j)
        i = j + 1
        while (/[a-z]/i.test(texto[i] ?? '')) i++
        ultimoSignificativo = '"'
        continue
      }
    }
    const del = cfg.delimitados?.find(([a]) => a === c)
    if (del) {
      let j = i + 1
      while (j < texto.length && texto[j] !== '\n') {
        if (texto[j] === del[1]) {
          if (texto[j + 1] === del[1] && del[1] === ']') {
            j += 2
            continue
          }
          break
        }
        j++
      }
      if (j >= texto.length || texto[j] !== del[1]) {
        diagnosticos.push({
          desde: i,
          hasta: i + 1,
          severidad: 'error',
          que: `El nombre que empieza con «${del[0]}» no se cierra con «${del[1]}».`,
          porque: `${nombreLenguaje} escribe los nombres de columnas o tablas entre «${del[0]}» y «${del[1]}», en la misma línea.`,
          como: `Ejemplo: ${del[0]}Monto${del[1]}`,
          hacer: `Escribe «${del[1]}» justo después del nombre.`,
        })
        tapar(i + 1, j)
        i = j
        continue
      }
      tapar(i + 1, j)
      i = j + 1
      ultimoSignificativo = 'a'
      continue
    }
    if (cfg.comillas.includes(c)) {
      let j = i + 1
      let cerrada = false
      while (j < texto.length) {
        const d = texto[j]
        if (d === '\n') break
        if (cfg.escape === 'barra' && d === '\\') {
          j += 2
          continue
        }
        if (d === c) {
          if (cfg.escape === 'doble' && texto[j + 1] === c) {
            j += 2
            continue
          }
          cerrada = true
          break
        }
        j++
      }
      if (!cerrada) {
        diagnosticos.push(cadenaSinCerrar(i, 1, c, nombreLenguaje))
        tapar(i + 1, j)
        cadenas.push([i, j])
        i = j
        continue
      }
      tapar(i + 1, j)
      cadenas.push([i, j + 1])
      i = j + 1
      ultimoSignificativo = '"'
      continue
    }
    if (pares.includes(c)) {
      if ('([{'.includes(c)) pila.push({ c, pos: i })
      else {
        const top = pila[pila.length - 1]
        if (!top) {
          diagnosticos.push({
            desde: i,
            hasta: i + 1,
            severidad: 'error',
            que: `Sobra este «${c}»: no hay ningún «${ABRE[c]}» abierto antes.`,
            porque: `Cada ${NOMBRE_PAR[c]} que cierra necesita uno que abra antes. ${nombreLenguaje} se detiene aquí porque no sabe qué está cerrando.`,
            como: `Los pares van siempre juntos y en orden: «${ABRE[c]}» … «${c}». Ejemplo: (a + b) * c`,
            hacer: `Borra este «${c}» o agrega el «${ABRE[c]}» que falta donde empieza esa parte.`,
          })
        } else if (CIERRA[top.c] !== c) {
          const lc = lineaCol(texto, top.pos)
          diagnosticos.push({
            desde: i,
            hasta: i + 1,
            severidad: 'error',
            que: `Cierras con «${c}», pero lo último que abriste fue «${top.c}» (línea ${lc.linea}).`,
            porque: `Los pares se cierran en el orden inverso al que se abren: primero el último que abriste.`,
            como: `Correcto: ( [ … ] ). Incorrecto: ( [ … ) ].`,
            hacer: `Cambia este «${c}» por «${CIERRA[top.c]}», o cierra antes el «${top.c}» de la línea ${lc.linea}.`,
          })
          pila.pop()
        } else pila.pop()
      }
    }
    if (!/\s/.test(c)) ultimoSignificativo = c
    i++
  }
  for (const p of pila) {
    const antes = palabraAntes(out.join(''), p.pos)
    diagnosticos.push({
      desde: p.pos,
      hasta: p.pos + 1,
      severidad: 'error',
      que: `Abriste «${p.c}»${antes && p.c === '(' ? ` después de ${antes}` : ''} y no lo cerraste.`,
      porque: `Cada ${NOMBRE_PAR[p.c]} que abre necesita su «${CIERRA[p.c]}». Sin él, ${nombreLenguaje} no sabe dónde termina esa parte.`,
      como: p.c === '(' && antes ? `Ejemplo: ${antes}(…) — el paréntesis se cierra después del último dato.` : `Ejemplo: ${p.c} … ${CIERRA[p.c]}`,
      hacer: `Escribe «${CIERRA[p.c]}» donde termina esa parte (cuenta cuántos abriste y cuántos cerraste).`,
    })
  }
  return { limpio: out.join(''), cadenas, diagnosticos }
}

function cadenaSinCerrar(pos: number, largo: number, comilla: string, lenguaje: string): Diagnostico {
  return {
    desde: pos,
    hasta: pos + largo,
    severidad: 'error',
    que: `El texto que empieza aquí con ${comilla} no se cierra.`,
    porque: `Todo texto entre comillas debe terminar con la misma comilla; si no, ${lenguaje} lee lo que sigue como si fuera parte del texto.`,
    como: `Ejemplo correcto: ${comilla}Hola${comilla}`,
    hacer: `Agrega ${comilla} al final del texto (antes de la coma, del paréntesis o del fin de línea).`,
  }
}

/** Comillas “tipográficas” que se cuelan al copiar desde Word o WhatsApp. */
export function comillasTipograficas(texto: string, lenguaje: string): Diagnostico[] {
  const out: Diagnostico[] = []
  const re = /[“”‘’«»]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(texto))) {
    out.push({
      desde: m.index,
      hasta: m.index + 1,
      severidad: 'error',
      que: `Esta comilla «${m[0]}» es tipográfica (curva).`,
      porque: `${lenguaje} solo entiende las comillas rectas del teclado (" o '). Las curvas suelen colarse al copiar desde Word, PowerPoint o WhatsApp.`,
      como: `Correcto: "texto". Incorrecto: “texto”.`,
      hacer: `Bórrala y escríbela de nuevo con la tecla de comillas del teclado.`,
    })
    if (out.length > 5) break
  }
  return out
}

/** Quita diagnósticos repetidos en el mismo sitio y los ordena. */
export function ordenar(d: Diagnostico[]): Diagnostico[] {
  const vistos = new Set<string>()
  return d
    .filter((x) => {
      const k = `${x.desde}:${x.que}`
      if (vistos.has(k)) return false
      vistos.add(k)
      return true
    })
    .sort((a, b) => a.desde - b.desde || (a.severidad === b.severidad ? 0 : a.severidad === 'error' ? -1 : 1))
    .slice(0, 30)
}

/** Inicio y fin de la línea que contiene pos. */
export function lineaDe(texto: string, pos: number): [number, number] {
  const a = texto.lastIndexOf('\n', pos - 1) + 1
  const b = texto.indexOf('\n', pos)
  return [a, b < 0 ? texto.length : b]
}

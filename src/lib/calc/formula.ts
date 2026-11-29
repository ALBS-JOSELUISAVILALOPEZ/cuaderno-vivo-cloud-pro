/**
 * Evaluador de fórmulas seguro (sin eval). Admite:
 *   números (1.5, 1,5 no), + - * / ^ %, paréntesis, variables, y funciones:
 *   min, max, round(x, d), floor, ceil, abs, sqrt, si(cond, a, b)
 *   comparaciones: < <= > >= == !=
 */

type Token = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string } | { t: 'par'; v: '(' | ')' } | { t: 'coma' }

function tokenizar(src: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) {
      i++
      continue
    }
    if (/[0-9.]/.test(c)) {
      let j = i
      while (j < src.length && /[0-9._]/.test(src[j])) j++
      const v = Number(src.slice(i, j).replace(/_/g, ''))
      if (Number.isNaN(v)) throw new Error(`Número inválido: ${src.slice(i, j)}`)
      out.push({ t: 'num', v })
      i = j
      continue
    }
    if (/[\p{L}_]/u.test(c)) {
      let j = i
      while (j < src.length && /[\p{L}\p{N}_]/u.test(src[j])) j++
      out.push({ t: 'id', v: src.slice(i, j) })
      i = j
      continue
    }
    const dos = src.slice(i, i + 2)
    if (['<=', '>=', '==', '!='].includes(dos)) {
      out.push({ t: 'op', v: dos })
      i += 2
      continue
    }
    if ('+-*/^%<>'.includes(c)) {
      out.push({ t: 'op', v: c })
      i++
      continue
    }
    if (c === '(' || c === ')') {
      out.push({ t: 'par', v: c })
      i++
      continue
    }
    if (c === ',' || c === ';') {
      out.push({ t: 'coma' })
      i++
      continue
    }
    throw new Error(`Carácter no permitido: "${c}"`)
  }
  return out
}

const FUNCIONES: Record<string, (...a: number[]) => number> = {
  min: Math.min,
  max: Math.max,
  abs: Math.abs,
  sqrt: Math.sqrt,
  floor: Math.floor,
  ceil: Math.ceil,
  round: (x: number, d = 0) => {
    const f = 10 ** d
    return Math.round((x + Number.EPSILON) * f) / f
  },
  si: (c: number, a: number, b: number) => (c ? a : b),
  if: (c: number, a: number, b: number) => (c ? a : b),
}

export function evaluar(src: string, vars: Record<string, number> = {}): number {
  const toks = tokenizar(src)
  let p = 0
  const ver = () => toks[p]
  const tomar = () => toks[p++]

  function primario(): number {
    const t = tomar()
    if (!t) throw new Error('Fórmula incompleta')
    if (t.t === 'num') return t.v
    if (t.t === 'op' && t.v === '-') return -factor()
    if (t.t === 'op' && t.v === '+') return factor()
    if (t.t === 'par' && t.v === '(') {
      const v = comparacion()
      const c = tomar()
      if (!c || c.t !== 'par' || c.v !== ')') throw new Error('Falta cerrar paréntesis')
      return v
    }
    if (t.t === 'id') {
      const sig = ver()
      if (sig && sig.t === 'par' && sig.v === '(') {
        tomar()
        const args: number[] = []
        const cierre = ver()
        if (!(cierre && cierre.t === 'par' && cierre.v === ')')) {
          args.push(comparacion())
          while (ver() && ver()!.t === 'coma') {
            tomar()
            args.push(comparacion())
          }
        }
        const c = tomar()
        if (!c || c.t !== 'par' || c.v !== ')') throw new Error('Falta cerrar paréntesis')
        const f = FUNCIONES[t.v.toLowerCase()]
        if (!f) throw new Error(`Función desconocida: ${t.v}`)
        return f(...args)
      }
      if (!(t.v in vars)) throw new Error(`Variable sin valor: ${t.v}`)
      return vars[t.v]
    }
    throw new Error('Fórmula mal formada')
  }
  function factor(): number {
    let b = primario()
    while (ver() && ver()!.t === 'op' && (ver() as { v: string }).v === '^') {
      tomar()
      b = b ** factor()
    }
    return b
  }
  function termino(): number {
    let v = factor()
    while (ver() && ver()!.t === 'op' && ['*', '/', '%'].includes((ver() as { v: string }).v)) {
      const op = (tomar() as { v: string }).v
      const d = factor()
      if (op === '*') v *= d
      else if (op === '/') {
        if (d === 0) throw new Error('División entre cero')
        v /= d
      } else v = (v * d) / 100
    }
    return v
  }
  function suma(): number {
    let v = termino()
    while (ver() && ver()!.t === 'op' && ['+', '-'].includes((ver() as { v: string }).v)) {
      const op = (tomar() as { v: string }).v
      const d = termino()
      v = op === '+' ? v + d : v - d
    }
    return v
  }
  function comparacion(): number {
    const a = suma()
    const t = ver()
    if (t && t.t === 'op' && ['<', '<=', '>', '>=', '==', '!='].includes(t.v)) {
      tomar()
      const b = suma()
      switch (t.v) {
        case '<':
          return a < b ? 1 : 0
        case '<=':
          return a <= b ? 1 : 0
        case '>':
          return a > b ? 1 : 0
        case '>=':
          return a >= b ? 1 : 0
        case '==':
          return a === b ? 1 : 0
        default:
          return a !== b ? 1 : 0
      }
    }
    return a
  }

  const v = comparacion()
  if (p < toks.length) throw new Error('Sobra texto al final de la fórmula')
  if (!Number.isFinite(v)) throw new Error('El resultado no es un número')
  return v
}

/** Lee "nombre = valor" (una por línea). Los valores pueden ser fórmulas con variables anteriores. */
export function leerVariables(texto: string): Record<string, number> {
  const vars: Record<string, number> = {}
  for (const linea of texto.split('\n')) {
    const l = linea.trim()
    if (!l || l.startsWith('#') || l.startsWith('//')) continue
    const i = l.indexOf('=')
    if (i <= 0) throw new Error(`Línea sin "=": ${l}`)
    const nombre = l.slice(0, i).trim()
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(nombre)) throw new Error(`Nombre de variable inválido: ${nombre}`)
    vars[nombre] = evaluar(l.slice(i + 1), vars)
  }
  return vars
}

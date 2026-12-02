import type { Diagnostico } from './tipos'
import { analizarLexico, comillasTipograficas } from './comun'

const RESERVADAS = new Set(['if', 'else', 'for', 'while', 'repeat', 'function', 'return', 'next', 'break', 'in', 'TRUE', 'FALSE', 'NULL', 'NA', 'Inf', 'NaN'])

export function verificarR(texto: string): Diagnostico[] {
  const lex = analizarLexico(texto, { comillas: ['"', "'"], escape: 'barra', lineaComentario: ['#'] }, 'R')
  const d: Diagnostico[] = [...lex.diagnosticos, ...comillasTipograficas(texto, 'R')]
  const L = lex.limpio
  const definidos = new Set<string>()
  for (const m of L.matchAll(/(?:^|[;\n])\s*([A-Za-z.][\w.]*)\s*(?:<-|=)/g)) definidos.add(m[1])
  for (const m of L.matchAll(/\b(if|while|for)\b(\s*)(?!\s*\()/g)) {
    const resto = L.slice(m.index! + m[0].length).trimStart()
    if (resto.startsWith('(')) continue
    d.push({
      desde: m.index!,
      hasta: m.index! + m[1].length,
      severidad: 'error',
      que: `En R, la condición de ${m[1]} va entre paréntesis.`,
      porque: `R lee «${m[1]} (condición) { … }»; sin paréntesis no sabe dónde termina la condición.`,
      como: m[1] === 'for' ? 'for (i in 1:12) {\n  print(i)\n}' : `${m[1]} (sueldo > 1130) {\n  print("Mayor a la RMV")\n}`,
      hacer: 'Pon la condición entre ( ).',
    })
  }
  // if (x = 1)
  for (const m of L.matchAll(/\b(if|while)\s*\(/g)) {
    let prof = 0
    for (let k = m.index! + m[0].length - 1; k < L.length; k++) {
      const c = L[k]
      if (c === '(') prof++
      else if (c === ')') {
        if (--prof === 0) break
      } else if (c === '=' && prof === 1 && !'=!<>'.includes(L[k - 1]) && L[k + 1] !== '=') {
        d.push({ desde: k, hasta: k + 1, severidad: 'error', que: 'Para comparar se usa == (doble igual).', porque: 'En R un solo = asigna un valor; dentro de if da error.', como: 'if (area == "Nóminas") { … }', hacer: 'Cambia = por ==.' })
        break
      }
    }
  }
  // else en otra línea, a nivel 0
  {
    let prof = 0
    let ultimaLlaveCierra = -1
    for (let k = 0; k < L.length; k++) {
      const c = L[k]
      if (c === '{' || c === '(') prof++
      else if (c === '}' || c === ')') {
        prof = Math.max(0, prof - 1)
        if (c === '}' && prof === 0) ultimaLlaveCierra = k
      } else if (prof === 0 && L.startsWith('else', k) && !/\w/.test(L[k - 1] ?? '') && !/\w/.test(L[k + 4] ?? '')) {
        const entre = L.slice(ultimaLlaveCierra + 1, k)
        if (ultimaLlaveCierra >= 0 && entre.includes('\n') && !entre.trim())
          d.push({
            desde: k,
            hasta: k + 4,
            severidad: 'error',
            que: 'Este else está en una línea distinta a la llave } que lo antecede.',
            porque: 'Fuera de una función o de llaves, R termina el if al llegar al salto de línea; el else queda suelto y da «unexpected else».',
            como: 'if (x > 0) {\n  "positivo"\n} else {\n  "negativo"\n}',
            hacer: 'Sube el else a la misma línea de la llave: «} else {».',
          })
      }
    }
  }
  for (const m of L.matchAll(/(?<![\w.$@])(true|false|null|True|False|None)(?![\w.])/g)) {
    if (definidos.has(m[1])) continue
    const bueno = /^t/i.test(m[1]) ? 'TRUE' : /^f/i.test(m[1]) ? 'FALSE' : 'NULL'
    d.push({ desde: m.index!, hasta: m.index! + m[1].length, severidad: 'error', que: `En R se escribe ${bueno}, en mayúsculas.`, porque: `R distingue mayúsculas: «${m[1]}» sería una variable que no existe.`, como: `activo <- ${bueno}`, hacer: `Cambia «${m[1]}» por ${bueno}.` })
  }
  for (const m of L.matchAll(/<>|\belif\b|\belseif\b|&&&|\bthen\b/g)) {
    const tabla: Record<string, [string, string]> = {
      '<>': ['!=', 'if (area != "Lima") { … }'],
      elif: ['else if', '} else if (x > 0) {'],
      elseif: ['else if', '} else if (x > 0) {'],
      then: ['{ … }', 'if (x > 0) {\n  …\n}'],
    }
    const t = tabla[m[0]]
    if (!t) continue
    d.push({ desde: m.index!, hasta: m.index! + m[0].length, severidad: 'error', que: `«${m[0]}» no existe en R.`, porque: `R usa ${t[0]}.`, como: t[1], hacer: `Cambia «${m[0]}» por ${t[0]}.` })
  }
  // dos valores seguidos sin coma: c(1 2 3)
  let L2 = L
  for (const [x, y] of lex.cadenas) L2 = L2.slice(0, x) + 'Q'.repeat(y - x) + L2.slice(y)
  const esTexto = (p: number) => lex.cadenas.some(([x, y]) => p >= x && p < y)
  let juntos = 0
  for (const m of L2.matchAll(/(?<![\w.])(\d+(?:\.\d+)?|[A-Za-z.][\w.]*)[ \t]+(\d+(?:\.\d+)?|[A-Za-z.][\w.]*)(?![\w.(])/g)) {
    const [, a, b] = m
    if (RESERVADAS.has(a) || RESERVADAS.has(b) || juntos > 3) continue
    const pos = m.index!
    const nb = pos + m[0].length - b.length
    const na = esTexto(pos) ? 'el texto' : a
    const nb2 = esTexto(nb) ? 'el texto' : b
    juntos++
    d.push({
      desde: pos,
      hasta: pos + m[0].length,
      severidad: 'error',
      que: `Entre «${na}» y «${nb2}» falta una coma o un operador.`,
      porque: 'R no sabe qué hacer con dos valores seguidos («unexpected symbol»).',
      como: 'sueldos <- c(1200, 1500, 2300)',
      hacer: 'Si son datos de una lista, sepáralos con coma; si es una operación, pon el operador.',
    })
  }
  return d
}

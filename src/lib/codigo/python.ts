import { parser } from '@lezer/python'
import type { Diagnostico } from './tipos'
import { analizarLexico, comillasTipograficas, lineaCol } from './comun'
import { erroresLezer } from './lezer'

const CABECERAS = /^(if|elif|else|for|while|def|class|try|except|finally|with|async\s+def|async\s+for|async\s+with)\b/
const CLAVES = 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield print range len'.split(' ')

interface Linea {
  a: number
  b: number
  /** Texto limpio (sin textos ni comentarios) de toda la instrucción, aunque ocupe varias líneas. */
  logica: string
  /** Fin de la instrucción completa. */
  fin: number
  sangria: string
}

/** Instrucciones (líneas lógicas): una línea, o varias si hay paréntesis abiertos o termina en \. */
function instrucciones(limpio: string): Linea[] {
  const out: Linea[] = []
  let i = 0
  while (i < limpio.length) {
    let j = i
    let prof = 0
    for (;;) {
      const nl = limpio.indexOf('\n', j)
      const fin = nl < 0 ? limpio.length : nl
      for (let k = j; k < fin; k++) {
        const c = limpio[k]
        if ('([{'.includes(c)) prof++
        else if (')]}'.includes(c)) prof = Math.max(0, prof - 1)
      }
      if ((prof > 0 || limpio.slice(j, fin).trimEnd().endsWith('\\')) && fin < limpio.length) {
        j = fin + 1
        continue
      }
      const l = limpio.slice(i, fin)
      if (l.trim()) out.push({ a: i, b: limpio.indexOf('\n', i) < 0 ? limpio.length : limpio.indexOf('\n', i), logica: l, fin, sangria: l.match(/^[ \t]*/)![0] })
      i = fin + 1
      break
    }
  }
  return out
}

/** Hay un «:» a nivel 0 (no dentro de paréntesis, ni parte de :=). */
function dosPuntos(l: string): number {
  let prof = 0
  for (let k = 0; k < l.length; k++) {
    const c = l[k]
    if ('([{'.includes(c)) prof++
    else if (')]}'.includes(c)) prof--
    else if (c === ':' && prof === 0 && l[k + 1] !== '=') return k
  }
  return -1
}

export function verificarPython(texto: string): Diagnostico[] {
  const lex = analizarLexico(texto, { comillas: ['"', "'"], escape: 'barra', triples: true, lineaComentario: ['#'] }, 'Python')
  const d: Diagnostico[] = [...lex.diagnosticos, ...comillasTipograficas(texto, 'Python')]
  const L = lex.limpio
  const marcadas = new Set<number>()
  const marcar = (x: Diagnostico) => {
    d.push(x)
    marcadas.add(lineaCol(texto, x.desde).linea)
  }
  const ins = instrucciones(L)
  const definidos = new Set<string>()
  for (const m of L.matchAll(/^\s*([A-Za-z_]\w*)\s*=[^=]/gm)) definidos.add(m[1])
  const pilaSangria: string[] = ['']
  let esperaBloque: Linea | null = null
  let mezcla = false
  for (let n = 0; n < ins.length; n++) {
    const l = ins[n]
    const t = l.logica.trim()
    const ini = l.a + l.sangria.length
    // sangrías
    if (/ \t|\t /.test(l.sangria) || (l.sangria.includes('\t') && pilaSangria.some((s) => s.includes(' ')))) mezcla = true
    const ancho = l.sangria.replace(/\t/g, '    ').length
    const actual = pilaSangria[pilaSangria.length - 1].replace(/\t/g, '    ').length
    if (esperaBloque) {
      if (ancho <= actual)
        marcar({
          desde: esperaBloque.a + esperaBloque.sangria.length,
          hasta: esperaBloque.b,
          severidad: 'error',
          que: 'Después de los dos puntos falta el bloque con sangría.',
          porque: 'En Python, lo que va dentro de un if, for, def, etc. se escribe en las líneas de abajo con más espacios al inicio (sangría). Si no hay nada, usa pass.',
          como: 'if sueldo > 1130:\n    print("Mayor a la RMV")',
          hacer: 'Agrega 4 espacios al inicio de las líneas que van dentro, o escribe pass si todavía no tienes el código.',
        })
      else pilaSangria.push(l.sangria)
      esperaBloque = null
    } else if (ancho > actual) {
      marcar({
        desde: l.a,
        hasta: ini + Math.max(1, t.split(/\s/)[0].length),
        severidad: 'error',
        que: 'Esta línea tiene más sangría de la que corresponde.',
        porque: 'En Python los espacios al inicio indican qué va dentro de un bloque; solo se agregan después de una línea que termina en dos puntos.',
        como: 'total = 0\nfor x in datos:\n    total += x',
        hacer: 'Quita los espacios del inicio para alinearla con la línea de arriba.',
      })
    } else if (ancho < actual) {
      while (pilaSangria.length > 1 && pilaSangria[pilaSangria.length - 1].replace(/\t/g, '    ').length > ancho) pilaSangria.pop()
      if (pilaSangria[pilaSangria.length - 1].replace(/\t/g, '    ').length !== ancho)
        marcar({
          desde: l.a,
          hasta: ini + 1,
          severidad: 'error',
          que: 'La sangría de esta línea no coincide con ningún nivel de arriba.',
          porque: 'Al salir de un bloque, la línea debe quedar alineada exactamente con alguna línea anterior.',
          como: 'if a:\n    x = 1\nelse:\n    x = 2',
          hacer: 'Ajusta los espacios del inicio para que quede alineada con el if, for o def al que pertenece.',
        })
    }
    const pal = t.match(/^[A-Za-z_]\w*/)?.[0] ?? ''
    // else if → elif
    if (/^else\s+if\b/.test(t)) {
      marcar({ desde: ini, hasta: ini + t.match(/^else\s+if/)![0].length, severidad: 'error', que: 'En Python no existe «else if».', porque: 'Python une las dos palabras: elif.', como: 'if nota >= 14:\n    print("Aprobado")\nelif nota >= 11:\n    print("Recuperación")', hacer: 'Cambia «else if» por «elif».' })
      continue
    }
    // function / func
    if (/^(function|func|fun)\s+\w+\s*\(/.test(t)) {
      marcar({ desde: ini, hasta: ini + pal.length, severidad: 'error', que: `En Python las funciones se crean con def, no con ${pal}.`, porque: `«${pal}» es de otros lenguajes (JavaScript, Go, Kotlin).`, como: 'def calcular_cts(sueldo):\n    return sueldo / 2', hacer: `Cambia «${pal}» por «def» y termina la línea con dos puntos.` })
      continue
    }
    // print "x"
    if (/^print\s+[^\s(=]/.test(t) && !definidos.has('print')) {
      marcar({ desde: ini, hasta: ini + 5, severidad: 'error', que: 'print va con paréntesis.', porque: 'Desde Python 3, print es una función: lo que se imprime va entre paréntesis.', como: 'print("Hola")\nprint(total)', hacer: 'Escribe print( … ) con lo que quieres mostrar dentro.' })
    }
    if (CABECERAS.test(t)) {
      const k = dosPuntos(t)
      if (/^def\s+\w+\s*:/.test(t)) {
        marcar({ desde: ini, hasta: ini + t.indexOf(':'), severidad: 'error', que: 'Después del nombre de la función van los paréntesis.', porque: 'def siempre lleva paréntesis, aunque la función no reciba datos.', como: 'def saludar():\n    print("Hola")', hacer: 'Escribe () antes de los dos puntos.' })
      } else if (k < 0) {
        const fin = l.a + l.logica.trimEnd().length
        marcar({
          desde: Math.max(ini, fin - 1),
          hasta: fin,
          severidad: 'error',
          que: `Falta los dos puntos (:) al final de «${pal}».`,
          porque: `En Python, las líneas que abren un bloque (if, elif, else, for, while, def, class, try, except, with) terminan con dos puntos.`,
          como: pal === 'def' ? 'def calcular(sueldo):' : pal === 'for' ? 'for trabajador in planilla:' : pal === 'else' || pal === 'try' || pal === 'finally' ? `${pal}:` : `${pal} sueldo > 1130:`,
          hacer: 'Escribe : al final de la línea.',
        })
      } else {
        const resto = t.slice(k + 1).trim()
        if (!resto) esperaBloque = l
        if ((pal === 'else' || pal === 'try' || pal === 'finally') && t.slice(pal.length, k).trim())
          marcar({ desde: ini, hasta: ini + k, severidad: 'error', que: `${pal} no lleva condición.`, porque: `${pal} se escribe solo, seguido de dos puntos. Para otra condición usa elif.`, como: `${pal}:`, hacer: pal === 'else' ? 'Si necesitas condición, cambia else por elif; si no, borra lo que está entre else y los dos puntos.' : `Borra lo que está entre ${pal} y los dos puntos.` })
        if (pal === 'for' && !/\bin\b/.test(t.slice(0, k)))
          marcar({ desde: ini, hasta: ini + k, severidad: 'error', que: 'Al for le falta «in».', porque: 'El for recorre una lista: «for elemento in lista:».', como: 'for i in range(10):', hacer: 'Escribe in entre la variable y lo que recorres.' })
        if (pal === 'if' || pal === 'elif' || pal === 'while') {
          const cond = t.slice(pal.length, k)
          let prof = 0
          for (let x = 0; x < cond.length; x++) {
            const c = cond[x]
            if ('([{'.includes(c)) prof++
            else if (')]}'.includes(c)) prof--
            else if (c === '=' && prof === 0 && !'=!<>:'.includes(cond[x - 1] ?? '') && cond[x + 1] !== '=') {
              const pos = ini + pal.length + x
              marcar({ desde: pos, hasta: pos + 1, severidad: 'error', que: 'Para comparar se usa == (doble igual).', porque: 'Un solo = guarda un valor en una variable; para preguntar «¿es igual?» Python usa ==.', como: `${pal} area == "RR. HH.":`, hacer: 'Cambia = por ==.' })
              break
            }
          }
        }
      }
    }
    // && || ! ++ --
    for (const m of l.logica.matchAll(/&&|\|\||!(?!=)|\w\s*(\+\+|--)\s*$/gm)) {
      const pos = l.a + m.index! + (m[1] ? m[0].indexOf(m[1]) : 0)
      const op = m[1] ?? m[0]
      const tabla: Record<string, [string, string]> = {
        '&&': ['and', 'if edad >= 18 and activo:'],
        '||': ['or', 'if area == "Lima" or area == "Callao":'],
        '!': ['not', 'if not activo:'],
        '++': ['+= 1', 'contador += 1'],
        '--': ['-= 1', 'contador -= 1'],
      }
      const [bueno, ej] = tabla[op]
      marcar({ desde: pos, hasta: pos + op.length, severidad: 'error', que: `«${op}» no existe en Python.`, porque: `Python usa palabras: ${bueno}.`, como: ej, hacer: `Cambia «${op}» por «${bueno}».` })
    }
    // true / false / null
    for (const m of l.logica.matchAll(/(?<![.\w])(true|false|null|none|TRUE|FALSE|NULL|nil)(?!\w)/g)) {
      if (definidos.has(m[1])) continue
      const bueno = /^t/i.test(m[1]) ? 'True' : /^f/i.test(m[1]) ? 'False' : 'None'
      const pos = l.a + m.index!
      marcar({ desde: pos, hasta: pos + m[1].length, severidad: 'error', que: `En Python se escribe ${bueno}, con mayúscula inicial.`, porque: `Python distingue mayúsculas: «${m[1]}» sería una variable que no existe.`, como: `activo = ${bueno}`, hacer: `Cambia «${m[1]}» por «${bueno}».` })
    }
    void n
  }
  if (esperaBloque)
    marcar({
      desde: esperaBloque.a + esperaBloque.sangria.length,
      hasta: esperaBloque.b,
      severidad: 'error',
      que: 'Después de los dos puntos falta el bloque con sangría.',
      porque: 'Esta línea abre un bloque y no hay nada debajo.',
      como: 'def calcular():\n    pass',
      hacer: 'Escribe las líneas de adentro con 4 espacios al inicio, o pass.',
    })
  if (mezcla)
    d.push({
      desde: 0,
      hasta: Math.max(1, texto.indexOf('\t') + 1),
      severidad: 'aviso',
      que: 'Mezclas tabuladores y espacios en la sangría.',
      porque: 'Python 3 da error si se mezclan; a simple vista se ven iguales.',
      como: 'Usa siempre 4 espacios por nivel.',
      hacer: 'Cambia los tabuladores por 4 espacios.',
    })
  if (!lex.diagnosticos.length)
    d.push(
      ...erroresLezer(parser, texto, 'Python', {
        ejemplo: 'def calcular_cts(sueldo, meses):\n    return sueldo / 12 * meses',
        claves: CLAVES,
        saltar: (pos) => marcadas.has(lineaCol(texto, pos).linea) || marcadas.has(lineaCol(texto, pos).linea - 1),
      }),
    )
  return d
}

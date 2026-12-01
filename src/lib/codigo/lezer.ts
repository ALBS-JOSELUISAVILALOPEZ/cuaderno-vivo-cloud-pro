import type { Parser } from '@lezer/common'
import type { Diagnostico } from './tipos'
import { damerau, lineaCol, lineaDe } from './comun'

/**
 * Convierte los errores que encuentra un analizador Lezer en explicaciones en español.
 * Lezer marca dónde la escritura deja de seguir las reglas del lenguaje; aquí se describe el caso
 * más probable mirando lo que hay justo antes y justo después.
 */
export function erroresLezer(
  parser: Parser,
  texto: string,
  lenguaje: string,
  opciones: { ejemplo: string; claves?: string[]; saltar?: (pos: number) => boolean; max?: number },
): Diagnostico[] {
  const out: Diagnostico[] = []
  const vistos = new Set<number>()
  let arbol
  try {
    arbol = parser.parse(texto)
  } catch {
    return out
  }
  arbol.iterate({
    enter: (n) => {
      if (!n.type.isError || out.length >= (opciones.max ?? 4)) return
      const { linea } = lineaCol(texto, n.from)
      if (vistos.has(linea) || opciones.saltar?.(n.from)) return
      vistos.add(linea)
      out.push(explicar(texto, n.from, n.to, lenguaje, opciones.ejemplo, opciones.claves ?? []))
    },
  })
  return out
}

const RE_PAL = /[A-Za-z_À-ÿ][\wÀ-ÿ]*$/

function explicar(texto: string, desde: number, hasta: number, lenguaje: string, ejemplo: string, claves: string[]): Diagnostico {
  const { linea } = lineaCol(texto, desde)
  const [ini, fin] = lineaDe(texto, desde)
  const antes = texto.slice(ini, desde).trimEnd()
  let despues = texto.slice(hasta, fin).trimStart()
  const marcado = texto.slice(desde, hasta)
  const lineaTxt = texto.slice(ini, fin).trim()
  const pal = (s: string) => s.match(RE_PAL)?.[0] ?? ''
  // palabra clave mal escrita (fucntion, retrun, pirnt…)
  const cerca = [pal(antes), marcado.trim(), (despues.match(/^[A-Za-z_][\w]*/) ?? [''])[0]].filter((w) => w.length >= 3)
  for (const w of cerca) {
    if (claves.includes(w)) continue
    const k = claves.find((c) => c.length >= 3 && damerau(w.toLowerCase(), c.toLowerCase()) === 1 && /^[a-z]/i.test(c))
    if (k)
      return d(desde, hasta, ini, fin, {
        que: `«${w}» parece «${k}» mal escrito.`,
        porque: `${lenguaje} solo entiende sus palabras clave escritas exactamente; con una letra cambiada ya no la reconoce.`,
        como: ejemplo,
        hacer: `Cambia «${w}» por «${k}».`,
      })
  }
  if (!despues && desde >= fin - 1) despues = ''
  const ultimo = antes.slice(-1)
  if (desde === hasta && /[+\-*/%=<>&|^,.(]$/.test(antes) && (!despues || /^[)\]};]/.test(despues)))
    return d(desde, hasta, ini, fin, {
      que: `La línea ${linea} queda incompleta después de «${antes.slice(-2).trim()}».`,
      porque: `Después de un operador o de una coma, ${lenguaje} espera otro valor.`,
      como: ejemplo,
      hacer: `Completa lo que va después de «${ultimo}» o bórralo.`,
    })
  const valorAntes = /[\w"'\])]$/.test(antes)
  const siguiente = marcado.trim() ? marcado.trim() + despues : despues
  const valorDespues = /^[\w"'([]/.test(siguiente)
  if (valorAntes && valorDespues) {
    const a = antes.match(/(?:[\w.]+|"[^"]*"|'[^']*'|[)\]])$/)?.[0] ?? ultimo
    const b = siguiente.match(/^(?:[\w.]+|"[^"]*"|'[^']*'|[([])/)?.[0] ?? ''
    return d(desde, hasta, ini, fin, {
      que: `Entre «${a}» y «${b}» falta algo (una coma, un operador o un signo).`,
      porque: `${lenguaje} no sabe cómo se relacionan dos valores escritos uno tras otro.`,
      como: ejemplo,
      hacer: `Si son datos de una lista, sepáralos con coma; si es una operación, pon el operador. Si terminaste una instrucción, revisa si falta un signo al final de la línea anterior.`,
    })
  }
  if (marcado.trim())
    return d(desde, hasta, ini, fin, {
      que: `En la línea ${linea}, «${marcado.trim().slice(0, 20)}» no va en este lugar.`,
      porque: `${lenguaje} esperaba otra cosa aquí, según sus reglas de escritura (sintaxis).`,
      como: ejemplo,
      hacer: `Revisa «${lineaTxt.slice(0, 60)}»: puede sobrar ese signo o faltar algo justo antes.`,
    })
  return d(desde, hasta, ini, fin, {
    que: `La línea ${linea} no está completa o le falta un signo.`,
    porque: `${lenguaje} llegó hasta aquí y no pudo seguir leyendo según sus reglas (sintaxis).`,
    como: ejemplo,
    hacer: `Revisa «${lineaTxt.slice(0, 60)}»: suele faltar un paréntesis, una coma, dos puntos o un punto y coma.`,
  })
}

function d(desde: number, hasta: number, ini: number, fin: number, t: { que: string; porque: string; como: string; hacer: string }): Diagnostico {
  let a = desde
  let b = hasta
  if (b <= a) {
    // error de largo cero: se marca la palabra anterior para que se vea
    a = Math.max(ini, a - 1)
    b = Math.min(fin, Math.max(a + 1, b))
  }
  return { desde: a, hasta: b, severidad: 'error', ...t }
}

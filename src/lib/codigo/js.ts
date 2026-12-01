import { parser } from '@lezer/javascript'
import type { Diagnostico } from './tipos'
import { analizarLexico, comillasTipograficas, lineaCol } from './comun'
import { erroresLezer } from './lezer'
import { PALABRAS } from './catalogo'

const ts = parser.configure({ dialect: 'ts' })
const CLAVES = [...new Set((PALABRAS.typescript ?? []).map((p) => p.texto).filter((x) => /^[a-z]+$/.test(x)))]

export function verificarJs(texto: string, typescript: boolean): Diagnostico[] {
  const nombre = typescript ? 'TypeScript' : 'JavaScript'
  const lex = analizarLexico(texto, { comillas: ['"', "'"], escape: 'barra', plantilla: true, regex: true, lineaComentario: ['//'], bloqueComentario: [['/*', '*/']] }, nombre)
  const d: Diagnostico[] = [...lex.diagnosticos, ...comillasTipograficas(texto, nombre)]
  const L = lex.limpio
  const marcadas = new Set<number>()
  const marcar = (x: Diagnostico) => {
    d.push(x)
    marcadas.add(lineaCol(texto, x.desde).linea)
  }
  for (const m of L.matchAll(/\b(elif|elseif)\b/g))
    marcar({ desde: m.index!, hasta: m.index! + m[0].length, severidad: 'error', que: `«${m[0]}» no existe en ${nombre}.`, porque: `${nombre} usa dos palabras: else if.`, como: 'if (nota >= 14) {\n  aprobado()\n} else if (nota >= 11) {\n  recuperar()\n}', hacer: `Cambia «${m[0]}» por «else if».` })
  for (const m of L.matchAll(/\b(if|while)\s*\(/g)) {
    // = suelto dentro de la condición
    let prof = 0
    for (let k = m.index! + m[0].length - 1; k < L.length; k++) {
      const c = L[k]
      if (c === '(') prof++
      else if (c === ')') {
        if (--prof === 0) break
      } else if (c === '=' && prof === 1 && !'=!<>+-*/%&|^'.includes(L[k - 1]) && L[k + 1] !== '=' && L[k + 1] !== '>') {
        d.push({ desde: k, hasta: k + 1, severidad: 'aviso', que: 'Dentro de la condición hay un solo =.', porque: `Un solo = guarda un valor (asigna) y la condición casi siempre da verdadero. Para comparar se usa ===.`, como: `if (area === "RR. HH.") { … }`, hacer: 'Si querías comparar, cambia = por ===.' })
        break
      }
    }
  }
  for (const m of L.matchAll(/\b(Console\.log|console\.Log|Console\.Log|consol\.log|console\.lgo)\b/g))
    marcar({ desde: m.index!, hasta: m.index! + m[0].length, severidad: 'error', que: `Se escribe console.log, todo en minúsculas.`, porque: `${nombre} distingue mayúsculas y minúsculas: «${m[0]}» no existe.`, como: 'console.log("Total:", total)', hacer: 'Escríbelo como console.log.' })
  if (!lex.diagnosticos.length)
    d.push(
      ...erroresLezer(typescript ? ts : parser, texto, nombre, {
        ejemplo: typescript ? 'function calcularCts(sueldo: number, meses: number): number {\n  return (sueldo / 12) * meses\n}' : 'function calcularCts(sueldo, meses) {\n  return (sueldo / 12) * meses\n}',
        claves: CLAVES,
        saltar: (pos) => marcadas.has(lineaCol(texto, pos).linea),
      }),
    )
  return d
}

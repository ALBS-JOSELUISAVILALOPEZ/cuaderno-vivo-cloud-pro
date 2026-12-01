import type { Diagnostico } from './tipos'
import { analizarLexico, comillasTipograficas, damerau, lineaCol } from './comun'

/** Revisa macros de VBA (Excel). Cuida que cada bloque se cierre con su pareja: Sub/End Sub, If/End If, For/Next… */
const TIPOS = ['Integer', 'Long', 'LongLong', 'LongPtr', 'Double', 'Single', 'Currency', 'Decimal', 'String', 'Boolean', 'Variant', 'Date', 'Object', 'Byte', 'Range', 'Worksheet', 'Workbook', 'Collection', 'Dictionary', 'Chart', 'ChartObject', 'Shape', 'ListObject', 'ListRow', 'PivotTable', 'Application', 'Window', 'Name', 'Comment', 'Hyperlink', 'Sheets', 'Worksheets', 'Workbooks', 'FileDialog', 'Scripting.Dictionary', 'Scripting.FileSystemObject', 'New']
const OBJETOS = new Set(['range', 'worksheet', 'workbook', 'collection', 'dictionary', 'chart', 'chartobject', 'shape', 'listobject', 'listrow', 'pivottable', 'object', 'window', 'name', 'comment', 'filedialog'])

interface Abierto {
  tipo: 'Sub' | 'Function' | 'Property' | 'If' | 'For' | 'Do' | 'While' | 'With' | 'Select'
  a: number
  b: number
}

const CIERRE: Record<Abierto['tipo'], string> = { Sub: 'End Sub', Function: 'End Function', Property: 'End Property', If: 'End If', For: 'Next', Do: 'Loop', While: 'Wend', With: 'End With', Select: 'End Select' }

const EJEMPLO: Record<Abierto['tipo'], string> = {
  Sub: 'Sub Calcular()\n    MsgBox "Hola"\nEnd Sub',
  Function: 'Function Cts(sueldo As Double) As Double\n    Cts = sueldo / 2\nEnd Function',
  Property: 'Property Get Nombre() As String\n    Nombre = mNombre\nEnd Property',
  If: 'If sueldo > 1130 Then\n    MsgBox "Mayor"\nEnd If',
  For: 'For i = 2 To 100\n    Cells(i, 3).Value = Cells(i, 2).Value * 2\nNext i',
  Do: 'Do While Cells(i, 1).Value <> ""\n    i = i + 1\nLoop',
  While: 'While i < 10\n    i = i + 1\nWend',
  With: 'With Worksheets("Planilla")\n    .Range("A1").Value = "Nombre"\nEnd With',
  Select: 'Select Case area\n    Case "Lima"\n        x = 1\n    Case Else\n        x = 0\nEnd Select',
}

export function verificarVba(texto: string): Diagnostico[] {
  const lex = analizarLexico(texto, { comillas: ['"'], escape: 'doble', lineaComentario: ["'"], pares: '()' }, 'VBA')
  const d: Diagnostico[] = [...lex.diagnosticos, ...comillasTipograficas(texto, 'VBA')]
  const L = lex.limpio
  const err = (a: number, b: number, que: string, porque: string, como: string, hacer: string, severidad: 'error' | 'aviso' = 'error') =>
    d.push({ desde: a, hasta: Math.max(a + 1, b), severidad, que, porque, como, hacer })
  // líneas lógicas (con « _» al final continúan)
  const lineas: { a: number; t: string }[] = []
  {
    let ini = 0
    let acum = ''
    let a0 = 0
    for (let i = 0; i <= L.length; i++)
      if (i === L.length || L[i] === '\n') {
        const l = L.slice(ini, i)
        if (!acum) a0 = ini
        if (/\s_\s*$/.test(l)) acum += l.replace(/\s_\s*$/, ' ')
        else {
          lineas.push({ a: a0, t: acum + l })
          acum = ''
        }
        ini = i + 1
      }
  }
  const pila: Abierto[] = []
  const objetos = new Set<string>()
  const cerrar = (tipo: Abierto['tipo'], a: number, b: number, nombre: string) => {
    const k = pila.map((x) => x.tipo).lastIndexOf(tipo)
    if (k < 0) {
      err(a, b, `Sobra este ${nombre}: no hay ningún ${tipo} abierto.`, `${nombre} cierra un bloque ${tipo}; si no hay uno abierto antes, VBA da error al compilar.`, EJEMPLO[tipo], `Bórralo o agrega el ${tipo} que falta.`)
      return
    }
    for (const x of pila.splice(k + 1).reverse())
      err(x.a, x.b, `Este ${x.tipo} no se cierra: falta ${CIERRE[x.tipo]} antes del ${nombre} de la línea ${lineaCol(texto, a).linea}.`, 'Los bloques se cierran en orden inverso al que se abren (el último que abriste es el primero que cierras).', EJEMPLO[x.tipo], `Escribe ${CIERRE[x.tipo]} donde termina ese bloque.`)
    pila.pop()
  }
  for (const { a, t: l } of lineas) {
    // una línea puede tener varias instrucciones separadas por «:» (salvo etiquetas)
    for (const parte of dividir(l)) {
      const t = parte.t.trim()
      if (!t) continue
      const ini = a + parte.a + parte.t.indexOf(t)
      const fin = ini + t.length
      const T = t.replace(/\s+/g, ' ')
      const U = T.toUpperCase()
      const w = U.split(' ')
      // operadores de otros lenguajes
      for (const m of t.matchAll(/==|!=|&&|\|\||\+\+|--(?=\s|$)/g)) {
        const tabla: Record<string, [string, string]> = { '==': ['=', 'If x = 5 Then'], '!=': ['<>', 'If area <> "Lima" Then'], '&&': ['And', 'If a > 0 And b > 0 Then'], '||': ['Or', 'If a = 1 Or b = 1 Then'], '++': ['x = x + 1', 'i = i + 1'], '--': ['x = x - 1', 'i = i - 1'] }
        const [bueno, ej] = tabla[m[0]]
        err(ini + m.index!, ini + m.index! + 2, `«${m[0]}» no existe en VBA.`, `VBA usa ${bueno}.`, ej, `Cambia «${m[0]}» por ${bueno}.`)
      }
      // declaraciones: tipos mal escritos y objetos (para revisar Set)
      for (const m of T.matchAll(/\b(?:Dim|Private|Public|Static|Const)\s+(.+)$/gi)) {
        for (const decl of m[1].split(',')) {
          const dm = decl.match(/^\s*(?:WithEvents\s+)?([A-Za-z_]\w*)(?:\([^)]*\))?\s+As\s+(?:New\s+)?([\w.]+)/i)
          if (!dm) continue
          const [, nombre, tipo] = dm
          if (OBJETOS.has(tipo.toLowerCase())) objetos.add(nombre.toLowerCase())
          if (!TIPOS.some((x) => x.toLowerCase() === tipo.toLowerCase())) {
            const p = TIPOS.map((x) => [x, damerau(tipo.toLowerCase(), x.toLowerCase())] as const).sort((x, y) => x[1] - y[1])[0]
            if (p[1] > 0 && p[1] <= 2 && tipo.length >= 4) {
              const pos = ini + t.toLowerCase().indexOf(tipo.toLowerCase(), t.toLowerCase().indexOf(nombre.toLowerCase()))
              err(pos, pos + tipo.length, `«${tipo}» parece ${p[0]} mal escrito.`, 'VBA solo reconoce los tipos escritos exactamente («Tipo definido por el usuario no definido»).', `Dim ${nombre} As ${p[0]}`, `Cambia «${tipo}» por ${p[0]}.`)
            }
          }
        }
      }
      // Set para objetos
      const asig = T.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/)
      if (asig && objetos.has(asig[1].toLowerCase()) && !/^(Nothing)$/i.test(asig[2]))
        err(ini, ini + asig[1].length, `Para guardar un objeto en «${asig[1]}» se usa Set.`, 'Range, Worksheet, Workbook y otros objetos se asignan con Set; sin él, VBA da el error 91 o copia solo el valor.', `Set ${asig[1]} = ${asig[2].slice(0, 30)}`, `Escribe Set al inicio: Set ${asig[1]} = …`)
      // apertura y cierre de bloques
      const k0 = /^(PRIVATE|PUBLIC|FRIEND|STATIC)$/.test(w[0]) ? 1 : 0
      const p0 = w[k0]
      if (p0 === 'SUB' || p0 === 'FUNCTION') {
        if (pila.some((x) => x.tipo === 'Sub' || x.tipo === 'Function'))
          err(ini, fin, `No se puede escribir un ${p0 === 'SUB' ? 'Sub' : 'Function'} dentro de otro.`, 'Cada procedimiento debe cerrarse (End Sub / End Function) antes de empezar el siguiente.', EJEMPLO.Sub, 'Cierra el procedimiento anterior antes de este.')
        if (!/\(/.test(t)) err(ini, fin, `Después del nombre van los paréntesis.`, `${p0 === 'SUB' ? 'Sub' : 'Function'} siempre lleva ( ), aunque no reciba datos.`, p0 === 'SUB' ? 'Sub Calcular()' : 'Function Total() As Double', 'Escribe () después del nombre.')
        pila.push({ tipo: p0 === 'SUB' ? 'Sub' : 'Function', a: ini, b: fin })
        continue
      }
      if (p0 === 'PROPERTY') {
        pila.push({ tipo: 'Property', a: ini, b: fin })
        continue
      }
      if (U.startsWith('END SUB')) cerrar('Sub', ini, fin, 'End Sub')
      else if (U.startsWith('END FUNCTION')) cerrar('Function', ini, fin, 'End Function')
      else if (U.startsWith('END PROPERTY')) cerrar('Property', ini, fin, 'End Property')
      else if (U === 'END IF' || U === 'ENDIF') cerrar('If', ini, fin, 'End If')
      else if (U.startsWith('END WITH')) cerrar('With', ini, fin, 'End With')
      else if (U.startsWith('END SELECT')) cerrar('Select', ini, fin, 'End Select')
      else if (w[0] === 'NEXT') cerrar('For', ini, fin, 'Next')
      else if (w[0] === 'LOOP') cerrar('Do', ini, fin, 'Loop')
      else if (w[0] === 'WEND') cerrar('While', ini, fin, 'Wend')
      else if (w[0] === 'IF') {
        const k = U.lastIndexOf(' THEN')
        if (k < 0 && !U.endsWith('THEN'))
          err(ini, fin, 'A este If le falta Then.', 'En VBA la condición termina con Then.', EJEMPLO.If, 'Escribe Then al final de la condición.')
        else if (!U.slice(k + 5).trim()) pila.push({ tipo: 'If', a: ini, b: ini + 2 })
        // si hay algo después de Then, es un If de una sola línea: no se abre bloque
      } else if (w[0] === 'ELSEIF') {
        if (!pila.some((x) => x.tipo === 'If')) err(ini, ini + 6, 'ElseIf sin If.', 'ElseIf continúa un If que está abierto.', EJEMPLO.If, 'Revisa que antes haya un If … Then (en varias líneas).')
        if (!U.endsWith('THEN')) err(ini, fin, 'A este ElseIf le falta Then.', 'Cada condición termina con Then.', 'ElseIf nota >= 11 Then', 'Escribe Then al final.')
      } else if (w[0] === 'ELSE' && w[1] === 'IF') {
        err(ini, ini + 7, '«Else If» separado abre otro If.', 'En VBA, Else If (con espacio) es un If nuevo dentro del Else y necesitaría su propio End If. Casi siempre se quiere ElseIf, junto.', 'If nota >= 14 Then\n    …\nElseIf nota >= 11 Then\n    …\nEnd If', 'Escribe ElseIf (sin espacio).', 'aviso')
        if (/THEN\s*$/.test(U)) pila.push({ tipo: 'If', a: ini, b: ini + 7 })
      } else if (w[0] === 'FOR') {
        if (w[1] === 'EACH' ? !U.includes(' IN ') : !U.includes(' TO '))
          err(ini, fin, w[1] === 'EACH' ? 'A este For Each le falta In.' : 'A este For le falta To.', w[1] === 'EACH' ? 'For Each recorre una colección: For Each celda In rango.' : 'For cuenta desde un número hasta otro: For i = 1 To 10.', w[1] === 'EACH' ? 'For Each c In Range("A2:A100")\n    …\nNext c' : EJEMPLO.For, w[1] === 'EACH' ? 'Escribe In y la colección.' : 'Escribe To y el número final.')
        pila.push({ tipo: 'For', a: ini, b: ini + 3 })
      } else if (w[0] === 'DO') pila.push({ tipo: 'Do', a: ini, b: ini + 2 })
      else if (w[0] === 'WHILE') pila.push({ tipo: 'While', a: ini, b: ini + 5 })
      else if (w[0] === 'WITH') pila.push({ tipo: 'With', a: ini, b: ini + 4 })
      else if (w[0] === 'SELECT' && w[1] === 'CASE') pila.push({ tipo: 'Select', a: ini, b: ini + 11 })
      else if (w[0] === 'CASE' && !pila.some((x) => x.tipo === 'Select')) err(ini, ini + 4, 'Case sin Select Case.', 'Case solo va dentro de un Select Case.', EJEMPLO.Select, 'Escribe Select Case antes.')
    }
  }
  for (const x of pila)
    err(x.a, x.b, `Este ${x.tipo === 'Select' ? 'Select Case' : x.tipo} no se cierra.`, `Falta ${CIERRE[x.tipo]}. VBA no compila la macro si un bloque queda abierto.`, EJEMPLO[x.tipo], `Escribe ${CIERRE[x.tipo]} donde termina el bloque.`)
  return d
}

/** Parte la línea en instrucciones separadas por «:» (no cuenta «:=» ni la etiqueta del inicio). */
function dividir(l: string): { a: number; t: string }[] {
  const out: { a: number; t: string }[] = []
  let ini = 0
  for (let i = 0; i < l.length; i++) {
    if (l[i] === ':' && l[i + 1] !== '=' && !/^\s*[A-Za-z_]\w*$/.test(l.slice(ini, i))) {
      out.push({ a: ini, t: l.slice(ini, i) })
      ini = i + 1
    }
  }
  out.push({ a: ini, t: l.slice(ini) })
  return out
}

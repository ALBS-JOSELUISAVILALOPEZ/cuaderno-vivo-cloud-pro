import { describe, expect, it } from 'vitest'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import type { Node as PMNode } from '@tiptap/pm/model'
import { defVersion, nodoProtocolo, nodoRepregunta, parsearProtocolo, VERSIONES_PROTOCOLO, infoParte } from './protocolo'
import { esquemaCV } from '../editor/extensiones'
import { trAgregarPregunta, trQuitarParte } from '../editor/extensions/protocolo'

const PEGADO = `# CTS: base de cálculo
💡 1.1 Explicación sencilla + ejemplo cotidiano: La CTS es un ahorro que la empresa deposita por ti.
Como una alcancía que solo puedes romper al cesar.
🍒 1.2 La "cereza del pastel": El dato técnico o legal diferenciador + ejemplo
El 1/6 de la gratificación entra en la base.
📐 2. Explicación técnica
- RC = básico + AF + 1/6 grati
📝 3. Anotaciones y matices
Ojo con las faltas.
✏️ 4. Subrayado
La CTS protege al trabajador cuando cesa.
🛠️ 5. Matriz de Implementación
| Dimensión | Aplicación y lineamiento |
|---|---|
| Excel | =SUMA(B2:B4)/12*meses |
| Oracle HCM / APEX | Elemento de CTS |
| SQL | SELECT ... |
| Power BI | Medida DAX |
| Legislación | D. Leg. 650 |
| Soft Skills | Explicar al trabajador |
❓ 6. Pregunta de cierre
Ahora bien: ¿Qué pasaría si el trabajador tiene 3 faltas?`

const ORIGINAL = `Gratificaciones
1.- Explicación clásica:
1.1* Explicación meramente: Es un pago extra en julio y diciembre.
1.2* Cereza del pastel: Incluye la bonificación extraordinaria del 9 %.
2.- Explicación técnica
Ley 27735.
3.- Anotación: depende del régimen.
4.- Subrayado: dos gratificaciones al año.
5.- Implementación:
5.3* Excel: =B2/6*meses
5.9* SQL: SELECT sueldo FROM planilla
5.12* Legislación laboral: Ley 27735 y su reglamento
Power Query: unir planillas de cada mes`

const partesDe = (n: ReturnType<typeof nodoProtocolo>) => n.content!.filter((c) => c.type === 'protocoloParte')

describe('parsearProtocolo', () => {
  it('reconoce el título, las partes y la matriz vertical (versión con íconos)', () => {
    const p = parsearProtocolo(PEGADO, 'emoji-erp')
    expect(p.titulo).toBe('CTS: base de cálculo')
    expect(p.partes['1.1']).toEqual(['La CTS es un ahorro que la empresa deposita por ti.', 'Como una alcancía que solo puedes romper al cesar.'])
    expect(p.partes['1.2']).toEqual(['El 1/6 de la gratificación entra en la base.'])
    expect(p.partes['2']).toEqual(['• RC = básico + AF + 1/6 grati'])
    expect(p.partes['3']).toEqual(['Ojo con las faltas.'])
    expect(p.partes['4']).toEqual(['La CTS protege al trabajador cuando cesa.'])
    expect(p.matriz).toEqual({
      Excel: '=SUMA(B2:B4)/12*meses',
      'Oracle HCM u otras ERP': 'Elemento de CTS',
      SQL: 'SELECT ...',
      'Power BI': 'Medida DAX',
      Legislación: 'D. Leg. 650',
      'Soft Skills': 'Explicar al trabajador',
    })
    expect(p.partes['6']).toEqual(['Ahora bien: ¿Qué pasaría si el trabajador tiene 3 faltas?'])
  })

  it('en la versión solo Oracle, la fila de Oracle se llama «Oracle HCM»', () => {
    const p = parsearProtocolo(PEGADO, 'emoji-oracle')
    expect(p.matriz!['Oracle HCM']).toBe('Elemento de CTS')
  })

  it('acepta encabezados sin íconos ni números', () => {
    const p = parsearProtocolo('Explicación sencilla:\nUno\nExplicación técnica:\nDos\nExcel: algo')
    expect(p.partes['1.1']).toEqual(['Uno'])
    expect(p.partes['2']).toEqual(['Dos', 'Excel: algo'])
  })

  it('reconoce la versión original: 1.- Explicación clásica, 1.1*, 2.-, y las filas 5.N por número o nombre', () => {
    const p = parsearProtocolo(ORIGINAL, 'original')
    expect(p.titulo).toBe('Gratificaciones')
    expect(p.partes['1.1']).toEqual(['Es un pago extra en julio y diciembre.'])
    expect(p.partes['1.2']).toEqual(['Incluye la bonificación extraordinaria del 9 %.'])
    expect(p.partes['2']).toEqual(['Ley 27735.'])
    expect(p.partes['3']).toEqual(['depende del régimen.'])
    expect(p.partes['4']).toEqual(['dos gratificaciones al año.'])
    expect(p.matriz).toEqual({
      '5.3 Excel': '=B2/6*meses',
      '5.9 SQL': 'SELECT sueldo FROM planilla',
      '5.12 Legislación laboral': 'Ley 27735 y su reglamento',
      '5.4 Power Query': 'unir planillas de cada mes',
    })
  })

  it('dentro del punto 6, «Pregunta 2: …» es contenido, no una parte nueva', () => {
    const p = parsearProtocolo('Tema\n📝 3. Anotaciones\nalgo\n❓ 6. Preguntas de cierre\nPregunta 1: ¿uno?\nMi respuesta: sí\nPregunta 2: ¿dos?')
    expect(p.partes['6']).toEqual(['Pregunta 1: ¿uno?', 'Mi respuesta: sí', 'Pregunta 2: ¿dos?'])
  })
})

describe('nodoProtocolo', () => {
  it('cada versión crea sus partes 1.1 a 5, sin punto 6 si no se pide, y la matriz con sus filas', () => {
    for (const v of VERSIONES_PROTOCOLO) {
      const n = nodoProtocolo({ titulo: '', partes: {}, version: v.id })
      expect(n.attrs!.version).toBe(v.id)
      const partes = partesDe(n)
      expect(partes.map((p) => p.attrs!.parte)).toEqual(['1.1', '1.2', '2', '3', '4', '5'])
      expect(partes.map((p) => p.attrs!.titulo)).toEqual(v.partes.map((d) => d.titulo))
      const matriz = partes.find((p) => p.attrs!.parte === '5')!.content![0]
      expect(matriz.type).toBe('table')
      expect(matriz.content!.length).toBe(v.filas.length + 1)
      expect(matriz.content![1].content![0].content![0].content![0].text).toBe(v.filas[0].etiqueta)
    }
  })

  it('la versión original tiene la implementación del 5.1 al 5.22 y agrupa 1.1 bajo «1. Explicación clásica»', () => {
    const d = defVersion('original')
    expect(d.filas.map((f) => f.etiqueta)[0]).toBe('5.1 Sistemas de RR.HH. (varios sistemas y softwares y páginas se utilizan)')
    expect(d.filas.map((f) => f.etiqueta)[16]).toBe('5.17 Marca Empleadora')
    expect(d.filas.map((f) => f.etiqueta).slice(17)).toEqual(['5.18 Indicadores', '5.19 OKR', '5.20 CRM', '5.21 GitHub/Control de Versiones', '5.22 Scrum/Metodologías Ágiles'])
    const n = nodoProtocolo({ titulo: '', partes: {}, version: 'original' })
    expect(partesDe(n)[0].attrs!.grupo).toBe('1. Explicación clásica')
  })

  it('con N preguntas agrega el punto 6 con N pares «Pregunta n» / «Mi respuesta»', () => {
    const n = nodoProtocolo({ titulo: '', partes: {}, preguntas: 3 })
    const p6 = partesDe(n).find((p) => p.attrs!.parte === '6')!
    const textos = p6.content!.map((c) => c.content!.map((t) => t.text).join(''))
    expect(textos).toEqual(['Pregunta 1: ', 'Mi respuesta: ', 'Pregunta 2: ', 'Mi respuesta: ', 'Pregunta 3: ', 'Mi respuesta: '])
  })

  it('los protocolos antiguos (sin rótulo propio) se siguen mostrando como siempre', () => {
    expect(infoParte('1.2').titulo).toBe('La cereza del pastel')
    expect(infoParte('6').titulo).toBe('Pregunta de cierre')
  })

  it('la repregunta con estructura usa la versión elegida', () => {
    const r = nodoRepregunta('¿Y si renuncia?', 'protocolo', 560, 'original')
    expect(r.content![1].attrs!.version).toBe('original')
  })
})

describe('barra del protocolo', () => {
  const crear = (preguntas = 0) => {
    const schema = esquemaCV()
    const doc = schema.nodeFromJSON({ type: 'doc', content: [nodoProtocolo({ titulo: 'CTS', partes: { '3': ['nota'] }, preguntas })] })
    return EditorState.create({ schema, doc })
  }
  /** Coloca el cursor dentro del texto de la parte indicada. */
  const enParte = (st: EditorState, parte: string) => {
    let pos = -1
    st.doc.descendants((n: PMNode, p: number) => {
      if (pos < 0 && n.type.name === 'protocoloParte' && n.attrs.parte === parte) pos = p + 2
      return pos < 0
    })
    return st.apply(st.tr.setSelection(TextSelection.create(st.doc, pos)))
  }
  const partes = (st: EditorState) => {
    const out: string[] = []
    st.doc.firstChild!.forEach((n) => n.type.name === 'protocoloParte' && out.push(n.attrs.parte))
    return out
  }
  const texto6 = (st: EditorState) => {
    let t: string[] = []
    st.doc.firstChild!.forEach((n) => {
      if (n.attrs.parte === '6') t = Array.from({ length: n.childCount }, (_, i) => n.child(i).textContent)
    })
    return t
  }

  it('agregar pregunta crea el punto 6 si no estaba y luego numera las siguientes', () => {
    let st = enParte(crear(), '3')
    let tr = st.tr
    expect(trAgregarPregunta(st, tr)).toBe(true)
    st = st.apply(tr)
    expect(partes(st)).toEqual(['1.1', '1.2', '2', '3', '4', '5', '6'])
    expect(texto6(st)).toEqual(['Pregunta 1: ', 'Mi respuesta: '])
    // el cursor queda justo después de «Pregunta 1: »
    expect(st.selection.$from.parent.textContent).toBe('Pregunta 1: ')
    expect(st.selection.$from.parentOffset).toBe('Pregunta 1: '.length)
    tr = st.tr
    trAgregarPregunta(st, tr)
    st = st.apply(tr)
    expect(texto6(st)).toEqual(['Pregunta 1: ', 'Mi respuesta: ', 'Pregunta 2: ', 'Mi respuesta: '])
  })

  it('quitar la parte borra el punto 6 entero (y nunca la última parte)', () => {
    let st = enParte(crear(3), '6')
    const tr = st.tr
    expect(trQuitarParte(st, tr)).toBe(true)
    st = st.apply(tr)
    expect(partes(st)).toEqual(['1.1', '1.2', '2', '3', '4', '5'])
    // con una sola parte no se puede quitar
    const schema = esquemaCV()
    const solo = schema.nodeFromJSON({ type: 'doc', content: [{ type: 'protocolo', content: [{ type: 'protocoloParte', attrs: { parte: '1.1' }, content: [{ type: 'paragraph' }] }] }] })
    const st2 = EditorState.create({ schema, doc: solo, selection: TextSelection.create(solo, 3) })
    expect(trQuitarParte(st2, st2.tr)).toBe(false)
  })
})

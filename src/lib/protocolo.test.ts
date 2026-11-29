import { describe, expect, it } from 'vitest'
import { nodoProtocolo, parsearProtocolo, PARTES_PROTOCOLO, DIMENSIONES_MATRIZ } from './protocolo'

const PEGADO = `# CTS: base de cálculo
💡 1.1 Explicación sencilla + ejemplo cotidiano: La CTS es un ahorro que la empresa deposita por ti.
Como una alcancía que solo puedes romper al cesar.
🍒 1.2 La cereza del pastel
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

describe('parsearProtocolo', () => {
  it('reconoce el título, las 6 partes y la matriz vertical', () => {
    const p = parsearProtocolo(PEGADO)
    expect(p.titulo).toBe('CTS: base de cálculo')
    expect(p.partes['1.1']).toEqual(['La CTS es un ahorro que la empresa deposita por ti.', 'Como una alcancía que solo puedes romper al cesar.'])
    expect(p.partes['1.2']).toEqual(['El 1/6 de la gratificación entra en la base.'])
    expect(p.partes['2']).toEqual(['• RC = básico + AF + 1/6 grati'])
    expect(p.partes['3']).toEqual(['Ojo con las faltas.'])
    expect(p.partes['4']).toEqual(['La CTS protege al trabajador cuando cesa.'])
    expect(p.matriz).toEqual({
      Excel: '=SUMA(B2:B4)/12*meses',
      'Oracle HCM / APEX': 'Elemento de CTS',
      SQL: 'SELECT ...',
      'Power BI': 'Medida DAX',
      Legislación: 'D. Leg. 650',
      'Soft Skills': 'Explicar al trabajador',
    })
    expect(p.partes['6']).toEqual(['Ahora bien: ¿Qué pasaría si el trabajador tiene 3 faltas?'])
  })

  it('acepta encabezados sin íconos ni números', () => {
    const p = parsearProtocolo('Explicación sencilla:\nUno\nExplicación técnica:\nDos\nExcel: algo')
    expect(p.partes['1.1']).toEqual(['Uno'])
    expect(p.partes['2']).toEqual(['Dos', 'Excel: algo'])
  })
})

describe('nodoProtocolo', () => {
  it('crea siempre las 6 partes oficiales (sin una 7.ª) y la matriz como tabla vertical', () => {
    const n = nodoProtocolo({ titulo: '', partes: {} })
    const partes = n.content!.filter((c) => c.type === 'protocoloParte')
    expect(partes.map((p) => p.attrs!.parte)).toEqual(PARTES_PROTOCOLO.map((p) => p.num))
    const matriz = partes.find((p) => p.attrs!.parte === '5')!.content![0]
    expect(matriz.type).toBe('table')
    expect(matriz.content!.length).toBe(DIMENSIONES_MATRIZ.length + 1)
    expect(matriz.content![0].content!.map((c) => c.content![0].content![0].text)).toEqual(['Dimensión', 'Aplicación y lineamiento'])
  })
})

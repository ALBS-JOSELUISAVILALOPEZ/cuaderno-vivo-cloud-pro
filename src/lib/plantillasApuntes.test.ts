import { describe, expect, it } from 'vitest'
import { esquemaCV } from '../editor/extensiones'
import { armarPlantilla, buscarPlantillas, GRUPOS_PLANTILLA, PLANTILLAS_APUNTES, tabla, textos } from './plantillasApuntes'

describe('plantillas de apuntes', () => {
  const schema = esquemaCV()
  it('todas arman contenido válido para el editor, con ejemplo y vacías, y con o sin nota', () => {
    for (const pl of PLANTILLAS_APUNTES)
      for (const ejemplo of [true, false])
        for (const nota of [true, false]) {
          const content = armarPlantilla(pl, { ejemplo, nota, ancho: 680 })
          const doc = schema.nodeFromJSON({ type: 'doc', content })
          expect(() => doc.check(), `${pl.id} ejemplo=${ejemplo}`).not.toThrow()
          expect(doc.textContent.length > 0 || !nota).toBe(true)
        }
  })
  it('ids únicos, grupo conocido y textos de ayuda', () => {
    const ids = PLANTILLAS_APUNTES.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(PLANTILLAS_APUNTES.length).toBe(30)
    for (const pl of PLANTILLAS_APUNTES) {
      expect(GRUPOS_PLANTILLA.some((g) => g.id === pl.grupo)).toBe(true)
      expect(pl.paraQue.length).toBeGreaterThan(20)
      expect(pl.comoSeUsa.length).toBeGreaterThan(40)
    }
  })
  it('las columnas de una tabla suman el ancho útil y las celdas unidas llevan sus anchos', () => {
    const t = tabla(600, { anchos: [3, 7], cab: ['A', 'B'], filas: [['x', 'y'], [{ t: 'resumen', colspan: 2 }], ['solo una']] })
    const filas = t.content!
    const anchos = (f: (typeof filas)[number]) => f.content!.flatMap((c) => c.attrs!.colwidth as number[])
    expect(anchos(filas[0])).toEqual([180, 420])
    expect(anchos(filas[2])).toEqual([180, 420])
    expect(filas[2].content![0].attrs!.colspan).toBe(2)
    // una fila con menos celdas se completa (la tabla queda rectangular)
    expect(filas[3].content!.length).toBe(2)
    expect(() => esquemaCV().nodeFromJSON({ type: 'doc', content: [t] }).check()).not.toThrow()
  })
  it('negrita y resaltado en el texto', () => {
    const t = textos('Uno **dos** y ==tres==')
    expect(t.map((x) => x.text)).toEqual(['Uno ', 'dos', ' y ', 'tres'])
    expect(t[1].marks?.[0].type).toBe('bold')
    expect(t[3].marks?.[0].type).toBe('highlight')
  })
  it('el ejemplo legal no trae montos ni tasas inventadas', () => {
    for (const pl of PLANTILLAS_APUNTES) {
      const txt = schema.nodeFromJSON({ type: 'doc', content: armarPlantilla(pl, { ejemplo: true, nota: false, ancho: 600 }) }).textContent
      expect(txt, pl.id).not.toMatch(/\d+(,\d+)?\s?%|S\/\s?\d/)
    }
  })
  it('busca sin tildes', () => {
    expect(buscarPlantillas('cornell').map((p) => p.id)).toEqual(['cornell'])
    expect(buscarPlantillas('espina pescado').map((p) => p.id)).toEqual(['ishikawa'])
    expect(buscarPlantillas('conclusion').some((p) => p.id === 'qec')).toBe(true)
    expect(buscarPlantillas('').length).toBe(PLANTILLAS_APUNTES.length)
  })
})

import { describe, expect, it } from 'vitest'
import { esquemaCV } from '../editor/extensiones'
import { abrirSeguro } from './sanear'

const esq = esquemaCV()
const p = (t: string) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })

describe('abrir caras sin perder texto', () => {
  it('un documento válido se devuelve tal cual', () => {
    const d = { type: 'doc', content: [p('hola')] }
    const r = abrirSeguro(d, esq)
    expect(r.reparado).toBe(false)
    expect(r.doc).toBe(d)
  })

  it('nodos, marcas y atributos de una versión más nueva no vacían la cara', () => {
    const d = {
      type: 'doc',
      content: [
        p('antes'),
        { type: 'nodoDelFuturo', content: [p('texto del futuro'), p('segunda línea')] },
        { type: 'paragraph', attrs: { atributoNuevo: 1 }, content: [{ type: 'text', text: 'con marca', marks: [{ type: 'bold' }, { type: 'marcaNueva' }] }] },
      ],
    }
    expect(() => esq.nodeFromJSON(d)).toThrow()
    const r = abrirSeguro(d, esq)
    expect(r.reparado).toBe(true)
    const n = esq.nodeFromJSON(r.doc)
    expect(n.textBetween(0, n.content.size, '\n')).toBe('antes\ntexto del futuro\nsegunda línea\ncon marca')
    expect(JSON.stringify(r.doc)).toContain('"bold"')
  })
})

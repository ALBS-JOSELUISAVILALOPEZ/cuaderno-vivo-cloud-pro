import { describe, expect, it } from 'vitest'
import { esquemaCV } from '../extensiones'
import { cajaDe, cajaSana } from './disposicion'

const esquema = esquemaCV()

describe('ancho y lugar de los bloques', () => {
  it('sin caja o con todo el ancho no guarda nada', () => {
    expect(cajaSana(null)).toBeNull()
    expect(cajaSana({ ancho: 100, lugar: 'derecha', costado: true })).toBeNull()
  })

  it('limpia valores raros pegados de afuera', () => {
    expect(cajaSana({ ancho: 3, lugar: 'arriba', costado: 'si' })).toEqual({ ancho: 10, lugar: 'izquierda', costado: false })
    expect(cajaSana({ ancho: '50', lugar: 'derecha', costado: true })).toEqual({ ancho: 50, lugar: 'derecha', costado: true })
  })

  it('al centro no hay espacio de al lado', () => {
    expect(cajaSana({ ancho: 50, lugar: 'centro', costado: true })).toEqual({ ancho: 50, lugar: 'centro', costado: false })
  })

  it('el bloque guarda su caja y la nota se guarda en el párrafo', () => {
    const doc = esquema.nodeFromJSON({
      type: 'doc',
      content: [
        { type: 'codeBlock', attrs: { language: 'sql', caja: { ancho: 33.33, lugar: 'izquierda', costado: true } }, content: [{ type: 'text', text: 'SELECT 1' }] },
        { type: 'paragraph', attrs: { nota: true }, content: [{ type: 'text', text: 'Nota. Fuente propia.' }] },
      ],
    })
    doc.check()
    expect(cajaDe(doc.child(0))).toEqual({ ancho: 33.33, lugar: 'izquierda', costado: true })
    expect(doc.child(1).attrs.nota).toBe(true)
    const vuelta = esquema.nodeFromJSON(doc.toJSON())
    expect(vuelta.eq(doc)).toBe(true)
  })

  it('la calculadora usa sus propios atributos', () => {
    const calc = esquema.nodes.calcHoja.create({ calcId: 'c1', tipo: 'cts', ancho: 40, alinear: 'derecha', ajuste: 'costado' }, esquema.nodes.calcTexto.create({ rol: 'titulo' }))
    expect(cajaDe(calc)).toEqual({ ancho: 40, lugar: 'derecha', costado: true })
  })
})

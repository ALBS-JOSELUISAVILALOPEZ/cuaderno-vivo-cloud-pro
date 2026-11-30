import { describe, expect, it } from 'vitest'
import { esquemaCV } from '../extensiones'
import { nodoProtocolo } from '../../lib/protocolo'
import { textoPlano } from './portapapeles'

const esq = esquemaCV()
const p = (t: string) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] })

describe('copiar como texto plano', () => {
  it('el protocolo sale sin líneas en blanco de más', () => {
    const doc = esq.nodeFromJSON({ type: 'doc', content: [nodoProtocolo({ titulo: 'CTS', partes: {}, preguntas: 1 })] })
    const t = textoPlano(doc.content)
    expect(t).not.toMatch(/\n\n\n/)
    expect(t.split('\n')[0]).toBe('CTS')
    expect(t).toContain('Nota / excepción:')
    expect(t).toContain('Matiz:')
    expect(t).toContain('Justificación:')
  })

  it('tablas con tabuladores y listas con viñetas', () => {
    const celda = (x: string) => ({ type: 'tableCell', content: [p(x)] })
    const doc = esq.nodeFromJSON({
      type: 'doc',
      content: [
        p('Antes'),
        { type: 'table', content: [{ type: 'tableRow', content: [celda('A'), celda('B')] }, { type: 'tableRow', content: [celda('1'), celda('')] }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [p('uno')] }, { type: 'listItem', content: [p('dos')] }] },
        { type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [p('tres')] }] },
        p(''),
        p(''),
        p('Después'),
      ],
    })
    expect(textoPlano(doc.content)).toBe('Antes\nA\tB\n1\t\n• uno\n• dos\n3. tres\n\nDespués')
  })

  it('un trozo de un solo párrafo sale tal cual', () => {
    const doc = esq.nodeFromJSON({ type: 'doc', content: [p('Hola mundo')] })
    expect(textoPlano(doc.slice(2, 6).content)).toBe('ola ')
  })
})

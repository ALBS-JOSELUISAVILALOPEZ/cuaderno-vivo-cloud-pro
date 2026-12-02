import { describe, expect, it } from 'vitest'
import { esquemaCV } from '../extensiones'
import { nodoProtocolo } from '../../lib/protocolo'
import { sinMarcasDePagina, textoPlano } from './portapapeles'

const esq = esquemaCV()
const p = (t: string) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] })

describe('copiar como texto plano', () => {
  it('el protocolo sale sin líneas en blanco de más', () => {
    const doc = esq.nodeFromJSON({ type: 'doc', content: [nodoProtocolo({ titulo: 'CTS', partes: {}, preguntas: 1 })] })
    const t = textoPlano(doc.content)
    expect(t).not.toMatch(/\n\n\n/)
    expect(t.split('\n')[0]).toBe('CTS')
    // José, 2 dic: en 3 y 4 solo una línea vacía y «Justificación:» (sin «Nota / excepción» ni «Matiz»)
    expect(t).not.toContain('Nota / excepción:')
    expect(t).not.toContain('Matiz:')
    expect(t.match(/Justificación:/g)).toHaveLength(2)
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

describe('pegar', () => {
  it('lo pegado nunca queda como mitad de un bloque partido', () => {
    const doc = esq.nodeFromJSON({
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { splitId: 's1', continuacion: true, flujo: true, sangria: 1 }, content: [{ type: 'text', text: 'segunda mitad' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { splitId: 's2' }, content: [{ type: 'text', text: 'x' }] }] }] },
        p('normal'),
      ],
    })
    const limpio = sinMarcasDePagina(doc.content)
    const attrs: Record<string, unknown>[] = []
    limpio.descendants((n) => void (n.isTextblock && attrs.push(n.attrs)))
    expect(attrs.every((a) => a.splitId == null && a.continuacion == null && a.flujo == null)).toBe(true)
    expect(attrs[0].sangria).toBe(1)
    expect(limpio.textBetween(0, limpio.size, '|')).toBe('segunda mitad|x|normal')
    // sin nada que limpiar devuelve lo mismo
    const sano = esq.nodeFromJSON({ type: 'doc', content: [p('a')] })
    expect(sinMarcasDePagina(sano.content)).toBe(sano.content)
  })
})

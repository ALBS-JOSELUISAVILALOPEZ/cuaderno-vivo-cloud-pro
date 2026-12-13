import { describe, expect, it } from 'vitest'
import { esquemaCV } from '../extensiones'
import { filasElegidas, nodoProtocolo } from '../../lib/protocolo'
import { aplanarRecuadros, sinMarcasDePagina, textoPlano } from './portapapeles'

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

describe('pegar un trozo de protocolo (13 dic 2026)', () => {
  const doc = () => esq.nodeFromJSON({ type: 'doc', content: [nodoProtocolo({ titulo: 'CTS', partes: { '1.1': ['Uno', 'Dos'], '1.2': ['Tres'] } }), p('Fuera')] })
  const tipos = (f: import('@tiptap/pm/model').Fragment) => {
    const out: string[] = []
    f.descendants((n) => {
      out.push(n.type.name)
      return true
    })
    return out
  }
  it('unas líneas de una parte se pegan sin el recuadro del protocolo', () => {
    const d = doc()
    let a = -1
    let b = -1
    d.descendants((n, pos) => {
      if (n.isText && n.text === 'Uno') a = pos
      if (n.isText && n.text === 'Dos') b = pos + 3
    })
    const r = aplanarRecuadros(d.slice(a, b))
    expect(tipos(r.content)).not.toContain('protocolo')
    expect(tipos(r.content)).not.toContain('protocoloParte')
    expect(r.content.textBetween(0, r.content.size, '\n')).toBe('Uno\nDos')
  })
  it('de una parte a otra: el subtítulo pasa a párrafo y no se pierde texto', () => {
    const d = doc()
    let a = -1
    let b = -1
    d.descendants((n, pos) => {
      if (n.isText && n.text === 'Dos') a = pos
      if (n.isText && n.text === 'Tres') b = pos + 4
    })
    const r = aplanarRecuadros(d.slice(a, b))
    expect(tipos(r.content).filter((t) => t.startsWith('protocolo'))).toEqual([])
    expect(r.content.textBetween(0, r.content.size, '\n')).toContain('Tres')
  })
  it('un protocolo copiado entero se pega entero', () => {
    const d = doc()
    const r = aplanarRecuadros(d.slice(0, d.firstChild!.nodeSize))
    expect(r.content.firstChild?.type.name).toBe('protocolo')
  })
})

describe('filas de implementación elegidas', () => {
  it('solo las elegidas, en orden, más las que traen texto pegado', () => {
    expect(filasElegidas('original', ['5.9 SQL', '5.3 Excel'], { '5.8 Power BI': 'tablero' })).toEqual(['5.3 Excel', '5.8 Power BI', '5.9 SQL'])
    expect(filasElegidas('original', ['5.3 Excel', '5.23 Looker Studio'])).toEqual(['5.3 Excel', '5.23 Looker Studio'])
    expect(filasElegidas('original')).toHaveLength(22)
  })
})

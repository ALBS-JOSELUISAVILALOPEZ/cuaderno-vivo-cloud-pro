import { describe, expect, it } from 'vitest'
import { Fragment, type DOMOutputSpec, type Node as PMNode } from '@tiptap/pm/model'
import { esquemaCV } from '../extensiones'
import { CALCULADORAS, calculadora, entradasPorDefecto } from '../../lib/calc/laboral'
import { calcHojaJSON, calcHojaTexto, estadoCalc, migrarCalculadoras } from './CalcPartes'

/** HTML de un nodo sin navegador: se recorre lo que devuelve cada renderHTML. */
function html(n: PMNode): string {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const spec = (s: DOMOutputSpec, hijos: () => string): string => {
    if (typeof s === 'string') return esc(s)
    if (!Array.isArray(s)) return ''
    const [tag, ...resto] = s as unknown as [string, ...unknown[]]
    let i = 0
    let attrs = ''
    const a = resto[0]
    if (a && typeof a === 'object' && !Array.isArray(a)) {
      attrs = Object.entries(a as Record<string, unknown>)
        .filter(([, v]) => v != null)
        .map(([k, v]) => ` ${k}="${esc(String(v))}"`)
        .join('')
      i = 1
    }
    const dentro = resto
      .slice(i)
      .map((x) => (x === 0 ? hijos() : spec(x as DOMOutputSpec, hijos)))
      .join('')
    return `<${tag}${attrs}>${dentro}</${tag}>`
  }
  if (n.isText) return esc(n.text ?? '')
  const toDOM = n.type.spec.toDOM
  if (!toDOM) return ''
  // como DOMSerializer: primero el nodo y después sus hijos
  const s = toDOM(n)
  return spec(s, () => {
    let out = ''
    n.forEach((h) => (out += html(h)))
    return out
  })
}

describe('calculadora en partes', () => {
  it('cada calculadora da partes válidas: título, un dato por campo, filas, aviso y base', () => {
    const schema = esquemaCV()
    for (const def of CALCULADORAS) {
      const nodo = schema.nodeFromJSON(calcHojaJSON(def.id))
      nodo.check()
      expect(nodo.firstChild!.textContent).toContain(def.nombre)
      expect(nodo.lastChild!.textContent.startsWith('Base legal: ')).toBe(true)
      let datos = 0
      let filas = 0
      let avisos = 0
      nodo.forEach((h) => {
        if (h.type.name === 'calcDato') datos++
        if (h.type.name === 'calcFila') filas++
        if (h.type.name === 'calcAviso') avisos++
      })
      expect(datos).toBe(def.campos.length)
      const r = estadoCalc(nodo).r
      expect(filas).toBe(r.filas.length + 1)
      expect(avisos).toBe(1)
      expect(nodo.attrs.filasMax).toBe(r.filas.length - 1)
    }
  })

  it('cualquier tramo de partes es una calculadora válida (para pasar a la cara siguiente)', () => {
    const schema = esquemaCV()
    const nodo = schema.nodeFromJSON(calcHojaJSON('tareo'))
    const hijos: PMNode[] = []
    nodo.forEach((h) => hijos.push(h))
    for (let k = 1; k < hijos.length; k++) {
      const izq = nodo.type.createChecked({ ...nodo.attrs, splitId: 'sp_x' }, Fragment.from(hijos.slice(0, k)))
      const der = nodo.type.createChecked({ ...nodo.attrs, splitId: 'sp_x', continuacion: true, flujo: true }, Fragment.from(hijos.slice(k)))
      expect(izq.attrs.calcId).toBe(der.attrs.calcId)
      expect(izq.childCount + der.childCount).toBe(hijos.length)
    }
  })

  it('la calculadora antigua pasa a partes con los mismos datos y el resto del documento no cambia', () => {
    const parrafo = { type: 'paragraph', content: [{ type: 'text', text: 'hola' }] }
    const doc = { type: 'doc', content: [parrafo, { type: 'calculadora', attrs: { tipo: 'cts', entradas: { basico: 4321 } } }] }
    const m = migrarCalculadoras(doc)
    expect(m.content![0]).toBe(parrafo)
    expect(m.content![1].type).toBe('calcHoja')
    expect(m.content![1].attrs!.entradas.basico).toBe(4321)
    esquemaCV().nodeFromJSON(m).check()
    // sin calculadoras antiguas devuelve el mismo objeto (no marca cambios)
    const sin = { type: 'doc', content: [parrafo] }
    expect(migrarCalculadoras(sin)).toBe(sin)
  })

  it('al exportar escribe los datos y los montos, y se puede volver a leer', () => {
    const schema = esquemaCV()
    const nodo = schema.nodeFromJSON(calcHojaJSON('cts', { ...entradasPorDefecto(calculadora('cts')), basico: 3000 }))
    const h = html(nodo)
    expect(h).toContain('data-calc-hoja="cts"')
    expect(h).toContain('Remuneración básica')
    expect(h).toContain('3000')
    expect(h).toMatch(/CTS a depositar<\/span><span class="val">S\/\s?[\d,.]+/)
    expect(h).toContain('data-entradas=')
  })

  it('el texto para leer en voz alta trae los montos', () => {
    const t = calcHojaTexto(calcHojaJSON('gratificacion'))
    expect(t).toContain('[Calculadora: ')
    expect(t).toMatch(/Total a pagar: S\/\s?\d/)
  })
})

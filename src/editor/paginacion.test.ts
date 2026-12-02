import { describe, expect, it } from 'vitest'
import { esquemaCV } from './extensiones'
import { calcHojaJSON } from './nodos/CalcPartes'
import { firma } from './paginacion'

const esquema = esquemaCV()
const doc = (contenido: unknown[]) => esquema.nodeFromJSON({ type: 'doc', content: contenido })
const p = (t: string, marks?: unknown[]) => ({ type: 'paragraph', content: [{ type: 'text', text: t, ...(marks ? { marks } : {}) }] })

describe('firma del anti-rebote', () => {
  it('es igual para documentos iguales', () => {
    expect(firma(doc([p('hola')]))).toBe(firma(doc([p('hola')])))
  })

  it('cambia con el texto', () => {
    expect(firma(doc([p('hola')]))).not.toBe(firma(doc([p('hole')])))
  })

  it('cambia si solo cambia el tamaño de letra de una calculadora (A−)', () => {
    const calc = calcHojaJSON('planilla', null) as { attrs: Record<string, unknown> }
    const a = doc([p('antes'), calc])
    const b = doc([p('antes'), { ...calc, attrs: { ...calc.attrs, escala: 90 } }])
    expect(a.textContent).toBe(b.textContent)
    expect(firma(a)).not.toBe(firma(b))
  })

  it('cambia si solo cambia el formato del texto', () => {
    expect(firma(doc([p('hola')]))).not.toBe(firma(doc([p('hola', [{ type: 'bold' }])])))
  })
})

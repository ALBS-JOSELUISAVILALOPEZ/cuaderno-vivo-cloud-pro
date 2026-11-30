import { describe, expect, it } from 'vitest'
import { esquemaCV } from '../../editor/extensiones'
import { calculadoraATexto } from './aTexto'
import { CALCULADORAS } from './laboral'

describe('calculadora como texto editable', () => {
  it('cada calculadora da un contenido válido con título, datos, resultado y base', () => {
    for (const def of CALCULADORAS) {
      const bloques = calculadoraATexto(def.id)
      const doc = esquemaCV().nodeFromJSON({ type: 'doc', content: bloques })
      expect(doc.firstChild!.textContent).toContain(def.nombre)
      expect(doc.lastChild!.textContent.startsWith('Base: ')).toBe(true)
      doc.check()
    }
  })

  it('la CTS lleva sus montos en una tabla', () => {
    const doc = esquemaCV().nodeFromJSON({ type: 'doc', content: calculadoraATexto('cts', { basico: 3000 }) })
    let tablas = 0
    doc.forEach((n) => {
      if (n.type.name === 'table') tablas++
    })
    expect(tablas).toBe(2)
    expect(doc.textContent).toMatch(/S\/\s?\d/)
  })
})

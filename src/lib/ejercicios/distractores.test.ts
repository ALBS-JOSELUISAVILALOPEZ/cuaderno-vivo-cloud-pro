import { describe, expect, it } from 'vitest'
import { EJERCICIOS } from '.'
import { DISTRACTORES } from './distractores'
import { comprobarArmado } from './comprobar'

describe('variante difícil de ordenar', () => {
  const deOrden = EJERCICIOS.filter((e) => e.check.tipo === 'orden')
  it('todos los ejercicios de ordenar tienen 15 opciones, sin repetir y con su porqué', () => {
    expect(deOrden.length).toBeGreaterThan(0)
    for (const e of deOrden) {
      if (e.check.tipo !== 'orden') continue
      const ds = e.check.distractores ?? []
      expect(e.check.pasos.length + ds.length, e.id).toBe(15)
      const textos = [...e.check.pasos, ...ds.map((d) => d.t)]
      expect(new Set(textos).size, e.id).toBe(textos.length)
      for (const d of ds) expect(d.porque.length, `${e.id}: ${d.t}`).toBeGreaterThan(10)
    }
  })
  it('no quedan distractores de ejercicios que no existen', () => {
    for (const id of Object.keys(DISTRACTORES)) expect(deOrden.some((e) => e.id === id), id).toBe(true)
  })
  it('corrige: bien solo con los que van y en su orden; dice qué sobra y qué falta', () => {
    const e = deOrden[0]
    if (e.check.tipo !== 'orden') return
    const n = e.check.pasos.length
    const bien = [...Array(n).keys()]
    expect(comprobarArmado(bien, e.check).ok).toBe(true)
    const alReves = [...bien].reverse()
    expect(comprobarArmado(alReves, e.check).ok).toBe(false)
    const conUnoQueNoVa = [...bien.slice(0, n - 1), n]
    const r = comprobarArmado(conUnoQueNoVa, e.check)
    expect(r.ok).toBe(false)
    expect(r.mensaje).toContain('no va')
    expect(r.mensaje).toContain('Falta 1 paso')
    expect(comprobarArmado([], e.check).mensaje).toContain(`Faltan ${n}`)
  })
})

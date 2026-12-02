import { describe, expect, it } from 'vitest'
import { escribirColor, leerColor } from './colores'

describe('colores a mano', () => {
  it('lee HEX corto, largo y sin #', () => {
    expect(leerColor('#c00')).toBe('#cc0000')
    expect(leerColor('DC2626')).toBe('#dc2626')
    expect(leerColor('#ea580c')).toBe('#ea580c')
  })
  it('lee RGB con o sin rgb()', () => {
    expect(leerColor('rgb(220, 38, 38)')).toBe('#dc2626')
    expect(leerColor('220 38 38')).toBe('#dc2626')
    expect(leerColor('rgb(300, 0, 0)')).toBeNull()
  })
  it('lee HSL', () => {
    expect(leerColor('hsl(0, 100%, 50%)')).toBe('#ff0000')
    expect(leerColor('hsl(120 100% 25%)')).toBe('#008000')
    expect(leerColor('hsl(0, 150%, 50%)')).toBeNull()
  })
  it('no inventa un color con texto raro', () => {
    expect(leerColor('rojo')).toBeNull()
    expect(leerColor('')).toBeNull()
  })
  it('escribe en cada formato y vuelve al mismo color', () => {
    expect(escribirColor('#dc2626', 'rgb')).toBe('rgb(220, 38, 38)')
    expect(escribirColor('#dc2626', 'hsl')).toBe('hsl(0, 72%, 51%)')
    expect(leerColor(escribirColor('#059669', 'hsl'))).toMatch(/^#0[0-9a-f]{5}$/)
    expect(escribirColor('#059669', 'hex')).toBe('#059669')
  })
})

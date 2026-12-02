import { describe, expect, it } from 'vitest'
import { esMarcadorImagen, srcReal } from './imagenVacia'

const attrs = (o: Record<string, string>) => ({ getAttribute: (n: string) => o[n] ?? null })

describe('imágenes de carga diferida al pegar', () => {
  it('reconoce los marcadores vacíos', () => {
    // WordPress y otros: un SVG vacío del tamaño de la foto
    expect(esMarcadorImagen("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20800%20450'%3E%3C/svg%3E")).toBe(true)
    expect(esMarcadorImagen('data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"></svg>'))).toBe(true)
    // GIF transparente de 1 × 1
    expect(esMarcadorImagen('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7')).toBe(true)
    expect(esMarcadorImagen('')).toBe(true)
    expect(esMarcadorImagen(null)).toBe(true)
  })
  it('no toca las imágenes de verdad', () => {
    expect(esMarcadorImagen('https://ejemplo.com/foto.jpg')).toBe(false)
    expect(esMarcadorImagen("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 0h10v10z'/%3E%3C/svg%3E")).toBe(false)
    expect(esMarcadorImagen('data:image/jpeg;base64,' + 'A'.repeat(5000))).toBe(false)
    expect(esMarcadorImagen('data:image/png;base64,' + 'A'.repeat(5000))).toBe(false)
  })
  it('encuentra la foto real que la página dejó aparte', () => {
    expect(srcReal(attrs({ 'data-lazy-src': 'https://ejemplo.com/a.jpg' }))).toBe('https://ejemplo.com/a.jpg')
    expect(srcReal(attrs({ 'data-src': 'data:image/gif;base64,xx', 'data-srcset': 'https://e.com/p.jpg 300w, https://e.com/g.jpg 1200w' }))).toBe('https://e.com/g.jpg')
    expect(srcReal(attrs({ srcset: 'https://e.com/1x.png 1x, https://e.com/2x.png 2x' }))).toBe('https://e.com/2x.png')
    expect(srcReal(attrs({}))).toBe(null)
  })
})

import { describe, expect, it } from 'vitest'
import { aFilas, deFilas, firma } from './sync'
import { bibliotecaVacia, getStore } from '../store/useStore'
import { sembrarBiblioteca } from './semilla'

function biblioteca() {
  getStore().cargar(bibliotecaVacia(), {})
  sembrarBiblioteca()
  const s = getStore()
  return { b: s.biblioteca, c: s.contenidos }
}

describe('sincronización: filas y huellas', () => {
  it('ida y vuelta por filas conserva la biblioteca', () => {
    const { b, c } = biblioteca()
    const r = deFilas(aFilas(b, c))
    expect(r.biblioteca.tomoIds).toEqual(b.tomoIds)
    expect(Object.keys(r.biblioteca.caras).sort()).toEqual(Object.keys(b.caras).sort())
    for (const id of Object.keys(b.caras)) expect(r.contenidos[id]).toEqual(c[id])
  })

  it('solo cambia la huella de la cara editada', () => {
    const { b, c } = biblioteca()
    const antes = Object.fromEntries(aFilas(b, c).map((f) => [f.id, firma(f)]))
    const caraId = Object.keys(b.caras)[0]
    getStore().setContenido(caraId, { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'nuevo' }] }] })
    const s = getStore()
    const despues = aFilas(s.biblioteca, s.contenidos)
    const cambiadas = despues.filter((f) => antes[f.id] !== firma(f)).map((f) => f.id)
    expect(cambiadas).toEqual([caraId])
  })

  it('mover una cara de hoja cambia su huella', () => {
    const { b, c } = biblioteca()
    const fila = aFilas(b, c).find((f) => f.kind === 'cara')!
    expect(firma({ ...fila, parent_id: 'otra_hoja' })).not.toBe(firma(fila))
    expect(firma({ ...fila, position: fila.position + 1 })).not.toBe(firma(fila))
  })
})

describe('importar con «Agregar»', () => {
  it('no duplica tomos ni libros con el mismo nombre', async () => {
    const { fusionar } = await import('./import/importar')
    const { b, c } = biblioteca()
    const copia = JSON.parse(JSON.stringify({ biblioteca: b, contenidos: c }))
    const r = fusionar(b, c, copia)
    expect(r.biblioteca.tomoIds.length).toBe(b.tomoIds.length)
    expect(Object.keys(r.biblioteca.libros).length).toBe(Object.keys(b.libros).length)
    expect(Object.keys(r.biblioteca.cuadernos).length).toBe(Object.keys(b.cuadernos).length * 2)
    expect(Object.values(r.biblioteca.cuadernos).filter((x) => x.titulo.endsWith('(importado)')).length).toBe(Object.keys(b.cuadernos).length)
    expect(Object.keys(r.biblioteca.caras).length).toBe(Object.keys(b.caras).length * 2)
  })
})

describe('huella completa', () => {
  it('ignora la hora de actualizado si el contenido es el mismo', async () => {
    const { firmaCompleta } = await import('./sync')
    const { b, c } = biblioteca()
    const fila = aFilas(b, c).find((f) => f.kind === 'cara')!
    const otra = { ...fila, data: { ...fila.data, actualizado: 123 } }
    expect(firma(otra)).not.toBe(firma(fila))
    expect(firmaCompleta(otra)).toBe(firmaCompleta(fila))
    expect(firmaCompleta({ ...fila, content: { type: 'doc', content: [] } })).not.toBe(firmaCompleta(fila))
  })
})

describe('freno de borrado masivo', () => {
  it('pocos borrados o una parte pequeña no frenan; muchos de golpe sí', async () => {
    const { esBorradoMasivo } = await import('./sync')
    expect(esBorradoMasivo(3, 10)).toBe(false)
    expect(esBorradoMasivo(19, 20)).toBe(false)
    expect(esBorradoMasivo(30, 400)).toBe(false)
    expect(esBorradoMasivo(20, 60)).toBe(true)
    expect(esBorradoMasivo(150, 160)).toBe(true)
  })
})

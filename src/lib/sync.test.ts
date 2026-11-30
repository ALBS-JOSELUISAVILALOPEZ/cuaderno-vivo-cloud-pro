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

describe('tipos por hoja y enlaces internos', () => {
  it('los tipos de la hoja (estructurado y exploratorio a la vez) viajan por la nube', () => {
    const { b } = biblioteca()
    const hid = Object.keys(b.hojas)[0]
    getStore().setTiposHoja(hid, ['sesion', 'estructurado'])
    const s = getStore()
    expect(s.biblioteca.hojas[hid].tipos).toEqual(['estructurado', 'sesion'])
    const r = deFilas(aFilas(s.biblioteca, s.contenidos))
    expect(r.biblioteca.hojas[hid].tipos).toEqual(['estructurado', 'sesion'])
    getStore().setTiposHoja(hid, [])
    expect(getStore().biblioteca.hojas[hid].tipos).toBeUndefined()
    const r2 = deFilas(aFilas(getStore().biblioteca, getStore().contenidos))
    expect(r2.biblioteca.hojas[hid].tipos).toBeUndefined()
  })

  it('al importar con ids repetidos, los enlaces a otras caras siguen a la copia', async () => {
    const { fusionar } = await import('./import/importar')
    const { b, c } = biblioteca()
    const [origen, destino] = Object.keys(b.caras)
    const conEnlace = JSON.parse(JSON.stringify(c))
    conEnlace[origen] = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'ver', marks: [{ type: 'link', attrs: { href: `#cara:${destino}` } }] }] }] }
    const r = fusionar(b, c, { biblioteca: JSON.parse(JSON.stringify(b)), contenidos: conEnlace, resumen: '' })
    const nuevas = Object.keys(r.biblioteca.caras).filter((id) => !b.caras[id])
    const copiaOrigen = nuevas.find((id) => JSON.stringify(r.contenidos[id]).includes('#cara:'))!
    const href = (r.contenidos[copiaOrigen].content![0].content![0].marks![0].attrs as { href: string }).href
    expect(href).not.toBe(`#cara:${destino}`)
    expect(r.biblioteca.caras[href.slice(6)]).toBeDefined()
    expect(nuevas).toContain(href.slice(6))
    // el original no se toca
    expect(r.contenidos[origen]).toEqual(c[origen])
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

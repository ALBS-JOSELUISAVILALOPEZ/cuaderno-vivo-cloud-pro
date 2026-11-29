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

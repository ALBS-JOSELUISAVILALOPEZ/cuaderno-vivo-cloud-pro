import { describe, expect, it } from 'vitest'
import { borrarSnapshot, crearSnapshot, leerClave, leerSnapshot, listarSnapshots } from './storage'
import { bibliotecaVacia } from '../store/useStore'
import type { Contenidos } from '../types'

const imagen = (color: string) => 'data:image/png;base64,' + btoa(color.repeat(2000))
const fig = (src: string) => ({ type: 'figura', attrs: { src, leyenda: 'Leyenda', recorte: { x: 1, y: 2, w: 50, h: 60 } } })

describe('versiones: cada imagen se guarda una sola vez', () => {
  it('guarda referencias, recupera las imágenes y limpia las que nadie usa', async () => {
    const a = imagen('a')
    const b = imagen('b')
    const contenidos: Contenidos = {
      c1: { type: 'doc', content: [fig(a), { type: 'paragraph' }, fig(b)] },
      c2: { type: 'doc', content: [{ type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [fig(a)] }] }] }] },
      c3: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'sin imágenes' }] }] },
    }
    const bib = bibliotecaVacia()
    const m1 = await crearSnapshot('uno', bib, contenidos)
    const m2 = await crearSnapshot('dos', bib, { c2: contenidos.c2 })
    expect(m1.imagenes).toHaveLength(2)
    expect(m2.imagenes).toHaveLength(1)
    // la versión guardada lleva solo referencias
    const cruda = await leerClave<{ contenidos: Contenidos }>('snap:' + m1.id)
    expect(JSON.stringify(cruda!.contenidos)).not.toContain('data:image')
    // y al leerla vuelve exactamente igual (atributos de la imagen incluidos)
    const s1 = await leerSnapshot(m1.id)
    expect(s1!.contenidos).toEqual(contenidos)
    // borrar la primera: la imagen b (solo la usaba ella) se limpia; la a sigue para la segunda
    const hB = m1.imagenes!.find((h) => !m2.imagenes!.includes(h))!
    await borrarSnapshot(m1.id)
    expect(await leerClave('img:' + hB)).toBeUndefined()
    expect(await leerClave('img:' + m2.imagenes![0])).toBe(a)
    expect((await leerSnapshot(m2.id))!.contenidos).toEqual({ c2: contenidos.c2 })
    await borrarSnapshot(m2.id)
    expect(await leerClave('img:' + m2.imagenes![0])).toBeUndefined()
    expect(await listarSnapshots()).toHaveLength(0)
  })

  it('versiones en paralelo no se pisan', async () => {
    const a = imagen('z')
    const bib = bibliotecaVacia()
    const [x, y] = await Promise.all([crearSnapshot('x', bib, { c: { type: 'doc', content: [fig(a)] } }, true), crearSnapshot('y', bib, { c: { type: 'doc', content: [fig(a)] } }, true)])
    expect((await leerSnapshot(x.id))!.contenidos.c).toEqual({ type: 'doc', content: [fig(a)] })
    expect((await leerSnapshot(y.id))!.contenidos.c).toEqual({ type: 'doc', content: [fig(a)] })
  })
})

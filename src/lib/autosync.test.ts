import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bibliotecaVacia, getStore } from '../store/useStore'
import { sembrarBiblioteca } from './semilla'

// La nube de prueba: devuelve la biblioteca que se le dé y, mientras «descarga», deja escribir.
const nubeFalsa = vi.hoisted(() => ({ durante: null as null | (() => void), registrada: 0 }))
vi.mock('./sync', async (original) => {
  const real = await original<typeof import('./sync')>()
  return {
    ...real,
    leerNube: async () => {
      const s = getStore()
      const copia = { biblioteca: s.biblioteca, contenidos: { ...s.contenidos } }
      const primera = Object.keys(copia.contenidos)[0]
      copia.contenidos[primera] = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'de la nube' }] }] }
      nubeFalsa.durante?.()
      return copia
    },
    registrarBajada: async () => {
      nubeFalsa.registrada++
    },
  }
})

import { EscribisteMientrasBajaba, traerDeLaNube } from './autosync'

describe('bajar de la nube', () => {
  beforeEach(() => {
    getStore().cargar(bibliotecaVacia(), {})
    sembrarBiblioteca()
    nubeFalsa.durante = null
    nubeFalsa.registrada = 0
  })

  it('si no escribiste nada, carga lo de la nube', async () => {
    const id = Object.keys(getStore().contenidos)[0]
    await traerDeLaNube({ respetarLoNuevo: true })
    expect(JSON.stringify(getStore().contenidos[id])).toContain('de la nube')
    expect(nubeFalsa.registrada).toBe(1)
  })

  it('si escribiste mientras bajaba, no reemplaza ni da por sincronizado', async () => {
    const id = Object.keys(getStore().contenidos)[1]
    nubeFalsa.durante = () => getStore().setContenido(id, { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'lo que tecleé' }] }] })
    await expect(traerDeLaNube({ respetarLoNuevo: true })).rejects.toBeInstanceOf(EscribisteMientrasBajaba)
    expect(JSON.stringify(getStore().contenidos[id])).toContain('lo que tecleé')
    expect(nubeFalsa.registrada).toBe(0)
  })

  it('al elegirlo a mano («conservar lo de la nube»), sí reemplaza', async () => {
    const id = Object.keys(getStore().contenidos)[0]
    nubeFalsa.durante = () => getStore().setContenido(Object.keys(getStore().contenidos)[1], { type: 'doc', content: [{ type: 'paragraph' }] })
    await traerDeLaNube()
    expect(JSON.stringify(getStore().contenidos[id])).toContain('de la nube')
  })
})

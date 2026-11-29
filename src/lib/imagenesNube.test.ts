import { beforeEach, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { _reiniciarImagenes, esReferencia, estadoImagenes, imagenesLocales, ponerImagenes, sacarImagenes } from './imagenesNube'

// PNG de 1×1 px
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const doc = (src: string) => ({ type: 'doc', content: [{ type: 'paragraph' }, { type: 'figura', attrs: { src, alt: 'x', ancho: 10 } }] })
const srcDe = (d: { content: { attrs?: { src?: string } }[] }) => d.content[1].attrs!.src!

function nubeFalsa(opciones: { sinBucket?: boolean } = {}) {
  const archivos = new Map<string, Blob>()
  let subidas = 0
  let bajadas = 0
  const sb = {
    storage: {
      from: () => ({
        upload: async (ruta: string, cuerpo: Uint8Array) => {
          if (opciones.sinBucket) return { data: null, error: { message: 'Bucket not found', statusCode: '404' } }
          if (archivos.has(ruta)) return { data: null, error: { message: 'The resource already exists', statusCode: '409' } }
          archivos.set(ruta, new Blob([cuerpo as unknown as ArrayBuffer]))
          subidas++
          return { data: { path: ruta }, error: null }
        },
        download: async (ruta: string) => {
          bajadas++
          const b = archivos.get(ruta)
          return b ? { data: b, error: null } : { data: null, error: { message: 'Object not found' } }
        },
      }),
    },
  } as unknown as SupabaseClient
  return { sb, archivos, cuenta: () => ({ subidas, bajadas }) }
}

describe('imágenes en Supabase Storage', () => {
  beforeEach(() => _reiniciarImagenes())

  it('al subir deja una referencia y guarda el archivo en la carpeta del usuario', async () => {
    const n = nubeFalsa()
    const r = await sacarImagenes(doc(PNG), n.sb, 'u1')
    expect(esReferencia(srcDe(r))).toBe(true)
    expect([...n.archivos.keys()][0]).toMatch(/^u1\/[0-9a-f]{32}\.png$/)
    expect(estadoImagenes().estado).toBe('en-storage')
    // la misma imagen no se sube dos veces
    await sacarImagenes(doc(PNG), n.sb, 'u1')
    expect(n.cuenta().subidas).toBe(1)
  })

  it('al bajar en otro equipo recupera exactamente la misma imagen', async () => {
    const n = nubeFalsa()
    const enLaNube = await sacarImagenes(doc(PNG), n.sb, 'u1')
    _reiniciarImagenes() // otro equipo: no conoce nada
    const r = await ponerImagenes(enLaNube, n.sb, 'u1', async () => new Map())
    expect(srcDe(r)).toBe(PNG)
    expect(n.cuenta().bajadas).toBe(1)
  })

  it('no descarga lo que ya está en este equipo', async () => {
    const n = nubeFalsa()
    const enLaNube = await sacarImagenes(doc(PNG), n.sb, 'u1')
    const locales = await imagenesLocales({ c1: doc(PNG) } as never)
    const r = await ponerImagenes(enLaNube, n.sb, 'u1', async () => locales)
    expect(srcDe(r)).toBe(PNG)
    expect(n.cuenta().bajadas).toBe(0)
  })

  it('sin bucket la imagen sigue dentro de la fila, como antes', async () => {
    const n = nubeFalsa({ sinBucket: true })
    const r = await sacarImagenes(doc(PNG), n.sb, 'u1')
    expect(srcDe(r)).toBe(PNG)
    expect(estadoImagenes().estado).toBe('dentro-de-la-base')
  })

  it('no toca imágenes que ya son enlaces web', async () => {
    const n = nubeFalsa()
    const d = doc('https://ejemplo.com/a.png')
    expect(await sacarImagenes(d, n.sb, 'u1')).toBe(d)
  })
})

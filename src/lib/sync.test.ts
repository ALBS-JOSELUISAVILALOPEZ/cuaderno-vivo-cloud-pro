import { describe, expect, it } from 'vitest'
import { aFilas, deFilas, firma, ID_HIST_CALC, ID_HIST_CUEST, ID_MIS_NIVELES } from './sync'
import { ESQUEMA_APP } from './sanear'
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

  it('el historial de cálculos va en su propia fila y vuelve igual', () => {
    const { b } = biblioteca()
    const hist = [{ id: 'hc1', tipo: 'cts', nombre: 'CTS mayo Transensa obras', fecha: 1764600000000, entradas: { sueldo: 2500 }, total: 1458.33 }]
    getStore().setMeta({ historialCalc: hist })
    const s = getStore()
    const filas = aFilas(s.biblioteca, s.contenidos)
    const meta = filas.find((f) => f.id === 'meta')!
    const fh = filas.find((f) => f.id === ID_HIST_CALC)!
    expect('historialCalc' in meta.data).toBe(false)
    expect(fh.kind).toBe('meta')
    // una app anterior que lea esta fila primero también ve que la nube es más nueva
    expect(fh.data.esquema).toBe(ESQUEMA_APP)
    const r = deFilas(filas)
    expect(r.biblioteca.meta.historialCalc).toEqual(hist)
    expect(r.biblioteca.meta.autor).toBe(b.meta.autor)
    // aunque la fila del historial venga primero, la «meta» se lee bien
    const r2 = deFilas([fh, ...filas.filter((f) => f.id !== ID_HIST_CALC)])
    expect(r2.biblioteca.meta.autor).toBe(b.meta.autor)
    expect(r2.biblioteca.meta.historialCalc).toEqual(hist)
    // guardar un cálculo no cambia la huella de la fila «meta» (solo la del historial)
    getStore().setMeta({ historialCalc: [...hist, { ...hist[0], id: 'hc2' }] })
    const filas2 = aFilas(getStore().biblioteca, getStore().contenidos)
    const meta2 = filas2.find((f) => f.id === 'meta')!
    expect({ ...meta2.data, actualizado: 0 }).toEqual({ ...meta.data, actualizado: 0 })
    expect(firma(filas2.find((f) => f.id === ID_HIST_CALC)!)).not.toBe(firma(fh))
  })

  it('el historial de cuestionarios va en su propia fila, con el de cálculos aparte', () => {
    const { b } = biblioteca()
    const caraId = Object.keys(b.caras)[0]
    const cuest = [{ id: 'cu1', fecha: 1764600000000, titulo: 'Cuaderno X · 10 preguntas', alcance: 'Cuaderno X', n: 10, puntos: 7.5, nota: 15, segundos: 300, porCara: { [caraId]: [3, 4] as [number, number] } }]
    const calc = [{ id: 'hc1', tipo: 'cts', nombre: 'CTS', fecha: 1764600000000, entradas: {} }]
    getStore().setMeta({ historialCuestionarios: cuest, historialCalc: calc })
    const s = getStore()
    const filas = aFilas(s.biblioteca, s.contenidos)
    const meta = filas.find((f) => f.id === 'meta')!
    expect('historialCuestionarios' in meta.data).toBe(false)
    expect('historialCalc' in meta.data).toBe(false)
    const fc = filas.find((f) => f.id === ID_HIST_CUEST)!
    expect(fc.kind).toBe('meta')
    expect(fc.data.esquema).toBe(ESQUEMA_APP)
    // en cualquier orden de filas, cada lista vuelve a su lugar y la meta se lee bien
    const r = deFilas([fc, filas.find((f) => f.id === ID_HIST_CALC)!, ...filas.filter((f) => f.id !== ID_HIST_CUEST && f.id !== ID_HIST_CALC)])
    expect(r.biblioteca.meta.historialCuestionarios).toEqual(cuest)
    expect(r.biblioteca.meta.historialCalc).toEqual(calc)
    expect(r.biblioteca.meta.autor).toBe(b.meta.autor)
    // sin la fila «meta», tampoco se toma una fila de historial como meta
    const r2 = deFilas(filas.filter((f) => f.id !== 'meta'))
    expect((r2.biblioteca.meta as Record<string, unknown>).lista).toBeUndefined()
  })

  it('Mis niveles va en su propia fila y vuelve igual; sus reglas quedan en la meta', () => {
    const { b } = biblioteca()
    const fichas = [{ id: 'fn1', nombre: 'Excel', tipo: 'herramienta' as const, plantilla: 'excel', bloques: [{ id: 'bl1', clave: 'formulas', nombre: 'Fórmulas' }], evidencias: [{ id: 'ev1', tipo: 'caso' as const, fecha: 1764600000000, nivel: 2, aprobada: true, detalle: 'BUSCARX sin guía' }], creado: 1, actualizado: 2 }]
    getStore().setMeta({ misNiveles: fichas, reglasNiveles: { umbral: 80, diasRepeticion: 7, diasVigencia: 180, pesoDescarte: 0.5 } })
    const s = getStore()
    const filas = aFilas(s.biblioteca, s.contenidos)
    const meta = filas.find((f) => f.id === 'meta')!
    expect('misNiveles' in meta.data).toBe(false)
    expect((meta.data as Record<string, unknown>).reglasNiveles).toBeTruthy()
    const fn = filas.find((f) => f.id === ID_MIS_NIVELES)!
    expect(fn.kind).toBe('meta')
    expect(fn.data.esquema).toBe(ESQUEMA_APP)
    expect(ESQUEMA_APP).toBeGreaterThanOrEqual(6)
    const r = deFilas([fn, ...filas.filter((f) => f.id !== ID_MIS_NIVELES)])
    expect(r.biblioteca.meta.misNiveles).toEqual(fichas)
    expect(r.biblioteca.meta.reglasNiveles?.umbral).toBe(80)
    expect(r.biblioteca.meta.autor).toBe(b.meta.autor)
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

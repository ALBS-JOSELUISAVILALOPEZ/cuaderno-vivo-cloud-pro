import { describe, expect, it } from 'vitest'
import { bibliotecaVacia, getStore, numeracion } from './useStore'

/** Pie de página esperado para cada cara de un cuaderno, en orden: «Cara X · Hoja n · Cara m». */
function pies(cuadernoId: string): string[] {
  const b = getStore().biblioteca
  return b.cuadernos[cuadernoId].hojaIds.flatMap((h) => b.hojas[h].caraIds.map((c) => {
    const n = numeracion(b, c)
    return `${b.caras[c].titulo} · Hoja ${n.hoja} · Cara ${n.cara}`
  }))
}
const esperado = (letrasPorHoja: string[][]) => {
  let n = 0
  return letrasPorHoja.flatMap((letras, i) => letras.map((l) => `Cara ${l} · Hoja ${i + 1} · Cara ${++n}`))
}

describe('numeración de hojas y caras (pie de página)', () => {
  it('se recalcula sola al agregar, mover y eliminar hojas y caras, también entre tomos', () => {
    getStore().cargar(bibliotecaVacia(), {})
    const st = getStore()
    const c1 = st.crearCuaderno(st.crearLibro(st.crearTomo('Tomo uno'), 'Libro'), 'Cuaderno largo')
    for (let i = 0; i < 9; i++) st.crearHoja({ cuadernoId: c1, ambasCaras: true })
    expect(pies(c1)).toEqual(esperado(Array.from({ length: 10 }, () => ['A', 'B'])))

    // nueva hoja en medio (después de la hoja 5): las siguientes pasan a 7, 8…
    let b = getStore().biblioteca
    st.crearHoja({ cuadernoId: c1, despuesDeHojaId: b.cuadernos[c1].hojaIds[4], ambasCaras: true })
    expect(pies(c1)).toEqual(esperado(Array.from({ length: 11 }, () => ['A', 'B'])))

    // nueva cara en medio de la hoja 3 (después de su Cara A): A, B, C y el resto corre
    b = getStore().biblioteca
    const h3 = b.cuadernos[c1].hojaIds[2]
    st.crearCara({ hojaId: h3, despuesDeCaraId: b.hojas[h3].caraIds[0] })
    const conTres = Array.from({ length: 11 }, (_, i) => (i === 2 ? ['A', 'B', 'C'] : ['A', 'B']))
    expect(pies(c1)).toEqual(esperado(conTres))

    // mover la hoja 2 a un cuaderno de otro tomo: se renumeran los dos cuadernos
    const c2 = st.crearCuaderno(st.crearLibro(st.crearTomo('Tomo dos'), 'Otro libro'), 'Destino')
    b = getStore().biblioteca
    st.moverA('hoja', b.cuadernos[c1].hojaIds[1], c2, 0)
    expect(pies(c1)).toEqual(esperado(Array.from({ length: 10 }, (_, i) => (i === 1 ? ['A', 'B', 'C'] : ['A', 'B']))))
    expect(pies(c2)).toEqual(esperado([['A', 'B'], ['A', 'B']]))

    // mover una cara a otra hoja y eliminar otra: letras y números siguen en orden
    b = getStore().biblioteca
    const h2 = b.cuadernos[c1].hojaIds[1]
    st.moverA('cara', b.hojas[h2].caraIds[0], b.cuadernos[c2].hojaIds[1])
    b = getStore().biblioteca
    st.eliminar('cara', b.hojas[b.cuadernos[c1].hojaIds[0]].caraIds[1])
    expect(pies(c1)).toEqual(esperado(Array.from({ length: 10 }, (_, i) => (i === 0 ? ['A'] : ['A', 'B']))))
    expect(pies(c2)).toEqual(esperado([['A', 'B'], ['A', 'B', 'C']]))

    // eliminar una hoja del medio
    b = getStore().biblioteca
    st.eliminar('hoja', b.cuadernos[c1].hojaIds[4])
    expect(pies(c1)).toEqual(esperado(Array.from({ length: 9 }, (_, i) => (i === 0 ? ['A'] : ['A', 'B']))))
  })
})

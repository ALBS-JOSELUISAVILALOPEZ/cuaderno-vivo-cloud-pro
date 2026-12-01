import { describe, expect, it } from 'vitest'
import {
  agregarAlHistorial,
  armarResultado,
  CON_DETALLE,
  corregirLocal,
  dominio,
  extraerJSON,
  instruccionCorreccion,
  instruccionCuestionario,
  materialDeCaras,
  nota,
  parsearCorreccion,
  parsearCuestionario,
  pesoFallos,
  type Pregunta,
} from './cuestionario'
import { bibliotecaVacia, getStore } from '../store/useStore'
import { sembrarBiblioteca } from './semilla'
import type { ResultadoCuestionario } from '../types'

/** Azar fijo para que las pruebas no cambien. */
const fijo = () => 0.42

function biblioteca() {
  getStore().cargar(bibliotecaVacia(), {})
  sembrarBiblioteca()
  return getStore()
}

const parrafo = (t: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] })

describe('cuestionario: material', () => {
  it('marca cada cara con [C1], [C2]… y su ruta, y salta las vacías', () => {
    const s = biblioteca()
    const ids = Object.keys(s.biblioteca.caras).slice(0, 3)
    s.setContenido(ids[0], parrafo('La CTS se deposita en mayo y noviembre.'))
    s.setContenido(ids[1], { type: 'doc', content: [{ type: 'paragraph' }] })
    s.setContenido(ids[2], parrafo('La gratificación es en julio y diciembre.'))
    const st = getStore()
    const m = materialDeCaras(st.biblioteca, st.contenidos, ids)
    expect(m.usadas).toBe(2)
    expect(m.mapa).toEqual({ C1: ids[0], C2: ids[2] })
    expect(m.texto).toMatch(/^\[C1\] .*Hoja \d+ · .*\nLa CTS/)
    expect(m.texto).toContain('[C2]')
  })

  it('si no cabe, toma una muestra y recorta sin pasarse del límite', () => {
    const s = biblioteca()
    const ids = Object.keys(s.biblioteca.caras)
    for (const id of ids) s.setContenido(id, parrafo('palabra '.repeat(400)))
    const st = getStore()
    const m = materialDeCaras(st.biblioteca, st.contenidos, ids, { limite: 3000, azar: fijo })
    expect(m.total).toBe(ids.length)
    expect(m.usadas).toBeLessThan(ids.length)
    expect(m.texto.length).toBeLessThan(3000 + m.usadas * 200)
    // con prioridad, entran primero las caras que más fallas
    const peor = ids[ids.length - 1]
    const m2 = materialDeCaras(st.biblioteca, st.contenidos, ids, { limite: 3000, azar: fijo, prioridad: (id) => (id === peor ? 1 : 0) })
    expect(Object.values(m2.mapa)).toContain(peor)
  })

  it('con selección usa solo ese texto, marcado con su cara', () => {
    const s = biblioteca()
    const id = Object.keys(s.biblioteca.caras)[0]
    const m = materialDeCaras(s.biblioteca, s.contenidos, [], { seleccion: { caraId: id, texto: 'texto elegido' } })
    expect(m.mapa).toEqual({ C1: id })
    expect(m.texto).toContain('texto elegido')
  })
})

describe('cuestionario: instrucciones', () => {
  it('pide JSON con los tipos elegidos, la cantidad y la fuente', () => {
    const t = instruccionCuestionario('[C1] x\nhola', { cantidad: 7, tipos: ['unica', 'ordenar'], dificultad: 'progresiva', enfoque: 'material' })
    expect(t).toContain('exactamente 7 preguntas')
    expect(t).toContain('"tipo":"unica"')
    expect(t).toContain('"tipo":"ordenar"')
    expect(t).not.toContain('"tipo":"relacionar"')
    expect(t).toContain('«fuente»')
    expect(t).toContain('MATERIAL:')
    expect(t).toMatch(/básico y sube/)
  })
  it('con un tema sin material, no pide fuente y pide verificar', () => {
    const t = instruccionCuestionario('', { cantidad: 5, tipos: ['corta'], dificultad: 'basico', enfoque: 'tema', tema: 'Oracle HCM Absence' })
    expect(t).toContain('Oracle HCM Absence')
    expect(t).toContain('verifica')
    expect(t).not.toContain('MATERIAL:')
    expect(t).not.toContain('«fuente»')
  })
})

describe('cuestionario: leer lo que devuelve la IA', () => {
  it('extrae el JSON aunque venga con ``` o texto alrededor y comas de más', () => {
    expect(extraerJSON('Aquí va:\n```json\n{"a":[1,2,],}\n```\nlisto')).toEqual({ a: [1, 2] })
    expect(extraerJSON('[{"x":1}]')).toEqual([{ x: 1 }])
    expect(extraerJSON('sin json')).toBeUndefined()
  })

  it('normaliza cada tipo y descarta lo que no se puede corregir', () => {
    const json = JSON.stringify({
      preguntas: [
        { tipo: 'unica', enunciado: '¿Cuándo se deposita la CTS?', opciones: ['Mayo y noviembre', 'Julio', 'Enero', 'Nunca'], correcta: 0, fuente: 'C2', explicacion: 'Por ley.' },
        { tipo: 'varias', enunciado: 'Marca las gratificaciones', opciones: ['Julio', 'Diciembre', 'Mayo'], correctas: [0, 1] },
        { tipo: 'vf', enunciado: 'La CTS es mensual', correcta: 'falso' },
        { tipo: 'corta', enunciado: '¿Qué es la RMV?', respuesta: 'Remuneración mínima vital' },
        { tipo: 'completar', enunciado: 'La ____ se paga en julio', respuesta: 'gratificación', aceptadas: ['grati'] },
        { tipo: 'ordenar', enunciado: 'Ordena', elementos: ['uno', 'dos', 'tres'] },
        { tipo: 'relacionar', enunciado: 'Relaciona', pares: [['CTS', 'compensación'], { termino: 'RMV', definicion: 'mínimo' }] },
        { tipo: 'codigo', lenguaje: 'PL/SQL', enunciado: 'Escribe un bloque', respuesta: 'BEGIN NULL; END;' },
        { tipo: 'unica', enunciado: 'Sin correcta', opciones: ['a', 'b'] },
        { tipo: 'rara', enunciado: 'x' },
        { tipo: 'corta', enunciado: '¿Qué es la RMV?', respuesta: 'repetida' },
        { tipo: 'ordenar', enunciado: 'Solo uno', elementos: ['uno'] },
      ],
    })
    const { preguntas, descartadas } = parsearCuestionario(json, { C2: 'cara-2' }, fijo)
    expect(descartadas).toBe(4)
    expect(preguntas.map((p) => p.tipo)).toEqual(['unica', 'varias', 'vf', 'corta', 'completar', 'ordenar', 'relacionar', 'codigo'])
    expect(preguntas.map((p) => p.id)).toEqual(['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'])
    const [u, v, vf, , , , rel, cod] = preguntas
    // la correcta sigue siendo la misma opción aunque se mezclen
    expect(u.opciones![u.correctas![0]]).toBe('Mayo y noviembre')
    expect(u.caraId).toBe('cara-2')
    expect(v.correctas!.map((i) => v.opciones![i]).sort()).toEqual(['Diciembre', 'Julio'])
    expect(vf.opciones).toEqual(['Verdadero', 'Falso'])
    expect(vf.correctas).toEqual([1])
    expect(rel.pares).toEqual([
      ['CTS', 'compensación'],
      ['RMV', 'mínimo'],
    ])
    expect(cod.lenguaje).toBe('plsql')
  })

  it('una «unica» con dos correctas pasa a casillas', () => {
    const { preguntas } = parsearCuestionario('[{"tipo":"unica","enunciado":"x","opciones":["a","b","c"],"correctas":[0,2]}]', {}, fijo)
    expect(preguntas[0].tipo).toBe('varias')
    expect(preguntas[0].correctas).toHaveLength(2)
  })

  it('no mezcla opciones con «todas las anteriores»', () => {
    const { preguntas } = parsearCuestionario('[{"tipo":"unica","enunciado":"x","opciones":["a","b","Todas las anteriores"],"correcta":2}]', {}, fijo)
    expect(preguntas[0].opciones).toEqual(['a', 'b', 'Todas las anteriores'])
    expect(preguntas[0].correctas).toEqual([2])
  })

  it('respuesta sin JSON: ninguna pregunta, sin romperse', () => {
    expect(parsearCuestionario('Lo siento, no puedo.')).toEqual({ preguntas: [], descartadas: 0 })
  })
})

describe('cuestionario: corregir y nota', () => {
  const unica: Pregunta = { id: 'q1', tipo: 'unica', enunciado: 'x', opciones: ['a', 'b', 'c'], correctas: [1] }
  const varias: Pregunta = { id: 'q2', tipo: 'varias', enunciado: 'x', opciones: ['a', 'b', 'c', 'd'], correctas: [0, 2] }
  const ordenar: Pregunta = { id: 'q3', tipo: 'ordenar', enunciado: 'x', orden: ['1', '2', '3', '4'] }
  const rel: Pregunta = { id: 'q4', tipo: 'relacionar', enunciado: 'x', pares: [['a', 'A'], ['b', 'B'], ['c', 'C']] }
  const comp: Pregunta = { id: 'q5', tipo: 'completar', enunciado: 'La ____', modelo: 'Gratificación', aceptadas: ['grati'] }
  const corta: Pregunta = { id: 'q6', tipo: 'corta', enunciado: 'x', modelo: 'y' }

  it('opción única y sin responder', () => {
    expect(corregirLocal(unica, { elegidas: [1] })?.puntaje).toBe(1)
    expect(corregirLocal(unica, { elegidas: [0] })?.puntaje).toBe(0)
    expect(corregirLocal(unica, undefined)).toEqual({ puntaje: 0, comentario: 'Sin responder.', por: 'app' })
  })
  it('casillas: marcar una incorrecta resta', () => {
    expect(corregirLocal(varias, { elegidas: [0, 2] })?.puntaje).toBe(1)
    expect(corregirLocal(varias, { elegidas: [0] })?.puntaje).toBe(0.5)
    expect(corregirLocal(varias, { elegidas: [0, 1] })?.puntaje).toBe(0)
    expect(corregirLocal(varias, { elegidas: [0, 1, 2, 3] })?.puntaje).toBe(0)
  })
  it('ordenar y relacionar dan puntaje parcial', () => {
    expect(corregirLocal(ordenar, { orden: ['1', '2', '4', '3'] })?.puntaje).toBe(0.5)
    expect(corregirLocal(rel, { pares: { 0: 0, 1: 2, 2: 1 } })?.puntaje).toBe(0.33)
  })
  it('completar acepta tildes y mayúsculas; lo demás va a la IA', () => {
    expect(corregirLocal(comp, { texto: ' gratificacion. ' })?.puntaje).toBe(1)
    expect(corregirLocal(comp, { texto: 'GRATI' })?.puntaje).toBe(1)
    expect(corregirLocal(comp, { texto: 'otra cosa' })).toBeNull()
    expect(corregirLocal(corta, { texto: 'algo' })).toBeNull()
  })
  it('nota sobre 20 y porcentaje', () => {
    expect(nota([{ puntaje: 1 }, { puntaje: 0.5 }, { puntaje: 0 }, undefined], 4)).toEqual({ sobre20: 7.5, porcentaje: 38, puntos: 1.5 })
    expect(nota([], 0).sobre20).toBe(0)
  })
  it('la IA corrige con JSON; se limita el puntaje entre 0 y 1', () => {
    const t = instruccionCorreccion([{ pregunta: corta, respuesta: 'mi respuesta', verificador: ['falta )'] }])
    expect(t).toContain('### q6')
    expect(t).toContain('mi respuesta')
    expect(t).toContain('falta )')
    expect(parsearCorreccion('{"correcciones":[{"id":"q6","puntaje":0.5,"comentario":"casi"},{"id":"q7","puntaje":80},{"id":"q8","puntaje":-1},{"puntaje":1}]}')).toEqual({
      q6: { puntaje: 0.5, comentario: 'casi', por: 'ia' },
      q7: { puntaje: 0.8, comentario: undefined, por: 'ia' },
      q8: { puntaje: 0, comentario: undefined, por: 'ia' },
    })
  })
})

describe('cuestionario: historial y tablero', () => {
  const preguntas: Pregunta[] = [
    { id: 'q1', tipo: 'unica', enunciado: 'a', opciones: ['x', 'y'], correctas: [0], caraId: 'c1' },
    { id: 'q2', tipo: 'corta', enunciado: 'b', modelo: 'm', caraId: 'c1' },
    { id: 'q3', tipo: 'vf', enunciado: 'c', opciones: ['Verdadero', 'Falso'], correctas: [0], caraId: 'c2' },
  ]
  const res = (id: string, fecha: number): ResultadoCuestionario =>
    armarResultado({
      id,
      fecha,
      titulo: 't',
      alcance: 'a',
      segundos: 61.4,
      preguntas,
      respuestas: { q1: { elegidas: [0] }, q2: { texto: 'mm' }, q3: { elegidas: [1] } },
      correcciones: { q1: { puntaje: 1 }, q2: { puntaje: 0.5, comentario: 'falta' }, q3: { puntaje: 0 } },
    })

  it('arma el resultado con puntos por cara y el detalle', () => {
    const r = res('r1', 1000)
    expect(r.porCara).toEqual({ c1: [1.5, 2], c2: [0, 1] })
    expect(r.nota).toBe(10)
    expect(r.segundos).toBe(61)
    expect(r.detalle![2]).toMatchObject({ t: 'vf', p: 0, r: 'Falso', ok: 'Verdadero', cara: 'c2' })
  })

  it('el historial guarda los más nuevos primero y quita el detalle de los antiguos', () => {
    let h: ResultadoCuestionario[] = []
    for (let i = 0; i < CON_DETALLE + 5; i++) h = agregarAlHistorial(h, res(`r${i}`, 1000 + i))
    expect(h[0].id).toBe(`r${CON_DETALLE + 4}`)
    expect(h.filter((x) => x.detalle).length).toBe(CON_DETALLE)
    expect(h[h.length - 1].detalle).toBeUndefined()
    expect(h[h.length - 1].porCara).toEqual({ c1: [1.5, 2], c2: [0, 1] })
    // volver a guardar el mismo no lo duplica
    expect(agregarAlHistorial(h, h[3]).length).toBe(h.length)
  })

  it('el tablero suma por tomo y pone primero las caras más falladas', () => {
    const s = biblioteca()
    const b = s.biblioteca
    const caras = Object.keys(b.caras)
    const historial: ResultadoCuestionario[] = [
      { id: 'a', fecha: 1, titulo: '', alcance: '', n: 3, puntos: 1.5, nota: 10, segundos: 1, porCara: { [caras[0]]: [2, 2], [caras[1]]: [0, 1], borrada: [1, 1] } },
    ]
    const estados = { [`${caras[0]}:p0`]: { caja: 5, proxima: Date.now() + 1e9, vistas: 4 }, [`${caras[0]}:p1`]: { caja: 1, proxima: 0, vistas: 1 } }
    const d = dominio(b, historial, estados)
    const tomo = d.find((x) => x.caras.length)!
    expect(tomo.preguntas).toBe(3)
    expect(tomo.porcentaje).toBe(67)
    expect(tomo.caras[0].caraId).toBe(caras[1])
    expect(tomo.tarjetas).toBe(2)
    expect(tomo.dominadas).toBe(1)
    expect(tomo.pendientes).toBe(1)
    expect(pesoFallos(historial)(caras[1])).toBe(1)
    expect(pesoFallos(historial)(caras[0])).toBe(0)
    expect(pesoFallos(historial)('nada')).toBe(0)
  })
})

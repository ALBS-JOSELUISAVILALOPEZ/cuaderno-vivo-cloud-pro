import { describe, expect, it } from 'vitest'
import { BANCO, bancoDe, PLANTILLAS } from './nivelesBanco'
import {
  bancoDePrueba,
  codigoConstancia,
  elegirPreguntas,
  juntarVistas,
  POR_NIVEL,
  preguntasPorIntento,
  vistasEnFichas,
  constanciaHTML,
  DIA,
  estadoBloque,
  evaluarPrueba,
  evidenciaDePrueba,
  fichaDesdePlantilla,
  fichasValidas,
  ordenMezclado,
  puntaje,
  REGLAS_FABRICA,
  reglasDe,
  resumenFicha,
  teoriaPorRevisar,
} from './niveles'
import type { EvidenciaNivel, FichaNivel, RespuestaPrueba } from '../types'

const R = REGLAS_FABRICA
const HOY = Date.UTC(2026, 11, 2, 17)
/** La prueba de Excel como era antes del 2 dic 2026: sus 9 preguntas, en orden. */
const excel = bancoDePrueba(bancoDe('excel')!)

/** Responde todas las preguntas de los niveles dados: bien y «lo sabía». */
const todasBien = (banco = excel, hasta = 3): RespuestaPrueba[] =>
  banco.preguntas.flatMap((p, i) => (p.n <= hasta ? [{ i, o: 0, c: 'sabia' as const, seg: 10 }] : [{ i, o: 1, c: 'sabia' as const, seg: 10 }]))

const ev = (x: Partial<EvidenciaNivel>): EvidenciaNivel => ({ id: Math.random().toString(36).slice(2), tipo: 'caso', fecha: HOY, nivel: 2, aprobada: true, detalle: '', ...x })

describe('banco y plantillas', () => {
  it('cada pregunta apunta a un bloque de su plantilla y tiene 4 opciones distintas', () => {
    for (const b of BANCO) {
      const p = PLANTILLAS.find((x) => x.id === b.id)!
      expect(p, b.id).toBeTruthy()
      const claves = new Set(p.bloques.map((x) => x.clave))
      for (const q of b.preguntas) {
        expect(claves.has(q.b), `${b.id}: ${q.k}`).toBe(true)
        expect(new Set(q.o).size).toBe(q.o.length)
        expect(q.n).toBeGreaterThanOrEqual(1)
        expect(q.n).toBeLessThanOrEqual(b.max)
      }
      expect(b.frases.length).toBe(b.max + 1)
      // cada nivel alcanza para un intento completo, y ninguna pregunta se repite
      for (let n = 1; n <= b.max; n++) expect(b.preguntas.filter((q) => q.n === n).length, `${b.id} nivel ${n}`).toBeGreaterThanOrEqual(POR_NIVEL)
      expect(new Set(b.preguntas.map((q) => q.q)).size, b.id).toBe(b.preguntas.length)
      for (const q of b.preguntas) expect(q.o.length, `${b.id}: ${q.k}`).toBe(4)
    }
    // las 45 de antes siguen primero y en su lugar (las pruebas guardadas las recuerdan por posición)
    expect(BANCO.reduce((s, b) => s + (b.base ?? 0), 0)).toBe(45)
    expect(bancoDe('excel')!.preguntas[0].k).toBe('promedio con celdas vacías')
    expect(bancoDe('proc')!.preguntas[5].k).toBe('JIRA: épica')
    expect(BANCO.reduce((s, b) => s + b.preguntas.length, 0)).toBe(129)
  })

  it('una ficha desde plantilla trae sus bloques con clave; la de teoría, sus conocimientos y la fuente', () => {
    const f = fichaDesdePlantilla('pbi', HOY)!
    expect(f.bloques.map((b) => b.clave)).toEqual(['preparar', 'modelar', 'dax', 'visualizar', 'administrar'])
    const t = fichaDesdePlantilla('leg-pe', HOY)!
    expect(t.tipo).toBe('teoria')
    expect(t.bloques[0].filas!.length).toBeGreaterThan(0)
    expect(t.bloques[0].fuente).toMatch(/verifica/)
    expect(fichaDesdePlantilla('no-existe')).toBeNull()
  })

  it('el orden mezclado es fijo para cada semilla y es una permutación', () => {
    const a = ordenMezclado('excel-3', 4)
    expect(ordenMezclado('excel-3', 4)).toEqual(a)
    expect([...a].sort()).toEqual([0, 1, 2, 3])
  })
})

describe('preguntas de cada intento', () => {
  /** Azar con semilla, para que la prueba dé siempre lo mismo. */
  const semilla = (n: number) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646

  it('cada intento trae más de 9 preguntas, de básico a avanzado, sin repetir', () => {
    for (const b of BANCO) {
      const sel = elegirPreguntas(b, {}, semilla(7))
      expect(sel.length, b.id).toBe(preguntasPorIntento(b))
      expect(sel.length, b.id).toBeGreaterThan(9)
      expect(new Set(sel).size).toBe(sel.length)
      const niveles = sel.map((k) => b.preguntas[k].n)
      expect(niveles).toEqual([...niveles].sort((x, y) => x - y))
    }
  })

  it('el siguiente intento trae primero las que no salieron y reparte los bloques', () => {
    const b = bancoDe('excel')!
    const uno = elegirPreguntas(b, {}, semilla(3))
    const vistas = Object.fromEntries(uno.map((k) => [k, 1]))
    const dos = elegirPreguntas(b, vistas, semilla(11))
    // 9 por nivel: el segundo intento trae las 4 que faltaban de cada nivel y repite solo 1 por nivel
    expect(dos.filter((k) => uno.includes(k)).length).toBe(3)
    // en básico hay dos bloques (libros y fórmulas): salen los dos
    const basico = uno.filter((k) => b.preguntas[k].n === 1)
    expect(new Set(basico.map((k) => b.preguntas[k].b)).size).toBe(2)
    // otro azar, sin vistas: otro orden (o al menos otras preguntas)
    expect(elegirPreguntas(b, {}, semilla(99))).not.toEqual(uno)
  })

  it('el banco del intento usa las preguntas elegidas; sin selección válida, las 9 de antes', () => {
    const b = bancoDe('sql')!
    const sel = elegirPreguntas(b, {}, semilla(5))
    const p = bancoDePrueba(b, sel)
    expect(p.preguntas.map((q) => q.q)).toEqual(sel.map((k) => b.preguntas[k].q))
    expect(p.sel).toEqual(sel)
    expect(bancoDePrueba(b).preguntas).toHaveLength(9)
    expect(bancoDePrueba(b, [0, 999]).preguntas).toHaveLength(9)
    expect(bancoDePrueba(b, 'x').preguntas).toHaveLength(9)
  })

  it('la evidencia guarda qué preguntas salieron y de ahí se cuentan las vistas', () => {
    const b = bancoDe('pbi')!
    const p = bancoDePrueba(b, elegirPreguntas(b, {}, semilla(2)))
    const resp = p.preguntas.map((_, i) => ({ i, o: 0, c: 'sabia' as const, seg: 5 }))
    const e = evidenciaDePrueba(p, resp, R, undefined, HOY)
    expect(e.prueba!.sel).toEqual(p.sel)
    expect(e.detalle).toMatch(/15 preguntas/)
    const f = fichaDesdePlantilla('pbi', HOY)!
    f.evidencias = [e, evidenciaDePrueba(bancoDePrueba(b), [], R, undefined, HOY)]
    const v = vistasEnFichas([f], b)
    for (const k of p.sel!) expect(v[k]).toBe(k < 9 ? 2 : 1)
    expect(v[0]).toBeGreaterThanOrEqual(1) // la prueba vieja usó las 9 primeras
    expect(juntarVistas({ 1: 3, 2: 1 }, { 2: 4, 5: 1 })).toEqual({ 1: 3, 2: 4, 5: 1 })
  })
})

describe('Prueba de nivel', () => {
  it('puntaje: sabida 1, por descarte 0,5, adivinada 0, error 0', () => {
    expect(puntaje({ i: 0, o: 0, c: 'sabia', seg: 1 }, R)).toBe(1)
    expect(puntaje({ i: 0, o: 0, c: 'descarte', seg: 1 }, R)).toBe(0.5)
    expect(puntaje({ i: 0, o: 0, c: 'adivine', seg: 1 }, R)).toBe(0)
    expect(puntaje({ i: 0, o: 2, c: 'sabia', seg: 1 }, R)).toBe(0)
    expect(puntaje({ i: 0, o: -1, seg: 1 }, R)).toBe(0)
    expect(puntaje(undefined, R)).toBe(0)
  })

  it('todo bien hasta intermedio: lee Intermedio y cada bloque solo hasta donde fue medido', () => {
    const r = evaluarPrueba(excel, todasBien(excel, 2), R)
    expect(r.nivelGeneral).toBe(2)
    expect(r.porBloque.formulas).toBe(1) // solo tuvo preguntas de básico
    expect(r.porBloque.busqueda).toBe(2)
    expect(r.porBloque.tablasdin).toBe(2)
    expect(r.porBloque.pq).toBe(0) // su única pregunta es de avanzado
    expect(r.porBloque.libros).toBeUndefined() // sin preguntas: la prueba no dice nada de él
    // las de avanzado se marcaron «lo sabía» y salieron mal: son las más útiles de repasar
    expect(r.segurasErradas.length).toBe(3)
  })

  it('un bloque puede quedar un nivel por encima de la lectura general, no más', () => {
    // básico bien; en intermedio solo las dos de búsqueda bien (la de tablas dinámicas, mal): lectura Básico
    const r = todasBien(excel, 3).map((x) => {
      const p = excel.preguntas[x.i]
      if (p.n === 2 && p.b !== 'busqueda') return { ...x, o: 2 }
      return x
    })
    const res = evaluarPrueba(excel, r, R)
    expect(res.nivelGeneral).toBe(1)
    expect(res.porBloque.busqueda).toBe(2) // no 3, aunque su pregunta de avanzado también está bien
    expect(res.porBloque.pq).toBe(0)
    expect(res.porBloque.tablasdin).toBe(0)
  })

  it('dos sabidas y una por descarte aprueban (83 %); dos sabidas y una adivinada no (67 %)', () => {
    const base = todasBien(excel, 1).slice(0, 3)
    const descarte = base.map((x, k) => (k === 2 ? { ...x, c: 'descarte' as const } : x))
    expect(evaluarPrueba(excel, descarte, R).nivelGeneral).toBe(1)
    const adivine = base.map((x, k) => (k === 2 ? { ...x, c: 'adivine' as const } : x))
    expect(evaluarPrueba(excel, adivine, R).nivelGeneral).toBe(0)
    // con umbral 60 % sí pasa
    expect(evaluarPrueba(excel, adivine, reglasDe({ umbral: 60 })).nivelGeneral).toBe(1)
  })

  it('los niveles son acumulativos: fallar básico deja en 0 aunque intermedio esté bien', () => {
    const r = todasBien(excel, 3).map((x) => (excel.preguntas[x.i].n === 1 ? { ...x, o: 2 } : x))
    expect(evaluarPrueba(excel, r, R).nivelGeneral).toBe(0)
  })

  it('cuenta cambios de respuesta que mejoraron y que empeoraron', () => {
    const r = todasBien(excel, 1).slice(0, 3)
    r[0] = { ...r[0], cambios: [{ de: 2, a: 0, motivo: 'Lo pensé mejor y ahora lo sé' }] }
    r[1] = { ...r[1], o: 3, cambios: [{ de: 0, a: 3, motivo: 'Dudé y cambié' }] }
    const res = evaluarPrueba(excel, r, R)
    expect(res.cambios).toEqual({ total: 2, mejoraron: 1, empeoraron: 1 })
  })

  it('la evidencia de la prueba guarda el detalle y la disposición solo si se dio', () => {
    const e = evidenciaDePrueba(excel, todasBien(excel, 1), R, { energia: 2 }, HOY)
    expect(e.tipo).toBe('prueba')
    expect(e.prueba!.nivelGeneral).toBe(1)
    expect(e.prueba!.disposicion).toEqual({ energia: 2 })
    expect(evidenciaDePrueba(excel, [], R, {}, HOY).prueba!.disposicion).toBeUndefined()
    expect(evidenciaDePrueba(excel, [], R, undefined, HOY).aprobada).toBe(false)
  })
})

describe('nivel de cada bloque', () => {
  const ficha = (): FichaNivel => fichaDesdePlantilla('excel', HOY - 30 * DIA)!
  const busqueda = (f: FichaNivel) => f.bloques.find((b) => b.clave === 'busqueda')!

  it('Básico solo pide la prueba; Intermedio pide repetirla, un caso y una explicación', () => {
    const f = ficha()
    const p1 = evidenciaDePrueba(excel, todasBien(excel, 2), R, undefined, HOY - 10 * DIA)
    f.evidencias = [p1]
    let st = estadoBloque(f, busqueda(f), R, HOY)
    expect(st.nivel).toBe(1)
    expect(st.siguiente!.nivel).toBe(2)
    expect(st.siguiente!.faltan.join(' | ')).toMatch(/Repetir la prueba desde/)
    expect(st.siguiente!.faltan.join(' | ')).toMatch(/caso sin guía/)
    expect(st.siguiente!.faltan.join(' | ')).toMatch(/Explicar/)
    const p2 = evidenciaDePrueba(excel, todasBien(excel, 2), R, undefined, HOY - 2 * DIA)
    f.evidencias = [p1, p2, ev({ tipo: 'caso', nivel: 2, bloqueId: busqueda(f).id }), ev({ tipo: 'explicacion', nivel: 2 })]
    st = estadoBloque(f, busqueda(f), R, HOY)
    expect(st.nivel).toBe(2)
    expect(st.siguiente!.nivel).toBe(3)
    // un caso de otro bloque no cuenta aquí
    const otro = f.bloques.find((b) => b.clave === 'tablasdin')!
    f.evidencias = [p1, p2, ev({ tipo: 'caso', nivel: 2, bloqueId: busqueda(f).id }), ev({ tipo: 'explicacion', nivel: 2, bloqueId: busqueda(f).id })]
    expect(estadoBloque(f, otro, R, HOY).nivel).toBe(1)
  })

  it('dos pruebas el mismo día no cuentan como repetición', () => {
    const f = ficha()
    f.evidencias = [
      evidenciaDePrueba(excel, todasBien(excel, 2), R, undefined, HOY - DIA),
      evidenciaDePrueba(excel, todasBien(excel, 2), R, undefined, HOY),
      ev({ tipo: 'caso', nivel: 2 }),
      ev({ tipo: 'explicacion', nivel: 2 }),
    ]
    expect(estadoBloque(f, busqueda(f), R, HOY).nivel).toBe(1)
    // con 0 días de repetición sí alcanza
    expect(estadoBloque(f, busqueda(f), reglasDe({ diasRepeticion: 0 }), HOY).nivel).toBe(2)
  })

  it('si la Prueba de nivel no tiene preguntas del bloque, lo dice y sugiere un cuestionario', () => {
    const f = ficha()
    f.evidencias = [evidenciaDePrueba(excel, todasBien(excel, 3), R, undefined, HOY)]
    // el banco no tiene preguntas de automatización
    const auto = f.bloques.find((b) => b.clave === 'auto')!
    expect(estadoBloque(f, auto, R, HOY).siguiente!.faltan[0]).toMatch(/no tiene preguntas suyas/)
    // sí tiene de libros, pero esa prueba no sacó ninguna: otro intento puede traerlas
    const libros = f.bloques.find((b) => b.clave === 'libros')!
    const st = estadoBloque(f, libros, R, HOY)
    expect(st.nivel).toBe(0)
    expect(st.siguiente!.faltan[0]).toMatch(/no tocaron este bloque/)
    // y un cuestionario a mano sobre ese bloque sí le da Básico
    f.evidencias.push(ev({ tipo: 'cuestionario', nivel: 1, porcentaje: 90, bloqueId: libros.id }))
    expect(estadoBloque(f, libros, R, HOY).nivel).toBe(1)
  })

  it('un cuestionario con porcentaje bajo el umbral no aprueba', () => {
    const f = ficha()
    f.evidencias = [ev({ tipo: 'cuestionario', nivel: 1, porcentaje: 70 })]
    expect(estadoBloque(f, busqueda(f), R, HOY).nivel).toBe(0)
    f.evidencias = [ev({ tipo: 'cuestionario', nivel: 1, porcentaje: 85 })]
    expect(estadoBloque(f, busqueda(f), R, HOY).nivel).toBe(1)
  })

  it('Avanzado necesita un proyecto o certificado; un curso nunca da nivel', () => {
    const f = ficha()
    const base = [
      ev({ tipo: 'cuestionario', nivel: 3, fecha: HOY - 20 * DIA }),
      ev({ tipo: 'cuestionario', nivel: 3, fecha: HOY - 5 * DIA }),
      ev({ tipo: 'caso', nivel: 3 }),
      ev({ tipo: 'explicacion', nivel: 3 }),
      ev({ tipo: 'curso', nivel: 5 }),
    ]
    f.evidencias = base
    expect(estadoBloque(f, busqueda(f), R, HOY).nivel).toBe(2)
    f.evidencias = [...base, ev({ tipo: 'proyecto', nivel: 3 })]
    expect(estadoBloque(f, busqueda(f), R, HOY).nivel).toBe(3)
    f.evidencias = [...base, ev({ tipo: 'certificado', nivel: 4 })]
    expect(estadoBloque(f, busqueda(f), R, HOY).nivel).toBe(4)
  })

  it('pasa a «por revisar» cuando la prueba que lo sostiene es vieja', () => {
    const f = ficha()
    f.evidencias = [ev({ tipo: 'cuestionario', nivel: 1, fecha: HOY - 200 * DIA })]
    const st = estadoBloque(f, busqueda(f), R, HOY)
    expect(st.nivel).toBe(1)
    expect(st.porRevisar).toBe(true)
    expect(estadoBloque(f, busqueda(f), reglasDe({ diasVigencia: 365 }), HOY).porRevisar).toBe(false)
  })

  it('teoría: avisa si la fuente no tiene fecha o pasó la vigencia', () => {
    expect(teoriaPorRevisar({ id: 'b', nombre: 'CTS' }, R, HOY)).toBe('sin-fecha')
    expect(teoriaPorRevisar({ id: 'b', nombre: 'CTS', revisadoEl: HOY - 10 * DIA }, R, HOY)).toBe('al-dia')
    expect(teoriaPorRevisar({ id: 'b', nombre: 'CTS', revisadoEl: HOY - 400 * DIA }, R, HOY)).toBe('vencida')
  })

  it('resumen de la ficha', () => {
    const f = ficha()
    expect(resumenFicha(f, R, HOY)).toBe('Sin evidencias aún')
    f.evidencias = [evidenciaDePrueba(excel, todasBien(excel, 1), R, undefined, HOY)]
    expect(resumenFicha(f, R, HOY)).toBe('Básico en 1 de 7 bloques')
  })
})

describe('lectura segura y reglas', () => {
  it('descarta lo ilegible sin romper y completa lo que falta', () => {
    const r = fichasValidas([
      null,
      'x',
      { id: 'f1', nombre: 'Excel', tipo: 'herramienta', bloques: [{ id: 'b1', nombre: 'A', meta: 9 }, { sin: 'id' }], evidencias: [{ id: 'e1', tipo: 'caso', fecha: 5, nivel: 7 }, { id: 'e2', tipo: 'raro' }] },
      { id: 'f2', tipo: 'teoria', bloques: [{ id: 'b', nombre: 'CTS', filas: [{ id: 'c', texto: 'x', estado: 99 }, 4] }] },
    ])
    expect(r.length).toBe(2)
    expect(r[0].bloques).toEqual([{ id: 'b1', nombre: 'A', meta: 5 }])
    expect(r[0].evidencias.map((e) => [e.id, e.nivel, e.aprobada])).toEqual([['e1', 5, true]])
    expect(r[1].nombre).toBe('Ficha')
    expect(r[1].bloques[0].filas).toEqual([{ id: 'c', texto: 'x', estado: 6 }])
    expect(fichasValidas(undefined)).toEqual([])
  })

  it('las reglas raras vuelven a un rango válido', () => {
    expect(reglasDe({ umbral: 500, diasRepeticion: -3, diasVigencia: 'x' as never, pesoDescarte: 2 })).toEqual({ umbral: 100, diasRepeticion: 0, diasVigencia: 180, pesoDescarte: 1 })
    expect(reglasDe(undefined)).toEqual(REGLAS_FABRICA)
  })
})

describe('constancia', () => {
  it('escapa lo escrito, muestra solo bloques con nivel y deja los demás «en formación»', () => {
    const f = fichaDesdePlantilla('excel', HOY)!
    f.nombre = 'Excel <script>'
    f.evidencias = [evidenciaDePrueba(excel, todasBien(excel, 1), R, undefined, HOY), ev({ tipo: 'curso', detalle: 'Curso "X"', enlace: 'javascript:alert(1)' })]
    const t = fichaDesdePlantilla('leg-pe', HOY)!
    t.bloques[0].filas![0].estado = 3
    const html = constanciaHTML({ nombre: 'José <b>', fichas: [f, t], reglas: R, hoy: HOY })
    expect(html).not.toContain('<script>')
    expect(html).toContain('Excel &lt;script&gt;')
    expect(html).toContain('José &lt;b&gt;')
    expect(html).toContain('Fórmulas y referencias')
    expect(html).toContain('Prueba de nivel: Básico aprobado con 100 %')
    expect(html).toMatch(/En formación: Libros, hojas y tablas/)
    expect(html).not.toContain('javascript:')
    expect(html).toContain('Aplico')
    expect(html).toContain('No es un certificado oficial')
    expect(html).toMatch(/CV-[0-9A-Z]{4}-[0-9A-Z]{4}/)
  })

  it('el código cambia si cambia el contenido', () => {
    expect(codigoConstancia('a')).not.toBe(codigoConstancia('b'))
    expect(codigoConstancia('a')).toBe(codigoConstancia('a'))
  })
})

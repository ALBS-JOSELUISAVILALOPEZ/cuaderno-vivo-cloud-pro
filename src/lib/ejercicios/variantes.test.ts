import { describe, expect, it } from 'vitest'
import { EJERCICIOS } from '.'
import { correrSQL } from './comprobar'
import { alAbrir, cambiosDe, hojaExcel, NOMBRES_ORIGINALES, tablasSQL, tieneDatosNuevos, variante } from './variantes'

const SEMILLAS = Array.from({ length: 120 }, (_, i) => 7919 * (i + 1))
const conDatos = EJERCICIOS.filter(tieneDatosNuevos)
const textos = (e: (typeof EJERCICIOS)[number]) => JSON.stringify([e.intro, e.enunciado, e.caso, e.explicacion, e.pasos.map((p) => [p.que, p.pista, p.explica, p.check.tipo === 'opcion' ? [p.check.opciones, p.check.porque] : null]), e.check.tipo === 'opcion' ? [e.check.opciones, e.check.porque] : null])
const nombreSuelto = new RegExp(`(?<![\\p{L}])(${NOMBRES_ORIGINALES.join('|')})(?![\\p{L}])`, 'u')

describe('ejercicio nuevo con otros datos', () => {
  it('la semilla 0 es el ejercicio tal cual', () => {
    for (const e of EJERCICIOS) expect(variante(e, 0)).toBe(e)
  })

  it('cada frase que se recalcula existe en el texto original (si se edita el texto, avisa)', () => {
    for (const e of conDatos) {
      const t = textos(e)
      for (const [de] of cambiosDe(e, 12345)) expect(t.includes(de), `${e.id}: «${de}»`).toBe(true)
    }
  })

  it('con otra semilla cambian los datos y no queda ningún nombre de los datos originales', () => {
    for (const s of SEMILLAS.slice(0, 30))
      for (const e of conDatos) {
        const v = variante(e, s)
        expect(v.semilla).toBe(s)
        expect(nombreSuelto.test(textos(v)), `${e.id} (${s}): ${textos(v).match(nombreSuelto)?.[0]}`).toBe(false)
        if (e.datos) expect(JSON.stringify(v.datos)).not.toBe(JSON.stringify(e.datos))
        if (e.check.tipo === 'sql') expect(v.tablas).toBeDefined()
        // las fórmulas y consultas no cambian
        expect(v.check).toEqual(e.check)
      }
  })

  it('la planilla de Excel siempre permite resolver los ejercicios', () => {
    for (const s of SEMILLAS) {
      const h = hojaExcel(s)
      const rrhh = h.filas.filter((x) => x.area === 'RR.HH.')
      expect(rrhh.filter((x) => x.sueldo <= 2000).length).toBe(1)
      expect(rrhh.filter((x) => x.sueldo > 2000).length).toBe(2)
      expect(new Set(h.filas.map((x) => x.area)).size).toBe(3)
      expect(h.filas.map((x) => x.dni)).toContain(h.buscada.dni)
      expect(new Set(h.filas.map((x) => x.dni)).size).toBe(6)
      expect(new Set(h.filas.map((x) => x.nombre.split(' ')[0])).size).toBe(6)
      expect([0, 3000, 5000]).not.toContain(h.filas[0].sueldo)
      expect(h.filas.some((x) => x.sueldo * (1 + h.aumento / 100) > 7000)).toBe(true)
      for (const x of h.filas) expect(x.dni).toMatch(/^[47]\d{7}$/)
    }
  })

  it('SQL: las consultas modelo corren sobre las tablas nuevas y el texto dice lo que devuelven', async () => {
    for (const s of SEMILLAS.slice(0, 12)) {
      const { tablas } = tablasSQL(s)
      for (const e of conDatos.filter((x) => x.check.tipo === 'sql')) {
        for (const c of [e.check, ...e.pasos.map((p) => p.check)]) if (c.tipo === 'sql') await expect(correrSQL(c.modelo, tablas), `${e.id} ${s}`).resolves.toBeDefined()
      }
      const v13 = variante(EJERCICIOS.find((x) => x.id === 'sql-13')!, s)
      const top = await correrSQL(v13.check.tipo === 'sql' ? v13.check.modelo : '', tablas)
      const area = String(top.filas[0][0]).replace('Recursos Humanos', 'RR. HH.')
      expect(v13.pasos[1].explica.startsWith(`${area}:`), `${s}: ${v13.pasos[1].explica} vs ${area}`).toBe(true)
      const v12 = variante(EJERCICIOS.find((x) => x.id === 'sql-12')!, s)
      const tard = await correrSQL(v12.check.tipo === 'sql' ? v12.check.modelo : '', tablas)
      for (const f of tard.filas) expect(v12.explicacion).toContain(`${String(f[0]).split(' ')[0]} (${f[2]} min)`)
      const v10 = variante(EJERCICIOS.find((x) => x.id === 'sql-10')!, s)
      const sobre = await correrSQL(v10.check.tipo === 'sql' ? v10.check.modelo : '', tablas)
      for (const f of sobre.filas) expect(v10.explicacion).toContain(String(f[0]).split(' ')[0])
      const v04 = variante(EJERCICIOS.find((x) => x.id === 'sql-04')!, s)
      const an = await correrSQL(v04.check.tipo === 'sql' ? v04.check.modelo : '', tablas)
      for (const f of an.filas) expect(v04.explicacion).toContain(`${String(f[0]).split(' ')[0]} (${f[2]})`)
    }
  })
})

describe('al abrir: borrador de 10 minutos', () => {
  const xl = EJERCICIOS.find((x) => x.id === 'xl-05')!
  const caso = EJERCICIOS.find((x) => x.check.tipo === 'ia')!
  const ahora = 1_800_000_000_000
  const p = (min: number, extra = {}) => ({ id: xl.id, estado: 'pausa' as const, intentos: 2, seg: 300, inicio: ahora - 9e6, fecha: ahora - min * 60_000, borrador: '{"t":"=BUSC","o":[]}', paso: 1, semilla: 77, ...extra })
  it('la primera vez es el ejercicio tal como está escrito', () => {
    expect(alAbrir(xl, undefined, ahora)).toEqual({ semilla: 0, nueva: false })
  })
  it('antes de 10 minutos sigue la misma variante con su borrador y su paso', () => {
    const r = alAbrir(xl, p(9), ahora)
    expect(r.semilla).toBe(77)
    expect(r.nueva).toBe(false)
    expect(r.progreso?.borrador).toContain('BUSC')
    expect(r.progreso?.paso).toBe(1)
  })
  it('después de 10 minutos toca otro, sin perder lo resuelto, los intentos ni el tiempo', () => {
    const r = alAbrir(xl, p(11, { estado: 'solo' }), ahora)
    expect(r.nueva).toBe(true)
    expect(r.semilla).not.toBe(77)
    expect(r.semilla).toBeGreaterThan(0)
    expect(r.progreso?.borrador).toBeUndefined()
    expect(r.progreso?.paso).toBeUndefined()
    expect(r.progreso).toMatchObject({ estado: 'solo', intentos: 2, seg: 300, semilla: r.semilla })
  })
  it('los casos con IA conservan su conversación', () => {
    const r = alAbrir(caso, { ...p(600), id: caso.id, charla: [{ de: 'yo', texto: 'hola' }] }, ahora)
    expect(r.nueva).toBe(false)
    expect(r.progreso?.charla).toHaveLength(1)
  })
})

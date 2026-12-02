import { describe, expect, it } from 'vitest'
import { EJERCICIOS, avanceFicha, progresosValidos } from '.'
import { comprobarFormula, comprobarOpcion, comprobarOrden, comprobarSQL, correrSQL, leerVeredicto, normalizarFormula, prepararSQL } from './comprobar'
import { PLANTILLAS } from '../nivelesBanco'
import type { Comprobacion } from './tipos'

const formula = (aceptadas: string[], lenguaje: 'excel' | 'dax' | 'powerfx' = 'excel', dolar = false) => ({ tipo: 'formula' as const, lenguaje, aceptadas, dolar })

/** Una respuesta que debe pasar (las formas «re:» necesitan un ejemplo escrito a mano). */
const EJEMPLOS: Record<string, string> = {
  'xl-08': '=BUSCARV(D2;$M$2:$N$4;2;VERDADERO)',
  'xl-14': '=LET(nuevo;D2*(1+$I$1);SI(nuevo>7000;7000;nuevo))',
}

async function pasa(c: Comprobacion, ejemplo?: string) {
  if (c.tipo === 'sql') return (await comprobarSQL(c.modelo, c)).ok
  if (c.tipo === 'formula') {
    const r = ejemplo ?? c.aceptadas.find((a) => !a.startsWith('re:'))
    expect(r, 'hace falta un ejemplo para las formas re:').toBeTruthy()
    return comprobarFormula(r as string, c).ok
  }
  if (c.tipo === 'opcion') return comprobarOpcion(c.correctas, c).ok
  if (c.tipo === 'orden') return comprobarOrden(c.pasos.map((_, i) => i), c).ok
  return true
}

describe('banco de ejercicios', () => {
  it('ids únicos y cada ejercicio apunta a un bloque real de su ficha', () => {
    const ids = EJERCICIOS.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const e of EJERCICIOS) {
      const p = PLANTILLAS.find((x) => x.id === e.ficha)
      expect(p, e.id).toBeTruthy()
      expect(p?.bloques.some((b) => b.clave === e.bloque), `${e.id}: bloque ${e.bloque}`).toBe(true)
      expect(e.nivel).toBeGreaterThanOrEqual(1)
      expect(e.nivel).toBeLessThanOrEqual(5)
      expect(e.explicacion.length).toBeGreaterThan(20)
    }
  })

  it('la respuesta modelo de cada ejercicio y de cada paso pasa su propia comprobación', async () => {
    for (const e of EJERCICIOS) {
      expect(await pasa(e.check, EJEMPLOS[e.id]), e.id).toBe(true)
      for (const [i, s] of e.pasos.entries()) expect(await pasa(s.check, s.check.tipo === 'formula' && s.check.aceptadas.every((a) => a.startsWith('re:')) ? EJEMPLOS[e.id] : undefined), `${e.id} paso ${i + 1}`).toBe(true)
    }
  })

  it('opciones y órdenes bien armados', () => {
    for (const e of EJERCICIOS)
      for (const c of [e.check, ...e.pasos.map((p) => p.check)]) {
        if (c.tipo === 'opcion') {
          expect(c.correctas.length, e.id).toBeGreaterThan(0)
          expect(c.correctas.every((i) => i >= 0 && i < c.opciones.length), e.id).toBe(true)
          if (c.porque) expect(c.porque.length, e.id).toBe(c.opciones.length)
        }
        if (c.tipo === 'orden') expect(c.pasos.length, e.id).toBeGreaterThan(2)
        if (c.tipo === 'formula') for (const a of c.aceptadas) if (a.startsWith('re:')) expect(() => new RegExp(a.slice(3)), `${e.id}: ${a}`).not.toThrow()
      }
  })

  it('en SQL, el último paso de la guía da lo mismo que el ejercicio', async () => {
    for (const e of EJERCICIOS.filter((x) => x.check.tipo === 'sql' && x.pasos.length)) {
      const ultimo = e.pasos[e.pasos.length - 1].check
      if (ultimo.tipo !== 'sql' || e.check.tipo !== 'sql') continue
      expect((await comprobarSQL(ultimo.modelo, e.check)).ok, e.id).toBe(true)
    }
  })
})

describe('fórmulas', () => {
  it('español o inglés, «;» o «,», espacios y mayúsculas dan lo mismo', () => {
    const a = normalizarFormula('=buscarx( K2 ; A2:A7 ; D2:D7 )', 'excel')
    expect(a).toBe(normalizarFormula('=XLOOKUP(K2,A2:A7,D2:D7)', 'excel'))
    expect(normalizarFormula('=SUMAR.SI.CONJUNTO(D2:D7;C2:C7;"rr.hh.")', 'excel')).toBe('SUMIFS(D2:D7,C2:C7,"RR.HH.")')
    expect(normalizarFormula('=ENTERO(FRAC.AÑO(E2;HOY()))', 'excel')).toBe('INT(YEARFRAC(E2,TODAY()))')
    expect(normalizarFormula('=BUSCARV(K2;A2:D7;4;FALSO)', 'excel')).toBe('VLOOKUP(K2,A2:D7,4,FALSE)')
  })

  it('los $ cuentan solo cuando el ejercicio lo pide', () => {
    expect(comprobarFormula('=D2*(1+I1)', formula(['=D2*(1+$I$1)'], 'excel', true)).ok).toBe(false)
    expect(comprobarFormula('=D2*(1+$I$1)', formula(['=D2*(1+$I$1)'], 'excel', true)).ok).toBe(true)
    expect(comprobarFormula('=SUMA($D$2:$D$7)', formula(['=SUMA(D2:D7)'])).ok).toBe(true)
  })

  it('DAX: el nombre de la medida y las comillas de la tabla no importan', () => {
    const c = formula(['CALCULATE([Total Sueldos];Areas[Area]="RR.HH.")'], 'dax')
    expect(comprobarFormula('Sueldos RRHH = CALCULATE([Total Sueldos], \'Areas\'[Area] = "RR.HH.")', c).ok).toBe(true)
    expect(comprobarFormula('Sueldos RRHH := CALCULATE ( [Total Sueldos] , Areas[Area] = "RR.HH." )', c).ok).toBe(true)
    expect(comprobarFormula('CALCULATE([Total Sueldos];Areas[Area]="TI")', c).ok).toBe(false)
  })

  it('da pistas útiles cuando está mal', () => {
    const c = formula(['=BUSCARX(K2;A2:A7;D2:D7)', '=BUSCARV(K2;A2:D7;4;FALSO)'])
    expect(comprobarFormula('=SUMA(D2:D7)', c).mensaje).toMatch(/BUSCARX/)
    expect(comprobarFormula('=BUSCARV(K2;A2:D7;3;FALSO)', c).mensaje).toMatch(/rangos|argumentos/)
    expect(comprobarFormula('=BUSCARX(K2;A2:A7;D2:D7', c).mensaje).toMatch(/paréntesis/)
    expect(comprobarFormula('=SI(D2>5;"a;"b")', c).mensaje).toMatch(/comillas/)
  })
})

describe('SQL', () => {
  it('acepta alias que el motor reserva (total) y cambia ISNULL por COALESCE', async () => {
    const r = await correrSQL('SELECT COUNT(*) AS total, ISNULL(MAX(area_id), 0) AS maximo FROM empleados')
    expect(r.columnas).toEqual(['total', 'maximo'])
    expect(r.filas[0][0]).toBe(9)
  })

  it('rechaza = NULL con una explicación y no deja modificar tablas', () => {
    expect(prepararSQL('SELECT * FROM empleados WHERE area_id = NULL').error).toMatch(/IS NULL/)
    expect(prepararSQL('DELETE FROM empleados').error).toMatch(/SELECT/)
    expect(prepararSQL('SELECT 1; DROP TABLE empleados').error).toMatch(/una sola/)
  })

  it('la trampa de COUNT(*) con LEFT JOIN se detecta', async () => {
    const e = EJERCICIOS.find((x) => x.id === 'sql-06')
    if (e?.check.tipo !== 'sql') throw new Error('falta sql-06')
    const mal = await comprobarSQL('SELECT a.nombre, COUNT(*) AS empleados FROM areas a LEFT JOIN empleados e ON e.area_id = a.id GROUP BY a.nombre', e.check)
    expect(mal.ok).toBe(false)
    expect(mal.mensaje).toMatch(/valores no coinciden/)
  })

  it('avisa si el orden importa', async () => {
    const e = EJERCICIOS.find((x) => x.id === 'sql-02')
    if (e?.check.tipo !== 'sql') throw new Error('falta sql-02')
    const r = await comprobarSQL('SELECT TOP 3 nombre, sueldo FROM empleados ORDER BY sueldo DESC', e.check)
    expect(r.ok).toBe(true)
    const r2 = await comprobarSQL('SELECT nombre, sueldo FROM empleados WHERE sueldo >= 6500 ORDER BY sueldo ASC', e.check)
    expect(r2.ok).toBe(false)
    expect(r2.mensaje).toMatch(/orden/)
  })

  it('un error de escritura se explica en español', async () => {
    const e = EJERCICIOS[0]
    const r = await comprobarSQL('SELEC nombre FROM empleados', { tipo: 'sql', modelo: 'SELECT nombre FROM empleados' })
    expect(r.ok).toBe(false)
    expect(r.mensaje).toMatch(/SELECT o WITH/)
    const r2 = await comprobarSQL('SELECT nombre FROM personal', { tipo: 'sql', modelo: 'SELECT nombre FROM empleados' })
    expect(r2.mensaje).toMatch(/no existe la tabla «personal»/)
    expect(e).toBeTruthy()
  })
})

describe('IA y avance', () => {
  it('lee el veredicto de la IA', () => {
    expect(leerVeredicto('VEREDICTO: PARCIAL\nTe falta la bonificación.')).toEqual({ veredicto: 'PARCIAL', resto: 'Te falta la bonificación.' })
    expect(leerVeredicto('**VEREDICTO: CORRECTO**\nBien.').veredicto).toBe('CORRECTO')
    expect(leerVeredicto('Sin formato').veredicto).toBeNull()
  })

  it('lee el avance guardado aunque venga incompleto', () => {
    const p = progresosValidos([{ id: 'sql-01', estado: 'solo', intentos: '2', seg: 30 }, { estado: 'x' }, null, { id: 'sql-02', estado: 'raro' }])
    expect(p).toHaveLength(2)
    expect(p[0]).toMatchObject({ id: 'sql-01', estado: 'solo', intentos: 2 })
    expect(p[1].estado).toBe('nuevo')
    const a = avanceFicha('sql', p)
    expect(a.solo).toBe(1)
    expect(a.porNivel[1].solo).toBe(1)
  })
})

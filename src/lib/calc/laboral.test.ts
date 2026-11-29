import { describe, expect, it } from 'vitest'
import { BUC, CTS, GRATIFICACION, HE_CONSTRUCCION, HORAS_EXTRA, PERSONALIZADA, QUINTA, VACACIONES, entradasPorDefecto, impuestoAnual5ta, retencionMensual5ta } from './laboral'
import { evaluar, leerVariables } from './formula'

describe('CTS', () => {
  it('semestre completo con 1/6 de gratificación y asignación familiar', () => {
    const r = CTS.calcular({ ...entradasPorDefecto(CTS), basico: 3000, af: true, grati: 3113, meses: 6, dias: 0 })
    // RC = 3000 + 113 + 0 + 3113/6 = 3631.83 → CTS = RC/2
    expect(r.total!.valor).toBeCloseTo(1815.92, 2)
  })
  it('faltas descuentan días computables', () => {
    const r = CTS.calcular({ ...entradasPorDefecto(CTS), basico: 3600, grati: 0, meses: 2, dias: 10, faltas: 10 })
    // 70 días - 10 = 60 días = 2 meses → 3600/12*2
    expect(r.total!.valor).toBe(600)
  })
  it('pequeña empresa paga la mitad y microempresa nada', () => {
    const base = { ...entradasPorDefecto(CTS), basico: 2400, grati: 0, meses: 6 }
    expect(CTS.calcular({ ...base, regimen: 'pequena' }).total!.valor).toBe(600)
    expect(CTS.calcular({ ...base, regimen: 'micro' }).total!.valor).toBe(0)
  })
})

describe('Gratificación', () => {
  it('6 meses con EsSalud (9%)', () => {
    const r = GRATIFICACION.calcular({ ...entradasPorDefecto(GRATIFICACION), basico: 2000, af: true, meses: 6 })
    // RC = 2113 → grati 2113, bonif 190.17
    expect(r.total!.valor).toBeCloseTo(2303.17, 2)
  })
  it('trunca por meses y EPS (6.75%)', () => {
    const r = GRATIFICACION.calcular({ ...entradasPorDefecto(GRATIFICACION), basico: 1800, meses: 4, salud: 'eps' })
    // 1800/6*4 = 1200 + 81
    expect(r.total!.valor).toBe(1281)
  })
})

describe('Vacaciones', () => {
  it('truncas por meses y días', () => {
    const r = VACACIONES.calcular({ ...entradasPorDefecto(VACACIONES), basico: 3600, meses: 5, dias: 15, vencidos: 0 })
    // 3600/12*5 + 3600/360*15 = 1500 + 150
    expect(r.total!.valor).toBe(1650)
  })
  it('periodo vencido: remuneración + indemnización', () => {
    const r = VACACIONES.calcular({ ...entradasPorDefecto(VACACIONES), basico: 3000, meses: 0, dias: 0, vencidos: 1 })
    expect(r.total!.valor).toBe(6000)
  })
})

describe('Renta de 5ta categoría', () => {
  it('impuesto por tramos con UIT 2026', () => {
    const uit = 5500
    // renta neta 10 UIT = 55 000 → 5 UIT al 8% (2 200) + 5 UIT al 14% (3 850)
    expect(impuestoAnual5ta(55000, uit).impuesto).toBeCloseTo(6050, 5)
    expect(impuestoAnual5ta(0, uit).impuesto).toBe(0)
  })
  it('divisores del reglamento', () => {
    expect(retencionMensual5ta(1200, 1, 0)).toBe(100)
    expect(retencionMensual5ta(1200, 4, 300)).toBe(100)
    expect(retencionMensual5ta(1200, 8, 700)).toBe(100)
    expect(retencionMensual5ta(1200, 12, 1100)).toBe(100)
  })
  it('enero con sueldo de 6 000 y dos gratificaciones', () => {
    const r = QUINTA.calcular({ ...entradasPorDefecto(QUINTA), sueldo: 6000, mes: '1' })
    // bruta = 72000 + 12000 + 1080 = 85080; neta = 85080 - 38500 = 46580
    // impuesto = 27500*8% + 19080*14% = 2200 + 2671.2 = 4871.2 → /12
    expect(r.total!.valor).toBeCloseTo(405.93, 2)
  })
})

describe('Construcción civil', () => {
  it('BUC del operario con jornales 2026', () => {
    const e = BUC.alCambiar!('categoria', { ...entradasPorDefecto(BUC), categoria: 'peon' })
    expect(e.jornal).toBe(62.8)
    expect(e.bucPct).toBe(30)
    const r = BUC.calcular({ ...entradasPorDefecto(BUC), dias: 10, movilidad: 0, herramientas: 0, conafoPct: 2 })
    // 893 + 285.76 = 1178.76 - 17.86
    expect(r.total!.valor).toBeCloseTo(1160.9, 2)
  })
  it('horas extra acumuladas 60% y 100%', () => {
    const r = HE_CONSTRUCCION.calcular({ ...entradasPorDefecto(HE_CONSTRUCCION), jornal: 80, detalle: '3, 1' })
    // valor hora 10; h1 = 3, h2 = 1 → 3*16 + 1*20 = 68
    expect(r.total!.valor).toBe(68)
  })
})

describe('Horas extra (régimen general)', () => {
  it('25% las dos primeras y 35% las siguientes', () => {
    const r = HORAS_EXTRA.calcular({ ...entradasPorDefecto(HORAS_EXTRA), sueldo: 2400, jornada: 8, diasHE: 1, hePorDia: 3, feriados: 0 })
    // valor hora 10 → 2*12.5 + 13.5 = 38.5
    expect(r.total!.valor).toBe(38.5)
  })
})

describe('Fórmulas', () => {
  it('operaciones, precedencia y funciones', () => {
    expect(evaluar('2 + 3 * 4')).toBe(14)
    expect(evaluar('(2 + 3) * 4')).toBe(20)
    expect(evaluar('-2 ^ 2')).toBe(-4)
    expect(evaluar('round(10 / 3, 2)')).toBe(3.33)
    expect(evaluar('si(a > 5, 1, 0)', { a: 6 })).toBe(1)
    expect(evaluar('200 % 10')).toBe(20)
  })
  it('variables encadenadas', () => {
    expect(leerVariables('a = 2\nb = a * 3')).toEqual({ a: 2, b: 6 })
  })
  it('errores claros sin ejecutar código', () => {
    expect(() => evaluar('alert(1)')).toThrow(/Función desconocida/)
    expect(() => evaluar('x + 1')).toThrow(/Variable sin valor/)
    expect(() => evaluar('1 / 0')).toThrow(/cero/)
    expect(PERSONALIZADA.calcular({ titulo: 'x', variables: 'a = 1', formula: 'a +' }).error).toBeTruthy()
  })
})

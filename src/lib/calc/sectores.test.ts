import { describe, expect, it } from 'vitest'
import { CALCULADORAS, entradasPorDefecto } from './laboral'
import { AGRARIO, COMERCIO, CONVENIO, INDEMNIZACION, JORNADA_ATIPICA, PLANILLA, SALUD, SUBSIDIOS, TAREO, UTILIDADES, leerTareo } from './sectores'

const fila = (r: { filas: { etiqueta: string; valor: number | string }[] }, empieza: string) => r.filas.find((f) => f.etiqueta.startsWith(empieza))?.valor

describe('Catálogo de calculadoras', () => {
  it('ids únicos, con grupo, y todas calculan sus valores de ejemplo sin error', () => {
    const ids = CALCULADORAS.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const c of CALCULADORAS) {
      expect(c.grupo, c.id).toBeTruthy()
      const r = c.calcular(entradasPorDefecto(c))
      expect(r.error, c.id).toBeFalsy()
      for (const f of r.filas) if (typeof f.valor === 'number') expect(Number.isFinite(f.valor), `${c.id}: ${f.etiqueta}`).toBe(true)
      if (r.total) expect(Number.isFinite(r.total.valor), c.id).toBe(true)
    }
  })
  it('las notas son fijas (en la hoja quedan como texto editable); lo que depende de los datos va en avisos', () => {
    for (const c of CALCULADORAS) {
      const base = c.calcular(entradasPorDefecto(c)).notas
      const variantes: Record<string, unknown>[] = []
      for (const campo of c.campos) {
        const e: Record<string, unknown> = { ...entradasPorDefecto(c) }
        if (campo.tipo === 'numero') e[campo.id] = Number(campo.defecto) * 2 + 7
        else if (campo.tipo === 'check') e[campo.id] = !campo.defecto
        else if (campo.tipo === 'select') for (const o of campo.opciones ?? []) variantes.push({ ...e, [campo.id]: o.valor })
        variantes.push(e)
      }
      for (const v of variantes) {
        const r = c.calcular(v as never)
        if (r.error) continue
        expect(r.notas, `${c.id}: ${JSON.stringify(v).slice(0, 120)}`).toEqual(base)
      }
    }
  })
  it('no se rompen con campos vacíos o con texto', () => {
    for (const c of CALCULADORAS) {
      const vacias: Record<string, unknown> = {}
      for (const campo of c.campos) vacias[campo.id] = campo.tipo === 'numero' ? '' : campo.defecto
      expect(() => c.calcular(vacias as never), c.id).not.toThrow()
      const raras: Record<string, unknown> = {}
      for (const campo of c.campos) raras[campo.id] = campo.tipo === 'numero' ? 'abc' : campo.defecto
      const r = c.calcular(raras as never)
      if (r.total) expect(Number.isFinite(r.total.valor), c.id).toBe(true)
    }
  })
})

describe('Tareo', () => {
  it('lee fecha, horas, refrigerio y descanso; un turno que pasa la medianoche', () => {
    const { lineas, ilegibles } = leerTareo('lun 03/11 08:00 18:00 60\njue 06/11/2026 22:00 06:00 45\ndom 2026-11-09 8h00 14:00 0 D\nhola', 60, 2026)
    expect(ilegibles).toEqual(['hola'])
    expect(lineas).toHaveLength(3)
    expect(lineas[0]).toMatchObject({ entrada: 480, salida: 1080, refrigerio: 60, especial: '' })
    expect(lineas[0].fecha?.getMonth()).toBe(10)
    expect(lineas[1]).toMatchObject({ entrada: 1320, salida: 1800, refrigerio: 45 })
    expect(lineas[2]).toMatchObject({ entrada: 480, salida: 840, refrigerio: 0, especial: 'D' })
    expect(lineas[2].fecha?.getDate()).toBe(9)
  })
  it('con 4 marcaciones el refrigerio sale de la diferencia', () => {
    const { lineas } = leerTareo('mar 04/11 08:00 13:00 13:45 18:30', 60, 2026)
    expect(lineas[0]).toMatchObject({ entrada: 480, salida: 1110, refrigerio: 45 })
  })
  it('separa horas al 25%, al 35%, nocturnas y en descanso', () => {
    const r = TAREO.calcular({
      ...entradasPorDefecto(TAREO),
      registro: 'lun 03/11 08:00 19:00 60\nmar 04/11 22:00 06:00 0\ndom 09/11 08:00 12:00 0 D',
      sueldo: 2400,
      jornada: 8,
    })
    // lun: 10 h → 2 extra al 25%; mar: 8 h nocturnas; dom: 4 h en descanso
    expect(fila(r, 'Horas trabajadas')).toBe(22)
    expect(fila(r, 'Horas extra al 25')).toBe(2)
    expect(fila(r, 'Horas extra al 35')).toBe(0)
    expect(fila(r, 'Horas nocturnas')).toBe(8)
    expect(fila(r, 'Horas en descanso')).toBe(4)
    // valor hora = 2400/30/8 = 10 → 2×10×1.25 + 4×10×2
    expect(r.total!.valor).toBe(105)
  })
  it('avisa del refrigerio corto y de las líneas que no entiende', () => {
    const r = TAREO.calcular({ ...entradasPorDefecto(TAREO), registro: 'lun 08:00 17:00 30\n08:00' })
    expect(r.avisos!.join(' ')).toMatch(/30 min/)
    expect(r.avisos!.join(' ')).toMatch(/No pude leer 1/)
  })
  it('sin marcaciones da un error claro', () => {
    expect(TAREO.calcular({ ...entradasPorDefecto(TAREO), registro: '' }).error).toBeTruthy()
  })
})

describe('Jornada atípica', () => {
  it('14×7 de 12 h: 168 h por ciclo de 3 semanas → 24 h en exceso', () => {
    const r = JORNADA_ATIPICA.calcular({ ...entradasPorDefecto(JORNADA_ATIPICA), diasTrabajo: 14, diasDescanso: 7, horasDia: 12, sueldo: 2400, tasa: 25, ciclosMes: 1 })
    expect(fila(r, 'Horas en exceso')).toBe(24)
    // 24 × (2400/30/8 = 10) × 1.25
    expect(r.total!.valor).toBe(300)
  })
  it('4×3 de 12 h queda dentro del promedio', () => {
    const r = JORNADA_ATIPICA.calcular({ ...entradasPorDefecto(JORNADA_ATIPICA), diasTrabajo: 4, diasDescanso: 3, horasDia: 12 })
    expect(r.total!.valor).toBe(0)
  })
})

describe('Convenio colectivo', () => {
  it('aumento %, reintegro de 3 meses y una gratificación con bonificación', () => {
    const r = CONVENIO.calcular({ ...entradasPorDefecto(CONVENIO), sueldo: 2000, tipoAumento: 'pct', aumento: 5, mesesRetro: 3, gratisRetro: 1, bono: 500, heHoras: 0 })
    // aumento 100 → reintegro 300 + grati 100 + 9% 9 + bono 500
    expect(fila(r, 'Nueva remuneración')).toBe(2100)
    expect(r.total!.valor).toBe(909)
  })
  it('monto diario se pasa a mensual (× 30)', () => {
    const r = CONVENIO.calcular({ ...entradasPorDefecto(CONVENIO), tipoAumento: 'diario', aumento: 2, mesesRetro: 0, gratisRetro: 0, bono: 0, heHoras: 0 })
    expect(fila(r, 'Aumento mensual')).toBe(60)
  })
})

describe('Salud', () => {
  it('médico: valor hora sobre 150 h, exceso y guardias', () => {
    const r = SALUD.calcular({ ...entradasPorDefecto(SALUD), sueldo: 7500, horasMes: 150, horasTrab: 160, tasa: 25, guardiaHoras: 12, guardiaValor: 0, guardiaRecargo: 0, feriados: 0 })
    // valor hora 50; exceso 10 × 50 × 1.25 = 625; guardias 12 × 50 = 600
    expect(r.total!.valor).toBe(1225)
  })
  it('al elegir enfermera se ponen 150 h', () => {
    expect(SALUD.alCambiar!('profesion', { ...entradasPorDefecto(SALUD), horasMes: 200, profesion: 'enfermera' }).horasMes).toBe(150)
  })
})

describe('Comercio', () => {
  it('comisiones, horas extra y feriado trabajado', () => {
    const r = COMERCIO.calcular({ ...entradasPorDefecto(COMERCIO), sueldo: 1500, af: false, ventas: 20000, comision: 2, jornada: 8, he25: 4, he35: 0, descansos: 0, feriados: 1, nocturno: false })
    // comisión 400; valor día 50, hora 6.25 → HE 4×6.25×1.25 = 31.25; feriado 100
    expect(r.total!.valor).toBe(2031.25)
  })
  it('avisa si no llega al mínimo nocturno', () => {
    const r = COMERCIO.calcular({ ...entradasPorDefecto(COMERCIO), sueldo: 1200, ventas: 0, nocturno: true, rmv: 1130 })
    expect(r.avisos!.join(' ')).toMatch(/menor que el mínimo nocturno/)
  })
})

describe('Agrario', () => {
  it('remuneración diaria con CTS y gratificaciones, y BETA aparte', () => {
    const r = AGRARIO.calcular({ ...entradasPorDefecto(AGRARIO), rb: 40, dias: 10, incluir: true, ctsPct: 9.72, gratiPct: 16.66, betaPct: 30, rmv: 1200, essaludPct: 8 })
    // RD = 40 + 3.888 + 6.664 = 50.552; BETA = 1200×0.3/30 = 12
    expect(fila(r, 'Remuneración diaria')).toBeCloseTo(50.552, 3)
    expect(r.total!.valor).toBeCloseTo((50.552 + 12) * 10, 2)
  })
})

describe('Indemnización por despido arbitrario', () => {
  it('indeterminado: 1.5 por año con fracciones', () => {
    const r = INDEMNIZACION.calcular({ ...entradasPorDefecto(INDEMNIZACION), contrato: 'indeterminado', regimen: 'general', rem: 2000, anios: 2, meses: 6, dias: 0 })
    expect(r.total!.valor).toBe(7500)
  })
  it('respeta el tope de 12 remuneraciones', () => {
    const r = INDEMNIZACION.calcular({ ...entradasPorDefecto(INDEMNIZACION), contrato: 'indeterminado', regimen: 'general', rem: 2000, anios: 20, meses: 0, dias: 0 })
    expect(r.total!.valor).toBe(24000)
  })
  it('plazo fijo: 1.5 por mes que faltaba', () => {
    const r = INDEMNIZACION.calcular({ ...entradasPorDefecto(INDEMNIZACION), contrato: 'plazo', regimen: 'general', rem: 2000, mesesFaltan: 3, diasFaltan: 0 })
    expect(r.total!.valor).toBe(9000)
  })
  it('microempresa: 10 remuneraciones diarias por año, tope 90', () => {
    const r = INDEMNIZACION.calcular({ ...entradasPorDefecto(INDEMNIZACION), contrato: 'indeterminado', regimen: 'micro', rem: 3000, anios: 2, meses: 0, dias: 0 })
    expect(r.total!.valor).toBe(2000)
    const tope = INDEMNIZACION.calcular({ ...entradasPorDefecto(INDEMNIZACION), contrato: 'indeterminado', regimen: 'micro', rem: 3000, anios: 15, meses: 0, dias: 0 })
    expect(tope.total!.valor).toBe(9000)
  })
})

describe('Utilidades', () => {
  it('50% por días y 50% por remuneraciones', () => {
    const r = UTILIDADES.calcular({ ...entradasPorDefecto(UTILIDADES), pct: 10, renta: 1000000, diasTotal: 10000, diasTrab: 300, remTotal: 2000000, remTrab: 40000, remMensual: 3000 })
    // 100 000 → 50 000 × 0.03 + 50 000 × 0.02 = 2 500
    expect(r.total!.valor).toBe(2500)
  })
  it('tope de 18 remuneraciones', () => {
    const r = UTILIDADES.calcular({ ...entradasPorDefecto(UTILIDADES), pct: 10, renta: 100000000, diasTotal: 1000, diasTrab: 300, remTotal: 1000000, remTrab: 40000, remMensual: 2000 })
    expect(r.total!.valor).toBe(36000)
  })
  it('elegir el sector cambia el porcentaje', () => {
    expect(UTILIDADES.alCambiar!('sector', { ...entradasPorDefecto(UTILIDADES), sector: '8' }).pct).toBe(8)
  })
  it('sin trabajadores da un error claro (no divide entre cero)', () => {
    expect(UTILIDADES.calcular({ ...entradasPorDefecto(UTILIDADES), diasTotal: 0 }).error).toBeTruthy()
  })
})

describe('Planilla', () => {
  it('ONP 13% y neto', () => {
    const r = PLANILLA.calcular({ ...entradasPorDefecto(PLANILLA), basico: 3000, af: false, otros: 0, noRem: 0, sistema: 'onp', quinta: 0, otrosDesc: 0, costo: false })
    expect(r.total!.valor).toBe(2610)
  })
  it('AFP con tope para la prima de seguro', () => {
    const r = PLANILLA.calcular({ ...entradasPorDefecto(PLANILLA), basico: 20000, af: false, otros: 0, noRem: 0, sistema: 'afp', afpAporte: 10, afpPrima: 1.37, afpComision: 0, rma: 12000, quinta: 0, otrosDesc: 0, costo: false })
    // 2000 + 12000×1.37% = 164.4 → neto 17 835.6
    expect(r.total!.valor).toBe(17835.6)
  })
  it('boleta: ingresos, descuentos, neto, aportes, provisiones y costo, en ese orden', () => {
    const r = PLANILLA.calcular({ ...entradasPorDefecto(PLANILLA), basico: 3000, af: true, sistema: 'onp', costo: true })
    const secciones = r.filas.filter((f) => f.tipo === 'seccion').map((f) => f.etiqueta)
    expect(secciones).toEqual(['Ingresos', 'Descuentos del trabajador', 'Aportes del empleador', 'Provisiones del mes', 'Costo laboral'])
    // 3000 + 123 de asignación familiar (RMV 1230); ONP 13% de 3123
    expect(fila(r, 'Total ingresos')).toBeCloseTo(3123, 2)
    expect(fila(r, 'Total descuentos')).toBeCloseTo(405.99, 2)
    expect(r.total!.valor).toBeCloseTo(2717.01, 2)
  })
  it('días laborados: el básico es proporcional y la gratificación del mes no paga aportes', () => {
    const r = PLANILLA.calcular({ ...entradasPorDefecto(PLANILLA), basico: 3000, dias: 15, af: false, sistema: 'onp', grati: true, gratiMonto: 0, costo: false })
    expect(fila(r, 'Remuneración básica')).toBe(1500)
    expect(fila(r, 'Gratificación')).toBe(3000)
    expect(fila(r, 'Bonificación extraordinaria')).toBe(270)
    // ONP solo sobre el básico del mes (1500 × 13% = 195)
    expect(r.total!.valor).toBeCloseTo(1500 + 3000 + 270 - 195, 2)
  })
  it('pequeña empresa: provisiones a la mitad; microempresa: SIS y solo vacaciones', () => {
    const peq = PLANILLA.calcular({ ...entradasPorDefecto(PLANILLA), regimen: 'pequena', basico: 1200, sistema: 'onp', costo: true })
    expect(fila(peq, 'Gratificaciones')).toBeCloseTo(100, 4)
    expect(fila(peq, 'Vacaciones')).toBeCloseTo(50, 4)
    const mic = PLANILLA.calcular({ ...entradasPorDefecto(PLANILLA), regimen: 'micro', basico: 1200, sistema: 'onp', salud: 'sis', sisMonto: 15, costo: true })
    expect(fila(mic, 'SIS')).toBe(15)
    expect(fila(mic, 'Gratificaciones')).toBe(0)
    expect(fila(mic, 'CTS')).toBe(0)
    expect(fila(mic, 'Vacaciones')).toBeCloseTo(50, 4)
  })
  it('costo para la empresa con EsSalud y provisiones', () => {
    const r = PLANILLA.calcular({ ...entradasPorDefecto(PLANILLA), basico: 1200, af: false, otros: 0, noRem: 0, sistema: 'onp', costo: true, vidaLey: 0, sctr: 0, rmv: 1130 })
    // EsSalud 108; grati 200; bonif 18; CTS (1200+200)/12 = 116.67; vac 100
    expect(fila(r, 'Costo mensual')).toBeCloseTo(1200 + 108 + 200 + 18 + 116.6667 + 100, 2)
  })
})

describe('Subsidios', () => {
  it('incapacidad: los primeros 20 días son del empleador', () => {
    const r = SUBSIDIOS.calcular({ ...entradasPorDefecto(SUBSIDIOS), tipo: 'incapacidad', total12: 36000, meses: 12, dias: 30, previos: 0 })
    // diario 100 → 10 días subsidiados
    expect(fila(r, 'Días subsidiados')).toBe(10)
    expect(r.total!.valor).toBe(1000)
  })
  it('si ya usó 20 días en el año, todo es subsidio', () => {
    const r = SUBSIDIOS.calcular({ ...entradasPorDefecto(SUBSIDIOS), tipo: 'incapacidad', total12: 36000, meses: 12, dias: 5, previos: 25 })
    expect(r.total!.valor).toBe(500)
  })
  it('maternidad: 98 días', () => {
    const e = SUBSIDIOS.alCambiar!('tipo', { ...entradasPorDefecto(SUBSIDIOS), tipo: 'maternidad' })
    expect(e.dias).toBe(98)
    expect(SUBSIDIOS.calcular({ ...e, total12: 36000, meses: 12 }).total!.valor).toBe(9800)
  })
})

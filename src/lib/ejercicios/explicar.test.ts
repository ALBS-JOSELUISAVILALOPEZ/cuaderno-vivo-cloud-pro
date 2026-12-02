import { describe, expect, it } from 'vitest'
import { EJERCICIOS } from '.'
import { HOJA_EXCEL } from './ejExcel'
import { entrada, usadas } from './glosario'
import { explicarFormula, explicarRespuesta, explicarSQL, modeloDe, queEsCelda, teoriaDe } from './explicar'

describe('glosario', () => {
  it('tiene todas las funciones y cláusulas de las respuestas de los ejercicios (y de sus pasos)', () => {
    for (const e of EJERCICIOS)
      for (const c of [e.check, ...e.pasos.map((p) => p.check)]) {
        const m = modeloDe(c)
        if (!m || c.tipo === 'sql') continue
        if (c.tipo !== 'formula') continue
        const nombres = [...m.replace(/"[^"]*"/g, '').matchAll(/([A-Za-zÁÉÍÓÚÑáéíóúñ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9._]*)\s*\(/g)].map((x) => x[1])
        for (const n of nombres) expect(entrada(n, c.lenguaje), `${e.id}: ${n}`).toBeDefined()
      }
  })
  it('busca sin tildes y en inglés', () => {
    expect(entrada('FRAC.AÑO', 'excel')?.ingles).toBe('YEARFRAC')
    expect(entrada('frac.ano', 'excel')?.nombre).toBe('FRAC.AÑO')
    expect(entrada('XLOOKUP', 'excel')?.nombre).toBe('BUSCARX')
    expect(entrada('SUM', 'dax')?.lenguaje).toBe('dax')
  })
  it('encuentra lo usado sin tomar los textos entre comillas como funciones', () => {
    expect(usadas('=SI(D2>5;"SUMA(x)";0)', 'excel').map((x) => x.nombre)).toEqual(['SI'])
    expect(usadas("SELECT nombre FROM empleados WHERE cargo LIKE 'Analista%' ORDER BY nombre", 'sql').map((x) => x.nombre)).toEqual(['SELECT', 'FROM', 'WHERE', 'LIKE', 'ORDER BY'])
  })
})

describe('teoría del ejercicio', () => {
  it('saca las funciones de la respuesta y de los pasos, sin repetir', () => {
    const e = EJERCICIOS.find((x) => x.id === 'xl-11')!
    expect(teoriaDe(e).map((x) => x.nombre)).toEqual(['ORDENAR', 'UNICOS'])
    for (const x of EJERCICIOS) expect(new Set(teoriaDe(x)).size).toBe(teoriaDe(x).length)
  })
})

describe('palabra por palabra', () => {
  it('explica cada respuesta modelo sin funciones desconocidas', () => {
    for (const e of EJERCICIOS) {
      const m = modeloDe(e.check)
      if (!m) continue
      const l = explicarRespuesta(e.check, m, e.datos)
      expect(l.length, e.id).toBeGreaterThan(0)
      expect(l.some((x) => x.porque.includes('no está en el glosario')), e.id).toBe(false)
      expect(l.every((x) => x.parte && x.porque), e.id).toBe(true)
    }
  })
  it('dice qué columna y qué filas son las celdas', () => {
    expect(queEsCelda('D2:D7', HOJA_EXCEL)).toContain('«Sueldo»')
    expect(queEsCelda('D2:D7', HOJA_EXCEL)).toContain('sin el encabezado')
    expect(queEsCelda('$I$1', HOJA_EXCEL)).toContain('5%')
    expect(queEsCelda('K2', HOJA_EXCEL)).toContain('46985213')
    expect(queEsCelda('B3', HOJA_EXCEL)).toContain('Luis Quispe')
    expect(queEsCelda('Z99', HOJA_EXCEL)).toContain('fuera')
  })
  it('pone cada argumento en su lugar, también en inglés y con comas', () => {
    const l = explicarFormula('=XLOOKUP(K2,A2:A7,D2:D7)', 'excel', HOJA_EXCEL)
    expect(l[1]).toMatchObject({ parte: 'XLOOKUP', nivel: 0 })
    expect(l.slice(2).map((x) => x.parte)).toEqual(['K2', 'A2:A7', 'D2:D7'])
    expect(l[3].porque).toContain('matriz_buscada')
    expect(l[3].porque).toContain('«DNI»')
  })
  it('con «;» la coma es decimal', () => {
    const l = explicarFormula('=REDONDEAR(D2*1,05;0)', 'excel', HOJA_EXCEL)
    expect(l.map((x) => x.parte)).toContain('1,05')
    expect(l.find((x) => x.parte === '0')?.porque).toContain('núm_decimales')
  })
  it('explica los $ cuando hay referencias fijas y móviles', () => {
    const l = explicarFormula('=D2*(1+$I$1)', 'excel', HOJA_EXCEL)
    expect(l.find((x) => x.parte === 'D2')?.porque).toContain('se mueve')
    expect(l.find((x) => x.parte === '$I$1')?.porque).toContain('no cambia')
  })
  it('DAX: el nombre de la medida y las medidas anidadas', () => {
    const l = explicarFormula('Sueldos RRHH = CALCULATE([Total Sueldos]; Areas[Area] = "RR.HH.")', 'dax')
    expect(l[0].parte).toBe('Sueldos RRHH =')
    expect(l[1].parte).toBe('CALCULATE')
    expect(l.find((x) => x.parte === '[Total Sueldos]')?.porque).toContain('medida')
    expect(l.find((x) => x.parte === 'Areas[Area]')?.porque).toContain('columna Area de la tabla Areas')
  })
  it('SQL: cláusula por cláusula, sin cortar el AND de un BETWEEN', () => {
    const l = explicarSQL("SELECT nombre FROM empleados WHERE sueldo BETWEEN 3000 AND 4000 AND activo = 1 ORDER BY sueldo DESC")
    const partes = l.map((x) => x.parte)
    expect(partes).toContain('sueldo BETWEEN 3000 AND 4000')
    expect(partes).toContain('AND activo = 1')
    expect(l.find((x) => x.parte === 'sueldo DESC')?.porque).toContain('de mayor a menor')
  })
  it('SQL: alias de tablas y de columnas', () => {
    const l = explicarSQL('SELECT a.nombre, COUNT(e.id) AS total FROM areas a LEFT JOIN empleados e ON e.area_id = a.id GROUP BY a.nombre ORDER BY total')
    expect(l.find((x) => x.parte === 'a.nombre')?.porque).toContain('de areas')
    expect(l.find((x) => x.parte.startsWith('ON'))?.porque).toContain('area_id de empleados')
    expect(l.find((x) => x.parte === 'total')?.porque).toContain('nombraste con AS')
  })
  it('no revienta con respuestas a medias', () => {
    for (const t of ['=SUMA(', '=SI(D2>;', 'SELECT', 'SELECT * FROM', '=', '"', ')', 'CALCULATE([', 'Filter(Empleados;']) {
      expect(() => explicarFormula(t, 'excel', HOJA_EXCEL)).not.toThrow()
      expect(() => explicarFormula(t, 'dax')).not.toThrow()
      expect(() => explicarSQL(t)).not.toThrow()
    }
  })
})

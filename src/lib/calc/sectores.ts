import type { DefCalculadora, Entradas, Fila } from './laboral'
import { seccion } from './laboral'
import { PARAMETROS, bool, campoRMV, num, r2, rmvEn, soles } from './parametros'

/**
 * Calculadoras por función y por sector (Perú). Cada una cita su norma y todos los parámetros son
 * editables: si tu convenio o la norma vigente dicen otra cosa, cambia el valor.
 */

const REGIMEN_EMPRESA = [
  { valor: 'general', etiqueta: 'Régimen general' },
  { valor: 'pequena', etiqueta: 'Pequeña empresa (REMYPE)' },
  { valor: 'micro', etiqueta: 'Microempresa (REMYPE)' },
]
const MIN_NOCTURNO = (rmv: number) => rmv * 1.35

// ───────────────────────── Tareo (control de asistencia) ─────────────────────────

interface LineaTareo {
  etiqueta: string
  fecha?: Date
  entrada: number
  salida: number
  refrigerio: number
  especial: '' | 'F' | 'D'
}

/**
 * Lee cada línea del tareo: «día entrada salida [refrigerio en minutos] [F o D]», o con 4 marcaciones
 * «día entrada salida-refrigerio regreso salida» (el refrigerio sale de la diferencia).
 * La fecha va con barra (03/11 o 03/11/2026) o como 2026-11-03; las horas como 08:00, 8:00 u 8h00.
 */
export function leerTareo(texto: string, refrigerioDefecto: number, anio = new Date().getFullYear()): { lineas: LineaTareo[]; ilegibles: string[] } {
  const lineas: LineaTareo[] = []
  const ilegibles: string[] = []
  for (const bruta of texto.split('\n').slice(0, 400)) {
    const l = bruta.replace(/#.*$/, '').trim()
    if (!l) continue
    // hora como 08:00 u 8h00 (sin confundirla con una fecha 03/11 ni con 2026-11-03)
    const horas = [...l.matchAll(/(^|[^\d/:.-])(\d{1,2})[:h](\d{2})(?![\d/:])/g)].map((m) => ({ h: Number(m[2]), m: Number(m[3]), desde: m.index! + m[1].length, hasta: m.index! + m[0].length }))
    const validas = horas.every((x) => x.h <= 24 && x.m <= 59)
    if (horas.length < 2 || !validas) {
      ilegibles.push(l)
      continue
    }
    const min = (x: { h: number; m: number }) => x.h * 60 + x.m
    const cuatro = horas.length >= 4
    const h1 = horas[0]
    const hFin = cuatro ? horas[3] : horas[1]
    const despues = l.slice(hFin.hasta)
    const antes = l.slice(0, h1.desde).trim()
    const refr = despues.match(/(?:^|\s)(\d{1,3})(?:\s*min)?(?=\s|$)/)
    const esp = /\b(F|FER|FERIADO)\b/i.test(despues) ? 'F' : /\b(D|DES|DESCANSO)\b/i.test(despues) ? 'D' : ''
    const f = antes.match(/(\d{4})-(\d{1,2})-(\d{1,2})/) ?? antes.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/)
    let fecha: Date | undefined
    if (f) {
      if (f[0].includes('-')) fecha = new Date(Number(f[1]), Number(f[2]) - 1, Number(f[3]))
      else {
        const a = f[3] ? (f[3].length === 2 ? 2000 + Number(f[3]) : Number(f[3])) : anio
        fecha = new Date(a, Number(f[2]) - 1, Number(f[1]))
      }
      if (Number.isNaN(fecha.getTime())) fecha = undefined
    }
    const entrada = min(h1)
    let salida = min(hFin)
    if (salida <= entrada) salida += 24 * 60 // pasa la medianoche
    let refrigerio = refr ? Number(refr[1]) : refrigerioDefecto
    if (cuatro) {
      let sale = min(horas[1])
      let vuelve = min(horas[2])
      if (sale < entrada) sale += 24 * 60
      if (vuelve < sale) vuelve += 24 * 60
      refrigerio = Math.max(0, vuelve - sale)
    }
    lineas.push({ etiqueta: antes || `Día ${lineas.length + 1}`, fecha, entrada, salida, refrigerio, especial: esp })
  }
  return { lineas, ilegibles }
}

/** Minutos entre 22:00 y 06:00 dentro de [a, b) (b puede pasar de la medianoche). */
function minutosNocturnos(a: number, b: number): number {
  const ventanas: [number, number][] = [
    [0, 360],
    [1320, 1800],
    [2760, 3240],
  ]
  return ventanas.reduce((t, [x, y]) => t + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0)
}

function lunesDe(d: Date): string {
  const x = new Date(d)
  const dia = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - dia)
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`
}

export const TAREO: DefCalculadora = {
  id: 'tareo',
  nombre: 'Tareo: horas trabajadas, sobretiempo, horas nocturnas y descansos',
  corto: 'Tareo',
  base: 'TUO del D. Leg. 854 (D.S. 007-2002-TR) y su reglamento (D.S. 008-2002-TR); D. Leg. 713 (descansos y feriados); D.S. 004-2006-TR (registro de control de asistencia)',
  campos: [
    {
      id: 'registro',
      etiqueta: 'Marcaciones: una línea por día → día entrada salida [refrigerio en min] [F = feriado, D = descanso]. También sirven 4 marcaciones: entrada, salida y regreso del refrigerio, salida',
      tipo: 'area',
      defecto: 'lun 02/11/2026 08:00 18:00 60\nmar 03/11/2026 08:00 13:00 13:45 17:45\nmié 04/11/2026 08:00 19:30 60\njue 05/11/2026 22:00 06:00 45\nvie 06/11/2026 08:00 17:00\nsáb 07/11/2026 08:00 13:00 0\ndom 08/11/2026 08:00 14:00 0 D',
    },
    { id: 'sueldo', etiqueta: 'Remuneración mensual (S/)', tipo: 'numero', defecto: 2500, paso: 10 },
    { id: 'jornada', etiqueta: 'Jornada ordinaria diaria (horas)', tipo: 'numero', defecto: 8, min: 1, max: 12, paso: 0.5 },
    { id: 'refrigerio', etiqueta: 'Refrigerio por defecto (min) — no es parte de la jornada', tipo: 'numero', defecto: 60, min: 0 },
    { id: 'tasa1', etiqueta: 'Sobretasa de las 2 primeras horas extra (%)', tipo: 'numero', defecto: 25 },
    { id: 'tasa2', etiqueta: 'Sobretasa desde la 3.ª hora extra (%)', tipo: 'numero', defecto: 35 },
    { id: 'nocturno', etiqueta: 'Recargo por hora nocturna pactado (%) — la ley no fija uno', tipo: 'numero', defecto: 0 },
    campoRMV,
  ],
  calcular(e) {
    const { lineas, ilegibles } = leerTareo(String(e.registro ?? ''), Math.max(0, num(e.refrigerio, 60)))
    if (!lineas.length) return { filas: [], notas: [], avisos: ['Escribe una línea por día, por ejemplo: lun 02/11/2026 08:00 17:00 60'], error: 'No encontré marcaciones (hora de entrada y de salida).' }
    const jornadaMin = Math.max(1, num(e.jornada, 8)) * 60
    const valorHora = num(e.sueldo) / 30 / (jornadaMin / 60)
    const t1 = 1 + num(e.tasa1, 25) / 100
    const t2 = 1 + num(e.tasa2, 35) / 100
    let trab = 0
    let ord = 0
    let he1 = 0
    let he2 = 0
    let noct = 0
    let especial = 0
    const avisos: string[] = []
    const semanas = new Map<string, number>()
    for (const l of lineas) {
      const minutos = Math.max(0, l.salida - l.entrada - l.refrigerio)
      trab += minutos
      noct += minutosNocturnos(l.entrada, l.salida)
      if (l.especial) especial += Math.min(minutos, jornadaMin)
      else ord += Math.min(minutos, jornadaMin)
      const extra = Math.max(0, minutos - jornadaMin)
      he1 += Math.min(120, extra)
      he2 += Math.max(0, extra - 120)
      if (l.refrigerio > 0 && l.refrigerio < 45) avisos.push(`${l.etiqueta}: refrigerio de ${l.refrigerio} min (el mínimo es 45).`)
      if (l.salida - l.entrada > 6 * 60 && l.refrigerio === 0 && !l.especial) avisos.push(`${l.etiqueta}: ${r2((l.salida - l.entrada) / 60)} h corridas sin refrigerio registrado (en horario corrido corresponde un refrigerio de al menos 45 min).`)
      if (l.fecha) semanas.set(lunesDe(l.fecha), (semanas.get(lunesDe(l.fecha)) ?? 0) + minutos)
    }
    const h = (m: number) => r2(m / 60)
    const mHe1 = h(he1) * valorHora * t1
    const mHe2 = h(he2) * valorHora * t2
    const mEsp = h(especial) * valorHora * 2
    const mNoct = (h(noct) * valorHora * num(e.nocturno)) / 100
    const filas: Fila[] = [
      { etiqueta: 'Días registrados', valor: lineas.length, formato: 'numero' },
      { etiqueta: 'Horas trabajadas (sin refrigerio)', valor: h(trab), formato: 'numero', destacado: true },
      { etiqueta: 'Horas ordinarias', valor: h(ord), formato: 'numero' },
      { etiqueta: `Horas extra al ${num(e.tasa1, 25)}%`, valor: h(he1), formato: 'numero' },
      { etiqueta: `Horas extra al ${num(e.tasa2, 35)}%`, valor: h(he2), formato: 'numero' },
      { etiqueta: 'Horas en descanso o feriado', valor: h(especial), formato: 'numero' },
      { etiqueta: 'Horas nocturnas (22:00 a 06:00)', valor: h(noct), formato: 'numero' },
      { etiqueta: 'Valor hora ordinaria', valor: valorHora, formato: 'soles' },
      { etiqueta: `Pago horas extra al ${num(e.tasa1, 25)}%`, valor: mHe1, formato: 'soles' },
      { etiqueta: `Pago horas extra al ${num(e.tasa2, 35)}%`, valor: mHe2, formato: 'soles' },
      { etiqueta: 'Pago por descanso o feriado trabajado (sobretasa 100%)', valor: mEsp, formato: 'soles' },
    ]
    if (num(e.nocturno)) filas.push({ etiqueta: `Recargo nocturno pactado (${num(e.nocturno)}%)`, valor: mNoct, formato: 'soles' })
    const notas = [
      'Cada día: salida − entrada − refrigerio. Lo que pasa de la jornada es sobretiempo: las 2 primeras horas con 25% y desde la 3.ª con 35% (mínimos legales). Si la salida es menor que la entrada, el turno pasó la medianoche.',
      'Descanso semanal o feriado trabajado sin descanso sustitutorio: se paga con sobretasa de 100% (aquí: horas × valor hora × 2).',
      'Trabajo nocturno (22:00 a 06:00): la ley no fija un recargo por hora, pero quien trabaja en horario nocturno no puede ganar menos que la RMV + 35%.',
      'El refrigerio no forma parte de la jornada y no puede ser menor de 45 minutos. El sobretiempo es voluntario y debe quedar registrado en el control de asistencia.',
    ]
    const lista: string[] = []
    for (const [lunes, m] of semanas) if (m > 48 * 60) lista.push(`Semana del ${lunes}: ${h(m)} h trabajadas (la jornada máxima es de 48 h a la semana).`)
    const rmv = num(e.rmv, PARAMETROS.rmv)
    const minNoct = MIN_NOCTURNO(rmv)
    const conFecha = lineas.filter((l) => l.fecha).map((l) => rmvEn(l.fecha!))
    const rmvFecha = conFecha.length && conFecha.every((x) => x === conFecha[0]) ? conFecha[0] : undefined
    if (noct > 0 && rmvFecha && rmvFecha !== rmv) lista.push(`En las fechas de este tareo la RMV era ${soles(rmvFecha)}, y aquí está ${soles(rmv)}: corrígela en la RMV.`)
    if (noct > 0 && num(e.sueldo) < minNoct) lista.push(`Hay horas nocturnas: si su jornada es nocturna, la remuneración (${soles(num(e.sueldo))}) no puede ser menor que RMV + 35% = ${soles(minNoct)}.`)
    lista.push(...avisos.slice(0, 6))
    if (avisos.length > 6) lista.push(`… y ${avisos.length - 6} aviso(s) más.`)
    if (ilegibles.length) lista.push(`No pude leer ${ilegibles.length} línea(s): «${ilegibles.slice(0, 2).join('», «')}». Escribe la hora como 08:00.`)
    return { filas, total: { etiqueta: 'Total adicional por sobretiempo, descansos y recargos', valor: r2(mHe1 + mHe2 + mEsp + mNoct) }, notas, avisos: lista }
  },
}

// ───────────────────────── Jornada atípica o acumulativa ─────────────────────────

export const JORNADA_ATIPICA: DefCalculadora = {
  id: 'jornadaAtipica',
  nombre: 'Jornada atípica o acumulativa (14×7, 4×3, minería, campamentos)',
  corto: 'Jornada atípica',
  base: 'TUO del D. Leg. 854, art. 4 (el promedio del ciclo no puede superar 8 h diarias o 48 semanales); STC Exp. 4635-2004-AA/TC (minería)',
  campos: [
    { id: 'diasTrabajo', etiqueta: 'Días seguidos de trabajo del ciclo', tipo: 'numero', defecto: 14, min: 1 },
    { id: 'diasDescanso', etiqueta: 'Días seguidos de descanso del ciclo', tipo: 'numero', defecto: 7, min: 0 },
    { id: 'horasDia', etiqueta: 'Horas efectivas por día (sin refrigerio)', tipo: 'numero', defecto: 12, min: 1, max: 24, paso: 0.5 },
    { id: 'sueldo', etiqueta: 'Remuneración mensual (S/)', tipo: 'numero', defecto: 4000, paso: 10 },
    { id: 'tasa', etiqueta: 'Sobretasa para las horas en exceso (%)', tipo: 'numero', defecto: 25 },
    { id: 'ciclosMes', etiqueta: 'Ciclos en el periodo a calcular', tipo: 'numero', defecto: 1, min: 0, paso: 0.5 },
  ],
  calcular(e) {
    const t = Math.max(1, num(e.diasTrabajo, 14))
    const d = Math.max(0, num(e.diasDescanso, 7))
    const hd = Math.max(0, num(e.horasDia, 12))
    const ciclo = t + d
    const horasCiclo = t * hd
    const semanas = ciclo / 7
    const promSemanal = horasCiclo / semanas
    const maximo = 48 * semanas
    const exceso = Math.max(0, horasCiclo - maximo)
    const valorHora = num(e.sueldo) / 30 / 8
    const ciclos = Math.max(0, num(e.ciclosMes, 1))
    const pago = exceso * valorHora * (1 + num(e.tasa, 25) / 100) * ciclos
    const notas = [
      'Máximo legal del ciclo: 48 h × (días del ciclo ÷ 7). Las horas por encima se pagan como sobretiempo o se compensan con más descanso.',
      'En minería, el Tribunal Constitucional (Exp. 4635-2004-AA/TC) exigió que las jornadas atípicas respeten el promedio y pasen un «test de protección» (seguridad, salud, descanso adecuado). Verifica también tu convenio.',
      'Valor hora = remuneración ÷ 30 ÷ 8.',
    ]
    const avisos = [
      `Ciclo de ${ciclo} días = ${r2(semanas)} semanas. Máximo del ciclo: ${r2(maximo)} h.`,
      exceso > 0 ? `El ciclo tiene ${r2(exceso)} h por encima del promedio legal.` : 'El promedio del ciclo está dentro de las 48 horas semanales.',
    ]
    return {
      filas: [
        { etiqueta: 'Horas trabajadas en el ciclo', valor: horasCiclo, formato: 'numero' },
        { etiqueta: 'Promedio semanal', valor: promSemanal, formato: 'numero', destacado: true },
        { etiqueta: 'Promedio diario (sobre los días del ciclo)', valor: horasCiclo / ciclo, formato: 'numero' },
        { etiqueta: 'Horas en exceso por ciclo', valor: exceso, formato: 'numero' },
        { etiqueta: 'Valor hora', valor: valorHora, formato: 'soles' },
      ],
      total: { etiqueta: `Sobretiempo por ${ciclos} ciclo(s)`, valor: r2(pago) },
      notas,
      avisos,
    }
  },
}

// ───────────────────────── Convenio colectivo (sindicato) ─────────────────────────

export const CONVENIO: DefCalculadora = {
  id: 'convenio',
  nombre: 'Convenio colectivo: aumento, reintegro, bono por cierre y horas extra pactadas',
  corto: 'Convenio sindical',
  base: 'TUO de la Ley de Relaciones Colectivas de Trabajo (D.S. 010-2003-TR). Los montos y tasas los fija tu convenio: escríbelos tal como dice.',
  campos: [
    { id: 'sueldo', etiqueta: 'Remuneración actual (S/)', tipo: 'numero', defecto: 2500, paso: 10 },
    {
      id: 'tipoAumento',
      etiqueta: 'Aumento pactado',
      tipo: 'select',
      defecto: 'pct',
      opciones: [
        { valor: 'pct', etiqueta: 'Porcentaje de la remuneración' },
        { valor: 'mensual', etiqueta: 'Monto fijo mensual' },
        { valor: 'diario', etiqueta: 'Monto fijo diario' },
      ],
    },
    { id: 'aumento', etiqueta: 'Valor del aumento (% o S/)', tipo: 'numero', defecto: 4, paso: 0.1 },
    { id: 'mesesRetro', etiqueta: 'Meses de reintegro (desde la vigencia del convenio)', tipo: 'numero', defecto: 3, min: 0 },
    { id: 'gratisRetro', etiqueta: 'Gratificaciones dentro del periodo de reintegro (0, 1 o 2)', tipo: 'numero', defecto: 0, min: 0, max: 2 },
    { id: 'salud', etiqueta: 'Bonificación extraordinaria de la gratificación', tipo: 'select', defecto: 'essalud', opciones: [{ valor: 'essalud', etiqueta: 'EsSalud (9%)' }, { valor: 'eps', etiqueta: 'EPS (6.75%)' }] },
    { id: 'bono', etiqueta: 'Bono por cierre de pliego (S/)', tipo: 'numero', defecto: 0, paso: 10 },
    { id: 'bonoRem', etiqueta: 'El convenio dice que el bono es remunerativo', tipo: 'check', defecto: false },
    { id: 'jornada', etiqueta: 'Jornada diaria (horas)', tipo: 'numero', defecto: 8, min: 1, max: 12 },
    { id: 'heHoras', etiqueta: 'Horas extra del mes (con las tasas del convenio)', tipo: 'numero', defecto: 0, min: 0, paso: 0.5 },
    { id: 'heTasa', etiqueta: 'Sobretasa pactada para horas extra (%)', tipo: 'numero', defecto: 25 },
  ],
  calcular(e) {
    const sueldo = num(e.sueldo)
    const v = num(e.aumento)
    const aumento = e.tipoAumento === 'mensual' ? v : e.tipoAumento === 'diario' ? v * 30 : (sueldo * v) / 100
    const nuevo = sueldo + aumento
    const meses = Math.max(0, num(e.mesesRetro))
    const gratis = Math.max(0, Math.min(2, Math.floor(num(e.gratisRetro))))
    const tasaBonif = e.salud === 'eps' ? 6.75 : 9
    const reintSueldo = aumento * meses
    const reintGrati = aumento * gratis
    const reintBonif = (reintGrati * tasaBonif) / 100
    const valorHora = nuevo / 30 / Math.max(1, num(e.jornada, 8))
    const he = num(e.heHoras) * valorHora * (1 + num(e.heTasa, 25) / 100)
    const bono = num(e.bono)
    return {
      filas: [
        { etiqueta: 'Aumento mensual', valor: aumento, formato: 'soles' },
        { etiqueta: 'Nueva remuneración', valor: nuevo, formato: 'soles', destacado: true },
        { etiqueta: `Reintegro de remuneraciones (${meses} mes(es))`, valor: reintSueldo, formato: 'soles' },
        { etiqueta: `Reintegro de gratificaciones (${gratis})`, valor: reintGrati, formato: 'soles' },
        { etiqueta: `Reintegro de bonificación extraordinaria (${tasaBonif}%)`, valor: reintBonif, formato: 'soles' },
        { etiqueta: `Bono por cierre de pliego (${bool(e.bonoRem) ? 'remunerativo' : 'no remunerativo'})`, valor: bono, formato: 'soles' },
        { etiqueta: 'Valor hora con la nueva remuneración', valor: valorHora, formato: 'soles' },
        { etiqueta: `Horas extra pactadas (${num(e.heHoras)} h al ${num(e.heTasa, 25)}%)`, valor: he, formato: 'soles' },
      ],
      total: { etiqueta: 'Total a pagar (reintegros + bono + horas extra)', valor: r2(reintSueldo + reintGrati + reintBonif + bono + he) },
      notas: [
        'El reintegro es la diferencia entre lo que se pagó y lo que correspondía desde la fecha de vigencia del convenio.',
        'Si el periodo de reintegro incluye un depósito de CTS, el aumento también incide en la CTS (calcúlala con la nueva remuneración).',
        'El bono por cierre de pliego suele pactarse como no remunerativo (no afecto a EsSalud ni a ONP/AFP). Si el convenio lo hace remunerativo, sí lo está. En ambos casos es renta de 5.ª categoría.',
        'Las sobretasas de horas extra del convenio no pueden ser menores a las de la ley (25% y 35%).',
      ],
      avisos: [
        ...(bool(e.bonoRem) && bono ? ['Bono remunerativo: súmalo a la base de EsSalud y de ONP/AFP del mes.'] : []),
        ...(num(e.heTasa, 25) < 25 ? ['La sobretasa pactada es menor que la mínima legal (25%).'] : []),
      ],
    }
  },
}

// ───────────────────────── Salud: médicos y enfermeras ─────────────────────────

export const SALUD: DefCalculadora = {
  id: 'salud',
  nombre: 'Salud: médicos y enfermeras (150 h al mes), guardias y sobretiempo',
  corto: 'Salud',
  base: 'D. Leg. 559, Ley del Trabajo Médico; Ley 27669, Ley del Trabajo de la Enfermera, y su reglamento (D.S. 004-2002-SA); TUO del D. Leg. 854 (sector privado)',
  campos: [
    {
      id: 'profesion',
      etiqueta: 'Profesión',
      tipo: 'select',
      defecto: 'medico',
      opciones: [
        { valor: 'medico', etiqueta: 'Médico cirujano (D. Leg. 559)' },
        { valor: 'enfermera', etiqueta: 'Enfermera(o) (Ley 27669)' },
        { valor: 'otro', etiqueta: 'Otro profesional de la salud (escribe sus horas)' },
      ],
    },
    { id: 'sueldo', etiqueta: 'Remuneración mensual (S/)', tipo: 'numero', defecto: 7000, paso: 10 },
    { id: 'horasMes', etiqueta: 'Jornada mensual (horas)', tipo: 'numero', defecto: 150, min: 1 },
    { id: 'horasTrab', etiqueta: 'Horas trabajadas en el mes (sin guardias)', tipo: 'numero', defecto: 160, min: 0 },
    { id: 'tasa', etiqueta: 'Sobretasa de las horas en exceso (%)', tipo: 'numero', defecto: 25 },
    { id: 'guardiaHoras', etiqueta: 'Horas de guardia en el mes', tipo: 'numero', defecto: 24, min: 0 },
    { id: 'guardiaValor', etiqueta: 'Pago por hora de guardia (S/) — 0 = valor hora + recargo', tipo: 'numero', defecto: 0, paso: 0.5 },
    { id: 'guardiaRecargo', etiqueta: 'Recargo de la guardia sobre el valor hora (%)', tipo: 'numero', defecto: 0 },
    { id: 'feriados', etiqueta: 'Turnos en feriado o descanso sin descanso sustitutorio', tipo: 'numero', defecto: 0, min: 0 },
    { id: 'turno', etiqueta: 'Horas de cada turno (para feriados)', tipo: 'numero', defecto: 6, min: 1 },
  ],
  alCambiar(campo, e) {
    if (campo === 'profesion' && (e.profesion === 'medico' || e.profesion === 'enfermera')) return { ...e, horasMes: 150, turno: 6 }
    return e
  },
  calcular(e) {
    const horasMes = Math.max(1, num(e.horasMes, 150))
    const valorHora = num(e.sueldo) / horasMes
    const exceso = Math.max(0, num(e.horasTrab) - horasMes)
    const he = exceso * valorHora * (1 + num(e.tasa, 25) / 100)
    const vg = num(e.guardiaValor) > 0 ? num(e.guardiaValor) : valorHora * (1 + num(e.guardiaRecargo) / 100)
    const guardias = num(e.guardiaHoras) * vg
    const fer = num(e.feriados) * num(e.turno, 6) * valorHora * 2
    return {
      filas: [
        { etiqueta: `Valor hora (remuneración ÷ ${horasMes} h)`, valor: valorHora, formato: 'soles' },
        { etiqueta: 'Horas por encima de la jornada mensual', valor: exceso, formato: 'numero' },
        { etiqueta: `Sobretiempo (${num(e.tasa, 25)}%)`, valor: he, formato: 'soles' },
        { etiqueta: `Guardias (${num(e.guardiaHoras)} h × ${soles(vg)})`, valor: guardias, formato: 'soles' },
        { etiqueta: 'Feriados o descansos trabajados (sobretasa 100%)', valor: fer, formato: 'soles' },
      ],
      total: { etiqueta: 'Total adicional del mes', valor: r2(he + guardias + fer) },
      notas: [
        'D. Leg. 559: la jornada asistencial del médico es de 6 horas diarias ininterrumpidas, o 36 semanales, o 150 mensuales.',
        'Ley 27669: la jornada de la enfermera es de 36 horas semanales o 150 mensuales como máximo.',
        'El pago de las guardias depende del régimen (público o privado) y de tu contrato o convenio: escribe el valor que te pagan.',
        'En el sector privado el sobretiempo se rige por el D. Leg. 854 (25% las 2 primeras horas del día y 35% las siguientes); aquí se usa una sola tasa para el total del mes: ajústala si hace falta.',
      ],
    }
  },
}

// ───────────────────────── Comercio (retail) ─────────────────────────

export const COMERCIO: DefCalculadora = {
  id: 'comercio',
  nombre: 'Comercio y retail: comisiones, domingos y feriados, turnos de noche',
  corto: 'Comercio / retail',
  base: 'TUO del D. Leg. 854 (jornada, sobretiempo, trabajo nocturno) y D. Leg. 713 (descanso semanal y feriados)',
  campos: [
    { id: 'sueldo', etiqueta: 'Remuneración básica (S/)', tipo: 'numero', defecto: 1300, paso: 10 },
    { id: 'af', etiqueta: 'Asignación familiar (10% de la RMV)', tipo: 'check', defecto: false },
    campoRMV,
    { id: 'ventas', etiqueta: 'Ventas del mes del trabajador (S/)', tipo: 'numero', defecto: 30000, paso: 100 },
    { id: 'comision', etiqueta: 'Comisión sobre ventas (%)', tipo: 'numero', defecto: 1.5, paso: 0.1 },
    { id: 'jornada', etiqueta: 'Jornada diaria (horas)', tipo: 'numero', defecto: 8, min: 1, max: 12 },
    { id: 'he25', etiqueta: 'Horas extra del mes al 25% (2 primeras de cada día)', tipo: 'numero', defecto: 6, min: 0, paso: 0.5 },
    { id: 'he35', etiqueta: 'Horas extra del mes al 35% (desde la 3.ª)', tipo: 'numero', defecto: 0, min: 0, paso: 0.5 },
    { id: 'descansos', etiqueta: 'Días de descanso semanal trabajados sin descanso sustitutorio', tipo: 'numero', defecto: 1, min: 0 },
    { id: 'feriados', etiqueta: 'Feriados trabajados sin descanso sustitutorio', tipo: 'numero', defecto: 1, min: 0 },
    { id: 'nocturno', etiqueta: 'Trabaja en turno de noche (22:00 a 06:00)', tipo: 'check', defecto: false },
  ],
  calcular(e) {
    const rmv = num(e.rmv, PARAMETROS.rmv)
    const af = bool(e.af) ? rmv * 0.1 : 0
    const basico = num(e.sueldo)
    const comisiones = (num(e.ventas) * num(e.comision)) / 100
    const valorDia = (basico + af) / 30
    const valorHora = valorDia / Math.max(1, num(e.jornada, 8))
    const he = num(e.he25) * valorHora * 1.25 + num(e.he35) * valorHora * 1.35
    const desc = num(e.descansos) * valorDia * 2
    const fer = num(e.feriados) * valorDia * 2
    const total = basico + af + comisiones + he + desc + fer
    const notas = [
      'Las comisiones son remuneración: si son regulares, entran en el cálculo de CTS, gratificaciones y vacaciones (promedio de los últimos meses).',
      'Descanso semanal o feriado trabajado sin descanso sustitutorio: se paga el día con sobretasa de 100% (valor día × 2).',
      'Valor hora para el sobretiempo = (básico + asignación familiar) ÷ 30 ÷ jornada. Si tu empresa incluye las comisiones en la base, ajústalo.',
    ]
    notas.push('Turno de noche (22:00 a 06:00): la remuneración no puede ser menor que la RMV + 35%.')
    const avisos: string[] = []
    if (bool(e.nocturno)) {
      const min = MIN_NOCTURNO(rmv)
      const rem = basico + af + comisiones
      avisos.push(rem < min ? `Turno de noche: la remuneración (${soles(rem)}) es menor que el mínimo nocturno (RMV + 35% = ${soles(min)}).` : `Turno de noche: la remuneración cumple el mínimo nocturno (RMV + 35% = ${soles(min)}).`)
    }
    if (basico < rmv) avisos.push(`La remuneración básica es menor que la RMV (${soles(rmv)}) para una jornada completa.`)
    return {
      filas: [
        seccion('Ingresos del mes'),
        { etiqueta: 'Remuneración básica', valor: basico, formato: 'soles' },
        { etiqueta: 'Asignación familiar', valor: af, formato: 'soles' },
        { etiqueta: `Comisiones (${num(e.comision)}% de ${soles(num(e.ventas))})`, valor: comisiones, formato: 'soles' },
        { etiqueta: 'Horas extra', valor: he, formato: 'soles' },
        { etiqueta: 'Descansos semanales trabajados', valor: desc, formato: 'soles' },
        { etiqueta: 'Feriados trabajados', valor: fer, formato: 'soles' },
      ],
      total: { etiqueta: 'Remuneración bruta del mes', valor: r2(total) },
      notas,
      avisos,
    }
  },
}

// ───────────────────────── Régimen agrario (Ley 31110) ─────────────────────────

export const AGRARIO: DefCalculadora = {
  id: 'agrario',
  nombre: 'Régimen agrario (Ley 31110): remuneración diaria, BETA y EsSalud',
  corto: 'Agrario',
  base: 'Ley 31110, Ley del Régimen Laboral Agrario, y su reglamento (D.S. 005-2021-MIDAGRI). Verifica los porcentajes vigentes.',
  campos: [
    { id: 'rb', etiqueta: 'Remuneración básica diaria (S/)', tipo: 'numero', defecto: r2(PARAMETROS.rmv / 30), paso: 0.01 },
    { id: 'dias', etiqueta: 'Días trabajados en el periodo', tipo: 'numero', defecto: 26, min: 0 },
    { id: 'incluir', etiqueta: 'CTS y gratificaciones incluidas en la remuneración diaria', tipo: 'check', defecto: true },
    { id: 'ctsPct', etiqueta: 'CTS dentro de la remuneración diaria (% de la RB)', tipo: 'numero', defecto: 9.72, paso: 0.01 },
    { id: 'gratiPct', etiqueta: 'Gratificaciones dentro de la remuneración diaria (% de la RB)', tipo: 'numero', defecto: 16.66, paso: 0.01 },
    { id: 'betaPct', etiqueta: 'BETA: bonificación especial por trabajo agrario (% de la RMV)', tipo: 'numero', defecto: 30 },
    campoRMV,
    { id: 'essaludPct', etiqueta: 'Aporte a EsSalud del empleador (%)', tipo: 'numero', defecto: 8, paso: 0.5, ayuda: 'Ley 31110 fijó un aporte que sube por etapas hasta 9%. Revisa el del año.' },
  ],
  calcular(e) {
    const rb = num(e.rb)
    const dias = Math.max(0, num(e.dias))
    const rmv = num(e.rmv, PARAMETROS.rmv)
    const cts = bool(e.incluir) ? (rb * num(e.ctsPct, 9.72)) / 100 : 0
    const grati = bool(e.incluir) ? (rb * num(e.gratiPct, 16.66)) / 100 : 0
    const rd = rb + cts + grati
    const beta = (rmv * num(e.betaPct, 30)) / 100 / 30
    const essalud = (rd * dias * num(e.essaludPct, 8)) / 100
    const notas = [
      'Remuneración diaria (RD) = remuneración básica + CTS (9.72%) + gratificaciones (16.66%), cuando se pagan dentro de la RD.',
      'La BETA (30% de la RMV) no es remuneración: no está afecta a aportes ni a beneficios. Aquí se prorratea por día (÷ 30).',
      'El aporte a EsSalud se calcula sobre la remuneración, sin la BETA. Verifica el porcentaje del año en la norma vigente.',
    ]
    const avisos: string[] = []
    if (rb < rmv / 30) avisos.push(`La remuneración básica diaria es menor que la RMV diaria (${soles(rmv / 30)}).`)
    return {
      filas: [
        seccion('Por día'),
        { etiqueta: 'Remuneración básica diaria', valor: rb, formato: 'soles' },
        { etiqueta: `CTS diaria (${num(e.ctsPct, 9.72)}%)`, valor: cts, formato: 'soles' },
        { etiqueta: `Gratificaciones diarias (${num(e.gratiPct, 16.66)}%)`, valor: grati, formato: 'soles' },
        { etiqueta: 'Remuneración diaria (RD)', valor: rd, formato: 'soles', destacado: true },
        { etiqueta: `BETA diaria (${num(e.betaPct, 30)}% de la RMV ÷ 30)`, valor: beta, formato: 'soles' },
        seccion(`Periodo (${dias} días)`),
        { etiqueta: 'Remuneración del periodo', valor: rd * dias, formato: 'soles' },
        { etiqueta: 'BETA del periodo', valor: beta * dias, formato: 'soles' },
        seccion('Aporte del empleador'),
        { etiqueta: `EsSalud (${num(e.essaludPct, 8)}%)`, valor: essalud, formato: 'soles' },
      ],
      total: { etiqueta: 'A pagar al trabajador antes de ONP/AFP (RD + BETA)', valor: r2((rd + beta) * dias) },
      notas,
      avisos,
    }
  },
}

// ───────────────────────── Indemnización por despido arbitrario ─────────────────────────

export const INDEMNIZACION: DefCalculadora = {
  id: 'indemnizacion',
  nombre: 'Indemnización por despido arbitrario',
  corto: 'Despido arbitrario',
  base: 'TUO del D. Leg. 728 (D.S. 003-97-TR), arts. 38 y 76; TUO de la Ley MYPE (D.S. 013-2013-PRODUCE) para micro y pequeña empresa',
  campos: [
    { id: 'contrato', etiqueta: 'Contrato', tipo: 'select', defecto: 'indeterminado', opciones: [{ valor: 'indeterminado', etiqueta: 'A plazo indeterminado' }, { valor: 'plazo', etiqueta: 'A plazo fijo (sujeto a modalidad)' }] },
    { id: 'regimen', etiqueta: 'Régimen de la empresa', tipo: 'select', defecto: 'general', opciones: REGIMEN_EMPRESA },
    { id: 'rem', etiqueta: 'Remuneración mensual (con asignación familiar y promedio de variables) (S/)', tipo: 'numero', defecto: 3000, paso: 10 },
    { id: 'anios', etiqueta: 'Años completos de servicio', tipo: 'numero', defecto: 3, min: 0, visible: (e: Entradas) => e.contrato !== 'plazo' || e.regimen !== 'general' },
    { id: 'meses', etiqueta: 'Meses adicionales (0 a 11)', tipo: 'numero', defecto: 4, min: 0, max: 11, visible: (e: Entradas) => e.contrato !== 'plazo' || e.regimen !== 'general' },
    { id: 'dias', etiqueta: 'Días adicionales (0 a 29)', tipo: 'numero', defecto: 0, min: 0, max: 29, visible: (e: Entradas) => e.contrato !== 'plazo' || e.regimen !== 'general' },
    { id: 'mesesFaltan', etiqueta: 'Meses que faltaban para terminar el contrato', tipo: 'numero', defecto: 5, min: 0, visible: (e: Entradas) => e.contrato === 'plazo' },
    { id: 'diasFaltan', etiqueta: 'Días adicionales que faltaban (0 a 29)', tipo: 'numero', defecto: 0, min: 0, max: 29, visible: (e: Entradas) => e.contrato === 'plazo' },
  ],
  calcular(e) {
    const rem = num(e.rem)
    const tiempo = Math.max(0, num(e.anios)) + Math.max(0, Math.min(11, num(e.meses))) / 12 + Math.max(0, Math.min(29, num(e.dias))) / 360
    const notas: string[] = [
      'Plazo indeterminado (art. 38): 1.5 remuneraciones por cada año completo; las fracciones se pagan por dozavos (meses) y treintavos (días). Tope: 12 remuneraciones.',
      'Plazo fijo (art. 76): 1.5 remuneraciones por cada mes que faltaba para terminar el contrato, con tope de 12 remuneraciones.',
      'MYPE: microempresa 10 remuneraciones diarias por año (tope 90); pequeña empresa 20 por año (tope 120).',
      'No corresponde durante el periodo de prueba (3 meses en general). La indemnización no está afecta a aportes ni a renta de 5.ª categoría.',
    ]
    const avisos: string[] = []
    let monto = 0
    let tope = 0
    const filas: Fila[] = [{ etiqueta: 'Remuneración mensual', valor: rem, formato: 'soles' }]
    if (e.regimen === 'general') {
      tope = rem * 12
      if (e.contrato === 'plazo') {
        const faltan = Math.max(0, num(e.mesesFaltan)) + Math.max(0, Math.min(29, num(e.diasFaltan))) / 30
        monto = rem * 1.5 * faltan
        filas.push({ etiqueta: 'Meses que faltaban', valor: r2(faltan), formato: 'numero' })
        avisos.push('Contrato a plazo fijo: 1.5 remuneraciones por cada mes que faltaba.')
      } else {
        monto = rem * 1.5 * tiempo
        filas.push({ etiqueta: 'Años de servicio (con fracciones)', valor: r2(tiempo), formato: 'numero' })
      }
    } else {
      const diarias = e.regimen === 'micro' ? 10 : 20
      const max = e.regimen === 'micro' ? 90 : 120
      tope = (rem / 30) * max
      monto = (rem / 30) * diarias * tiempo
      filas.push({ etiqueta: 'Años de servicio (con fracciones)', valor: r2(tiempo), formato: 'numero' })
      avisos.push(`${e.regimen === 'micro' ? 'Microempresa' : 'Pequeña empresa'}: ${diarias} remuneraciones diarias por año, con tope de ${max} remuneraciones diarias.`)
      if (e.contrato === 'plazo') avisos.push('Contrato a plazo fijo en una MYPE: aquí se aplica la regla de la MYPE por año de servicio. Verifica con tu asesor si corresponde otra.')
    }
    const final = Math.min(monto, tope)
    filas.push({ etiqueta: 'Indemnización calculada', valor: monto, formato: 'soles' }, { etiqueta: 'Tope', valor: tope, formato: 'soles' })
    if (monto > tope) avisos.push('El cálculo supera el tope: se paga el tope.')
    return { filas, total: { etiqueta: 'Indemnización a pagar', valor: r2(final) }, notas, avisos }
  },
}

// ───────────────────────── Utilidades ─────────────────────────

const SECTORES_UTILIDADES = [
  { valor: '10', etiqueta: 'Pesqueras, telecomunicaciones, industriales (10%)' },
  { valor: '8', etiqueta: 'Mineras, comercio al por mayor y menor, restaurantes (8%)' },
  { valor: '5', etiqueta: 'Otras actividades (5%)' },
]

export const UTILIDADES: DefCalculadora = {
  id: 'utilidades',
  nombre: 'Participación en las utilidades',
  corto: 'Utilidades',
  base: 'D. Leg. 892 y su reglamento (D.S. 009-98-TR)',
  campos: [
    { id: 'sector', etiqueta: 'Actividad de la empresa', tipo: 'select', defecto: '5', opciones: SECTORES_UTILIDADES },
    { id: 'pct', etiqueta: 'Porcentaje a repartir (%)', tipo: 'numero', defecto: 5, paso: 0.5 },
    { id: 'renta', etiqueta: 'Renta neta del ejercicio, antes de impuestos (S/)', tipo: 'numero', defecto: 1000000, paso: 1000 },
    { id: 'diasTotal', etiqueta: 'Días laborados por todos los trabajadores', tipo: 'numero', defecto: 9000, min: 1 },
    { id: 'diasTrab', etiqueta: 'Días laborados por el trabajador', tipo: 'numero', defecto: 300, min: 0 },
    { id: 'remTotal', etiqueta: 'Remuneraciones pagadas a todos en el año (S/)', tipo: 'numero', defecto: 1200000, paso: 1000 },
    { id: 'remTrab', etiqueta: 'Remuneraciones del trabajador en el año (S/)', tipo: 'numero', defecto: 36000, paso: 100 },
    { id: 'remMensual', etiqueta: 'Remuneración mensual del trabajador al cierre (para el tope) (S/)', tipo: 'numero', defecto: 3000, paso: 10 },
  ],
  alCambiar(campo, e) {
    if (campo === 'sector') return { ...e, pct: Number(e.sector) }
    return e
  },
  calcular(e) {
    const diasTotal = num(e.diasTotal)
    const remTotal = num(e.remTotal)
    if (diasTotal <= 0 || remTotal <= 0) return { filas: [], notas: [], error: 'Los días y las remuneraciones de todos deben ser mayores que cero.' }
    if (num(e.diasTrab) > diasTotal || num(e.remTrab) > remTotal) return { filas: [], notas: [], error: 'Los días o las remuneraciones del trabajador no pueden ser mayores que los de todos.' }
    const repartir = (num(e.renta) * num(e.pct, 5)) / 100
    const porDias = (repartir / 2) * (num(e.diasTrab) / diasTotal)
    const porRem = (repartir / 2) * (num(e.remTrab) / remTotal)
    const total = porDias + porRem
    const tope = num(e.remMensual) * 18
    const final = Math.min(total, tope)
    const notas = [
      'El monto se reparte: 50% según los días laborados y 50% según las remuneraciones de cada trabajador.',
      'Tope: 18 remuneraciones mensuales del trabajador. Lo que sobra va al Fondo Nacional de Capacitación Laboral y Promoción del Empleo y al gobierno regional.',
      'Solo reparten las empresas con más de 20 trabajadores que generan rentas de tercera categoría. Se pagan dentro de los 30 días naturales siguientes al vencimiento del plazo para la declaración jurada anual del impuesto a la renta.',
    ]
    const avisos = total > tope ? ['La participación calculada supera el tope: se paga el tope.'] : []
    return {
      filas: [
        { etiqueta: `Monto a repartir (${num(e.pct, 5)}% de la renta)`, valor: repartir, formato: 'soles' },
        { etiqueta: 'Por días laborados (50%)', valor: porDias, formato: 'soles' },
        { etiqueta: 'Por remuneraciones (50%)', valor: porRem, formato: 'soles' },
        { etiqueta: 'Participación calculada', valor: total, formato: 'soles', destacado: true },
        { etiqueta: 'Tope (18 remuneraciones)', valor: tope, formato: 'soles' },
      ],
      total: { etiqueta: 'Utilidades a pagar', valor: r2(final) },
      notas,
      avisos,
    }
  },
}

// ───────────────────────── Planilla: boleta del mes y costo del empleador ─────────────────────────

export const PLANILLA: DefCalculadora = {
  id: 'planilla',
  nombre: 'Planilla del mes (boleta): ingresos, descuentos, neto, aportes y costo para la empresa',
  corto: 'Planilla / boleta',
  base: 'D.L. 19990 (ONP 13%); TUO de la Ley del SPP (D.S. 054-97-EF) y tasas de la SBS; Ley 26790 (EsSalud 9%); Ley 25129 (asignación familiar); Ley 30334 (gratificaciones); TUO de la Ley MYPE (D.S. 013-2013-PRODUCE). Las tasas de AFP, Vida Ley, SCTR y SIS cambian: escribe las vigentes.',
  campos: [
    { id: 'regimen', etiqueta: 'Régimen de la empresa', tipo: 'select', defecto: 'general', opciones: REGIMEN_EMPRESA },
    { id: 'basico', etiqueta: 'Remuneración básica mensual (S/)', tipo: 'numero', defecto: 3000, paso: 10 },
    { id: 'dias', etiqueta: 'Días laborados y pagados en el mes (de 30)', tipo: 'numero', defecto: 30, min: 0, max: 30, ayuda: 'Las faltas injustificadas no se pagan; vacaciones, feriados y los primeros 20 días de descanso médico sí.' },
    { id: 'af', etiqueta: 'Asignación familiar (10% de la RMV)', tipo: 'check', defecto: false },
    campoRMV,
    { id: 'he', etiqueta: 'Horas extra del mes (S/)', tipo: 'numero', defecto: 0, paso: 10, ayuda: 'Calcúlalas con «Jornada y horas extra» o con el tareo.' },
    { id: 'otros', etiqueta: 'Comisiones, bonos y otros conceptos remunerativos (S/)', tipo: 'numero', defecto: 0, paso: 10 },
    { id: 'grati', etiqueta: 'Este mes se paga gratificación (julio o diciembre)', tipo: 'check', defecto: false },
    { id: 'gratiMonto', etiqueta: 'Gratificación del mes (S/) — 0 = la calcula con el régimen', tipo: 'numero', defecto: 0, paso: 10, visible: (e: Entradas) => bool(e.grati) },
    { id: 'noRem', etiqueta: 'Conceptos no remunerativos (movilidad supeditada, condición de trabajo) (S/)', tipo: 'numero', defecto: 0, paso: 10 },
    {
      id: 'sistema',
      etiqueta: 'Sistema de pensiones',
      tipo: 'select',
      defecto: 'afp',
      opciones: [
        { valor: 'onp', etiqueta: 'ONP' },
        { valor: 'afp', etiqueta: 'AFP' },
        { valor: 'ninguno', etiqueta: 'Sin descuento (pensionista u otro caso)' },
      ],
    },
    { id: 'onpPct', etiqueta: 'ONP (%)', tipo: 'numero', defecto: 13, paso: 0.01, visible: (e: Entradas) => e.sistema === 'onp' },
    { id: 'afpAporte', etiqueta: 'AFP: aporte obligatorio (%)', tipo: 'numero', defecto: 10, paso: 0.01, visible: (e: Entradas) => e.sistema === 'afp' },
    { id: 'afpPrima', etiqueta: 'AFP: prima de seguro (%)', tipo: 'numero', defecto: 1.37, paso: 0.01, visible: (e: Entradas) => e.sistema === 'afp', ayuda: 'La publica la SBS; revisa la vigente.' },
    { id: 'afpComision', etiqueta: 'AFP: comisión sobre el flujo (%) — 0 si es comisión sobre el saldo', tipo: 'numero', defecto: 0, paso: 0.01, visible: (e: Entradas) => e.sistema === 'afp' },
    { id: 'rma', etiqueta: 'Remuneración máxima asegurable para la prima (S/) — 0 = sin tope', tipo: 'numero', defecto: 0, paso: 10, visible: (e: Entradas) => e.sistema === 'afp', ayuda: 'La SBS la publica cada trimestre.' },
    { id: 'quinta', etiqueta: 'Retención de renta de 5.ª categoría del mes (S/)', tipo: 'numero', defecto: 0, paso: 1, ayuda: 'Calcúlala en la calculadora «Renta 5ta».' },
    { id: 'otrosDesc', etiqueta: 'Otros descuentos (adelantos, préstamos, retención judicial) (S/)', tipo: 'numero', defecto: 0, paso: 10 },
    {
      id: 'salud',
      etiqueta: 'Seguro de salud',
      tipo: 'select',
      defecto: 'essalud',
      opciones: [
        { valor: 'essalud', etiqueta: 'EsSalud (9%)' },
        { valor: 'eps', etiqueta: 'EsSalud con EPS (6.75% + 2.25%)' },
        { valor: 'sis', etiqueta: 'SIS (microempresa)' },
      ],
    },
    { id: 'essaludPct', etiqueta: 'EsSalud (%)', tipo: 'numero', defecto: 9, paso: 0.01, visible: (e: Entradas) => e.salud !== 'sis' },
    { id: 'sisMonto', etiqueta: 'Aporte mensual al SIS por trabajador (S/)', tipo: 'numero', defecto: 15, paso: 0.5, visible: (e: Entradas) => e.salud === 'sis', ayuda: 'Microempresa: el empleador paga la mitad del SIS semicontributivo. Verifica el monto vigente.' },
    { id: 'costo', etiqueta: 'Mostrar aportes del empleador, provisiones y costo', tipo: 'check', defecto: true },
    { id: 'vidaLey', etiqueta: 'Seguro Vida Ley (% de la remuneración)', tipo: 'numero', defecto: 0, paso: 0.01, visible: (e: Entradas) => bool(e.costo) },
    { id: 'sctr', etiqueta: 'SCTR salud + pensión (% de la remuneración, actividades de riesgo)', tipo: 'numero', defecto: 0, paso: 0.01, visible: (e: Entradas) => bool(e.costo) },
    { id: 'senati', etiqueta: 'SENATI (% — solo actividades industriales)', tipo: 'numero', defecto: 0, paso: 0.01, visible: (e: Entradas) => bool(e.costo) },
  ],
  calcular(e) {
    const rmv = num(e.rmv, PARAMETROS.rmv)
    const regimen = String(e.regimen ?? 'general')
    const dias = Math.max(0, Math.min(30, num(e.dias, 30)))
    const basicoMes = num(e.basico)
    const basico = (basicoMes * dias) / 30
    const af = bool(e.af) ? rmv * 0.1 : 0
    const he = num(e.he)
    const otros = num(e.otros)
    const noRem = num(e.noRem)
    // gratificación y CTS: general 100%, pequeña 50%, micro no; vacaciones: general 30 días, MYPE 15
    const fBenef = regimen === 'general' ? 1 : regimen === 'pequena' ? 0.5 : 0
    const fVac = regimen === 'general' ? 1 : 0.5
    const tasaBonif = e.salud === 'eps' ? 6.75 : 9
    const rc = basicoMes + af
    const gratiMes = bool(e.grati) ? (num(e.gratiMonto) > 0 ? num(e.gratiMonto) : rc * fBenef) : 0
    const bonifMes = (gratiMes * tasaBonif) / 100
    const afecto = basico + af + he + otros
    const ingresos = afecto + gratiMes + bonifMes + noRem
    const avisos: string[] = []

    const filas: Fila[] = [seccion('Ingresos'), { etiqueta: `Remuneración básica (${dias} días)`, valor: basico, formato: 'soles' }]
    if (af) filas.push({ etiqueta: 'Asignación familiar', valor: af, formato: 'soles' })
    if (he) filas.push({ etiqueta: 'Horas extra', valor: he, formato: 'soles' })
    if (otros) filas.push({ etiqueta: 'Comisiones, bonos y otros remunerativos', valor: otros, formato: 'soles' })
    if (gratiMes) filas.push({ etiqueta: 'Gratificación', valor: gratiMes, formato: 'soles' }, { etiqueta: `Bonificación extraordinaria (${tasaBonif}%)`, valor: bonifMes, formato: 'soles' })
    if (noRem) filas.push({ etiqueta: 'No remunerativos', valor: noRem, formato: 'soles' })
    filas.push({ etiqueta: 'Total ingresos', valor: ingresos, formato: 'soles', destacado: true })

    filas.push(seccion('Descuentos del trabajador'))
    let pension = 0
    if (e.sistema === 'onp') {
      pension = (afecto * num(e.onpPct, 13)) / 100
      filas.push({ etiqueta: `ONP (${num(e.onpPct, 13)}%)`, valor: pension, formato: 'soles' })
    } else if (e.sistema === 'afp') {
      const aporte = (afecto * num(e.afpAporte, 10)) / 100
      const basePrima = num(e.rma) > 0 ? Math.min(afecto, num(e.rma)) : afecto
      const prima = (basePrima * num(e.afpPrima, 1.37)) / 100
      const comision = (afecto * num(e.afpComision)) / 100
      pension = aporte + prima + comision
      filas.push({ etiqueta: `AFP aporte obligatorio (${num(e.afpAporte, 10)}%)`, valor: aporte, formato: 'soles' }, { etiqueta: `AFP prima de seguro (${num(e.afpPrima, 1.37)}%)`, valor: prima, formato: 'soles' })
      if (comision) filas.push({ etiqueta: `AFP comisión sobre el flujo (${num(e.afpComision)}%)`, valor: comision, formato: 'soles' })
      if (num(e.rma) > 0 && afecto > num(e.rma)) avisos.push(`La prima de seguro se calcula solo hasta la remuneración máxima asegurable (${soles(num(e.rma))}).`)
    }
    const quinta = num(e.quinta)
    const otrosDesc = num(e.otrosDesc)
    if (quinta) filas.push({ etiqueta: 'Renta de 5.ª categoría', valor: quinta, formato: 'soles' })
    if (otrosDesc) filas.push({ etiqueta: 'Otros descuentos', valor: otrosDesc, formato: 'soles' })
    const descuentos = pension + quinta + otrosDesc
    filas.push({ etiqueta: 'Total descuentos', valor: descuentos, formato: 'soles', destacado: true })
    const neto = ingresos - descuentos
    filas.push({ etiqueta: 'Neto a pagar', valor: neto, formato: 'soles', destacado: true })

    if (bool(e.costo)) {
      filas.push(seccion('Aportes del empleador'))
      let salud = 0
      if (e.salud === 'sis') {
        salud = num(e.sisMonto, 15)
        filas.push({ etiqueta: 'SIS (aporte del empleador)', valor: salud, formato: 'soles' })
        if (regimen !== 'micro') avisos.push('El SIS semicontributivo es para trabajadores de microempresa; en otro régimen corresponde EsSalud.')
      } else {
        const base = Math.max(afecto, rmv)
        if (afecto < rmv) avisos.push(`EsSalud: la remuneración afecta es menor que la RMV; se aporta sobre la RMV (${soles(rmv)}).`)
        salud = (base * num(e.essaludPct, 9)) / 100
        if (e.salud === 'eps') {
          const eps = (salud * 25) / 100
          filas.push({ etiqueta: 'EsSalud (6.75% de la base)', valor: salud - eps, formato: 'soles' }, { etiqueta: 'EPS (2.25% de la base, como crédito)', valor: eps, formato: 'soles' })
        } else filas.push({ etiqueta: `EsSalud (${num(e.essaludPct, 9)}%)`, valor: salud, formato: 'soles' })
      }
      const vida = (afecto * num(e.vidaLey)) / 100
      const sctr = (afecto * num(e.sctr)) / 100
      const senati = (afecto * num(e.senati)) / 100
      if (vida) filas.push({ etiqueta: `Seguro Vida Ley (${num(e.vidaLey)}%)`, valor: vida, formato: 'soles' })
      if (sctr) filas.push({ etiqueta: `SCTR (${num(e.sctr)}%)`, valor: sctr, formato: 'soles' })
      if (senati) filas.push({ etiqueta: `SENATI (${num(e.senati)}%)`, valor: senati, formato: 'soles' })
      const aportes = salud + vida + sctr + senati
      filas.push({ etiqueta: 'Total aportes del empleador', valor: aportes, formato: 'soles', destacado: true })

      filas.push(seccion('Provisiones del mes'))
      const pGrati = (rc * fBenef) / 6
      const pBonif = (pGrati * tasaBonif) / 100
      const pCts = ((rc + (rc * fBenef) / 6) / 12) * fBenef
      const pVac = (rc * fVac) / 12
      filas.push(
        { etiqueta: 'Gratificaciones (1/6)', valor: pGrati, formato: 'soles' },
        { etiqueta: `Bonificación extraordinaria (${tasaBonif}%)`, valor: pBonif, formato: 'soles' },
        { etiqueta: 'CTS ((RC + 1/6 de gratificación) ÷ 12)', valor: pCts, formato: 'soles' },
        { etiqueta: 'Vacaciones (1/12)', valor: pVac, formato: 'soles' },
      )
      const provisiones = pGrati + pBonif + pCts + pVac
      filas.push({ etiqueta: 'Total provisiones', valor: provisiones, formato: 'soles', destacado: true })
      const costo = afecto + noRem + aportes + provisiones
      filas.push(seccion('Costo laboral'), { etiqueta: 'Costo mensual para la empresa', valor: costo, formato: 'soles', destacado: true })
      if (gratiMes) avisos.push('El costo no vuelve a sumar la gratificación pagada este mes: ya está en las provisiones.')
    }
    if (regimen === 'micro' && bool(e.grati) && !num(e.gratiMonto)) avisos.push('Microempresa: no corresponde gratificación.')
    if (basicoMes < rmv) avisos.push(`La remuneración básica es menor que la RMV (${soles(rmv)}) para una jornada completa.`)
    if (dias < 30) avisos.push('Con menos de 30 días (ingreso, cese o faltas), revisa la base mínima de EsSalud y la asignación familiar que correspondan.')
    return {
      filas,
      total: { etiqueta: 'Neto a pagar al trabajador', valor: r2(neto) },
      notas: [
        'Boleta: los ingresos afectos (básico, asignación familiar, horas extra, comisiones) son la base de ONP/AFP y de EsSalud. La gratificación y su bonificación no están afectas a aportes (Ley 30334); los conceptos no remunerativos, tampoco.',
        'ONP: 13%. AFP: aporte 10% + prima de seguro (hasta la remuneración máxima asegurable) + comisión sobre el flujo si corresponde. Las tasas de cada AFP las publica la SBS.',
        'EsSalud: 9% a cargo del empleador, con base mínima la RMV. Con EPS: 6.75% a EsSalud y 2.25% a la EPS. Microempresa: puede afiliar a sus trabajadores al SIS.',
        'Provisiones del régimen general: gratificación 1/6 de la remuneración computable (básico + asignación familiar), bonificación 9% de ella, CTS (RC + 1/6 de la gratificación) ÷ 12 y vacaciones 1/12. Pequeña empresa: la mitad. Microempresa: solo vacaciones (15 días).',
      ],
      avisos,
    }
  },
}

// ───────────────────────── Subsidios de EsSalud ─────────────────────────

export const SUBSIDIOS: DefCalculadora = {
  id: 'subsidios',
  nombre: 'Subsidios de EsSalud: incapacidad temporal y maternidad',
  corto: 'Subsidios',
  base: 'Ley 26790, art. 12 (modificado por la Ley 28791), y su reglamento (D.S. 009-97-SA); Ley 30367 (98 días de descanso por maternidad)',
  campos: [
    { id: 'tipo', etiqueta: 'Subsidio', tipo: 'select', defecto: 'incapacidad', opciones: [{ valor: 'incapacidad', etiqueta: 'Incapacidad temporal (descanso médico)' }, { valor: 'maternidad', etiqueta: 'Maternidad (pre y posnatal)' }] },
    { id: 'total12', etiqueta: 'Suma de las remuneraciones de los últimos meses (S/)', tipo: 'numero', defecto: 36000, paso: 100 },
    { id: 'meses', etiqueta: 'Meses que suma ese total (12, o menos si aportaste menos)', tipo: 'numero', defecto: 12, min: 1, max: 12 },
    { id: 'dias', etiqueta: 'Días de descanso', tipo: 'numero', defecto: 30, min: 0 },
    { id: 'previos', etiqueta: 'Días de incapacidad que ya tuviste este año', tipo: 'numero', defecto: 0, min: 0, visible: (e: Entradas) => e.tipo !== 'maternidad' },
  ],
  alCambiar(campo, e) {
    if (campo === 'tipo') return { ...e, dias: e.tipo === 'maternidad' ? 98 : 30 }
    return e
  },
  calcular(e) {
    const meses = Math.max(1, Math.min(12, num(e.meses, 12)))
    const diario = num(e.total12) / (meses * 30)
    const dias = Math.max(0, num(e.dias))
    let empleador = 0
    let subsidiados = dias
    const notas = [
      'Subsidio diario = promedio de las remuneraciones de los últimos 12 meses consecutivos ÷ 30 (con 12 meses: total ÷ 360). Si aportaste menos meses, se promedian los que tengas.',
      'Incapacidad temporal: los primeros 20 días del año los paga el empleador como remuneración; desde el día 21, el subsidio de EsSalud (el empleador lo paga y luego pide el reembolso).',
      'Maternidad: 98 días (49 antes y 49 después del parto; se pueden acumular), pagados como subsidio de EsSalud.',
      'Requisitos (aportes previos, vínculo laboral) y topes: revisa las normas de EsSalud vigentes.',
    ]
    if (e.tipo !== 'maternidad') {
      const quedan = Math.max(0, 20 - Math.max(0, num(e.previos)))
      empleador = Math.min(dias, quedan)
      subsidiados = dias - empleador
    }
    const avisos = [`Promedio de ${meses} mes(es): ${soles(num(e.total12))} ÷ ${meses * 30} días.`]
    return {
      filas: [
        { etiqueta: 'Subsidio diario', valor: diario, formato: 'soles' },
        { etiqueta: 'Días a cargo del empleador', valor: empleador, formato: 'numero' },
        { etiqueta: 'Remuneración que paga el empleador esos días (referencial, con el promedio)', valor: diario * empleador, formato: 'soles' },
        { etiqueta: 'Días subsidiados por EsSalud', valor: subsidiados, formato: 'numero', destacado: true },
      ],
      total: { etiqueta: 'Subsidio de EsSalud', valor: r2(diario * subsidiados) },
      notas,
      avisos,
    }
  },
}

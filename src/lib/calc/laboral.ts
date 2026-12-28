import { evaluar, leerVariables } from './formula'
import { PARAMETROS, RMV_POR_FECHA, bool, campoRMV, num, r2, soles } from './parametros'
import { AGRARIO, COMERCIO, CONVENIO, INDEMNIZACION, JORNADA_ATIPICA, PLANILLA, SALUD, SUBSIDIOS, TAREO, UTILIDADES } from './sectores'

export { PARAMETROS, r2, soles }

/**
 * Calculadoras laborales de Perú. Los parámetros (UIT, RMV, jornales, tasas)
 * son editables: verifica siempre la norma o el convenio vigente.
 *   UIT 2026 = S/ 5 500 (D.S. 301-2025-EF)
 *   RMV = S/ 1 230 (D.S. 015-2026-TR, desde el 1-10-2026); antes, S/ 1 130 (D.S. 006-2024-TR, desde el 1-1-2025)
 *   Jornales de construcción civil 2026 (convenio FTCCP–CAPECO firmado el 5-12-2025):
 *   operario S/ 89.30, oficial S/ 69.75, peón S/ 62.80
 */
export type Valor = number | string | boolean
export type Entradas = Record<string, Valor>

export interface Campo {
  id: string
  etiqueta: string
  tipo: 'numero' | 'select' | 'check' | 'texto' | 'area'
  defecto: Valor
  opciones?: { valor: string; etiqueta: string }[]
  paso?: number
  min?: number
  max?: number
  ayuda?: string
  /** solo se muestra si la condición se cumple */
  visible?: (e: Entradas) => boolean
}

export interface Fila {
  etiqueta: string
  valor: number | string
  formato?: 'soles' | 'numero' | 'pct' | 'texto'
  destacado?: boolean
  /** «seccion»: rótulo de un bloque de la boleta (INGRESOS, DESCUENTOS…), sin monto */
  tipo?: 'seccion'
}

export interface Resultado {
  filas: Fila[]
  total?: { etiqueta: string; valor: number }
  /** Notas fijas de la calculadora (fórmula, norma): en la hoja quedan como texto editable. */
  notas: string[]
  /** Avisos que dependen de los datos (topes superados, mínimos no cumplidos…): se recalculan. */
  avisos?: string[]
  error?: string
}

export interface DefCalculadora {
  id: string
  nombre: string
  corto: string
  base: string
  campos: Campo[]
  /** Grupo en el que aparece en la lista (beneficios, planilla, jornada, sectores…). */
  grupo?: string
  /** al cambiar un campo se pueden ajustar otros (p. ej. preset de categoría) */
  alCambiar?: (campo: string, e: Entradas) => Entradas
  calcular: (e: Entradas) => Resultado
}

/** Rótulo de un bloque de la boleta (INGRESOS, DESCUENTOS…). */
export const seccion = (etiqueta: string): Fila => ({ etiqueta, valor: '', tipo: 'seccion' })

const REGIMEN_EMPRESA = [
  { valor: 'general', etiqueta: 'Régimen general' },
  { valor: 'pequena', etiqueta: 'Pequeña empresa (REMYPE)' },
  { valor: 'micro', etiqueta: 'Microempresa (REMYPE)' },
]

const campoAF: Campo = { id: 'af', etiqueta: 'Asignación familiar (10% de la RMV)', tipo: 'check', defecto: false }

function remComputable(e: Entradas, conSextoGrati = false) {
  const basico = num(e.basico)
  const af = bool(e.af) ? (num(e.rmv, PARAMETROS.rmv) * PARAMETROS.asignacionFamiliarPct) / 100 : 0
  const variables = num(e.variables)
  const sexto = conSextoGrati ? num(e.grati) / 6 : 0
  return { basico, af, variables, sexto, total: basico + af + variables + sexto }
}

// ───────────────────────── CTS ─────────────────────────
export const CTS: DefCalculadora = {
  id: 'cts',
  nombre: 'CTS — Compensación por Tiempo de Servicios',
  corto: 'CTS',
  base: 'TUO del D. Leg. 650 (D.S. 001-97-TR) y su reglamento',
  campos: [
    { id: 'periodo', etiqueta: 'Depósito', tipo: 'select', defecto: 'mayo', opciones: [{ valor: 'mayo', etiqueta: 'Mayo (noviembre – abril)' }, { valor: 'noviembre', etiqueta: 'Noviembre (mayo – octubre)' }] },
    { id: 'regimen', etiqueta: 'Régimen de la empresa', tipo: 'select', defecto: 'general', opciones: REGIMEN_EMPRESA },
    { id: 'basico', etiqueta: 'Remuneración básica (S/)', tipo: 'numero', defecto: 2500, paso: 10 },
    campoAF,
    campoRMV,
    { id: 'variables', etiqueta: 'Promedio de conceptos variables regulares (HE, comisiones) (S/)', tipo: 'numero', defecto: 0, paso: 10, ayuda: 'Solo si se percibieron al menos 3 meses en el semestre.' },
    { id: 'grati', etiqueta: 'Gratificación del semestre (S/) — se suma 1/6', tipo: 'numero', defecto: 2500, paso: 10 },
    { id: 'meses', etiqueta: 'Meses completos laborados (0 a 6)', tipo: 'numero', defecto: 6, min: 0, max: 6 },
    { id: 'dias', etiqueta: 'Días adicionales (0 a 29)', tipo: 'numero', defecto: 0, min: 0, max: 29 },
    { id: 'faltas', etiqueta: 'Faltas injustificadas (días a descontar)', tipo: 'numero', defecto: 0, min: 0 },
  ],
  calcular(e) {
    const rc = remComputable(e, true)
    let totalDias = Math.max(0, Math.min(6, num(e.meses)) * 30 + Math.max(0, Math.min(29, num(e.dias))) - Math.max(0, num(e.faltas)))
    totalDias = Math.min(totalDias, 180)
    const meses = Math.floor(totalDias / 30)
    const dias = totalDias % 30
    const porMeses = (rc.total / 12) * meses
    const porDias = (rc.total / 360) * dias
    let cts = porMeses + porDias
    const avisos: string[] = []
    if (e.regimen === 'pequena') {
      cts = cts / 2
      avisos.push('Pequeña empresa: 15 remuneraciones diarias por año (50% del régimen general).')
    } else if (e.regimen === 'micro') {
      cts = 0
      avisos.push('Microempresa: no corresponde CTS.')
    }
    avisos.push(e.periodo === 'mayo' ? 'Periodo computable: 1 de noviembre al 30 de abril. Depósito hasta el 15 de mayo.' : 'Periodo computable: 1 de mayo al 31 de octubre. Depósito hasta el 15 de noviembre.')
    if (totalDias === 0) avisos.push('Sin días computables en el semestre: no hay CTS que depositar.')
    return {
      filas: [
        { etiqueta: 'Remuneración básica', valor: rc.basico, formato: 'soles' },
        { etiqueta: 'Asignación familiar', valor: rc.af, formato: 'soles' },
        { etiqueta: 'Promedio variables', valor: rc.variables, formato: 'soles' },
        { etiqueta: '1/6 de la gratificación', valor: rc.sexto, formato: 'soles' },
        { etiqueta: 'Remuneración computable (RC)', valor: rc.total, formato: 'soles', destacado: true },
        { etiqueta: `Por ${meses} mes(es)`, valor: porMeses, formato: 'soles' },
        { etiqueta: `Por ${dias} día(s)`, valor: porDias, formato: 'soles' },
      ],
      total: { etiqueta: 'CTS a depositar', valor: r2(cts) },
      notas: [
        'Fórmula: (RC ÷ 12 × meses) + (RC ÷ 360 × días). RC = básico + asignación familiar + promedio de variables regulares + 1/6 de la gratificación del semestre.',
        'Variables regulares: las percibidas al menos 3 meses en el semestre. Las faltas injustificadas se descuentan a razón de un treintavo por día.',
        'Pequeña empresa: 50% (15 remuneraciones diarias por año). Microempresa: no corresponde.',
      ],
      avisos,
    }
  },
}

// ───────────────────────── Gratificación ─────────────────────────
export const GRATIFICACION: DefCalculadora = {
  id: 'gratificacion',
  nombre: 'Gratificación de julio o diciembre + bonificación extraordinaria',
  corto: 'Gratificación',
  base: 'Ley 27735, D.S. 005-2002-TR y Ley 30334 (bonificación extraordinaria)',
  campos: [
    { id: 'periodo', etiqueta: 'Gratificación', tipo: 'select', defecto: 'julio', opciones: [{ valor: 'julio', etiqueta: 'Fiestas Patrias (enero – junio)' }, { valor: 'diciembre', etiqueta: 'Navidad (julio – diciembre)' }] },
    { id: 'regimen', etiqueta: 'Régimen de la empresa', tipo: 'select', defecto: 'general', opciones: REGIMEN_EMPRESA },
    { id: 'basico', etiqueta: 'Remuneración básica (S/)', tipo: 'numero', defecto: 2500, paso: 10 },
    campoAF,
    campoRMV,
    { id: 'variables', etiqueta: 'Promedio de conceptos variables regulares (S/)', tipo: 'numero', defecto: 0, paso: 10 },
    { id: 'meses', etiqueta: 'Meses calendario completos laborados en el semestre (0 a 6)', tipo: 'numero', defecto: 6, min: 0, max: 6 },
    { id: 'salud', etiqueta: 'Seguro de salud', tipo: 'select', defecto: 'essalud', opciones: [{ valor: 'essalud', etiqueta: 'EsSalud (bonificación 9%)' }, { valor: 'eps', etiqueta: 'EPS (bonificación 6.75%)' }] },
  ],
  calcular(e) {
    const rc = remComputable(e)
    const meses = Math.max(0, Math.min(6, Math.floor(num(e.meses))))
    let grati = (rc.total / 6) * meses
    const avisos: string[] = []
    if (e.regimen === 'pequena') {
      grati /= 2
      avisos.push('Pequeña empresa: media remuneración por gratificación.')
    } else if (e.regimen === 'micro') {
      grati = 0
      avisos.push('Microempresa: no corresponde gratificación.')
    }
    const tasa = e.salud === 'eps' ? 6.75 : 9
    const bonif = (grati * tasa) / 100
    if (meses < 6) avisos.push(`Semestre incompleto: ${meses} mes(es) completo(s). Si el trabajador cesó, es gratificación trunca.`)
    return {
      filas: [
        { etiqueta: 'Remuneración computable', valor: rc.total, formato: 'soles' },
        { etiqueta: `Meses computables`, valor: meses, formato: 'numero' },
        { etiqueta: 'Gratificación', valor: grati, formato: 'soles', destacado: true },
        { etiqueta: `Bonificación extraordinaria (${tasa}%)`, valor: bonif, formato: 'soles' },
      ],
      total: { etiqueta: 'Total a pagar', valor: r2(grati + bonif) },
      notas: [
        'Fórmula: RC ÷ 6 × meses calendario completos del semestre. Se paga en la primera quincena de julio y de diciembre.',
        'Bonificación extraordinaria (Ley 30334): 9% de la gratificación si el seguro es EsSalud, 6.75% si es EPS.',
        'Gratificación y bonificación no están afectas a EsSalud ni a ONP/AFP (Ley 30334), pero sí a la retención de renta de 5.ª categoría y a descuentos de ley (por ejemplo, judiciales) o autorizados por el trabajador.',
        'Pequeña empresa: media remuneración. Microempresa: no corresponde.',
      ],
      avisos,
    }
  },
}

// ───────────────────────── Vacaciones ─────────────────────────
export const VACACIONES: DefCalculadora = {
  id: 'vacaciones',
  nombre: 'Vacaciones truncas, no gozadas e indemnización vacacional',
  corto: 'Vacaciones',
  base: 'D. Leg. 713 y D.S. 012-92-TR',
  campos: [
    { id: 'regimen', etiqueta: 'Régimen de la empresa', tipo: 'select', defecto: 'general', opciones: REGIMEN_EMPRESA },
    { id: 'basico', etiqueta: 'Remuneración básica (S/)', tipo: 'numero', defecto: 2500, paso: 10 },
    campoAF,
    campoRMV,
    { id: 'variables', etiqueta: 'Promedio de conceptos variables regulares (S/)', tipo: 'numero', defecto: 0, paso: 10 },
    { id: 'meses', etiqueta: 'Meses del récord trunco (0 a 11)', tipo: 'numero', defecto: 5, min: 0, max: 11 },
    { id: 'dias', etiqueta: 'Días del récord trunco (0 a 29)', tipo: 'numero', defecto: 0, min: 0, max: 29 },
    { id: 'pendientes', etiqueta: 'Periodos ganados aún no vencidos (sin indemnización)', tipo: 'numero', defecto: 0, min: 0, ayuda: 'Ya cumpliste el año de servicios pero aún estás dentro del año siguiente para gozarlos.' },
    { id: 'vencidos', etiqueta: 'Periodos vencidos no gozados (con indemnización)', tipo: 'numero', defecto: 0, min: 0 },
  ],
  calcular(e) {
    const rc = remComputable(e)
    const factor = e.regimen === 'micro' || e.regimen === 'pequena' ? 0.5 : 1
    const meses = Math.max(0, Math.min(11, num(e.meses)))
    const dias = Math.max(0, Math.min(29, num(e.dias)))
    const truncas = ((rc.total / 12) * meses + (rc.total / 360) * dias) * factor
    const vencidos = Math.max(0, Math.floor(num(e.vencidos)))
    const pendientes = Math.max(0, Math.floor(num(e.pendientes)))
    const porPendientes = rc.total * factor * pendientes
    const noGozadas = rc.total * factor * vencidos
    const indemnizacion = rc.total * factor * vencidos
    const avisos: string[] = []
    if (factor < 1) avisos.push('REMYPE: 15 días de vacaciones por año (50%), también para la indemnización.')
    // el mes mínimo es de servicios con el empleador (no del récord trunco)
    const menosDeUnMes = meses === 0 && pendientes === 0 && vencidos === 0
    if (menosDeUnMes && dias > 0) avisos.push('Con menos de un mes de servicios en total no corresponde récord trunco.')
    const truncasFinal = menosDeUnMes ? 0 : truncas
    return {
      filas: [
        { etiqueta: 'Remuneración computable', valor: rc.total, formato: 'soles' },
        { etiqueta: 'Vacaciones truncas', valor: truncasFinal, formato: 'soles', destacado: true },
        { etiqueta: `Vacaciones ganadas no gozadas (${pendientes})`, valor: porPendientes, formato: 'soles' },
        { etiqueta: `Vacaciones vencidas no gozadas (${vencidos})`, valor: noGozadas, formato: 'soles' },
        { etiqueta: 'Indemnización vacacional', valor: indemnizacion, formato: 'soles' },
      ],
      total: { etiqueta: 'Total', valor: r2(truncasFinal + porPendientes + noGozadas + indemnizacion) },
      notas: [
        'Vacaciones truncas: RC ÷ 12 × meses + RC ÷ 360 × días del récord incompleto (se requiere haber trabajado al menos un mes para el empleador).',
        'Periodo vencido (no gozado dentro del año siguiente): una remuneración por el descanso no gozado y otra como indemnización (art. 23 del D. Leg. 713); la remuneración por el trabajo realizado ya se pagó en su mes.',
        'La indemnización vacacional no está afecta a aportes ni a tributos.',
        'REMYPE (micro y pequeña empresa): 15 días por año, la mitad del régimen general.',
      ],
      avisos,
    }
  },
}

// ───────────────────────── Renta de quinta categoría ─────────────────────────
export const TRAMOS_5TA = [
  { hastaUit: 5, tasa: 8 },
  { hastaUit: 20, tasa: 14 },
  { hastaUit: 35, tasa: 17 },
  { hastaUit: 45, tasa: 20 },
  { hastaUit: Infinity, tasa: 30 },
]

export function impuestoAnual5ta(rentaNeta: number, uit: number): { impuesto: number; detalle: { tramo: string; base: number; tasa: number; impuesto: number }[] } {
  let resto = Math.max(0, rentaNeta)
  let desde = 0
  let impuesto = 0
  const detalle: { tramo: string; base: number; tasa: number; impuesto: number }[] = []
  for (const t of TRAMOS_5TA) {
    const tope = t.hastaUit === Infinity ? Infinity : t.hastaUit * uit
    const base = Math.min(resto, tope - desde)
    if (base <= 0) break
    const imp = (base * t.tasa) / 100
    detalle.push({ tramo: t.hastaUit === Infinity ? `Más de 45 UIT` : `Hasta ${t.hastaUit} UIT`, base, tasa: t.tasa, impuesto: imp })
    impuesto += imp
    resto -= base
    desde = tope
  }
  return { impuesto, detalle }
}

/** Divisor y retenciones a restar según el mes (art. 40 del Reglamento de la LIR). */
export function retencionMensual5ta(impuestoAnual: number, mes: number, retencionesPrevias: number): number {
  const m = Math.max(1, Math.min(12, Math.floor(mes)))
  if (m <= 3) return impuestoAnual / 12
  if (m === 4) return Math.max(0, impuestoAnual - retencionesPrevias) / 9
  if (m <= 7) return Math.max(0, impuestoAnual - retencionesPrevias) / 8
  if (m === 8) return Math.max(0, impuestoAnual - retencionesPrevias) / 5
  if (m <= 11) return Math.max(0, impuestoAnual - retencionesPrevias) / 4
  return Math.max(0, impuestoAnual - retencionesPrevias)
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre']

export const QUINTA: DefCalculadora = {
  id: 'quinta',
  nombre: 'Renta de 5ta categoría — proyección y retención mensual',
  corto: 'Renta 5ta',
  base: 'TUO de la Ley del Impuesto a la Renta (arts. 34, 46, 53 y 75) y art. 40 del Reglamento',
  campos: [
    { id: 'uit', etiqueta: 'UIT del ejercicio (S/)', tipo: 'numero', defecto: PARAMETROS.uit, paso: 50, ayuda: 'UIT 2026: S/ 5 500 (D.S. 301-2025-EF).' },
    { id: 'mes', etiqueta: 'Mes de la retención', tipo: 'select', defecto: '1', opciones: MESES.map((m, i) => ({ valor: String(i + 1), etiqueta: m })) },
    { id: 'sueldo', etiqueta: 'Remuneración mensual (S/)', tipo: 'numero', defecto: 6000, paso: 50 },
    { id: 'percibidas', etiqueta: 'Remuneraciones ya percibidas en meses anteriores (S/)', tipo: 'numero', defecto: 0, paso: 50, ayuda: 'Incluye gratificaciones y bonos ya pagados en el año.' },
    { id: 'gratisPend', etiqueta: 'Gratificaciones por percibir en el año (n.º de sueldos)', tipo: 'numero', defecto: 2, min: 0, max: 2 },
    { id: 'bonif', etiqueta: 'Sumar bonificación extraordinaria (9%) a las gratificaciones', tipo: 'check', defecto: true },
    { id: 'otros', etiqueta: 'Otros ingresos de 5ta del año (bonos, utilidades) (S/)', tipo: 'numero', defecto: 0, paso: 50 },
    { id: 'gastos', etiqueta: 'Deducción adicional por gastos (hasta 3 UIT) (S/) — solo para estimar el impuesto anual', tipo: 'numero', defecto: 0, paso: 50, ayuda: 'El empleador no la descuenta en las retenciones: se aplica en la declaración anual del trabajador.' },
    { id: 'retenidas', etiqueta: 'Retenciones ya efectuadas en el año (S/)', tipo: 'numero', defecto: 0, paso: 10 },
  ],
  calcular(e) {
    const uit = num(e.uit, PARAMETROS.uit) || PARAMETROS.uit
    const mes = Math.max(1, Math.min(12, Math.floor(num(e.mes, 1))))
    const sueldo = num(e.sueldo)
    const mesesRestantes = 12 - mes + 1
    const proyectadas = sueldo * mesesRestantes
    const gratis = sueldo * Math.max(0, Math.min(2, num(e.gratisPend)))
    const bonif = bool(e.bonif) ? gratis * 0.09 : 0
    const bruta = proyectadas + num(e.percibidas) + gratis + bonif + num(e.otros)
    const deduccion7 = 7 * uit
    const gastos = Math.min(Math.max(0, num(e.gastos)), 3 * uit)
    // la retención mensual se calcula solo con las 7 UIT; las 3 UIT adicionales van en la declaración anual
    const netaRet = Math.max(0, bruta - deduccion7)
    const neta = Math.max(0, bruta - deduccion7 - gastos)
    const { impuesto, detalle } = impuestoAnual5ta(neta, uit)
    const impuestoRet = gastos > 0 ? impuestoAnual5ta(netaRet, uit).impuesto : impuesto
    const retencion = retencionMensual5ta(impuestoRet, mes, num(e.retenidas))
    const divisor = mes <= 3 ? 12 : mes === 4 ? 9 : mes <= 7 ? 8 : mes === 8 ? 5 : mes <= 11 ? 4 : 1
    return {
      filas: [
        { etiqueta: `Remuneraciones proyectadas (${mesesRestantes} meses)`, valor: proyectadas, formato: 'soles' },
        { etiqueta: 'Remuneraciones percibidas', valor: num(e.percibidas), formato: 'soles' },
        { etiqueta: 'Gratificaciones por percibir', valor: gratis, formato: 'soles' },
        { etiqueta: 'Bonificación extraordinaria', valor: bonif, formato: 'soles' },
        { etiqueta: 'Otros ingresos', valor: num(e.otros), formato: 'soles' },
        { etiqueta: 'Renta bruta anual proyectada', valor: bruta, formato: 'soles', destacado: true },
        { etiqueta: 'Deducción 7 UIT', valor: -deduccion7, formato: 'soles' },
        { etiqueta: 'Deducción por gastos (hasta 3 UIT)', valor: -gastos, formato: 'soles' },
        { etiqueta: 'Renta neta anual', valor: neta, formato: 'soles', destacado: true },
        ...detalle.map((d) => ({ etiqueta: `${d.tramo} al ${d.tasa}%`, valor: d.impuesto, formato: 'soles' as const })),
        { etiqueta: 'Impuesto anual proyectado', valor: impuesto, formato: 'soles', destacado: true },
        ...(gastos > 0 ? [{ etiqueta: 'Impuesto que usa el empleador (solo 7 UIT)', valor: impuestoRet, formato: 'soles' as const }] : []),
        { etiqueta: `Divisor del mes (${MESES[mes - 1]})`, valor: mes === 12 ? 'Regularización' : divisor, formato: mes === 12 ? 'texto' : 'numero' },
      ],
      total: { etiqueta: `Retención de ${MESES[mes - 1].toLowerCase()}`, valor: r2(retencion) },
      notas: [
        'Renta bruta proyectada = remuneración del mes × meses que faltan (incluido el mes) + lo ya percibido + gratificaciones y bonificación por percibir + otros ingresos de 5.ª.',
        'Tramos: hasta 5 UIT 8%, más de 5 hasta 20 UIT 14%, más de 20 hasta 35 UIT 17%, más de 35 hasta 45 UIT 20%, más de 45 UIT 30%.',
        'Enero a marzo: impuesto ÷ 12. Abril: (impuesto − retenciones) ÷ 9. Mayo a julio: ÷ 8. Agosto: ÷ 5. Setiembre a noviembre: ÷ 4. Diciembre: regularización.',
        'Los ingresos extraordinarios (bonos, utilidades, reintegros) se retienen además en el mes en que se pagan: aquí se suman a la proyección del año.',
      ],
      avisos: gastos > 0 ? ['La deducción de hasta 3 UIT baja tu impuesto anual, pero no la retención mensual: la diferencia se recupera en la declaración anual.'] : [],
    }
  },
}

// ───────────────────────── Construcción civil: BUC ─────────────────────────
export const PRESETS_CONSTRUCCION: Record<string, { etiqueta: string; jornal: number; bucPct: number }> = {
  operario: { etiqueta: 'Operario', jornal: 89.3, bucPct: 32 },
  oficial: { etiqueta: 'Oficial', jornal: 69.75, bucPct: 30 },
  peon: { etiqueta: 'Peón', jornal: 62.8, bucPct: 30 },
}

export const BUC: DefCalculadora = {
  id: 'buc',
  nombre: 'Construcción civil — BUC, movilidad y CONAFOVICER',
  corto: 'BUC',
  base: 'Convenio colectivo FTCCP – CAPECO 2025-2026 (jornales 2026). Valores referenciales, verifica el convenio vigente.',
  campos: [
    { id: 'categoria', etiqueta: 'Categoría', tipo: 'select', defecto: 'operario', opciones: Object.entries(PRESETS_CONSTRUCCION).map(([k, v]) => ({ valor: k, etiqueta: v.etiqueta })) },
    { id: 'jornal', etiqueta: 'Jornal básico diario (S/)', tipo: 'numero', defecto: 89.3, paso: 0.05 },
    { id: 'dias', etiqueta: 'Días laborados', tipo: 'numero', defecto: 24, min: 0, max: 31 },
    { id: 'bucPct', etiqueta: 'BUC (% del jornal básico)', tipo: 'numero', defecto: 32, paso: 0.5 },
    { id: 'movilidad', etiqueta: 'Bonificación por movilidad por día (S/)', tipo: 'numero', defecto: 8, paso: 0.1 },
    { id: 'herramientas', etiqueta: 'Otros conceptos diarios (herramientas, etc.) (S/)', tipo: 'numero', defecto: 0, paso: 0.1 },
    { id: 'altura', etiqueta: 'Bonificación por altura (8% del jornal, 2026)', tipo: 'check', defecto: false },
    { id: 'conafoPct', etiqueta: 'CONAFOVICER (% del jornal básico, descuento)', tipo: 'numero', defecto: 2, paso: 0.1 },
    { id: 'provisiones', etiqueta: 'Mostrar provisiones (CTS 15%, vacaciones 10%)', tipo: 'check', defecto: true },
  ],
  alCambiar(campo, e) {
    if (campo === 'categoria') {
      const p = PRESETS_CONSTRUCCION[String(e.categoria)] ?? PRESETS_CONSTRUCCION.operario
      return { ...e, jornal: p.jornal, bucPct: p.bucPct }
    }
    return e
  },
  calcular(e) {
    const p = PRESETS_CONSTRUCCION[String(e.categoria)] ?? PRESETS_CONSTRUCCION.operario
    const dias = Math.max(0, num(e.dias))
    const jornal = num(e.jornal, p.jornal)
    const totalJornal = jornal * dias
    const buc = ((jornal * num(e.bucPct, p.bucPct)) / 100) * dias
    const mov = num(e.movilidad) * dias
    const herr = num(e.herramientas) * dias
    const altura = bool(e.altura) ? totalJornal * 0.08 : 0
    const conafo = (totalJornal * num(e.conafoPct, 2)) / 100
    const ingresos = totalJornal + buc + mov + herr + altura
    const filas: Fila[] = [
      seccion('Ingresos'),
      { etiqueta: `Jornal básico (${dias} días × ${soles(jornal)})`, valor: totalJornal, formato: 'soles' },
      { etiqueta: `BUC (${num(e.bucPct, p.bucPct)}%)`, valor: buc, formato: 'soles' },
      { etiqueta: 'Movilidad', valor: mov, formato: 'soles' },
      { etiqueta: 'Otros conceptos diarios', valor: herr, formato: 'soles' },
      { etiqueta: 'Bonificación por altura', valor: altura, formato: 'soles' },
      { etiqueta: 'Total ingresos', valor: ingresos, formato: 'soles', destacado: true },
      seccion('Descuentos'),
      { etiqueta: `CONAFOVICER (${num(e.conafoPct, 2)}%)`, valor: -conafo, formato: 'soles' },
    ]
    if (bool(e.provisiones)) {
      filas.push(seccion('Provisiones (a cargo de la empresa)'))
      filas.push({ etiqueta: 'Provisión CTS (15% del jornal básico)', valor: totalJornal * 0.15, formato: 'soles' })
      filas.push({ etiqueta: 'Provisión vacaciones (10% del jornal básico)', valor: totalJornal * 0.1, formato: 'soles' })
    }
    return {
      filas,
      total: { etiqueta: 'Neto antes de ONP/AFP y renta de 5.ª', valor: r2(ingresos - conafo) },
      notas: [
        'Para el neto completo (ONP o AFP, 5.ª categoría) usa la calculadora «Planilla del mes» con estos ingresos.',
        'Jornales 2026: operario S/ 89.30, oficial S/ 69.75, peón S/ 62.80 (convenio firmado el 5-12-2025).',
        'BUC usual: 32% operario, 30% oficial y peón. Movilidad y otros montos: ajústalos al convenio vigente.',
        'La bonificación por altura (8%) no se computa para CTS, vacaciones ni gratificaciones.',
      ],
    }
  },
}

// ───────────────────────── Jornada y horas extra ─────────────────────────
export const HORAS_EXTRA: DefCalculadora = {
  id: 'horasExtra',
  nombre: 'Jornada de trabajo y horas extra',
  corto: 'Horas extra',
  base: 'TUO del D. Leg. 854 (D.S. 007-2002-TR) y D. Leg. 713 (feriados)',
  campos: [
    { id: 'sueldo', etiqueta: 'Remuneración mensual (S/)', tipo: 'numero', defecto: 2500, paso: 10 },
    { id: 'jornada', etiqueta: 'Horas de la jornada diaria', tipo: 'numero', defecto: 8, min: 1, max: 12 },
    { id: 'diasHE', etiqueta: 'Días con sobretiempo', tipo: 'numero', defecto: 10, min: 0 },
    { id: 'hePorDia', etiqueta: 'Horas extra por día', tipo: 'numero', defecto: 2, min: 0, paso: 0.5 },
    { id: 'tasa1', etiqueta: 'Sobretasa de las 2 primeras horas (%)', tipo: 'numero', defecto: 25 },
    { id: 'tasa2', etiqueta: 'Sobretasa desde la 3.ª hora (%)', tipo: 'numero', defecto: 35 },
    { id: 'feriados', etiqueta: 'Feriados o descansos trabajados sin descanso sustitutorio', tipo: 'numero', defecto: 0, min: 0 },
    { id: 'semana', etiqueta: 'Horas trabajadas en la semana (para control de 48 h)', tipo: 'numero', defecto: 48, min: 0 },
  ],
  calcular(e) {
    const sueldo = num(e.sueldo)
    const jornada = Math.max(1, num(e.jornada, 8))
    const valorDia = sueldo / 30
    const valorHora = valorDia / jornada
    const h = Math.max(0, num(e.hePorDia))
    const primeras = Math.min(2, h)
    const resto = Math.max(0, h - 2)
    const t1 = 1 + num(e.tasa1, 25) / 100
    const t2 = 1 + num(e.tasa2, 35) / 100
    const porDia = primeras * valorHora * t1 + resto * valorHora * t2
    const dias = Math.max(0, num(e.diasHE))
    const totalHE = porDia * dias
    const feriados = Math.max(0, num(e.feriados)) * valorDia * 2
    const semana = num(e.semana)
    const notas = [
      'Valor hora = remuneración mensual ÷ 30 ÷ horas de la jornada.',
      'Primeras dos horas: sobretasa mínima de 25%. Desde la tercera: 35%. El sobretiempo es voluntario y puede compensarse con descanso si así se acuerda.',
      'Feriado o descanso semanal trabajado sin descanso sustitutorio: se paga el día trabajado con sobretasa de 100% (valor día × 2), además de la remuneración del descanso.',
    ]
    const avisos: string[] = []
    if (semana > 48) avisos.push(`${semana} horas en la semana superan la jornada máxima de 48 horas.`)
    if (num(e.tasa1, 25) < 25 || num(e.tasa2, 35) < 35) avisos.push('Las sobretasas no pueden ser menores que las de la ley (25% y 35%).')
    return {
      filas: [
        { etiqueta: 'Valor día', valor: valorDia, formato: 'soles' },
        { etiqueta: 'Valor hora ordinaria', valor: valorHora, formato: 'soles' },
        { etiqueta: `Hora extra al ${num(e.tasa1, 25)}%`, valor: valorHora * t1, formato: 'soles' },
        { etiqueta: `Hora extra al ${num(e.tasa2, 35)}%`, valor: valorHora * t2, formato: 'soles' },
        { etiqueta: `Sobretiempo por día (${h} h)`, valor: porDia, formato: 'soles' },
        { etiqueta: `Sobretiempo del periodo (${dias} días)`, valor: totalHE, formato: 'soles', destacado: true },
        { etiqueta: 'Feriados / descansos trabajados', valor: feriados, formato: 'soles' },
      ],
      total: { etiqueta: 'Total a pagar por sobretiempo', valor: r2(totalHE + feriados) },
      notas,
      avisos,
    }
  },
}

// ───────────────────────── Horas extra acumuladas en construcción ─────────────────────────
export const HE_CONSTRUCCION: DefCalculadora = {
  id: 'heConstruccion',
  nombre: 'Construcción civil — horas extra acumuladas',
  corto: 'HE construcción',
  base: 'Convenios colectivos de construcción civil. Tasas referenciales: verifica el convenio vigente.',
  campos: [
    { id: 'categoria', etiqueta: 'Categoría', tipo: 'select', defecto: 'operario', opciones: Object.entries(PRESETS_CONSTRUCCION).map(([k, v]) => ({ valor: k, etiqueta: v.etiqueta })) },
    { id: 'jornal', etiqueta: 'Jornal básico diario (S/)', tipo: 'numero', defecto: 89.3, paso: 0.05 },
    { id: 'detalle', etiqueta: 'Horas extra por día (separadas por comas, p. ej. 2, 3, 1.5)', tipo: 'texto', defecto: '2, 3, 2, 1' },
    { id: 'tasa1', etiqueta: 'Sobretasa de las 2 primeras horas (%)', tipo: 'numero', defecto: 60 },
    { id: 'tasa2', etiqueta: 'Sobretasa desde la 3.ª hora (%)', tipo: 'numero', defecto: 100 },
  ],
  alCambiar(campo, e) {
    if (campo === 'categoria') return { ...e, jornal: (PRESETS_CONSTRUCCION[String(e.categoria)] ?? PRESETS_CONSTRUCCION.operario).jornal }
    return e
  },
  calcular(e) {
    const jornal = num(e.jornal, 89.3)
    const valorHora = jornal / 8
    const dias = String(e.detalle ?? '')
      .split(/[,;\s]+/)
      .map((x) => Number(x.replace(',', '.')))
      .filter((x) => Number.isFinite(x) && x > 0)
    const t1 = 1 + num(e.tasa1, 60) / 100
    const t2 = 1 + num(e.tasa2, 100) / 100
    let h1 = 0
    let h2 = 0
    for (const h of dias) {
      h1 += Math.min(2, h)
      h2 += Math.max(0, h - 2)
    }
    const m1 = h1 * valorHora * t1
    const m2 = h2 * valorHora * t2
    return {
      filas: [
        { etiqueta: 'Valor hora (jornal ÷ 8)', valor: valorHora, formato: 'soles' },
        { etiqueta: 'Días con horas extra', valor: dias.length, formato: 'numero' },
        { etiqueta: `Horas al ${num(e.tasa1, 60)}% (${h1} h)`, valor: m1, formato: 'soles' },
        { etiqueta: `Horas al ${num(e.tasa2, 100)}% (${h2} h)`, valor: m2, formato: 'soles' },
        { etiqueta: 'Total de horas extra', valor: h1 + h2, formato: 'numero', destacado: true },
      ],
      total: { etiqueta: 'Pago por horas extra', valor: r2(m1 + m2) },
      notas: ['Las tasas de construcción civil dependen del convenio colectivo: ajústalas si cambian.'],
    }
  },
}

// ───────────────────────── Personalizada ─────────────────────────
export const PERSONALIZADA: DefCalculadora = {
  id: 'custom',
  nombre: 'Calculadora personalizada (tus variables y tu fórmula)',
  corto: 'Personalizada',
  base: 'Fórmula propia. Funciones: min, max, round(x, d), floor, ceil, abs, sqrt, si(condición, a, b).',
  campos: [
    { id: 'titulo', etiqueta: 'Nombre', tipo: 'texto', defecto: 'Mi cálculo' },
    { id: 'variables', etiqueta: 'Variables (una por línea: nombre = valor)', tipo: 'area', defecto: 'sueldo = 2500\nmeses = 6' },
    { id: 'formula', etiqueta: 'Fórmula', tipo: 'texto', defecto: 'sueldo / 6 * meses' },
  ],
  calcular(e) {
    try {
      const vars = leerVariables(String(e.variables ?? ''))
      const v = evaluar(String(e.formula ?? '0'), vars)
      return {
        filas: Object.entries(vars).map(([k, x]) => ({ etiqueta: k, valor: x, formato: 'numero' as const })),
        total: { etiqueta: String(e.titulo || 'Resultado'), valor: r2(v) },
        notas: ['El resultado sale de la fórmula del dato «Fórmula» con tus variables.'],
      }
    } catch (err) {
      return { filas: [], notas: [], error: err instanceof Error ? err.message : String(err) }
    }
  },
}

export const GRUPOS_CALC = ['Beneficios sociales', 'Planilla y EsSalud', 'Jornada y tareo', 'Por sector', 'Cese', 'Tuya'] as const

const conGrupo = (grupo: string, ...defs: DefCalculadora[]) => defs.map((d) => ({ ...d, grupo }))
export const CALCULADORAS: DefCalculadora[] = [
  ...conGrupo('Beneficios sociales', CTS, GRATIFICACION, VACACIONES, UTILIDADES),
  ...conGrupo('Planilla y EsSalud', PLANILLA, QUINTA, SUBSIDIOS),
  ...conGrupo('Jornada y tareo', HORAS_EXTRA, TAREO, JORNADA_ATIPICA),
  ...conGrupo('Por sector', BUC, HE_CONSTRUCCION, AGRARIO, SALUD, COMERCIO, CONVENIO),
  ...conGrupo('Cese', INDEMNIZACION),
  ...conGrupo('Tuya', PERSONALIZADA),
]

/**
 * Las calculadoras guardadas conservan la RMV con la que se hicieron: no se cambia ningún resultado.
 * Si esa RMV ya no es la vigente y además influye en el cálculo, se avisa hasta cuándo rigió.
 * El tareo tiene fechas y da su propio aviso.
 */
function avisoRmvAnterior(def: DefCalculadora, e: Entradas, r: Resultado): string | undefined {
  if (def.id === 'tareo' || !def.campos.some((c) => c.id === 'rmv')) return
  const i = RMV_POR_FECHA.findIndex((t) => t.monto === num(e.rmv, PARAMETROS.rmv))
  if (i < 1) return
  if (JSON.stringify(def.calcular({ ...e, rmv: PARAMETROS.rmv })) === JSON.stringify(r)) return
  return `Este cálculo usa la RMV de ${soles(RMV_POR_FECHA[i].monto)}, que dejó de regir el ${fechaCorta(RMV_POR_FECHA[i - 1].desde)}. Si tu periodo es de esa fecha en adelante, escribe ${RMV_POR_FECHA[i - 1].monto} en la RMV.`
}

const fechaCorta = (iso: string) => iso.split('-').map(Number).reverse().join('/')

/** Calcula sin romper nunca la hoja: un error de la fórmula se muestra como aviso. */
export function calcularSeguro(def: DefCalculadora, e: Entradas): Resultado {
  try {
    const r = def.calcular(e)
    const aviso = avisoRmvAnterior(def, e, r)
    return aviso ? { ...r, avisos: [...(r.avisos ?? []), aviso] } : r
  } catch (err) {
    return { filas: [], notas: [], error: err instanceof Error ? err.message : String(err) }
  }
}

export function calculadora(id: string): DefCalculadora {
  return CALCULADORAS.find((c) => c.id === id) ?? CTS
}

export function entradasPorDefecto(def: DefCalculadora): Entradas {
  const e: Entradas = {}
  for (const c of def.campos) e[c.id] = c.defecto
  return e
}

export function formatear(f: Fila): string {
  if (f.tipo === 'seccion') return ''
  if (typeof f.valor === 'string') return f.valor
  if (f.formato === 'soles') return soles(f.valor)
  if (f.formato === 'pct') return `${r2(f.valor)}%`
  return String(r2(f.valor))
}

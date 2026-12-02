import type { Comprobacion, Ejercicio, ProgresoEjercicio, TablaDatos } from './tipos'
import { TABLAS_SQL, type TablaSQL } from './datosSql'
import { HOJA_EXCEL } from './ejExcel'

/**
 * Un ejercicio nuevo del mismo subtema cada vez que entras (José, 2 dic 2026: «cada vez que ingrese, se
 * genera un nuevo ejercicio del mismo subtema, con otros datos y tablas»).
 *
 * La semilla 0 es el ejercicio tal como está escrito. Con otra semilla:
 * - Excel: otra planilla (otras personas, DNI, sueldos, fechas, orden de las filas, otro % de aumento y
 *   otro DNI buscado). Las fórmulas no cambian (las celdas son las mismas); los resultados que menciona
 *   el texto se recalculan con los datos nuevos.
 * - SQL: otras personas, DNI, sueldos y minutos de tardanza en las tablas de práctica, con los mismos
 *   casos especiales (un cesado, alguien sin área, un área sin personal). La corrección ejecuta la
 *   consulta modelo sobre esas mismas tablas, así que siempre corresponde.
 * - Elegir u ordenar: las opciones salen en otro orden.
 * Lo que cambia en el texto se busca por frases exactas; una prueba revisa que todas sigan existiendo.
 */

/* ───────────── Azar con semilla (mulberry32) ───────────── */

export function azar(semilla: number): () => number {
  let a = semilla >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const entre = (r: () => number, min: number, max: number, paso = 1) => min + Math.floor(r() * (Math.floor((max - min) / paso) + 1)) * paso
const uno = <T,>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length)]
function mezclar<T>(r: () => number, xs: T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Una semilla nueva (nunca 0, que es el ejercicio original). */
export const semillaNueva = () => 1 + Math.floor(Math.random() * 2_000_000_000)

/* ───────────── Nombres (sin los de los datos originales, para que no se crucen) ───────────── */

const ORIGINALES = ['Ana', 'Luis', 'Rosa', 'Pedro', 'Carla', 'Jorge', 'Lucía', 'Diego', 'María']
const MUJERES = ['Sofía', 'Valeria', 'Camila', 'Daniela', 'Gabriela', 'Patricia', 'Milagros', 'Karina', 'Elena', 'Fiorella', 'Andrea', 'Paola', 'Jimena', 'Natalia', 'Claudia', 'Verónica', 'Silvia', 'Mónica', 'Teresa', 'Pilar']
const HOMBRES = ['Carlos', 'Miguel', 'José', 'Javier', 'Andrés', 'Renzo', 'Raúl', 'Óscar', 'Martín', 'Hugo', 'Iván', 'Bruno', 'Gustavo', 'César', 'Álvaro', 'Fernando', 'Ricardo', 'Manuel', 'Víctor', 'Sergio']
const APELLIDOS = ['Vargas', 'Ramírez', 'Chávez', 'Gutiérrez', 'Mamani', 'Sánchez', 'Díaz', 'Rivera', 'Espinoza', 'Cárdenas', 'Vega', 'Palacios', 'Ríos', 'León', 'Medina', 'Aguilar', 'Campos', 'Silva', 'Navarro', 'Ortiz', 'Herrera', 'Zapata', 'Rosales', 'Valdivia', 'Cabrera', 'Benites', 'Ponce', 'Salazar', 'Arias', 'Soto']

/** Nombres nuevos, uno por persona, del mismo género y sin repetir nombre ni apellido. */
function nombres(r: () => number, generos: ('F' | 'M')[]): { nombre: string; completo: string }[] {
  const f = mezclar(r, MUJERES)
  const m = mezclar(r, HOMBRES)
  const ap = mezclar(r, APELLIDOS)
  return generos.map((g, i) => {
    const nombre = (g === 'F' ? f : m).pop()!
    return { nombre, completo: `${nombre} ${ap[i]}` }
  })
}

const dni = (r: () => number) => `${uno(r, ['4', '7'])}${String(entre(r, 0, 9_999_999)).padStart(7, '0')}`
const fechaDMA = (r: () => number, desde: number, hasta: number) => `${String(entre(r, 1, 28)).padStart(2, '0')}/${String(entre(r, 1, 12)).padStart(2, '0')}/${entre(r, desde, hasta)}`

/** 24800 → «24 800»; los de 4 cifras van juntos (9700), como en los textos. */
export const miles = (n: number) => (Math.abs(n) >= 10_000 ? Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : String(Math.round(n)))
const lista = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

/* ───────────── Reemplazar textos (no toca fórmulas ni consultas) ───────────── */

function mapearComprobacion(c: Comprobacion, f: (s: string) => string): Comprobacion {
  if (c.tipo === 'opcion') return { ...c, opciones: c.opciones.map(f), ...(c.porque ? { porque: c.porque.map(f) } : {}) }
  if (c.tipo === 'ia') return { ...c, pauta: f(c.pauta), modelo: f(c.modelo) }
  return c
}

function mapearTextos(e: Ejercicio, f: (s: string) => string): Ejercicio {
  return {
    ...e,
    intro: f(e.intro),
    enunciado: f(e.enunciado),
    ...(e.caso ? { caso: f(e.caso) } : {}),
    explicacion: f(e.explicacion),
    check: mapearComprobacion(e.check, f),
    pasos: e.pasos.map((p) => ({ ...p, que: f(p.que), explica: f(p.explica), ...(p.pista ? { pista: f(p.pista) } : {}), check: mapearComprobacion(p.check, f) })),
  }
}

/** Cambia frases exactas (cada una debe existir en el texto original: lo revisa una prueba). */
export function conCambios(e: Ejercicio, cambios: [string, string][]): Ejercicio {
  return mapearTextos(e, (s) => cambios.reduce((t, [de, a]) => (de && t.includes(de) ? t.split(de).join(a) : t), s))
}

/* ───────────── Excel ───────────── */

interface PersonaXL {
  dni: string
  nombre: string
  corto: string
  area: string
  sueldo: number
  ingreso: string
}

/** Las 6 personas de la planilla original, con lo que cada una aporta al ejercicio. */
const PAPELES_XL: { genero: 'F' | 'M'; area: string; sueldo: [number, number]; desde: number; hasta: number }[] = [
  { genero: 'F', area: 'RR.HH.', sueldo: [5100, 7800], desde: 2015, hasta: 2020 },
  { genero: 'M', area: 'RR.HH.', sueldo: [2100, 4900], desde: 2019, hasta: 2023 },
  { genero: 'F', area: 'TI', sueldo: [3100, 4900], desde: 2018, hasta: 2023 },
  { genero: 'M', area: 'Finanzas', sueldo: [2100, 2900], desde: 2021, hasta: 2025 },
  // la de RR. HH. que gana 2000 o menos (queda fuera de «mayores a 2000»)
  { genero: 'F', area: 'RR.HH.', sueldo: [1100, 2000], desde: 2023, hasta: 2025 },
  // la que con el aumento pasa el tope de 7000
  { genero: 'M', area: 'TI', sueldo: [6800, 7800], desde: 2014, hasta: 2019 },
]

const rangoSueldo = (s: number) => (s >= 5000 ? 'Alto' : s >= 3000 ? 'Medio' : 'Inicial')

export interface HojaVariante {
  hoja: TablaDatos[]
  filas: PersonaXL[]
  aumento: number
  buscada: PersonaXL
}

export function hojaExcel(semilla: number): HojaVariante {
  const r = azar(semilla)
  const ns = nombres(
    r,
    PAPELES_XL.map((p) => p.genero),
  )
  let filas: PersonaXL[] = PAPELES_XL.map((p, i) => {
    let sueldo = entre(r, p.sueldo[0], p.sueldo[1], 100)
    if (sueldo === 3000 || sueldo === 5000) sueldo += 100
    return { dni: dni(r), nombre: ns[i].completo, corto: ns[i].nombre, area: p.area, sueldo, ingreso: fechaDMA(r, p.desde, p.hasta) }
  })
  filas = mezclar(r, filas)
  const aumento = uno(r, [3, 4, 5, 6, 8, 10])
  const buscada = uno(r, filas.slice(1))
  const [planilla, aum, busq, rangos] = HOJA_EXCEL
  const hoja: TablaDatos[] = [
    { ...planilla, filas: filas.map((p) => [p.dni, p.nombre, p.area, p.sueldo, p.ingreso]) },
    { ...aum, columnas: [aum.columnas[0], `${aumento}%`] },
    { ...busq, filas: [[buscada.dni]] },
    rangos,
  ]
  return { hoja, filas, aumento, buscada }
}

/** Las frases del texto que dependen de los datos de la planilla, recalculadas. */
function cambiosExcel(id: string, h: HojaVariante): [string, string][] {
  const { filas, aumento: p, buscada } = h
  const suma = (xs: PersonaXL[]) => xs.reduce((s, x) => s + x.sueldo, 0)
  const rrhh = filas.filter((x) => x.area === 'RR.HH.')
  const fuera = rrhh.filter((x) => x.sueldo <= 2000)
  const dentro = rrhh.filter((x) => x.sueldo > 2000)
  const areas = [...new Set(filas.map((x) => x.area))]
  const total = suma(filas)
  const dec = (1 + p / 100).toFixed(2).replace('.', ',')
  const d2 = filas[0]
  const otro = filas.find((x) => rangoSueldo(x.sueldo) !== rangoSueldo(d2.sueldo)) ?? filas[1]
  switch (id) {
    case 'xl-01':
      return [['→ 24 800.', `→ ${miles(total)}.`]]
    case 'xl-02':
      return [
        ['de I1 (5 %)', `de I1 (${p} %)`],
        ['1 + 5 % = 1,05: multiplicar por 1,05 suma el 5 %.', `1 + ${p} % = ${dec}: multiplicar por ${dec} suma el ${p} %.`],
      ]
    case 'xl-03':
      return [['→ 3.', `→ ${rrhh.length}.`]]
    case 'xl-05':
      return [
        ['Devuelve 4100 (Rosa Huamán).', `Devuelve ${buscada.sueldo} (${buscada.nombre}).`],
        ['→ 4100.', `→ ${buscada.sueldo}.`],
      ]
    case 'xl-06':
      return [
        ['Da 11 200 (Ana, Luis y Carla).', `Da ${miles(suma(rrhh))} (${lista(rrhh.map((x) => x.corto))}).`],
        ['Carla (1500) queda fuera: 9700.', `${lista(fuera.map((x) => `${x.corto} (${x.sueldo})`))} ${fuera.length === 1 ? 'queda' : 'quedan'} fuera: ${miles(suma(dentro))}.`],
        ['→ 9700.', `→ ${miles(suma(dentro))}.`],
      ]
    case 'xl-08':
      return [
        ['4100 no está en la tabla', `${d2.sueldo} no está en la tabla`],
        ['«Alto» para 6500, «Medio» para 4100.', `«${rangoSueldo(d2.sueldo)}» para ${d2.sueldo}, «${rangoSueldo(otro.sueldo)}» para ${otro.sueldo}.`],
      ]
    case 'xl-10':
      return [['Devuelve Ana, Luis y Carla, una debajo de otra.', `Devuelve ${lista(rrhh.map((x) => x.corto))}, una debajo de otra.`]]
    case 'xl-11':
      return [['Da RR.HH., TI y Finanzas.', `Da ${lista(areas)}.`]]
    case 'xl-12':
      return [['RR.HH. 45 %, TI 46 %, Finanzas 9 %', areas.map((a) => `${a} ${Math.round((suma(filas.filter((x) => x.area === a)) / total) * 100)} %`).join(', ')]]
    default:
      return []
  }
}

/* ───────────── SQL ───────────── */

const PAPELES_SQL: { genero: 'F' | 'M'; sueldo: [number, number] }[] = [
  { genero: 'F', sueldo: [5800, 7900] }, // 1 jefa de RR. HH.
  { genero: 'M', sueldo: [3000, 4000] }, // 2 analista de planillas (dentro del BETWEEN)
  { genero: 'F', sueldo: [4100, 4900] }, // 3 analista de datos (fuera del BETWEEN)
  { genero: 'M', sueldo: [2000, 2900] }, // 4 asistente contable
  { genero: 'F', sueldo: [1100, 1800] }, // 5 practicante de RR. HH.
  { genero: 'M', sueldo: [5800, 7900] }, // 6 jefe de Tecnología
  { genero: 'F', sueldo: [5800, 7900] }, // 7 jefa de Finanzas
  { genero: 'M', sueldo: [3000, 4000] }, // 8 analista de datos cesado (dentro del BETWEEN)
  { genero: 'F', sueldo: [1100, 1800] }, // 9 practicante sin área
]

export interface TablasVariante {
  tablas: TablaSQL[]
  /** nombre original (completo y corto) → nuevo */
  nombres: Map<string, string>
}

const sueldoSQL = (fila: (string | number | null)[]) => Number(fila[5])

function intentarTablas(r: () => number): TablasVariante {
  const [areas, empleados, asistencias] = TABLAS_SQL
  const ns = nombres(
    r,
    PAPELES_SQL.map((p) => p.genero),
  )
  const mapa = new Map<string, string>()
  const filasE = empleados.filas.map((f, i) => {
    const viejo = String(f[2])
    mapa.set(viejo, ns[i].completo)
    mapa.set(viejo.split(' ')[0], ns[i].nombre)
    const [min, max] = PAPELES_SQL[i].sueldo
    const g = [...f]
    g[1] = dni(r)
    g[2] = ns[i].completo
    g[5] = entre(r, min, max, 50)
    return g
  })
  const filasA = asistencias.filas.map((f) => {
    const g = [...f]
    g[2] = entre(r, 6, 10)
    if (Number(f[3]) > 0) g[3] = entre(r, 3, 45)
    return g
  })
  return {
    tablas: [areas, { ...empleados, filas: filasE }, { ...asistencias, filas: filasA }],
    nombres: mapa,
  }
}

/** Datos que el texto menciona, calculados en JS sobre las tablas (sin el motor de SQL). */
function hechosSQL(t: TablaSQL[]) {
  const [areas, empleados, asistencias] = t
  const E = empleados.filas
  const nombreArea = (id: unknown) => String(areas.filas.find((a) => a[0] === id)?.[1] ?? '')
  const corto = (f: (string | number | null)[]) => String(f[2]).split(' ')[0]
  // promedio por área de todos (sql-10)
  const promedios = areas.filas
    .map((a) => {
      const de = E.filter((f) => f[3] === a[0])
      return { area: String(a[1]), id: a[0], prom: de.length ? de.reduce((s, f) => s + sueldoSQL(f), 0) / de.length : NaN }
    })
    .filter((x) => Number.isFinite(x.prom))
  const sobre = E.filter((f) => {
    const p = promedios.find((x) => x.id === f[3])
    return p && sueldoSQL(f) > p.prom
  })
  // planilla activa por área (sql-13)
  const planillas = areas.filas
    .map((a) => ({ area: String(a[1]), total: E.filter((f) => f[3] === a[0] && f[8] === 1).reduce((s, f) => s + sueldoSQL(f), 0) }))
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total)
  // tardanzas de noviembre con más de 1 (sql-12)
  const nov = asistencias.filas.filter((f) => String(f[1]) >= '2026-11-01' && String(f[1]) <= '2026-11-30' && Number(f[3]) > 0)
  const porPersona = [...new Set(nov.map((f) => f[0]))]
    .map((id) => {
      const de = nov.filter((f) => f[0] === id)
      return { nombre: corto(E.find((f) => f[0] === id)!), veces: de.length, min: de.reduce((s, f) => s + Number(f[3]), 0) }
    })
    .filter((x) => x.veces > 1)
    .sort((a, b) => b.min - a.min)
  // analistas (sql-04)
  const analistas = E.filter((f) => String(f[4]).startsWith('Analista'))
  return { promedios, sobre, planillas, porPersona, analistas, corto, nombreArea, jefes: new Set(E.filter((f) => /^Jef[ea]/.test(String(f[4]))).map((f) => f[0])) }
}

/** Tablas nuevas que cumplen lo que los textos explican (sin empates que hagan ambiguo el orden). */
export function tablasSQL(semilla: number): TablasVariante {
  const r = azar(semilla)
  for (let k = 0; k < 50; k++) {
    const v = intentarTablas(r)
    const h = hechosSQL(v.tablas)
    const sinEmpate = (xs: number[]) => xs.length < 2 || xs[0] !== xs[1]
    if (sinEmpate(h.planillas.map((x) => x.total)) && sinEmpate(h.porPersona.map((x) => x.min))) return v
  }
  return { tablas: TABLAS_SQL, nombres: new Map() }
}

/** Pone el punto final sin duplicarlo («RR. HH.»). */
const punto = (s: string) => (s.endsWith('.') ? s : `${s}.`)
const fmtProm = (n: number) => (Number.isInteger(n) ? `= ${n}` : `≈ ${Math.round(n)}`)

function cambiosSQL(id: string, t: TablaSQL[]): [string, string][] {
  const h = hechosSQL(t)
  switch (id) {
    case 'sql-04': {
      const en = h.analistas.filter((f) => sueldoSQL(f) >= 3000 && sueldoSQL(f) <= 4000)
      const no = h.analistas.filter((f) => sueldoSQL(f) < 3000 || sueldoSQL(f) > 4000)
      return [['Sale Luis (3200) y Diego (3900). Rosa gana 4100: queda fuera.', `Sale ${lista(en.map((f) => `${h.corto(f)} (${sueldoSQL(f)})`))}. ${lista(no.map((f) => h.corto(f)))} ${no.length === 1 ? 'gana' : 'ganan'} ${lista(no.map((f) => String(sueldoSQL(f))))}: ${no.length === 1 ? 'queda' : 'quedan'} fuera.`]]
    }
    case 'sql-10': {
      const todosJefes = h.sobre.every((f) => h.jefes.has(f[0]))
      return [
        ['RR. HH. ≈ 3733; Tecnología ≈ 5067; Finanzas = 4550.', `${h.promedios.map((x) => `${x.area === 'Recursos Humanos' ? 'RR. HH.' : x.area} ${fmtProm(x.prom)}`).join('; ')}.`],
        ['Ambas dan Ana, Jorge y Lucía (los jefes).', `Ambas dan ${lista(h.sobre.map(h.corto))}${todosJefes ? ' (los jefes)' : ''}.`],
      ]
    }
    case 'sql-12':
      return [['Carla (42 min) y luego Luis (30 min).', h.porPersona.map((x, i) => `${i ? 'luego ' : ''}${x.nombre} (${x.min} min)`).join(' y ')]].map(([a, b]) => [a, `${b}.`] as [string, string])
    case 'sql-13': {
      const [p1, p2] = h.planillas
      const corto = (a: string) => (a === 'Recursos Humanos' ? 'RR. HH.' : a)
      const cerca = p2 && p1.total - p2.total <= p1.total * 0.05
      return [
        ['Tecnología y RR. HH. están muy cerca.', punto(p2 ? (cerca ? `${corto(p1.area)} y ${corto(p2.area)} están muy cerca` : `${corto(p1.area)} va primera; le sigue ${corto(p2.area)}`) : `${corto(p1.area)} es la única`)],
        ['Tecnología: 11 300 frente a 11 200 de RR. HH.', punto(p2 ? `${corto(p1.area)}: ${miles(p1.total)} frente a ${miles(p2.total)} de ${corto(p2.area)}` : `${corto(p1.area)}: ${miles(p1.total)}`)],
      ]
    }
    default:
      return []
  }
}

/** Cambia los nombres de las personas (completos y de pila) en una sola pasada. */
function cambiarNombres(e: Ejercicio, mapa: Map<string, string>): Ejercicio {
  if (!mapa.size) return e
  const claves = [...mapa.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const re = new RegExp(`(?<![\\p{L}])(${claves.join('|')})(?![\\p{L}])`, 'gu')
  return mapearTextos(e, (s) => s.replace(re, (m) => mapa.get(m) ?? m))
}

/* ───────────── El ejercicio de una semilla ───────────── */

/** ¿Este ejercicio cambia de datos con la semilla? (si no, solo cambia el orden de las opciones) */
export const tieneDatosNuevos = (e: Ejercicio) => e.datos === HOJA_EXCEL || e.check.tipo === 'sql'

/** Frases que cambian por ejercicio (para la prueba que revisa que existan en el texto original). */
export function cambiosDe(e: Ejercicio, semilla: number): [string, string][] {
  if (e.datos === HOJA_EXCEL) return cambiosExcel(e.id, hojaExcel(semilla))
  if (e.check.tipo === 'sql') return cambiosSQL(e.id, tablasSQL(semilla).tablas)
  return []
}

export function variante(e: Ejercicio, semilla: number): Ejercicio {
  if (!semilla) return e
  if (e.datos === HOJA_EXCEL) {
    const h = hojaExcel(semilla)
    return { ...conCambios(e, cambiosExcel(e.id, h)), datos: h.hoja, semilla }
  }
  if (e.check.tipo === 'sql') {
    const v = tablasSQL(semilla)
    // primero los cálculos (con los nombres nuevos) y luego los nombres que quedan en el texto
    return { ...cambiarNombres(conCambios(e, cambiosSQL(e.id, v.tablas)), v.nombres), tablas: v.tablas, semilla }
  }
  return { ...e, semilla }
}

/* ───────────── Al abrir: ¿el mismo o uno nuevo? ───────────── */

/** El borrador de un ejercicio vale 10 minutos (José, 2 dic 2026); después, al entrar, toca uno nuevo del mismo subtema. */
export const MINUTOS_BORRADOR = 10

/**
 * Qué se abre: si saliste hace menos de 10 minutos, la misma variante con tu borrador y tu paso; si no,
 * otro ejercicio del mismo subtema (otros datos u otro orden de opciones). Lo resuelto (solo o con guía),
 * los intentos y el tiempo no se pierden nunca. Los casos con IA conservan su conversación.
 */
export function alAbrir(e: Ejercicio, p: ProgresoEjercicio | undefined, ahora = Date.now()): { semilla: number; progreso?: ProgresoEjercicio; nueva: boolean } {
  if (!p) return { semilla: 0, nueva: false }
  if (e.check.tipo === 'ia' || ahora - p.fecha < MINUTOS_BORRADOR * 60_000) return { semilla: p.semilla ?? 0, progreso: p, nueva: false }
  const semilla = semillaNueva()
  const { borrador: _b, paso: _p, ...resto } = p
  return { semilla, progreso: { ...resto, semilla }, nueva: true }
}

export { ORIGINALES as NOMBRES_ORIGINALES }

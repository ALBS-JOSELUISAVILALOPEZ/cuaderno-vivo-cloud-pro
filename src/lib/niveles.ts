import type { BloqueNivel, Confianza, DetallePrueba, EvidenciaNivel, FichaNivel, FilaConocimiento, ReglasNiveles, RespuestaPrueba, TipoEvidencia, TipoFicha } from '../types'
import { bancoDe, plantilla, PLANTILLAS, type BancoHerramienta } from './nivelesBanco'
import { uid } from './ids'

/**
 * Mis niveles: protocolo de niveles por bloque.
 *
 * Qué viene de fuentes y qué es propuesta propia (citado de memoria; verificar antes de usarlo en un trabajo):
 * - Cinco niveles de novato a experto: modelo de adquisición de habilidades de Dreyfus y Dreyfus (1980, 1986).
 * - Describir cada nivel con lo que la persona «puede hacer»: descriptores del MCER (Consejo de Europa, 2001; 2020).
 * - Estados de la teoría: taxonomía de Bloom revisada (Anderson y Krathwohl, 2001).
 * - Repetir la prueba días después: práctica de recuperación y repaso espaciado
 *   (Roediger y Karpicke, 2006; Cepeda y otros, 2006).
 * - Preguntar si lo sabías: puntuación según la seguridad (certainty-based marking, Gardner-Medwin, UCL).
 * - Propuesta propia: el 80 %, los 7 días, los 6 meses, 0,5 por descarte, qué pide cada nivel y que la
 *   disposición no cambie la nota. Todo se edita en Mis niveles › Reglas.
 */

export const NIVELES = ['Sin nivel aún', 'Básico', 'Intermedio', 'Avanzado', 'Experto', 'Dominio']

/** Qué puede hacer la persona en cada nivel. */
export const DESCRIPCION_NIVEL = [
  'Todavía no cumple los requisitos de Básico.',
  'Reconoce y usa lo esencial siguiendo un ejemplo o una guía.',
  'Resuelve casos comunes sin guía y explica por qué lo hace así.',
  'Resuelve casos nuevos o complejos, elige entre alternativas y lo aplicó en un proyecto real o lo acredita un certificado.',
  'Tiene trayectoria: resuelve lo que otros no, optimiza y revisa el trabajo de otros.',
  'Crea métodos o material, enseña y es referente en el tema.',
]

/** Estados de un conocimiento concreto (fichas de teoría), de menos a más. */
export const ESTADOS_TEORIA: { nombre: string; que: string; bloom: string }[] = [
  { nombre: 'Sin empezar', que: 'Todavía no lo he estudiado.', bloom: '' },
  { nombre: 'Reconozco', que: 'Sé que existe y lo ubico cuando lo veo.', bloom: 'recordar' },
  { nombre: 'Explico', que: 'Lo digo con mis palabras y con un ejemplo.', bloom: 'comprender' },
  { nombre: 'Aplico', que: 'Lo uso en un caso con datos.', bloom: 'aplicar' },
  { nombre: 'Resuelvo', que: 'Resuelvo un caso nuevo o con trampas, sin guía.', bloom: 'analizar' },
  { nombre: 'Sustento', que: 'Justifico con la norma o la fuente y respondo una objeción.', bloom: 'evaluar' },
  { nombre: 'Enseño', que: 'Se lo explico a otra persona y respondo sus dudas.', bloom: 'crear' },
]

export const TIPOS_EVIDENCIA: Record<TipoEvidencia, { nombre: string; ayuda: string }> = {
  prueba: { nombre: 'Prueba de nivel', ayuda: 'La prueba de esta ventana (se guarda sola al terminarla).' },
  cuestionario: { nombre: 'Cuestionario', ayuda: 'Otro examen: un Cuestionario con IA, uno de un curso o de una certificación de práctica.' },
  caso: { nombre: 'Caso sin guía', ayuda: 'Un ejercicio resuelto sin mirar la solución (por ejemplo, los de la carpeta de práctica).' },
  explicacion: { nombre: 'Explicación', ayuda: 'Explicaste un tema con tus palabras (Feynman, en voz alta o por escrito) sin mirar.' },
  proyecto: { nombre: 'Proyecto real', ayuda: 'Un trabajo usado por otros: un informe en una empresa, una app, una automatización.' },
  certificado: { nombre: 'Certificado', ayuda: 'Un examen oficial o un certificado verificable (PL-300, PL-900, MOS…).' },
  curso: { nombre: 'Curso', ayuda: 'Un curso terminado. Sale en la constancia como formación, pero no da nivel por sí solo.' },
}

/** Al cambiar una respuesta ya dejada: por qué habías marcado la anterior… */
export const MOTIVOS_ANTES = ['La sabía (o creí saberla)', 'Por descarte', 'No la sabía: leyendo las opciones me pareció esa', 'Adiviné', 'Leí mal la pregunta']
/** …y por qué la cambias ahora. */
export const MOTIVOS_CAMBIO = ['Ya me acordé', 'Lo pensé mejor (razoné)', 'Otra pregunta me dio una pista', 'Había leído mal la pregunta', 'Dudé y cambié']

export const CONFIANZAS: { id: Confianza; nombre: string; ayuda: string }[] = [
  { id: 'sabia', nombre: 'Lo sabía', ayuda: 'La respuesta te salió sin dudar.' },
  { id: 'descarte', nombre: 'Por descarte', ayuda: 'No la sabías, pero quitaste las que no podían ser.' },
  { id: 'adivine', nombre: 'Adiviné', ayuda: 'Marcaste sin una razón.' },
]

export const ENERGIAS = ['', 'Muy cansado', 'Cansado', 'Normal', 'Bien', 'Con mucha energía']
export const MOTIVACIONES = ['Quiero aprenderlo', 'Lo necesito para un trabajo o un examen', 'Me lo pidieron', 'Prefiero no decirlo']

export const REGLAS_FABRICA: ReglasNiveles = { umbral: 80, diasRepeticion: 7, diasVigencia: 180, pesoDescarte: 0.5 }

export const DIA = 86_400_000

const numeroEn = (v: unknown, min: number, max: number, def: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def
}

/** Reglas completas y dentro de rango (lo que falte o venga raro toma el valor de fábrica). */
export function reglasDe(r?: Partial<ReglasNiveles> | null): ReglasNiveles {
  const x = r ?? {}
  return {
    umbral: Math.round(numeroEn(x.umbral, 50, 100, REGLAS_FABRICA.umbral)),
    diasRepeticion: Math.round(numeroEn(x.diasRepeticion, 0, 90, REGLAS_FABRICA.diasRepeticion)),
    diasVigencia: Math.round(numeroEn(x.diasVigencia, 30, 1095, REGLAS_FABRICA.diasVigencia)),
    pesoDescarte: numeroEn(x.pesoDescarte, 0, 1, REGLAS_FABRICA.pesoDescarte),
  }
}

/* ───────────── Lectura segura (lo que llega de la nube o de un respaldo puede venir incompleto) ───────────── */

const TIPOS_EV = Object.keys(TIPOS_EVIDENCIA) as TipoEvidencia[]
const esObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const texto = (x: unknown) => (typeof x === 'string' ? x : '')
const entero = (x: unknown, min: number, max: number) => Math.round(numeroEn(x, min, max, min))

function filaValida(x: unknown): FilaConocimiento | null {
  if (!esObj(x) || typeof x.id !== 'string') return null
  return { id: x.id, texto: texto(x.texto), estado: entero(x.estado, 0, ESTADOS_TEORIA.length - 1), ...(typeof x.caraId === 'string' ? { caraId: x.caraId } : {}) }
}

function bloqueValido(x: unknown): BloqueNivel | null {
  if (!esObj(x) || typeof x.id !== 'string') return null
  const b: BloqueNivel = { id: x.id, nombre: texto(x.nombre) || 'Bloque' }
  if (typeof x.clave === 'string') b.clave = x.clave
  if (typeof x.temas === 'string') b.temas = x.temas
  if (x.meta !== undefined) b.meta = entero(x.meta, 0, 5)
  if (Array.isArray(x.filas)) b.filas = x.filas.map(filaValida).filter((f): f is FilaConocimiento => !!f)
  if (typeof x.fuente === 'string') b.fuente = x.fuente
  if (Number.isFinite(Number(x.revisadoEl)) && x.revisadoEl !== null && x.revisadoEl !== undefined) b.revisadoEl = Number(x.revisadoEl)
  return b
}

function evidenciaValida(x: unknown): EvidenciaNivel | null {
  if (!esObj(x) || typeof x.id !== 'string' || !TIPOS_EV.includes(x.tipo as TipoEvidencia)) return null
  const e: EvidenciaNivel = {
    id: x.id,
    tipo: x.tipo as TipoEvidencia,
    fecha: Number.isFinite(Number(x.fecha)) ? Number(x.fecha) : 0,
    nivel: entero(x.nivel, 1, 5),
    aprobada: x.aprobada !== false,
    detalle: texto(x.detalle),
  }
  if (typeof x.bloqueId === 'string' && x.bloqueId) e.bloqueId = x.bloqueId
  if (x.porcentaje !== undefined && x.porcentaje !== null && Number.isFinite(Number(x.porcentaje))) e.porcentaje = numeroEn(x.porcentaje, 0, 100, 0)
  if (typeof x.enlace === 'string' && x.enlace) e.enlace = x.enlace
  if (typeof x.caraId === 'string' && x.caraId) e.caraId = x.caraId
  if (esObj(x.prueba) && esObj(x.prueba.porBloque)) e.prueba = x.prueba as unknown as DetallePrueba
  return e
}

/** Fichas válidas a partir de lo guardado; descarta lo que no se puede leer en vez de romper la ventana. */
export function fichasValidas(x: unknown): FichaNivel[] {
  if (!Array.isArray(x)) return []
  const out: FichaNivel[] = []
  for (const f of x) {
    if (!esObj(f) || typeof f.id !== 'string') continue
    out.push({
      id: f.id,
      nombre: texto(f.nombre) || 'Ficha',
      tipo: f.tipo === 'teoria' ? 'teoria' : 'herramienta',
      ...(typeof f.plantilla === 'string' ? { plantilla: f.plantilla } : {}),
      bloques: Array.isArray(f.bloques) ? f.bloques.map(bloqueValido).filter((b): b is BloqueNivel => !!b) : [],
      evidencias: Array.isArray(f.evidencias) ? f.evidencias.map(evidenciaValida).filter((e): e is EvidenciaNivel => !!e) : [],
      creado: Number(f.creado) || 0,
      actualizado: Number(f.actualizado) || 0,
    })
  }
  return out
}

/* ───────────── Crear fichas ───────────── */

export function fichaDesdePlantilla(id: string, t = Date.now()): FichaNivel | null {
  const p = plantilla(id)
  if (!p) return null
  return {
    id: uid('fn'),
    nombre: p.nombre,
    tipo: p.tipo,
    plantilla: p.id,
    bloques: p.bloques.map((b) => ({
      id: uid('bl'),
      clave: b.clave,
      nombre: b.nombre,
      temas: b.temas,
      ...(p.tipo === 'teoria' ? { filas: (b.filas ?? []).map((txt) => ({ id: uid('co'), texto: txt, estado: 0 })), ...(b.fuente ? { fuente: b.fuente } : {}) } : {}),
    })),
    evidencias: [],
    creado: t,
    actualizado: t,
  }
}

export function fichaEnBlanco(tipo: TipoFicha, nombre: string, t = Date.now()): FichaNivel {
  return {
    id: uid('fn'),
    nombre: nombre.trim() || (tipo === 'teoria' ? 'Tema nuevo' : 'Herramienta nueva'),
    tipo,
    bloques: [{ id: uid('bl'), nombre: 'Bloque 1', ...(tipo === 'teoria' ? { filas: [] } : {}) }],
    evidencias: [],
    creado: t,
    actualizado: t,
  }
}

/* ───────────── Prueba de nivel ───────────── */

/** Orden mezclado pero fijo para cada semilla (las opciones no cambian de lugar al volver a una pregunta). */
export function ordenMezclado(semilla: string, n: number): number[] {
  let x = 2166136261
  for (const c of semilla) x = Math.imul(x ^ c.charCodeAt(0), 16777619)
  let s = ((x >>> 0) % 2147483646) + 1
  const a = [...Array(n).keys()]
  for (let i = n - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647
    const j = s % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Preguntas de cada nivel en un intento de la Prueba de nivel. */
export const POR_NIVEL = 5

/** Cuántas preguntas trae un intento de ese banco. */
export const preguntasPorIntento = (banco: BancoHerramienta) =>
  Array.from({ length: banco.max }, (_, k) => Math.min(POR_NIVEL, banco.preguntas.filter((p) => p.n === k + 1).length)).reduce((s, x) => s + x, 0)

/**
 * Las preguntas de un intento, como un banco más chico (sus posiciones van de 0 en adelante y `sel` dice
 * de dónde vino cada una). Sin `sel` válido (pruebas de antes del 2 dic 2026) son las primeras del banco.
 */
export function bancoDePrueba(banco: BancoHerramienta, sel?: unknown): BancoHerramienta {
  const total = banco.preguntas.length
  const ok = Array.isArray(sel) && sel.length > 0 && sel.every((k) => Number.isInteger(k) && k >= 0 && k < total)
  const k: number[] = ok ? (sel as number[]) : [...Array(Math.min(banco.base ?? total, total)).keys()]
  return { ...banco, preguntas: k.map((i) => banco.preguntas[i]), sel: k }
}

/**
 * Elige las preguntas de un intento: hasta POR_NIVEL de cada nivel, de básico a avanzado. Primero van las
 * que menos veces viste y, entre ellas, se reparten los bloques; el resto, al azar. `vistas` = posición en el
 * banco completo → veces que salió.
 */
export function elegirPreguntas(banco: BancoHerramienta, vistas: Record<number, number> = {}, azar: () => number = Math.random): number[] {
  const sel: number[] = []
  for (let n = 1; n <= banco.max; n++) {
    const resto = banco.preguntas
      .map((p, i) => ({ b: p.b, i, v: vistas[i] ?? 0, r: azar() }))
      .filter((x) => banco.preguntas[x.i].n === n)
      .sort((a, z) => a.v - z.v || a.r - z.r)
    const elegidas: typeof resto = []
    const bloques = new Set<string>()
    while (elegidas.length < POR_NIVEL && resto.length) {
      const menos = resto[0].v
      // entre las menos vistas, la primera de un bloque que todavía no salió; si no hay, la primera
      let k = resto.findIndex((x) => x.v === menos && !bloques.has(x.b))
      if (k < 0) k = 0
      const [x] = resto.splice(k, 1)
      elegidas.push(x)
      bloques.add(x.b)
    }
    sel.push(...elegidas.sort((a, z) => a.r - z.r).map((x) => x.i))
  }
  return sel
}

/** Veces que salió cada pregunta de un banco en las pruebas guardadas en tus fichas. */
export function vistasEnFichas(fichas: FichaNivel[], banco: BancoHerramienta): Record<number, number> {
  const v: Record<number, number> = {}
  for (const f of fichas)
    for (const e of f.evidencias)
      if (e.tipo === 'prueba' && e.prueba?.banco === banco.id) for (const k of bancoDePrueba(banco, e.prueba.sel).sel ?? []) v[k] = (v[k] ?? 0) + 1
  return v
}

/** Junta dos cuentas de vistas quedándose con la mayor (lo de este equipo y lo de las fichas pueden ser la misma prueba). */
export function juntarVistas(a: Record<number, number> = {}, b: Record<number, number> = {}): Record<number, number> {
  const v: Record<number, number> = { ...a }
  for (const [k, n] of Object.entries(b)) if (Number.isFinite(n)) v[Number(k)] = Math.max(v[Number(k)] ?? 0, n)
  return v
}

/** Lo que vale una respuesta: acierto sabido 1, por descarte el peso de las reglas, adivinado 0; error o «No lo sé», 0. */
export function puntaje(r: RespuestaPrueba | undefined, reglas: ReglasNiveles): number {
  if (!r || r.o !== 0) return 0
  if (r.c === 'descarte') return reglas.pesoDescarte
  if (r.c === 'adivine') return 0
  return 1
}

const pasa = (puntos: number, total: number, reglas: ReglasNiveles) => total > 0 && puntos / total >= reglas.umbral / 100 - 1e-9

export interface ResultadoPrueba {
  nivelGeneral: number
  porcentaje: number
  porNivel: Record<string, [number, number]>
  porBloque: Record<string, number>
  /** Por confianza: cuántas respondiste así y cuántas acertaste. */
  conteo: Record<Confianza | 'nose', [number, number]>
  /** Preguntas que diste por sabidas y fallaste (las más útiles de repasar). */
  segurasErradas: number[]
  /** Temas a repasar (fallados, adivinados o por descarte). */
  repasar: string[]
  cambios: { total: number; mejoraron: number; empeoraron: number }
  segundos: number
}

export function evaluarPrueba(banco: BancoHerramienta, respuestas: RespuestaPrueba[], reglas: ReglasNiveles): ResultadoPrueba {
  const deI = new Map(respuestas.map((r) => [r.i, r]))
  const porNivel: Record<string, [number, number]> = {}
  const conteo: ResultadoPrueba['conteo'] = { sabia: [0, 0], descarte: [0, 0], adivine: [0, 0], nose: [0, 0] }
  const segurasErradas: number[] = []
  const repasar: string[] = []
  let puntos = 0
  let mejoraron = 0
  let empeoraron = 0
  let totalCambios = 0
  banco.preguntas.forEach((p, i) => {
    const r = deI.get(i)
    const v = puntaje(r, reglas)
    puntos += v
    const pn = (porNivel[p.n] ??= [0, 0])
    pn[0] += v
    pn[1] += 1
    if (r) {
      const tipo = r.o === -1 ? 'nose' : (r.c ?? 'sabia')
      conteo[tipo][0] += 1
      if (r.o === 0) conteo[tipo][1] += 1
      if (r.o !== 0 && r.c === 'sabia') segurasErradas.push(i)
      for (const c of r.cambios ?? []) {
        totalCambios += 1
        if (c.a === 0 && c.de !== 0) mejoraron += 1
        if (c.de === 0 && c.a !== 0) empeoraron += 1
      }
    }
    if (v < 1 && !repasar.includes(p.k)) repasar.push(p.k)
  })
  let nivelGeneral = 0
  for (let n = 1; n <= banco.max; n++) {
    const [pt, tot] = porNivel[n] ?? [0, 0]
    if (!pasa(pt, tot, reglas)) break
    nivelGeneral = n
  }
  // Un bloque recibe el nivel que la prueba midió en él: necesita una pregunta suya de ese nivel y
  // aprobar sus preguntas hasta ese nivel. Como un bloque se mide con pocas preguntas, puede quedar
  // como mucho un nivel por encima de la lectura general.
  const porBloque: Record<string, number> = {}
  const claves = [...new Set(banco.preguntas.map((p) => p.b))]
  for (const b of claves) {
    porBloque[b] = 0
    for (let n = Math.min(banco.max, nivelGeneral + 1); n >= 1; n--) {
      const suyas = banco.preguntas.map((p, i) => ({ p, i })).filter(({ p }) => p.b === b && p.n <= n)
      if (!suyas.some(({ p }) => p.n === n)) continue
      const pt = suyas.reduce((s, { i }) => s + puntaje(deI.get(i), reglas), 0)
      if (pasa(pt, suyas.length, reglas)) {
        porBloque[b] = n
        break
      }
    }
  }
  const total = banco.preguntas.length
  return {
    nivelGeneral,
    porcentaje: total ? Math.round((puntos / total) * 100) : 0,
    porNivel,
    porBloque,
    conteo,
    segurasErradas,
    repasar,
    cambios: { total: totalCambios, mejoraron, empeoraron },
    segundos: Math.round(respuestas.reduce((s, r) => s + (r.seg || 0), 0)),
  }
}

/** La evidencia que deja una Prueba de nivel terminada. */
export function evidenciaDePrueba(banco: BancoHerramienta, respuestas: RespuestaPrueba[], reglas: ReglasNiveles, disposicion: DetallePrueba['disposicion'], fecha = Date.now()): EvidenciaNivel {
  const r = evaluarPrueba(banco, respuestas, reglas)
  return {
    id: uid('ev'),
    tipo: 'prueba',
    fecha,
    nivel: Math.max(1, r.nivelGeneral),
    aprobada: r.nivelGeneral >= 1,
    porcentaje: r.porcentaje,
    detalle: `${banco.nombre}: ${banco.preguntas.length} preguntas. Lectura: ${NIVELES[r.nivelGeneral]}.`,
    prueba: {
      banco: banco.id,
      ...(banco.sel ? { sel: banco.sel } : {}),
      segundos: r.segundos,
      nivelGeneral: r.nivelGeneral,
      porBloque: r.porBloque,
      porNivel: r.porNivel,
      ...(disposicion && (disposicion.energia || disposicion.motivo) ? { disposicion } : {}),
      respuestas,
    },
  }
}

/* ───────────── Nivel de cada bloque ───────────── */

/** Hasta qué nivel respalda una evidencia a un bloque (0 = no lo respalda). */
export function nivelQueRespalda(e: EvidenciaNivel, b: BloqueNivel, reglas: ReglasNiveles): number {
  if (e.tipo === 'curso') return 0
  if (e.tipo === 'prueba' && e.prueba) return b.clave ? Math.min(e.nivel, e.prueba.porBloque?.[b.clave] ?? 0) : 0
  if (e.bloqueId && e.bloqueId !== b.id) return 0
  const aprobada = e.tipo === 'cuestionario' && e.porcentaje !== undefined ? e.porcentaje >= reglas.umbral : e.aprobada
  return aprobada ? e.nivel : 0
}

export const fechaCorta = (t: number) => new Date(t).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' })
export const fechaLarga = (t: number) => new Date(t).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })

export interface EstadoBloque {
  nivel: number
  /** La evidencia más reciente que sostiene el nivel ya pasó la vigencia. */
  porRevisar: boolean
  /** Qué falta para el nivel siguiente (si no está en Dominio). */
  siguiente?: { nivel: number; faltan: string[] }
  /** Evidencias que respaldan algo en este bloque, de la más nueva a la más vieja. */
  evidencias: EvidenciaNivel[]
}

const esPrueba = (e: EvidenciaNivel) => e.tipo === 'prueba' || e.tipo === 'cuestionario'
const esExterna = (e: EvidenciaNivel) => e.tipo === 'proyecto' || e.tipo === 'certificado'

/** Qué falta para el nivel n (lista vacía = cumple). Cada nivel pide también los anteriores. */
function faltanPara(n: number, ev: EvidenciaNivel[], nivelDe: (e: EvidenciaNivel) => number, reglas: ReglasNiveles, sinPreguntas: false | 'banco' | 'intento'): string[] {
  const nombre = NIVELES[n]
  const faltan: string[] = []
  if (n >= 4) {
    if (!ev.some((e) => esExterna(e) && nivelDe(e) >= n)) faltan.push(`Un proyecto real o un certificado de nivel ${nombre}`)
    return faltan
  }
  const pruebas = ev.filter((e) => esPrueba(e) && nivelDe(e) >= n).sort((a, z) => a.fecha - z.fecha)
  if (!pruebas.length)
    faltan.push(
      sinPreguntas === 'banco'
        ? `Aprobar un cuestionario de nivel ${nombre} sobre este bloque (la Prueba de nivel no tiene preguntas suyas; sirve un Cuestionario con IA)`
        : sinPreguntas === 'intento'
          ? `Aprobar una prueba de nivel ${nombre} (${reglas.umbral} % o más). Las que hiciste no tocaron este bloque: otro intento puede traer sus preguntas, o sirve un Cuestionario con IA`
          : `Aprobar una prueba de nivel ${nombre} (${reglas.umbral} % o más)`,
    )
  if (n >= 2) {
    const dias = reglas.diasRepeticion
    if (dias > 0) {
      if (!pruebas.length) faltan.push(`Repetirla ${dias} días después o más`)
      else if (pruebas[pruebas.length - 1].fecha - pruebas[0].fecha < dias * DIA) faltan.push(`Repetir la prueba desde el ${fechaCorta(pruebas[0].fecha + dias * DIA)}`)
    }
    if (!ev.some((e) => e.tipo === 'caso' && nivelDe(e) >= n)) faltan.push(`Resolver un caso sin guía de nivel ${nombre}`)
    if (!ev.some((e) => e.tipo === 'explicacion' && nivelDe(e) >= n)) faltan.push(`Explicar con tus palabras un tema de nivel ${nombre}`)
  }
  if (n === 3 && !ev.some((e) => esExterna(e) && nivelDe(e) >= n)) faltan.push(`Un proyecto real o un certificado de nivel ${nombre}`)
  return faltan
}

export function estadoBloque(f: FichaNivel, b: BloqueNivel, reglasEntrada: ReglasNiveles, hoy = Date.now()): EstadoBloque {
  const reglas = reglasDe(reglasEntrada)
  const nivelDe = (e: EvidenciaNivel) => nivelQueRespalda(e, b, reglas)
  const ev = f.evidencias.filter((e) => nivelDe(e) > 0)
  // ¿Hubo Pruebas de nivel que no tenían ninguna pregunta de este bloque?
  const pruebasApp = f.evidencias.filter((e) => e.tipo === 'prueba' && e.prueba)
  const ninguna = pruebasApp.length > 0 && pruebasApp.every((e) => !b.clave || !(b.clave in (e.prueba?.porBloque ?? {})))
  const enBanco = !!b.clave && !!bancoDe(f.plantilla)?.preguntas.some((p) => p.b === b.clave)
  const sinPreguntas = ninguna ? (enBanco ? 'intento' : 'banco') : false
  let nivel = 0
  let siguiente: EstadoBloque['siguiente']
  for (let n = 1; n <= 5; n++) {
    const faltan = faltanPara(n, ev, nivelDe, reglas, sinPreguntas)
    if (faltan.length) {
      siguiente = { nivel: n, faltan }
      break
    }
    nivel = n
  }
  // vigencia: la evidencia más nueva que sostiene el nivel alcanzado
  let porRevisar = false
  if (nivel > 0) {
    const sostienen = ev.filter((e) => nivelDe(e) >= nivel && (nivel >= 4 ? esExterna(e) : esPrueba(e)))
    const ultima = Math.max(...sostienen.map((e) => e.fecha))
    porRevisar = Number.isFinite(ultima) && hoy - ultima > reglas.diasVigencia * DIA
  }
  return { nivel, porRevisar, siguiente, evidencias: [...ev].sort((a, z) => z.fecha - a.fecha) }
}

/** ¿Hay que revisar la fuente de un bloque de teoría? (la norma pudo cambiar). */
export function teoriaPorRevisar(b: BloqueNivel, reglas: ReglasNiveles, hoy = Date.now()): 'sin-fecha' | 'vencida' | 'al-dia' {
  if (!b.revisadoEl) return 'sin-fecha'
  return hoy - b.revisadoEl > reglasDe(reglas).diasVigencia * DIA ? 'vencida' : 'al-dia'
}

/** Resumen corto de una ficha para la lista. */
export function resumenFicha(f: FichaNivel, reglas: ReglasNiveles, hoy = Date.now()): string {
  if (f.tipo === 'teoria') {
    const filas = f.bloques.flatMap((b) => b.filas ?? [])
    const aplico = filas.filter((x) => x.estado >= 3).length
    return filas.length ? `${aplico} de ${filas.length} conocimientos en «Aplico» o más` : 'Sin conocimientos aún'
  }
  const niveles = f.bloques.map((b) => estadoBloque(f, b, reglas, hoy).nivel)
  const con = niveles.filter((n) => n > 0)
  if (!con.length) return f.evidencias.length ? 'Sin nivel acreditado aún' : 'Sin evidencias aún'
  const max = Math.max(...con)
  const enMax = niveles.filter((n) => n === max).length
  return `${NIVELES[max]} en ${enMax} de ${niveles.length} bloques`
}

/* ───────────── Constancia ───────────── */

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
const enlaceSeguro = (u?: string) => (u && /^https?:\/\//i.test(u.trim()) ? u.trim() : '')

/** Código corto que cambia si cambia el contenido de la constancia (no es una firma criptográfica). */
export function codigoConstancia(contenido: string): string {
  let a = 0x811c9dc5
  let b = 0x01000193 ^ contenido.length
  for (let i = 0; i < contenido.length; i++) {
    const c = contenido.charCodeAt(i)
    a = Math.imul(a ^ c, 16777619)
    b = Math.imul(b ^ c, 2246822519)
  }
  const t = ((a >>> 0).toString(36) + (b >>> 0).toString(36)).toUpperCase().padStart(8, '0').slice(0, 8)
  return `CV-${t.slice(0, 4)}-${t.slice(4, 8)}`
}

const recortar = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

/** «Prueba de nivel: Básico aprobado con 83 %» (el porcentaje de las preguntas de ese nivel, no el total). */
function textoPrueba(e: EvidenciaNivel): string {
  const n = e.prueba?.nivelGeneral ?? 0
  if (!n) return 'Prueba de nivel sin aprobar Básico'
  const [pt, tot] = e.prueba?.porNivel?.[n] ?? [0, 0]
  return `Prueba de nivel: ${NIVELES[n]} aprobado${tot ? ` con ${Math.round((pt / tot) * 100)} %` : ''}`
}

function lineaEvidencia(e: EvidenciaNivel): string {
  const partes = [e.tipo === 'prueba' && e.prueba ? textoPrueba(e) : TIPOS_EVIDENCIA[e.tipo].nombre + (e.porcentaje !== undefined ? ` ${Math.round(e.porcentaje)} %` : ''), fechaCorta(e.fecha)]
  const det = e.tipo === 'prueba' ? '' : recortar(e.detalle.trim(), 70)
  const url = enlaceSeguro(e.enlace)
  return `${esc(partes.join(' · '))}${det ? ` <span class="det">(${esc(det)})</span>` : ''}${url ? ` <a href="${esc(url)}">enlace</a>` : ''}`
}

/** Resumen del protocolo en palabras (para el pie de la constancia y la pestaña Reglas). */
export function textoProtocolo(r: ReglasNiveles): string {
  const x = reglasDe(r)
  const meses = Math.round(x.diasVigencia / 30)
  return (
    `Básico: prueba aprobada con ${x.umbral} % o más. ` +
    `Intermedio: además, la prueba repetida ${x.diasRepeticion} días después o más, un caso resuelto sin guía y una explicación con palabras propias. ` +
    `Avanzado: además, un proyecto real o un certificado. Experto y Dominio: proyectos o certificados de ese nivel. ` +
    `Un nivel pasa a «por revisar» si su evidencia más reciente tiene más de ${meses} ${meses === 1 ? 'mes' : 'meses'}. ` +
    `Puntaje de cada pregunta: sabida 1; por descarte ${String(x.pesoDescarte).replace('.', ',')}; adivinada 0.`
  )
}

export interface OpcionesConstancia {
  nombre: string
  fichas: FichaNivel[]
  reglas: ReglasNiveles
  hoy?: number
}

const SELLO = `<svg class="sello" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="none" stroke="#b91c1c" stroke-width="1.6"/><circle cx="32" cy="32" r="25.5" fill="none" stroke="#ea580c" stroke-width=".7"/><text x="32" y="38.5" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="19" fill="#7f1d1d" letter-spacing="1">CV</text></svg>`

/** HTML completo (una sola página A4, para imprimir o guardar como PDF) de la constancia. */
export function constanciaHTML({ nombre, fichas, reglas: r0, hoy = Date.now() }: OpcionesConstancia): string {
  const reglas = reglasDe(r0)
  const titular = nombre.trim()
  const secciones: string[] = []
  const formacion: EvidenciaNivel[] = []
  for (const f of fichas) {
    const ref = plantilla(f.plantilla)?.referencia
    if (f.tipo === 'herramienta') {
      const filas: string[] = []
      const enFormacion: string[] = []
      for (const b of f.bloques) {
        const st = estadoBloque(f, b, reglas, hoy)
        if (!st.nivel) {
          enFormacion.push(b.nombre)
          continue
        }
        const ev = st.evidencias.slice(0, 6).map(lineaEvidencia).join('<br>')
        filas.push(
          `<tr><td>${esc(b.nombre)}</td><td class="nivel">${esc(NIVELES[st.nivel])}</td><td>${ev}</td><td class="${st.porRevisar ? 'revisar' : 'vigente'}">${st.porRevisar ? 'Por revisar' : 'Vigente'}</td></tr>`,
        )
      }
      formacion.push(...f.evidencias.filter((e) => e.tipo === 'curso' || e.tipo === 'certificado'))
      secciones.push(
        `<section><h2>${esc(f.nombre)}${ref ? `<small>Temario de referencia: ${esc(ref)}</small>` : ''}</h2>` +
          (filas.length
            ? `<table><thead><tr><th style="width:27%">Bloque</th><th style="width:13%">Nivel</th><th>Evidencias</th><th style="width:12%">Estado</th></tr></thead><tbody>${filas.join('')}</tbody></table>`
            : '<p class="nota">Aún sin niveles acreditados.</p>') +
          (enFormacion.length ? `<p class="nota">En formación: ${esc(enFormacion.join(', '))}.</p>` : '') +
          '</section>',
      )
    } else {
      const filas: string[] = []
      for (const b of f.bloques) {
        const con = (b.filas ?? []).filter((x) => x.estado >= 1 && x.texto.trim())
        if (!con.length) continue
        const rev = b.revisadoEl ? `revisada el ${fechaCorta(b.revisadoEl)}` : 'sin fecha de revisión'
        filas.push(`<tr class="grupo"><td colspan="2">${esc(b.nombre)}</td><td>${esc(b.fuente?.trim() || 'Fuente sin anotar')} · ${esc(rev)}</td></tr>`)
        for (const x of con) filas.push(`<tr><td>${esc(x.texto)}</td><td class="nivel">${esc(ESTADOS_TEORIA[x.estado].nombre)}</td><td class="det">${esc(ESTADOS_TEORIA[x.estado].que)}</td></tr>`)
      }
      formacion.push(...f.evidencias.filter((e) => e.tipo === 'curso' || e.tipo === 'certificado'))
      secciones.push(
        `<section><h2>Conocimientos concretos: ${esc(f.nombre)}${ref ? `<small>${esc(ref)}</small>` : ''}</h2>` +
          (filas.length
            ? `<table><thead><tr><th style="width:42%">Conocimiento</th><th style="width:13%">Hasta dónde</th><th>Qué significa · fuente</th></tr></thead><tbody>${filas.join('')}</tbody></table>`
            : '<p class="nota">Aún sin conocimientos registrados.</p>') +
          '</section>',
      )
    }
  }
  if (formacion.length) {
    const items = formacion
      .sort((a, z) => z.fecha - a.fecha)
      .map((e) => `<li>${lineaEvidencia(e)}</li>`)
    secciones.push(`<section><h2>Formación y certificados</h2><ul class="formacion">${items.join('')}</ul></section>`)
  }
  const cuerpo = secciones.join('')
  const codigo = codigoConstancia(`${titular}|${fechaLarga(hoy)}|${cuerpo}`)
  const emitida = fechaLarga(hoy)
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Constancia de autoevaluación${titular ? ' · ' + esc(titular) : ''}</title>
<style>
@page{size:A4;margin:12mm}
*{box-sizing:border-box}
html,body{margin:0;background:#efe6e0}
body{font-family:Georgia,'Times New Roman',serif;color:#2a1a14;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.hoja{width:210mm;min-height:297mm;margin:16px auto;background:#fff;padding:12mm;box-shadow:0 2px 14px rgba(60,20,10,.12)}
.marco{border:1.6pt solid #b91c1c;padding:3pt;min-height:273mm;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.marco-in{border:.6pt solid #ea580c;padding:12mm 13mm 9mm;min-height:calc(273mm - 6pt - 3.2pt);display:flex;flex-direction:column;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.cab{display:flex;align-items:center;gap:14px;padding-bottom:10px;border-bottom:.6pt solid #ead2c6}
.sello{width:54px;height:54px;flex:none}
.inst{font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:10pt;letter-spacing:.24em;text-transform:uppercase;color:#7f1d1d;font-weight:600}
.inst small{display:block;letter-spacing:.06em;text-transform:none;font-weight:400;color:#8a6b5f;font-size:8.5pt;margin-top:3px}
h1{font-weight:normal;font-size:23pt;text-align:center;margin:20px 0 2px;letter-spacing:.01em}
.sub{text-align:center;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:8.5pt;letter-spacing:.2em;text-transform:uppercase;color:#8a6b5f}
.filete{width:70px;height:2px;background:linear-gradient(90deg,#dc2626,#ea580c);margin:12px auto 16px}
.cuerpo{font-size:11pt;line-height:1.6;text-align:justify;margin:0 0 6px;hyphens:auto}
.titular{font-size:14pt;font-style:italic;white-space:nowrap}
h2{font-size:12pt;margin:16px 0 6px;color:#7f1d1d;padding-bottom:3px;border-bottom:.5pt solid #f0d9cd;break-after:avoid}
h2 small{display:block;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-weight:400;color:#8a6b5f;font-size:7.8pt;margin-top:2px}
table{width:100%;border-collapse:collapse;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:8.8pt}
th{text-align:left;font-weight:600;color:#6b4f43;border-bottom:.8pt solid #d9b3a0;padding:4px 6px;font-size:7.6pt;text-transform:uppercase;letter-spacing:.05em}
td{border-bottom:.4pt solid #eee0d8;padding:5px 6px;vertical-align:top;line-height:1.45}
tr{break-inside:avoid}
tr.grupo td{background:#fdf3ee;font-weight:600;color:#6b4f43}
.nivel{font-weight:700;color:#b91c1c;white-space:nowrap}
.revisar{color:#b45309;font-weight:600}
.vigente{color:#15803d}
.det{color:#6b4f43}
a{color:#b91c1c}
.nota{font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:8.5pt;color:#6b4f43;margin:5px 0 0}
.formacion{font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:8.8pt;margin:4px 0 0;padding-left:18px;line-height:1.55}
.vacio{font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:9.5pt;color:#8a6b5f;text-align:center;margin:24px 0}
.pie{margin-top:auto;padding-top:26px;display:grid;grid-template-columns:1fr 1fr;gap:28px;align-items:end;break-inside:avoid}
.firma{border-top:.7pt solid #2a1a14;padding-top:5px;text-align:center;font-size:10pt}
.firma small{display:block;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:7.8pt;color:#6b4f43;margin-top:2px}
.datos{font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:8pt;color:#6b4f43;text-align:right;line-height:1.6}
.codigo{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:9.5pt;color:#2a1a14;letter-spacing:.06em}
.aviso{font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:7.4pt;color:#6b4f43;border-top:.4pt solid #eee0d8;margin-top:12px;padding-top:7px;line-height:1.5}
@media print{html,body{background:#fff}.hoja{margin:0;width:auto;min-height:0;padding:0;box-shadow:none}.marco{min-height:270mm}.marco-in{min-height:calc(270mm - 6pt - 3.2pt)}}
@media screen and (max-width:820px){.hoja{width:auto;min-height:0;margin:0;padding:10px}.marco,.marco-in{min-height:0}.marco-in{padding:16px}}
</style></head>
<body><div class="hoja"><div class="marco"><div class="marco-in">
<header class="cab">${SELLO}<div class="inst">Cuaderno Vivo<small>Registro personal de aprendizaje</small></div></header>
<h1>Constancia de autoevaluación</h1>
<div class="sub">con evidencias</div>
<div class="filete"></div>
<p class="cuerpo">Se deja constancia de que ${titular ? `<span class="titular">${esc(titular)}</span>` : 'el titular de este cuaderno'} registró en Cuaderno Vivo las evidencias de aprendizaje que se detallan a continuación. Cada nivel indicado cumple todos los requisitos del protocolo de niveles por bloque descrito al pie, con las reglas vigentes al ${esc(emitida)}.</p>
${cuerpo || '<p class="vacio">Elige al menos una ficha con evidencias.</p>'}
<footer class="pie">
<div class="firma">${esc(titular || ' ')}<small>Firma del titular. Declaro que las evidencias registradas son mías.</small></div>
<div class="datos">Emitida el ${esc(emitida)}<br>Código <span class="codigo">${codigo}</span><br>Generada con Cuaderno Vivo</div>
</footer>
<div class="aviso"><strong>Esta constancia es una autoevaluación con evidencias.</strong> No es un certificado oficial ni la emite una institución educativa. Protocolo: ${esc(textoProtocolo(reglas))}</div>
</div></div></div></body></html>`
}

/** Todas las plantillas que se pueden agregar (para el selector). */
export const PLANTILLAS_FICHA = PLANTILLAS.map((p) => ({ id: p.id, nombre: p.nombre, tipo: p.tipo, bloques: p.bloques.length }))

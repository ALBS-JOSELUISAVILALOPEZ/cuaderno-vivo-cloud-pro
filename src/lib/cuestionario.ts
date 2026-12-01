import type { Biblioteca, Contenidos, ResultadoCuestionario } from '../types'
import { numeracion, rutaDeCara } from '../store/useStore'
import { textoPlano } from './indice'
import type { EstadoTarjeta } from './repaso'

/**
 * Cuestionarios con IA: la IA arma preguntas a partir de tus caras (o de un tema que escribas), tú
 * respondes, la app corrige lo cerrado y la IA corrige lo abierto. Aquí está todo lo que no es
 * pantalla: el material con marcas por cara, las instrucciones, la lectura de la respuesta de la IA
 * (que puede venir con errores) y la nota.
 */

export type TipoPregunta = 'unica' | 'varias' | 'vf' | 'corta' | 'larga' | 'completar' | 'ordenar' | 'relacionar' | 'codigo'

export const TIPOS_PREGUNTA: { id: TipoPregunta; nombre: string; detalle: string }[] = [
  { id: 'unica', nombre: 'Opción múltiple (una correcta)', detalle: 'Eliges una de 4 opciones.' },
  { id: 'varias', nombre: 'Casillas (varias correctas)', detalle: 'Marcas todas las correctas; marcar una incorrecta resta.' },
  { id: 'vf', nombre: 'Verdadero o falso', detalle: 'Una afirmación para decir si es cierta.' },
  { id: 'corta', nombre: 'Respuesta corta', detalle: 'Una o dos líneas con tus palabras; la corrige la IA.' },
  { id: 'larga', nombre: 'Respuesta larga (párrafo)', detalle: 'Explicas con tus palabras; la IA dice qué está bien y qué falta.' },
  { id: 'completar', nombre: 'Completar el espacio', detalle: 'Escribes la palabra que falta.' },
  { id: 'ordenar', nombre: 'Ordenar pasos', detalle: 'Pones en orden los pasos de un proceso.' },
  { id: 'relacionar', nombre: 'Relacionar columnas', detalle: 'Unes cada término con su definición.' },
  { id: 'codigo', nombre: 'Ejercicio de Excel, SQL, PL/SQL, DAX o Python', detalle: 'Escribes la fórmula o el código; lo revisa el verificador y la IA.' },
]

/** Tipos que se corrigen en este equipo, sin IA. */
export const CERRADAS: TipoPregunta[] = ['unica', 'varias', 'vf', 'ordenar', 'relacionar']

export const LENGUAJES_EJERCICIO: { id: string; nombre: string }[] = [
  { id: 'excel', nombre: 'Excel' },
  { id: 'sql', nombre: 'SQL' },
  { id: 'plsql', nombre: 'PL/SQL' },
  { id: 'dax', nombre: 'DAX (Power BI)' },
  { id: 'python', nombre: 'Python' },
  { id: 'vbnet', nombre: 'VBA' },
]

export type Dificultad = 'basico' | 'intermedio' | 'avanzado' | 'progresiva'
export const DIFICULTADES: { id: Dificultad; nombre: string; texto: string }[] = [
  { id: 'basico', nombre: 'Básico', texto: 'nivel básico: definiciones, conceptos y datos directos del material' },
  { id: 'intermedio', nombre: 'Intermedio', texto: 'nivel intermedio: aplicar el concepto a un caso y relacionar ideas' },
  { id: 'avanzado', nombre: 'Avanzado', texto: 'nivel avanzado: casos con varias condiciones, excepciones y cálculos' },
  { id: 'progresiva', nombre: 'De básico a avanzado', texto: 'empieza en nivel básico y sube poco a poco hasta avanzado (las primeras preguntas fáciles, las últimas difíciles)' },
]

export type Enfoque = 'material' | 'teoria' | 'herramientas' | 'tema'
export const ENFOQUES: { id: Enfoque; nombre: string; detalle: string }[] = [
  { id: 'material', nombre: 'Examen de lo que estudié', detalle: 'Preguntas solo sobre el texto de las caras elegidas.' },
  { id: 'teoria', nombre: 'Entrevista de RR. HH.: teoría', detalle: 'Como te preguntarían en una entrevista sobre administración de personal, RR. HH. y gestión del talento, a partir de tus caras.' },
  { id: 'herramientas', nombre: 'Entrevista técnica: herramientas', detalle: 'Excel, Power BI, SQL, PL/SQL, SAP, Oracle o Talana, a partir de tus caras, con ejercicios.' },
  { id: 'tema', nombre: 'Un tema que escribo', detalle: 'La IA usa lo que sabe del tema (por ejemplo «examen de Oracle HCM Absence»). Verifica cifras y normas.' },
]

export interface Pregunta {
  id: string
  tipo: TipoPregunta
  enunciado: string
  /** unica, varias, vf */
  opciones?: string[]
  /** Índices de las opciones correctas. */
  correctas?: number[]
  /** Respuesta modelo (corta, larga, completar, codigo). */
  modelo?: string
  /** completar: otras formas aceptadas. */
  aceptadas?: string[]
  /** ordenar: los elementos en el orden correcto. */
  orden?: string[]
  /** relacionar: pares [término, definición]. */
  pares?: [string, string][]
  lenguaje?: string
  explicacion?: string
  nivel?: string
  /** Cara de donde sale la pregunta. */
  caraId?: string
}

export interface RespuestaAlumno {
  elegidas?: number[]
  texto?: string
  /** ordenar: los elementos en el orden que puso el alumno. */
  orden?: string[]
  /** relacionar: índice del término → índice de la definición elegida (de pares). */
  pares?: Record<number, number>
}

export interface Correccion {
  /** 0 a 1; null = falta corregir. */
  puntaje: number | null
  comentario?: string
  /** La corrigió la IA (o tú mismo, si no hay IA). */
  por?: 'app' | 'ia' | 'tu'
}

/* ------------------------------------------------------------------ material */

export interface Material {
  texto: string
  /** «C3» → id de la cara */
  mapa: Record<string, string>
  /** Caras con texto que entraron / caras con texto en el alcance. */
  usadas: number
  total: number
}

/** «Tomo 1 Legislación › Libro › Cuaderno › Hoja 3 · Cara A» */
export function rutaLegible(b: Biblioteca, caraId: string): string {
  const { cara, cuaderno, libro, tomo } = rutaDeCara(b, caraId)
  if (!cara) return ''
  const n = numeracion(b, caraId)
  return [tomo?.titulo, libro?.titulo, cuaderno?.titulo, `Hoja ${n.hoja} · ${cara.titulo}`].filter(Boolean).join(' › ')
}

/** Mezcla (Fisher-Yates) sin tocar el original. */
export function mezclar<T>(xs: T[], azar: () => number = Math.random): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const LIMITE_MATERIAL = 70_000
const MIN_POR_CARA = 700

/**
 * Texto de las caras con una marca [C1], [C2]… antes de cada una, para que la IA diga de qué cara
 * sale cada pregunta. Si no cabe todo, se toma una muestra al azar de caras (cada cuestionario,
 * otra muestra) y cada una recortada a su parte del espacio; «prioridad» pone primero las caras
 * que más fallas.
 */
export function materialDeCaras(
  b: Biblioteca,
  contenidos: Contenidos,
  caraIds: string[],
  opciones: { limite?: number; azar?: () => number; prioridad?: (caraId: string) => number; seleccion?: { caraId: string; texto: string } } = {},
): Material {
  const limite = opciones.limite ?? LIMITE_MATERIAL
  const azar = opciones.azar ?? Math.random
  let conTexto: { id: string; texto: string }[]
  if (opciones.seleccion) conTexto = opciones.seleccion.texto.trim() ? [{ id: opciones.seleccion.caraId, texto: opciones.seleccion.texto.trim() }] : []
  else conTexto = caraIds.map((id) => ({ id, texto: textoPlano(contenidos[id]).replace(/\n{3,}/g, '\n\n').trim() })).filter((c) => c.texto && b.caras[c.id])
  const total = conTexto.length
  const cabe = Math.max(1, Math.floor(limite / MIN_POR_CARA))
  let elegidas = conTexto
  const largo = conTexto.reduce((s, c) => s + c.texto.length + 120, 0)
  if (largo > limite && conTexto.length > cabe) {
    // muestra: primero las que más fallas, el resto al azar; luego se devuelven a su orden del libro
    const orden = new Map(conTexto.map((c, i) => [c.id, i]))
    const prio = opciones.prioridad
    const mezcla = mezclar(conTexto, azar)
    const ordenadas = prio ? [...mezcla].sort((x, y) => prio(y.id) - prio(x.id)) : mezcla
    elegidas = ordenadas.slice(0, cabe).sort((x, y) => orden.get(x.id)! - orden.get(y.id)!)
  }
  const largoElegidas = elegidas.reduce((s, c) => s + c.texto.length + 120, 0)
  const porCara = largoElegidas > limite ? Math.max(MIN_POR_CARA - 120, Math.floor(limite / elegidas.length) - 120) : Infinity
  const mapa: Record<string, string> = {}
  const bloques = elegidas.map((c, i) => {
    const marca = `C${i + 1}`
    mapa[marca] = c.id
    const t = c.texto.length > porCara ? c.texto.slice(0, porCara).replace(/\s+\S*$/, '') + ' […]' : c.texto
    return `[${marca}] ${rutaLegible(b, c.id)}\n${t}`
  })
  return { texto: bloques.join('\n\n'), mapa, usadas: elegidas.length, total }
}

/* ------------------------------------------------------------------ instrucciones */

export interface OpcionesCuestionario {
  cantidad: number
  tipos: TipoPregunta[]
  dificultad: Dificultad
  enfoque: Enfoque
  /** Tema libre (enfoque «tema») o indicaciones extra. */
  tema?: string
  lenguajes?: string[]
}

const FORMAS: Record<TipoPregunta, string> = {
  unica: '{"tipo":"unica","enunciado":"…","opciones":["…","…","…","…"],"correcta":0,"explicacion":"…","fuente":"C1","nivel":"basico"}',
  varias: '{"tipo":"varias","enunciado":"… (marca todas las correctas)","opciones":["…","…","…","…","…"],"correctas":[0,2],"explicacion":"…","fuente":"C1","nivel":"intermedio"}',
  vf: '{"tipo":"vf","enunciado":"afirmación","correcta":true,"explicacion":"…","fuente":"C1","nivel":"basico"}',
  corta: '{"tipo":"corta","enunciado":"…","respuesta":"respuesta modelo de 1 o 2 líneas","explicacion":"…","fuente":"C1","nivel":"basico"}',
  larga: '{"tipo":"larga","enunciado":"…","respuesta":"puntos clave que debe mencionar, separados por punto y coma","explicacion":"…","fuente":"C1","nivel":"avanzado"}',
  completar: '{"tipo":"completar","enunciado":"frase con ____ donde va la palabra","respuesta":"palabra","aceptadas":["otra forma válida"],"explicacion":"…","fuente":"C1","nivel":"basico"}',
  ordenar: '{"tipo":"ordenar","enunciado":"Ordena los pasos de …","elementos":["primer paso","segundo paso","tercer paso"],"explicacion":"…","fuente":"C1","nivel":"intermedio"}',
  relacionar: '{"tipo":"relacionar","enunciado":"Relaciona cada término con su definición","pares":[["término","definición"],["término","definición"],["término","definición"]],"explicacion":"…","fuente":"C1","nivel":"intermedio"}',
  codigo: '{"tipo":"codigo","lenguaje":"excel","enunciado":"Escribe una fórmula que … (di en qué celdas están los datos)","respuesta":"solución modelo","explicacion":"…","fuente":"C1","nivel":"intermedio"}',
}

const BASE =
  'Eres un profesor exigente pero amable que prepara a un profesional de RR. HH. de Perú (legislación laboral peruana, planillas, Oracle HCM, Excel, Power BI, SQL). Escribe en español.'

export function instruccionCuestionario(material: string, o: OpcionesCuestionario): string {
  const tipos = o.tipos.length ? o.tipos : (['unica', 'corta'] as TipoPregunta[])
  const dif = DIFICULTADES.find((d) => d.id === o.dificultad) ?? DIFICULTADES[0]
  const lenguajes = (o.lenguajes?.length ? o.lenguajes : ['excel', 'sql']).map((l) => LENGUAJES_EJERCICIO.find((x) => x.id === l)?.id ?? l)
  const conMaterial = o.enfoque !== 'tema' || !!material.trim()
  const queHacer =
    o.enfoque === 'teoria'
      ? 'Arma preguntas como las de una entrevista de trabajo de RR. HH. (administración de personal, recursos humanos, gestión del talento): que pidan explicar, dar ejemplos y resolver casos, basadas en el MATERIAL.'
      : o.enfoque === 'herramientas'
        ? `Arma preguntas como las de una entrevista técnica de herramientas (Excel, Power BI, SQL, PL/SQL, SAP, Oracle HCM, Talana) aplicadas a lo que dice el MATERIAL. Incluye ejercicios prácticos de ${lenguajes.join(', ')}.`
        : o.enfoque === 'tema'
          ? `Arma un cuestionario sobre este TEMA: «${(o.tema ?? '').trim() || 'el material'}».${conMaterial ? ' Usa también el MATERIAL si sirve.' : ''} Usa solo lo que sabes con seguridad; si una cifra o una norma puede haber cambiado, dilo en la explicación con la palabra «verifica».`
          : 'Arma preguntas SOLO sobre lo que dice el MATERIAL. No uses datos, cifras ni normas que no estén en él.'
  const extra = o.enfoque !== 'tema' && o.tema?.trim() ? `\nIndicaciones del alumno: ${o.tema.trim()}` : ''
  return `${BASE}

${queHacer}${extra}

Cantidad: exactamente ${o.cantidad} preguntas.
Tipos que puedes usar (repártelos de forma variada): ${tipos.map((t) => TIPOS_PREGUNTA.find((x) => x.id === t)?.nombre ?? t).join('; ')}.
Dificultad: ${dif.texto}.

Reglas:
- Cada pregunta evalúa una idea distinta; no repitas preguntas.
- Opciones plausibles y del mismo largo; una sola correcta en «unica». No uses «todas las anteriores».
- En «explicacion» di en 1 a 3 líneas por qué esa es la respuesta.${conMaterial ? '\n- En «fuente» pon la marca del fragmento del MATERIAL de donde sale la pregunta (por ejemplo "C3"). Si no sale de ninguno, pon "".' : ''}
- En «nivel» pon "basico", "intermedio" o "avanzado".
- En «codigo», «lenguaje» es uno de: ${lenguajes.join(', ')}. En Excel escribe las funciones en español con punto y coma (por ejemplo =SI(A2>0;"Sí";"No")).

Responde SOLO con JSON válido, sin texto antes ni después, con esta forma:
{"preguntas":[ … ]}
Forma de cada tipo:
${tipos.map((t) => FORMAS[t]).join('\n')}${conMaterial ? `\n\nMATERIAL:\n"""\n${material}\n"""` : ''}`
}

/* ------------------------------------------------------------------ leer la respuesta */

const str = (x: unknown, max = 2000): string => (typeof x === 'string' ? x.trim().slice(0, max) : typeof x === 'number' ? String(x) : '')
const strs = (x: unknown, max = 600): string[] => (Array.isArray(x) ? x.map((y) => str(y, max)).filter(Boolean) : [])

/** Saca el primer objeto o lista JSON de un texto (con ```json, texto alrededor o comas sobrantes). */
export function extraerJSON(texto: string): unknown {
  const sinCerca = texto.replace(/```(?:json)?\s*([\s\S]*?)```/i, '$1')
  const i = sinCerca.search(/[[{]/)
  if (i < 0) return undefined
  const abre = sinCerca[i]
  const cierra = abre === '{' ? '}' : ']'
  const j = sinCerca.lastIndexOf(cierra)
  if (j <= i) return undefined
  const crudo = sinCerca.slice(i, j + 1)
  for (const intento of [crudo, crudo.replace(/,\s*([}\]])/g, '$1'), crudo.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')]) {
    try {
      return JSON.parse(intento)
    } catch {
      /* siguiente intento */
    }
  }
  return undefined
}

const TIPOS_VALIDOS = new Set(TIPOS_PREGUNTA.map((t) => t.id))
const ALIAS_TIPO: Record<string, TipoPregunta> = {
  multiple: 'unica', opcion: 'unica', opcion_multiple: 'unica', single: 'unica', casillas: 'varias', checkbox: 'varias', checkboxes: 'varias', verdadero_falso: 'vf', 'v/f': 'vf', truefalse: 'vf',
  abierta: 'corta', short: 'corta', parrafo: 'larga', long: 'larga', huecos: 'completar', cloze: 'completar', orden: 'ordenar', emparejar: 'relacionar', match: 'relacionar', ejercicio: 'codigo', code: 'codigo',
}

const aBool = (x: unknown): boolean | undefined => {
  if (typeof x === 'boolean') return x
  if (typeof x === 'number') return x === 0 ? true : x === 1 ? false : undefined
  const s = str(x).toLowerCase()
  if (/^(v|verdadero|true|cierto|sí|si)$/.test(s)) return true
  if (/^(f|falso|false|no)$/.test(s)) return false
  return undefined
}

/** Lee el JSON de la IA y deja solo preguntas que se pueden responder y corregir. */
export function parsearCuestionario(texto: string, mapa: Record<string, string> = {}, azar: () => number = Math.random): { preguntas: Pregunta[]; descartadas: number } {
  const j = extraerJSON(texto) as { preguntas?: unknown } | unknown[] | undefined
  const lista = Array.isArray(j) ? j : Array.isArray((j as { preguntas?: unknown })?.preguntas) ? ((j as { preguntas: unknown[] }).preguntas as unknown[]) : []
  const preguntas: Pregunta[] = []
  let descartadas = 0
  const vistos = new Set<string>()
  lista.forEach((crudo) => {
    const p = normalizar(crudo, mapa, azar)
    const clave = p?.enunciado.toLowerCase().replace(/\s+/g, ' ')
    if (!p || vistos.has(clave!)) return void descartadas++
    vistos.add(clave!)
    preguntas.push({ ...p, id: `q${preguntas.length + 1}` })
  })
  return { preguntas, descartadas }
}

function normalizar(crudo: unknown, mapa: Record<string, string>, azar: () => number): Omit<Pregunta, 'id'> | null {
  if (!crudo || typeof crudo !== 'object') return null
  const c = crudo as Record<string, unknown>
  const t0 = str(c.tipo).toLowerCase().replace(/[\s-]+/g, '_')
  const tipo = (TIPOS_VALIDOS.has(t0 as TipoPregunta) ? t0 : ALIAS_TIPO[t0]) as TipoPregunta | undefined
  const enunciado = str(c.enunciado ?? c.pregunta)
  if (!tipo || !enunciado) return null
  const fuente = str(c.fuente).replace(/[[\]\s]/g, '').toUpperCase()
  const base: Omit<Pregunta, 'id'> = {
    tipo,
    enunciado,
    explicacion: str(c.explicacion, 1500) || undefined,
    nivel: str(c.nivel, 20) || undefined,
    caraId: mapa[fuente] || undefined,
  }
  switch (tipo) {
    case 'unica':
    case 'varias': {
      const opciones = strs(c.opciones)
      if (opciones.length < 2 || opciones.length > 8) return null
      let correctas = (Array.isArray(c.correctas) ? c.correctas : c.correcta !== undefined ? [c.correcta] : []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < opciones.length)
      correctas = [...new Set(correctas)]
      if (!correctas.length || (tipo === 'unica' && correctas.length !== 1)) {
        if (tipo === 'unica' && correctas.length > 1) return { ...base, tipo: 'varias', ...mezclarOpciones(opciones, correctas, azar) }
        return null
      }
      return { ...base, ...mezclarOpciones(opciones, correctas, azar) }
    }
    case 'vf': {
      const v = aBool(c.correcta ?? c.respuesta)
      if (v === undefined) return null
      return { ...base, opciones: ['Verdadero', 'Falso'], correctas: [v ? 0 : 1] }
    }
    case 'corta':
    case 'larga':
    case 'completar': {
      const modelo = str(c.respuesta, 3000)
      if (!modelo) return null
      return { ...base, modelo, aceptadas: tipo === 'completar' ? strs(c.aceptadas, 200) : undefined }
    }
    case 'ordenar': {
      const orden = [...new Set(strs(c.elementos ?? c.orden ?? c.pasos))]
      if (orden.length < 2 || orden.length > 10) return null
      return { ...base, orden }
    }
    case 'relacionar': {
      const pares = (Array.isArray(c.pares) ? c.pares : [])
        .map((p): [string, string] | null => {
          if (Array.isArray(p)) return p.length >= 2 ? [str(p[0], 300), str(p[1], 600)] : null
          if (p && typeof p === 'object') {
            const o = p as Record<string, unknown>
            return [str(o.termino ?? o.a ?? o.izquierda, 300), str(o.definicion ?? o.b ?? o.derecha, 600)]
          }
          return null
        })
        .filter((p): p is [string, string] => !!p && !!p[0] && !!p[1])
      const unicos = pares.filter((p, i) => pares.findIndex((q) => q[0] === p[0] || q[1] === p[1]) === i)
      if (unicos.length < 2 || unicos.length > 10) return null
      return { ...base, pares: unicos }
    }
    case 'codigo': {
      const modelo = str(c.respuesta, 4000)
      const lenguaje = str(c.lenguaje, 20).toLowerCase().replace('pl/sql', 'plsql').replace('vba', 'vbnet')
      if (!modelo) return null
      return { ...base, modelo, lenguaje: LENGUAJES_EJERCICIO.some((l) => l.id === lenguaje) ? lenguaje : 'excel' }
    }
  }
}

/** Mezcla las opciones (la IA suele poner la correcta siempre en el mismo lugar). */
function mezclarOpciones(opciones: string[], correctas: number[], azar: () => number): { opciones: string[]; correctas: number[] } {
  if (opciones.some((o) => /\b(todas|ninguna)\s+(de\s+)?las\s+anteriores\b|\bambas\b/i.test(o))) return { opciones, correctas: [...correctas].sort((a, z) => a - z) }
  const orden = mezclar(
    opciones.map((_, i) => i),
    azar,
  )
  return { opciones: orden.map((i) => opciones[i]), correctas: orden.map((v, i) => (correctas.includes(v) ? i : -1)).filter((i) => i >= 0) }
}

/* ------------------------------------------------------------------ corregir */

/** Para comparar respuestas escritas: sin tildes, mayúsculas, signos ni espacios de más. */
export const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}%]+/gu, ' ')
    .trim()

export function respondida(p: Pregunta, r: RespuestaAlumno | undefined): boolean {
  if (!r) return false
  switch (p.tipo) {
    case 'unica':
    case 'vf':
    case 'varias':
      return !!r.elegidas?.length
    case 'ordenar':
      return !!r.orden?.length
    case 'relacionar':
      return Object.keys(r.pares ?? {}).length > 0
    default:
      return !!r.texto?.trim()
  }
}

/**
 * Corrige en este equipo lo que se puede corregir sin IA. Devuelve null cuando hace falta la IA
 * (respuesta escrita que no coincide tal cual con la modelo).
 */
export function corregirLocal(p: Pregunta, r: RespuestaAlumno | undefined): Correccion | null {
  if (!respondida(p, r)) return { puntaje: 0, comentario: 'Sin responder.', por: 'app' }
  const resp = r!
  switch (p.tipo) {
    case 'unica':
    case 'vf': {
      const ok = resp.elegidas![0] === p.correctas![0]
      return { puntaje: ok ? 1 : 0, por: 'app' }
    }
    case 'varias': {
      const bien = resp.elegidas!.filter((i) => p.correctas!.includes(i)).length
      const mal = resp.elegidas!.filter((i) => !p.correctas!.includes(i)).length
      const puntaje = Math.max(0, (bien - mal) / p.correctas!.length)
      return { puntaje: redondear(puntaje), comentario: puntaje > 0 && puntaje < 1 ? `Marcaste ${bien} de ${p.correctas!.length} correctas${mal ? ` y ${mal} incorrecta${mal > 1 ? 's' : ''}` : ''}.` : undefined, por: 'app' }
    }
    case 'ordenar': {
      const bien = p.orden!.filter((x, i) => resp.orden![i] === x).length
      const puntaje = bien / p.orden!.length
      return { puntaje: redondear(puntaje), comentario: puntaje < 1 ? `${bien} de ${p.orden!.length} en su lugar.` : undefined, por: 'app' }
    }
    case 'relacionar': {
      const bien = p.pares!.filter((_, i) => resp.pares![i] === i).length
      const puntaje = bien / p.pares!.length
      return { puntaje: redondear(puntaje), comentario: puntaje < 1 ? `${bien} de ${p.pares!.length} bien unidas.` : undefined, por: 'app' }
    }
    case 'completar': {
      const t = normal(resp.texto!)
      if ([p.modelo!, ...(p.aceptadas ?? [])].some((m) => normal(m) === t)) return { puntaje: 1, por: 'app' }
      return null
    }
    default:
      return null
  }
}

const redondear = (x: number) => Math.round(x * 100) / 100

/** Texto de la respuesta del alumno (para la IA, el historial y las tarjetas). */
export function textoRespuesta(p: Pregunta, r: RespuestaAlumno | undefined): string {
  if (!r) return ''
  switch (p.tipo) {
    case 'unica':
    case 'vf':
    case 'varias':
      return (r.elegidas ?? []).map((i) => p.opciones?.[i] ?? '').join(' · ')
    case 'ordenar':
      return (r.orden ?? []).map((x, i) => `${i + 1}. ${x}`).join(' ')
    case 'relacionar':
      return Object.entries(r.pares ?? {})
        .map(([i, j]) => `${p.pares?.[Number(i)]?.[0]} → ${p.pares?.[j]?.[1]}`)
        .join(' · ')
    default:
      return r.texto?.trim() ?? ''
  }
}

/** La respuesta correcta en texto. */
export function textoCorrecto(p: Pregunta): string {
  switch (p.tipo) {
    case 'unica':
    case 'vf':
    case 'varias':
      return (p.correctas ?? []).map((i) => p.opciones?.[i] ?? '').join(' · ')
    case 'ordenar':
      return (p.orden ?? []).map((x, i) => `${i + 1}. ${x}`).join(' ')
    case 'relacionar':
      return (p.pares ?? []).map(([a, b]) => `${a} → ${b}`).join(' · ')
    case 'completar':
      return [p.modelo, ...(p.aceptadas ?? [])].filter(Boolean).join(' / ')
    default:
      return p.modelo ?? ''
  }
}

export interface PorCorregir {
  pregunta: Pregunta
  respuesta: string
  /** Problemas que vio el verificador de código (ejercicios). */
  verificador?: string[]
}

export function instruccionCorreccion(items: PorCorregir[]): string {
  const lista = items
    .map(({ pregunta: p, respuesta, verificador }) =>
      [
        `### ${p.id} (${TIPOS_PREGUNTA.find((t) => t.id === p.tipo)?.nombre ?? p.tipo}${p.lenguaje ? `, ${p.lenguaje}` : ''})`,
        `Pregunta: ${p.enunciado}`,
        `Respuesta modelo: ${p.modelo ?? textoCorrecto(p)}`,
        `Respuesta del alumno: ${respuesta || '(vacía)'}`,
        verificador?.length ? `El verificador de código marcó: ${verificador.join('; ')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n')
  return `${BASE}

Corrige las respuestas del alumno. Acepta sus propias palabras, sinónimos y otro orden si la idea es correcta; no castigues la ortografía. En los ejercicios de código, acepta cualquier solución que dé el mismo resultado (no tiene que ser igual a la modelo).
Puntaje: 1 = correcta, 0.5 = incompleta o con un error menor, 0 = incorrecta o vacía.
En «comentario» (1 a 3 líneas, hablándole de tú): qué tiene bien y qué le falta o qué está mal. Si no tiene 1, vuelve a explicarle en palabras sencillas la idea correcta.

Responde SOLO con JSON válido, sin texto antes ni después:
{"correcciones":[{"id":"q1","puntaje":1,"comentario":"…"}]}

${lista}`
}

export function parsearCorreccion(texto: string): Record<string, Correccion> {
  const j = extraerJSON(texto) as { correcciones?: unknown } | unknown[] | undefined
  const lista = Array.isArray(j) ? j : Array.isArray((j as { correcciones?: unknown })?.correcciones) ? ((j as { correcciones: unknown[] }).correcciones as unknown[]) : []
  const out: Record<string, Correccion> = {}
  for (const x of lista) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    const id = str(o.id, 20)
    const n = Number(o.puntaje)
    if (!id || !Number.isFinite(n)) continue
    out[id] = { puntaje: redondear(Math.min(1, Math.max(0, n > 1 ? n / 100 : n))), comentario: str(o.comentario, 1500) || undefined, por: 'ia' }
  }
  return out
}

/* ------------------------------------------------------------------ nota e historial */

/** Nota sobre 20 (con un decimal) y porcentaje. */
export function nota(correcciones: (Correccion | undefined)[], n: number): { sobre20: number; porcentaje: number; puntos: number } {
  const puntos = correcciones.reduce((s, c) => s + (c?.puntaje ?? 0), 0)
  const r = n ? puntos / n : 0
  return { sobre20: Math.round(r * 200) / 10, porcentaje: Math.round(r * 100), puntos: redondear(puntos) }
}

export const MAX_HISTORIAL_CUESTIONARIOS = 1000
/** Los últimos con el detalle de cada pregunta; los anteriores solo con la nota y las caras. */
export const CON_DETALLE = 25
const corta = (s: string | undefined, n = 300) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || undefined)

export function armarResultado(datos: {
  id: string
  fecha: number
  titulo: string
  alcance: string
  segundos: number
  limiteMin?: number
  preguntas: Pregunta[]
  respuestas: Record<string, RespuestaAlumno>
  correcciones: Record<string, Correccion>
}): ResultadoCuestionario {
  const { preguntas, respuestas, correcciones } = datos
  const porCara: Record<string, [number, number]> = {}
  for (const p of preguntas) {
    if (!p.caraId) continue
    const x = (porCara[p.caraId] ??= [0, 0])
    x[0] = redondear(x[0] + (correcciones[p.id]?.puntaje ?? 0))
    x[1] += 1
  }
  const nt = nota(
    preguntas.map((p) => correcciones[p.id]),
    preguntas.length,
  )
  return {
    id: datos.id,
    fecha: datos.fecha,
    titulo: corta(datos.titulo, 160)!,
    alcance: corta(datos.alcance, 200) ?? '',
    n: preguntas.length,
    puntos: nt.puntos,
    nota: nt.sobre20,
    segundos: Math.round(datos.segundos),
    ...(datos.limiteMin ? { limiteMin: datos.limiteMin } : {}),
    porCara,
    detalle: preguntas.map((p) => ({
      e: corta(p.enunciado, 400)!,
      t: p.tipo,
      p: correcciones[p.id]?.puntaje ?? null,
      r: corta(textoRespuesta(p, respuestas[p.id])),
      ok: corta(textoCorrecto(p)),
      c: corta(correcciones[p.id]?.comentario ?? p.explicacion),
      ...(p.caraId ? { cara: p.caraId } : {}),
    })),
  }
}

/** Agrega un resultado al historial (más nuevos primero) y quita el detalle de los antiguos. */
export function agregarAlHistorial(lista: ResultadoCuestionario[] | undefined, r: ResultadoCuestionario): ResultadoCuestionario[] {
  const sin = (lista ?? []).filter((x) => x.id !== r.id)
  return [r, ...sin]
    .sort((a, z) => z.fecha - a.fecha)
    .slice(0, MAX_HISTORIAL_CUESTIONARIOS)
    .map((x, i) => (i < CON_DETALLE || !x.detalle ? x : (({ detalle: _d, ...resto }) => resto)(x)))
}

/* ------------------------------------------------------------------ tablero */

export interface DominioCara {
  caraId: string
  puntos: number
  total: number
  ultima: number
}
export interface DominioTomo {
  tomoId: string
  titulo: string
  preguntas: number
  puntos: number
  /** % de aciertos en los cuestionarios (null si aún no hay). */
  porcentaje: number | null
  caras: DominioCara[]
  tarjetas: number
  /** Tarjetas en la caja 4 o más (las recuerdas a 1 semana o más). */
  dominadas: number
  /** Tarjetas vencidas para hoy. */
  pendientes: number
}

/** Qué dominas por tomo: aciertos en cuestionarios y cajas de las tarjetas de repaso. */
export function dominio(b: Biblioteca, historial: ResultadoCuestionario[] | undefined, estados: Record<string, EstadoTarjeta> = {}, carasDeTarjetas: Record<string, string> = {}, ahora = Date.now()): DominioTomo[] {
  const porCara = new Map<string, DominioCara>()
  for (const r of historial ?? []) {
    for (const [caraId, [p, t]] of Object.entries(r.porCara ?? {})) {
      if (!b.caras[caraId]) continue
      const d = porCara.get(caraId) ?? { caraId, puntos: 0, total: 0, ultima: 0 }
      d.puntos = redondear(d.puntos + p)
      d.total += t
      d.ultima = Math.max(d.ultima, r.fecha)
      porCara.set(caraId, d)
    }
  }
  const tomoDe = (caraId: string) => rutaDeCara(b, caraId).tomo?.id
  const out: DominioTomo[] = b.tomoIds.map((tid) => ({ tomoId: tid, titulo: b.tomos[tid]?.titulo ?? '', preguntas: 0, puntos: 0, porcentaje: null, caras: [], tarjetas: 0, dominadas: 0, pendientes: 0 }))
  const idx = new Map(out.map((d, i) => [d.tomoId, i]))
  for (const d of porCara.values()) {
    const i = idx.get(tomoDe(d.caraId) ?? '')
    if (i === undefined) continue
    out[i].caras.push(d)
    out[i].preguntas += d.total
    out[i].puntos = redondear(out[i].puntos + d.puntos)
  }
  for (const [id, e] of Object.entries(estados)) {
    const caraId = carasDeTarjetas[id] ?? id.split(':')[0]
    const i = idx.get(tomoDe(caraId) ?? '')
    if (i === undefined) continue
    out[i].tarjetas++
    if (e.caja >= 4) out[i].dominadas++
    if (e.proxima <= ahora) out[i].pendientes++
  }
  for (const d of out) {
    d.porcentaje = d.preguntas ? Math.round((d.puntos / d.preguntas) * 100) : null
    d.caras.sort((a, z) => a.puntos / a.total - z.puntos / z.total || z.total - a.total)
  }
  return out
}

/** Peso para elegir primero las caras que más fallas (0 = sin datos o todo bien). */
export function pesoFallos(historial: ResultadoCuestionario[] | undefined): (caraId: string) => number {
  const m = new Map<string, [number, number]>()
  for (const r of historial ?? []) for (const [c, [p, t]] of Object.entries(r.porCara ?? {})) {
    const x = m.get(c) ?? [0, 0]
    m.set(c, [x[0] + p, x[1] + t])
  }
  return (caraId) => {
    const x = m.get(caraId)
    return x && x[1] ? 1 - x[0] / x[1] : 0
  }
}

/** «12 min 05 s» */
export function duracion(seg: number): string {
  const s = Math.max(0, Math.round(seg))
  const m = Math.floor(s / 60)
  return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`
}

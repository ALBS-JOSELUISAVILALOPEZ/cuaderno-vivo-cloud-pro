import type { TablaSQL } from './datosSql'

/**
 * Ejercicios de Mis niveles: retos ya armados, por herramienta y por nivel, que se resuelven en su
 * propia ventana (fuera de la cara). Si al enviar algo está mal, se resuelve con guía paso a paso.
 *
 * Diferencia con el Cuestionario con IA: el cuestionario se arma en el momento sobre lo que estudiaste
 * (una cara, una hoja, un cuaderno…); los ejercicios son un camino fijo que sube de dificultad.
 */

/** Cómo se sabe si una respuesta está bien. */
export type Comprobacion =
  /** Se ejecuta la consulta sobre las tablas de práctica y se compara con lo que da la consulta modelo. */
  | { tipo: 'sql'; modelo: string; /** El orden de las filas importa (hay ORDER BY en el enunciado). */ orden?: boolean }
  /**
   * Fórmula de Excel, DAX o Power Fx. Se compara con las formas válidas conocidas, sin importar
   * mayúsculas, espacios, «;» o «,», ni el idioma de las funciones (BUSCARX = XLOOKUP).
   * Una forma que empieza con «re:» es una expresión regular sobre la fórmula ya normalizada.
   */
  | { tipo: 'formula'; lenguaje: 'excel' | 'dax' | 'powerfx'; aceptadas: string[]; /** Los «$» cuentan. */ dolar?: boolean }
  /** Una o varias opciones correctas. */
  | { tipo: 'opcion'; opciones: string[]; correctas: number[]; /** Por qué cada opción está bien o mal. */ porque?: string[] }
  /**
   * Ordenar pasos (se dan en el orden correcto; en pantalla salen mezclados). Con `distractores` hay
   * una variante difícil (José, 2 dic 2026): los pasos se mezclan con otros parecidos que no van, hasta
   * sumar 15 opciones; hay que elegir los correctos y ponerlos en orden.
   */
  | { tipo: 'orden'; pasos: string[]; distractores?: { t: string; porque: string }[] }
  /** Respuesta libre que corrige la IA con una pauta (casos de legislación, historias de usuario…). */
  | { tipo: 'ia'; pauta: string; modelo: string }

export interface PasoGuia {
  /** Qué hacer en este paso. */
  que: string
  /** Una ayuda si se traba. */
  pista?: string
  check: Comprobacion
  /** Para qué sirve este paso (se muestra al resolverlo). */
  explica: string
}

/** Tabla que se muestra con el enunciado (en Excel, con letras de columna y números de fila). */
export interface TablaDatos {
  titulo: string
  columnas: string[]
  filas: (string | number | null)[][]
  /** Excel: celda donde empieza (p. ej., «A1»). */
  desde?: string
}

export interface Ejercicio {
  id: string
  /** Ficha (excel, pbi, sql, pp, m365, proc, leg-pe). */
  ficha: string
  /** Clave del bloque de la ficha. */
  bloque: string
  /** 1 básico … 5 dominio. */
  nivel: number
  titulo: string
  /** Un poco de teoría antes de empezar. */
  intro: string
  enunciado: string
  /** Contexto de RR. HH. o del trabajo donde se usa. */
  caso?: string
  /** Tablas propias del ejercicio (las de SQL son comunes y se muestran aparte). */
  datos?: TablaDatos[]
  check: Comprobacion
  pasos: PasoGuia[]
  /** Explicación larga al terminar: qué hizo cada parte y para qué. */
  explicacion: string
  /** Variante (0 o sin poner = el ejercicio tal como está escrito; otra = otros datos). */
  semilla?: number
  /** SQL: las tablas de práctica de esta variante (si no, las de siempre). */
  tablas?: TablaSQL[]
}

export type EstadoEjercicio = 'nuevo' | 'pausa' | 'solo' | 'guiado' | 'mal'

export const ESTADOS_EJERCICIO: Record<EstadoEjercicio, { nombre: string; ayuda: string }> = {
  nuevo: { nombre: 'Sin empezar', ayuda: 'Todavía no lo abriste.' },
  pausa: { nombre: 'En pausa', ayuda: 'Lo dejaste a medias. Si vuelves antes de 10 minutos, sigues donde quedaste; después te toca otro ejercicio del mismo tema.' },
  solo: { nombre: 'Resuelto solo', ayuda: 'Lo enviaste bien sin guía: cuenta como caso sin guía.' },
  guiado: { nombre: 'Resuelto con guía', ayuda: 'Lo terminaste paso a paso. Vuelve a intentarlo solo otro día.' },
  mal: { nombre: 'Guardado mal', ayuda: 'Lo guardaste aceptando que estaba mal. Puedes reintentarlo.' },
}

/** Lo que se guarda de cada ejercicio (en la nube va en su propia fila). */
export interface ProgresoEjercicio {
  id: string
  estado: EstadoEjercicio
  /** Lo último que escribiste o elegiste (para seguir donde lo dejaste). */
  borrador?: string
  /** Paso de la guía donde quedaste. */
  paso?: number
  intentos: number
  /** Segundos en total. */
  seg: number
  /** Primera vez que se abrió y último cambio. */
  inicio: number
  fecha: number
  /** Conversación con la IA en los casos (respuesta y repreguntas). */
  charla?: { de: 'yo' | 'ia'; texto: string }[]
  /** La variante que se está resolviendo (otros datos). El borrador vale solo para ella. */
  semilla?: number
}

export interface ResultadoComprobacion {
  ok: boolean
  /** Qué está mal o qué está bien, en palabras. */
  mensaje: string
  /** SQL: lo que devolvió tu consulta y lo esperado (para mostrarlo en tablas). */
  tuyo?: { columnas: string[]; filas: unknown[][] }
  esperado?: { columnas: string[]; filas: unknown[][] }
  /** Aviso que no cambia el resultado (p. ej., «esto en SQL Server se escribe distinto»). */
  nota?: string
}

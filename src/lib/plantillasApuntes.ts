import type { JSONContent } from '@tiptap/core'

/**
 * Plantillas de apuntes para insertar en una cara: Cornell, página dividida, SQ3R, Feynman, 5W1H, Eisenhower…
 * Todo es contenido normal del editor (títulos, párrafos, listas y tablas), así que se puede editar, borrar,
 * dar formato y, si es largo, pasa solo a la cara siguiente (las tablas se parten por filas y repiten el encabezado).
 * Cada una trae una nota corta de cómo se usa y, si quieres, un ejemplo de RR. HH.
 * Los ejemplos legales son generales y dicen «verifica» donde hay montos o tasas: no se inventan datos.
 */

export type GrupoPlantilla = 'apuntes' | 'lectura' | 'organizar' | 'analizar'
export const GRUPOS_PLANTILLA: { id: GrupoPlantilla; nombre: string }[] = [
  { id: 'apuntes', nombre: 'Tomar apuntes' },
  { id: 'lectura', nombre: 'Leer, entender y recordar' },
  { id: 'organizar', nombre: 'Organizar el estudio' },
  { id: 'analizar', nombre: 'Analizar y decidir' },
]

/** Lo que recibe cada plantilla para armarse. */
export interface Armado {
  /** true: con el ejemplo de RR. HH.; false: vacía para llenar */
  ej: boolean
  /** ancho útil de la cara en px (para las columnas de las tablas) */
  ancho: number
}

export interface PlantillaApuntes {
  id: string
  nombre: string
  grupo: GrupoPlantilla
  /** Para qué sirve (una línea) */
  paraQue: string
  /** Cómo se usa (dos o tres frases); va como nota al inicio si la eliges */
  comoSeUsa: string
  /** palabras para el buscador */
  claves?: string
  armar: (a: Armado) => JSONContent[]
}

/* ---------------------------------------------------------------- piezas */

const RESALTE = '#fde68a'
export const FONDO_CAB = '#fde7dc'
export const FONDO_LADO = '#fff4ec'
export const FONDO_RESUMEN = '#fff7f2'

/** Texto con **negrita** y ==resaltado==. */
export function textos(t: string): JSONContent[] {
  const out: JSONContent[] = []
  for (const parte of t.split(/(\*\*[^*]+\*\*|==[^=]+==)/g)) {
    if (!parte) continue
    if (parte.startsWith('**') && parte.endsWith('**') && parte.length > 4) out.push({ type: 'text', text: parte.slice(2, -2), marks: [{ type: 'bold' }] })
    else if (parte.startsWith('==') && parte.endsWith('==') && parte.length > 4) out.push({ type: 'text', text: parte.slice(2, -2), marks: [{ type: 'highlight', attrs: { color: RESALTE } }] })
    else out.push({ type: 'text', text: parte })
  }
  return out
}
export const p = (t = ''): JSONContent => (t ? { type: 'paragraph', content: textos(t) } : { type: 'paragraph' })
export const h = (nivel: 2 | 3 | 4, t: string): JSONContent => ({ type: 'heading', attrs: { level: nivel }, content: textos(t) })
/** Varios párrafos: una línea por párrafo. */
const ps = (t: string): JSONContent[] => (t ? t.split('\n').map((l) => p(l)) : [p()])

type Item = string | [string, Item[]]
const item = (x: Item, sub: (xs: Item[]) => JSONContent): JSONContent =>
  typeof x === 'string' ? { type: 'listItem', content: [p(x)] } : { type: 'listItem', content: [p(x[0]), sub(x[1])] }
export const vinetas = (xs: Item[]): JSONContent => ({ type: 'bulletList', content: xs.map((x) => item(x, vinetas)) })
export const numeros = (xs: Item[], estilos: string[] = ['decimal', 'lower-alpha', 'lower-roman']): JSONContent => ({
  type: 'orderedList',
  attrs: { estilo: estilos[0] ?? 'decimal' },
  content: xs.map((x) => item(x, (s) => numeros(s, estilos.slice(1).length ? estilos.slice(1) : estilos))),
})
export const tareas = (xs: [string, boolean?][]): JSONContent => ({
  type: 'taskList',
  content: xs.map(([t, hecho]) => ({ type: 'taskItem', attrs: { checked: !!hecho }, content: [p(t)] })),
})
const nota = (t: string): JSONContent => ({ type: 'blockquote', content: [p(t)] })

export type Celda = string | { t: string; fondo?: string; colspan?: number; cab?: boolean }
export interface OpTabla {
  /** proporción de cada columna (se reparte el ancho útil) */
  anchos: number[]
  cab?: string[]
  filas: Celda[][]
  /** fondo de la primera columna (columna de pistas, de categorías…) */
  lado?: boolean
  /** alto mínimo de las filas del cuerpo (px), para dejar espacio al escribir */
  alto?: number
}

/** Tabla con anchos en px que suman el ancho útil; la cabecera se repite si la tabla pasa a otra cara. */
export function tabla(ancho: number, o: OpTabla): JSONContent {
  const total = o.anchos.reduce((s, x) => s + x, 0) || 1
  const px = o.anchos.map((x) => Math.max(40, Math.floor((x / total) * ancho)))
  const fila = (celdas: Celda[], esCab: boolean, alto?: number): JSONContent => {
    let col = 0
    const content = celdas.map((c, i) => {
      const d = typeof c === 'string' ? { t: c } : c
      const span = Math.max(1, Math.min(d.colspan ?? 1, px.length - col))
      const cw = px.slice(col, col + span)
      col += span
      const fondo = d.fondo ?? (esCab ? FONDO_CAB : o.lado && i === 0 ? FONDO_LADO : null)
      return {
        type: esCab || d.cab ? 'tableHeader' : 'tableCell',
        attrs: { colspan: span, rowspan: 1, colwidth: cw, ...(fondo ? { fondo } : {}), ...(!esCab ? { valign: 'top' } : {}) },
        content: ps(d.t),
      }
    })
    // si faltan celdas, se completan vacías (una tabla debe ser rectangular)
    while (col < px.length) {
      content.push({ type: esCab ? 'tableHeader' : 'tableCell', attrs: { colspan: 1, rowspan: 1, colwidth: [px[col]], ...(esCab ? { fondo: FONDO_CAB } : { valign: 'top' }) }, content: [p()] })
      col++
    }
    return { type: 'tableRow', ...(alto ? { attrs: { alto } } : {}), content }
  }
  return {
    type: 'table',
    content: [...(o.cab ? [fila(o.cab, true)] : []), ...o.filas.map((f) => fila(f, false, o.alto))],
  }
}

/** «Martes 1 de diciembre» (la fecha de hoy). */
const hoyLargo = () => {
  const t = new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
/** Filas vacías para llenar (n filas de m columnas). */
const vacias = (n: number, m: number): Celda[][] => Array.from({ length: n }, () => Array.from({ length: m }, () => ''))
/** El ejemplo si se pidió; si no, filas vacías. */
const segun = (a: Armado, ejemplo: Celda[][], n: number, m: number): Celda[][] => (a.ej ? ejemplo : vacias(n, m))
/** Texto del ejemplo o una línea para llenar. */
const o = (a: Armado, ejemplo: string, vacio = '') => (a.ej ? ejemplo : vacio)

/* ---------------------------------------------------------------- plantillas */

export const PLANTILLAS_APUNTES: PlantillaApuntes[] = [
  /* ------------------------------------------------ Tomar apuntes */
  {
    id: 'cornell',
    nombre: 'Cornell',
    grupo: 'apuntes',
    paraQue: 'Ordenar lo que aprendes en el momento: pistas a la izquierda, notas a la derecha y un resumen abajo.',
    comoSeUsa:
      'Durante la clase o la lectura escribe en «Notas». Después, en «Pistas», pon preguntas o palabras clave que te recuerden cada nota. Al final escribe el resumen con tus palabras. Para repasar, tapa las notas y responde las pistas.',
    claves: 'cornell pistas preguntas notas resumen columna',
    armar: (a) => [
      h(2, o(a, 'CTS: qué es y cuándo se deposita', 'Tema: ')),
      tabla(a.ancho, {
        anchos: [3, 7],
        cab: ['Pistas y preguntas', 'Notas'],
        lado: true,
        alto: a.ej ? undefined : 90,
        filas: [
          ...segun(
            a,
            [
              ['¿Qué es la CTS?', 'Compensación por Tiempo de Servicios: un ahorro que protege al trabajador cuando deja su empleo (TUO del D. Leg. 650).'],
              ['¿Cuándo se deposita?', 'Dos veces al año: en los primeros quince días de mayo y de noviembre, en la cuenta CTS que elige el trabajador.'],
              ['¿Qué remuneración se toma?', 'La remuneración computable: el básico más los conceptos regulares; la gratificación entra como un sexto. **Verifica** los conceptos en la norma.'],
              ['¿Cómo se calcula?', 'Remuneración computable entre 12, por los meses completos del semestre (más los días). Usa la calculadora CTS de la app.'],
            ],
            5,
            2,
          ),
          [{ t: o(a, '**Resumen:** la CTS es un ahorro obligatorio que el empleador deposita dos veces al año y sirve de respaldo al cesar. Se calcula con la remuneración computable y el tiempo trabajado en el semestre.', '**Resumen** (con tus palabras):'), colspan: 2, fondo: FONDO_RESUMEN }],
        ],
      }),
    ],
  },
  {
    id: 'pagina-dividida',
    nombre: 'Página dividida',
    grupo: 'apuntes',
    paraQue: 'Separar las ideas principales de los detalles y ejemplos.',
    comoSeUsa: 'A la izquierda, la idea principal en pocas palabras. A la derecha, los detalles, datos, ejemplos o la norma. Sirve mucho para normas y procesos.',
    claves: 'split page dos columnas ideas detalles',
    armar: (a) => [
      h(2, o(a, 'Gratificaciones', 'Tema: ')),
      tabla(a.ancho, {
        anchos: [35, 65],
        cab: ['Ideas principales', 'Detalles y ejemplos'],
        lado: true,
        alto: a.ej ? undefined : 70,
        filas: segun(
          a,
          [
            ['Son dos al año', 'Fiestas Patrias (julio) y Navidad (diciembre). Ley 27735.'],
            ['Monto completo o proporcional', 'Completa si trabajó todo el semestre; si no, proporcional a los meses completos. **Verifica** los casos especiales.'],
            ['Bonificación extraordinaria', 'Se suma lo que el empleador no aporta a EsSalud sobre la gratificación (Ley 30334). **Verifica** el porcentaje vigente.'],
          ],
          6,
          2,
        ),
      }),
    ],
  },
  {
    id: 'glosario',
    nombre: 'Glosario: palabras técnicas y del diccionario',
    grupo: 'apuntes',
    paraQue: 'Juntar las palabras que aprendes, separando las técnicas (que no están en el diccionario) de las que sí están, con todas sus acepciones.',
    comoSeUsa:
      'Una fila por palabra. En «Tipo» pon Técnica si no está en el diccionario (o está con otro sentido) y Diccionario si está en el DLE (dle.rae.es): ahí copia cada acepción con su número, tal cual, sin resumirla. La fuente manda: para una palabra técnica, la norma, la documentación oficial o el curso. Puedes pegar el texto o, en el iPad, escribirlo con el Pencil dentro de la celda. Para buscar una palabra luego, usa el buscador de la biblioteca.',
    claves: 'glosario diccionario vocabulario palabras terminos tecnicos acepciones rae dle sinonimos',
    armar: (a) => [
      h(2, o(a, 'Glosario: Excel y planillas', 'Glosario: ')),
      tabla(a.ancho, {
        anchos: [18, 13, 39, 15, 15],
        cab: ['Palabra', 'Tipo', 'Acepciones o significado', 'Sinónimos / relacionadas', 'Fuente'],
        alto: a.ej ? undefined : 50,
        filas: segun(
          a,
          [
            ['**Hardcoding**', 'Técnica', 'Escribir un valor fijo dentro de una fórmula en vez de tomarlo de una celda o tabla. Ej.: =B2*0.09 en lugar de =B2*Tasa.', 'valor fijo, «en duro»', 'Curso o documentación que estés usando'],
            ['**Remuneración computable**', 'Técnica', 'Lo que se toma como base para calcular un beneficio (por ejemplo, la CTS). **Verifica** los conceptos en la norma de cada beneficio.', 'base de cálculo', 'TUO del D. Leg. 650 (CTS)'],
            ['**Devengar**', 'Diccionario', '1. (copia aquí la acepción 1 del DLE)\n2. (y las demás, con su número)', '', 'DLE, dle.rae.es'],
          ],
          8,
          5,
        ),
      }),
    ],
  },
  {
    id: 'definicion-ejemplo',
    nombre: 'Definición y ejemplo (dos columnas)',
    grupo: 'apuntes',
    paraQue: 'Aprender términos y funciones con su ejemplo práctico al lado.',
    comoSeUsa: 'Una fila por término: a la izquierda la definición corta; a la derecha un ejemplo que tú mismo puedas repetir. Para Excel, escribe la función en inglés y en español.',
    claves: 'definiciones ejemplos glosario excel funciones dos columnas',
    armar: (a) => [
      h(2, o(a, 'Excel para planillas', 'Tema: ')),
      tabla(a.ancho, {
        anchos: [45, 55],
        cab: ['Definición', 'Ejemplo práctico'],
        alto: a.ej ? undefined : 60,
        filas: segun(
          a,
          [
            ['**XLOOKUP / BUSCARX**: busca un valor en una columna y devuelve lo que está en otra.', '=XLOOKUP(A2, Personal[DNI], Personal[Área])\n=BUSCARX(A2; Personal[DNI]; Personal[Área])\nTrae el área del trabajador según su DNI.'],
            ['**SUMIFS / SUMAR.SI.CONJUNTO**: suma solo las filas que cumplen varias condiciones.', '=SUMIFS(Planilla[Neto], Planilla[Área], "Ventas", Planilla[Mes], 7)\nSuma el neto de Ventas en julio.'],
            ['**Tabla de Excel** (Ctrl+T): rango con nombre que crece solo.', 'Las fórmulas usan Personal[DNI] en vez de A2:A500: no hay que cambiarlas al agregar trabajadores.'],
          ],
          6,
          2,
        ),
      }),
    ],
  },
  {
    id: 'esquema',
    nombre: 'Esquema numerado',
    grupo: 'apuntes',
    paraQue: 'Ver la estructura de un tema de lo general a lo particular.',
    comoSeUsa: 'Cada nivel es un tema más específico. Escribe frases cortas; con Tab bajas de nivel y con Shift+Tab subes. Ideal para normas largas y temarios.',
    claves: 'outline esquema jerarquico niveles temario',
    armar: (a) => [
      h(2, o(a, 'Contratación laboral', 'Tema: ')),
      a.ej
        ? numeros(
            [
              ['Contrato a plazo indeterminado', ['Es la regla general (TUO del D. Leg. 728, D. S. 003-97-TR).']],
              ['Contratos sujetos a modalidad', ['De naturaleza temporal', 'De naturaleza accidental', 'De obra o servicio']],
              ['Periodo de prueba', ['Tres meses en general.', 'Puede ser mayor para personal de confianza o de dirección: **verifica** los plazos.']],
            ],
            ['upper-roman', 'decimal', 'lower-alpha'],
          )
        : numeros([['', ['', ['', ['']]]], ['', ['']], ['', ['']]], ['upper-roman', 'decimal', 'lower-alpha']),
    ],
  },
  {
    id: 'tabla-conceptos',
    nombre: 'Tabla de conceptos (charting)',
    grupo: 'apuntes',
    paraQue: 'Comparar varios conceptos con las mismas preguntas.',
    comoSeUsa: 'Una fila por concepto y una columna por pregunta (qué es, quién, cuándo, norma). Al llenar, se ven las diferencias de un vistazo. Cambia las columnas según el tema.',
    claves: 'charting cuadro comparativo conceptos matriz',
    armar: (a) => [
      h(2, o(a, 'Beneficios sociales', 'Tema: ')),
      tabla(a.ancho, {
        anchos: [18, 34, 26, 22],
        cab: ['Concepto', 'Qué es', 'Cuándo', 'Norma o fuente'],
        lado: true,
        alto: a.ej ? undefined : 50,
        filas: segun(
          a,
          [
            ['CTS', 'Ahorro que protege al trabajador al cesar.', 'Depósitos en mayo y noviembre.', 'TUO del D. Leg. 650'],
            ['Gratificación', 'Pago extra por Fiestas Patrias y Navidad.', 'Julio y diciembre.', 'Ley 27735'],
            ['Vacaciones', '30 días calendario de descanso pagado por cada año completo de servicios.', 'Según el rol de vacaciones.', 'D. Leg. 713'],
          ],
          5,
          4,
        ),
      }),
    ],
  },
  {
    id: 'oraciones',
    nombre: 'Método de oraciones',
    grupo: 'apuntes',
    paraQue: 'Anotar rápido cuando el tema va muy deprisa: una idea, una oración numerada.',
    comoSeUsa: 'Escribe cada idea nueva como una oración completa y numerada. Después agrúpalas por tema o pásalas a una tabla.',
    claves: 'sentence method oraciones numeradas rapido',
    armar: (a) => [
      h(2, o(a, 'Remuneración', 'Tema: ')),
      numeros(
        a.ej
          ? [
              'La remuneración es lo que el trabajador recibe por sus servicios, en dinero o en especie, siempre que sea de su libre disposición.',
              'No todo lo que se entrega es remuneración: hay conceptos que la ley excluye. **Verifica** la lista en el TUO del D. Leg. 728.',
              'La remuneración computable es la base para calcular beneficios como la CTS.',
            ]
          : ['', '', '', '', ''],
      ),
    ],
  },
  {
    id: 'cajas',
    nombre: 'Cajas (boxing)',
    grupo: 'apuntes',
    paraQue: 'Agrupar en cajas las ideas que van juntas.',
    comoSeUsa: 'Cada caja es un subtema con su título en negrita. Escribe dentro solo lo de ese subtema. Al repasar, intenta recordar el contenido de cada caja viendo solo su título.',
    claves: 'boxing cajas recuadros bloques subtemas',
    armar: (a) => [
      h(2, o(a, 'La planilla mensual', 'Tema: ')),
      tabla(a.ancho, {
        anchos: [1, 1],
        alto: a.ej ? undefined : 120,
        filas: a.ej
          ? [
              [{ t: '**Ingresos**\nBásico, asignación familiar, horas extra, comisiones.', fondo: FONDO_RESUMEN }, { t: '**Descuentos al trabajador**\nPensión (AFP u ONP), renta de quinta categoría, adelantos.', fondo: FONDO_RESUMEN }],
              [{ t: '**Aportes del empleador**\nEsSalud y otros según el caso. **Verifica** las tasas vigentes.', fondo: FONDO_RESUMEN }, { t: '**Declaración**\nPLAME (PDT 601) y T-Registro para las altas y bajas.', fondo: FONDO_RESUMEN }],
            ]
          : [
              [{ t: '**Caja 1**', fondo: FONDO_RESUMEN }, { t: '**Caja 2**', fondo: FONDO_RESUMEN }],
              [{ t: '**Caja 3**', fondo: FONDO_RESUMEN }, { t: '**Caja 4**', fondo: FONDO_RESUMEN }],
            ],
      }),
    ],
  },
  {
    id: 'notas-guiadas',
    nombre: 'Notas guiadas (completar)',
    grupo: 'apuntes',
    paraQue: 'Practicar con frases incompletas: escribes lo que falta.',
    comoSeUsa: 'Escribe frases con espacios en blanco (____) sobre lo más importante y pon las respuestas al final. Al repasar, tapa las respuestas y completa.',
    claves: 'guided notes completar cloze espacios en blanco',
    armar: (a) => [
      h(2, o(a, 'CTS para completar', 'Tema: ')),
      numeros(
        a.ej
          ? ['La CTS se deposita en los primeros quince días de ________ y de ________.', 'La gratificación entra en la remuneración computable de la CTS como un ________.', 'La norma principal de la CTS es el ________.']
          : ['________', '________', '________'],
      ),
      h(3, 'Respuestas'),
      p(o(a, '1. mayo, noviembre · 2. sexto · 3. TUO del D. Leg. 650')),
    ],
  },
  {
    id: 'tarjetas',
    nombre: 'Notas tipo tarjeta',
    grupo: 'apuntes',
    paraQue: 'Escribir desde el inicio en forma de pregunta y respuesta.',
    comoSeUsa: 'Cada fila es una tarjeta: la pregunta a la izquierda y la respuesta corta a la derecha. Para repasarlas con el sistema de cajas, agrégalas en Herramientas › Repaso con tarjetas.',
    claves: 'flashcards tarjetas pregunta respuesta repaso',
    armar: (a) => [
      h(2, o(a, 'Tarjetas: vacaciones', 'Tema: ')),
      tabla(a.ancho, {
        anchos: [1, 1],
        cab: ['Pregunta', 'Respuesta'],
        lado: true,
        alto: a.ej ? undefined : 50,
        filas: segun(
          a,
          [
            ['¿Cuántos días de vacaciones corresponden?', '30 días calendario por cada año completo de servicios.'],
            ['¿Qué norma las regula?', 'El D. Leg. 713.'],
            ['¿Qué pasa si no las goza a tiempo?', 'Hay una indemnización vacacional. **Verifica** cómo se calcula.'],
          ],
          6,
          2,
        ),
      }),
    ],
  },

  /* ------------------------------------------------ Leer, entender y recordar */
  {
    id: 'sq3r',
    nombre: 'SQ3R (leer un capítulo)',
    grupo: 'lectura',
    paraQue: 'Leer un capítulo o una guía larga sin perderte: examinar, preguntar, leer, recitar y repasar.',
    comoSeUsa: 'Antes de leer, mira títulos y gráficos (Examinar) y conviértelos en preguntas. Luego lee buscando las respuestas, dilas con tus palabras sin mirar (Recitar) y al final repasa todo.',
    claves: 'sq3r lectura capitulo examinar preguntar leer recitar repasar',
    armar: (a) => [
      h(2, o(a, 'Lectura: Oracle HCM, primer módulo', 'Lectura: ')),
      h(3, '1. Examinar (Survey)'),
      p(o(a, 'Títulos: estructura de la empresa, puestos, trabajadores. Hay un diagrama de cómo se relacionan.', 'Títulos, gráficos y resúmenes que veo antes de leer:')),
      h(3, '2. Preguntar (Question)'),
      numeros(a.ej ? ['¿Qué diferencia hay entre puesto y cargo?', '¿Por qué la estructura se arma antes de cargar trabajadores?'] : ['', '']),
      h(3, '3. Leer (Read)'),
      p(o(a, 'Respuestas que encontré mientras leía (con la página o sección).', '')),
      h(3, '4. Recitar (Recite)'),
      p(o(a, 'Sin mirar: la estructura es el esqueleto; si está mal, todo lo que se carga después hereda el error.', 'Lo que recuerdo sin mirar, con mis palabras:')),
      h(3, '5. Repasar (Review)'),
      tareas([['Releí mis preguntas y las respondí', false], ['Marqué lo que no supe para repasarlo mañana', false]]),
    ],
  },
  {
    id: 'feynman',
    nombre: 'Feynman (explícalo simple)',
    grupo: 'lectura',
    paraQue: 'Comprobar si de verdad entiendes algo explicándolo con palabras sencillas.',
    comoSeUsa: 'Escribe el concepto, explícalo como a alguien que no sabe nada, marca dónde te trabaste y vuelve a la fuente para eso. Termina con una versión simple y una analogía. En Conversar con la IA, el modo Feynman revisa tu explicación.',
    claves: 'feynman explicar simple analogia vacios',
    armar: (a) => [
      h(2, o(a, 'Rotación de personal', 'Concepto: ')),
      h(3, '1. Lo explico con palabras simples'),
      p(o(a, 'Es cuánta gente se va de la empresa en un periodo, comparada con cuánta gente hay en promedio.')),
      h(3, '2. Dónde me trabé'),
      p(o(a, '¿Cuento las salidas voluntarias y los despidos juntos o por separado?')),
      h(3, '3. Lo que revisé en la fuente'),
      p(o(a, 'Se suele medir el total y también por separado (voluntaria e involuntaria). Fórmula usual: salidas del periodo entre el promedio de trabajadores, por 100.')),
      h(3, '4. Versión final y analogía'),
      p(o(a, 'Es como una tina con el tapón suelto: la rotación mide cuánta agua se escapa mientras sigues llenando.')),
    ],
  },
  {
    id: 'qec',
    nombre: 'Pregunta · Evidencia · Conclusión',
    grupo: 'lectura',
    paraQue: 'Responder una pregunta con pruebas y no solo con opinión.',
    comoSeUsa: 'Escribe la pregunta, anota las evidencias que encuentras (con su fuente) y saca una conclusión que se apoye en ellas.',
    claves: 'qec pregunta evidencia conclusion argumentar pensamiento critico',
    armar: (a) => [
      tabla(a.ancho, {
        anchos: [28, 44, 28],
        cab: ['Pregunta', 'Evidencia (con su fuente)', 'Conclusión'],
        alto: a.ej ? undefined : 110,
        filas: segun(
          a,
          [
            [
              '¿El reporte mensual de rotación se hace en Excel o en Power BI?',
              'Excel: rápido para una tabla pequeña y un solo usuario.\nPower BI: se actualiza solo desde la fuente y se comparte con permisos.\nEl reporte lo ven 5 jefes cada mes.',
              'Power BI, porque lo ven varias personas cada mes y debe actualizarse sin copiar y pegar.',
            ],
          ],
          3,
          3,
        ),
      }),
    ],
  },
  {
    id: 'resumen-capas',
    nombre: 'Resumen progresivo (por capas)',
    grupo: 'lectura',
    paraQue: 'Quedarte con lo esencial de un texto largo, poco a poco.',
    comoSeUsa: 'Capa 1: pega o copia el fragmento. Capa 2: pon en negrita lo clave. Capa 3: resalta solo lo más importante de lo que está en negrita. Capa 4: escríbelo en dos o tres líneas con tus palabras.',
    claves: 'progressive summarization resumen capas resaltar negrita',
    armar: (a) => [
      h(2, o(a, 'People Analytics', 'Tema: ')),
      h(3, 'Capas 1 a 3: el texto con negritas y resaltado'),
      p(
        o(
          a,
          'People Analytics es el uso de **datos de las personas** para tomar ==mejores decisiones de RR. HH.==, por ejemplo **predecir quién podría renunciar** o medir si una capacitación mejoró el desempeño.',
          'Pega aquí el fragmento. Luego pon en negrita lo clave y resalta lo esencial.',
        ),
      ),
      h(3, 'Capa 4: en mis palabras'),
      p(o(a, 'Usar datos de los trabajadores para decidir mejor, no por intuición.')),
    ],
  },
  {
    id: 'codificacion-dual',
    nombre: 'Codificación dual (texto + dibujo)',
    grupo: 'lectura',
    paraQue: 'Recordar mejor juntando un texto breve con un dibujo o esquema.',
    comoSeUsa: 'A la izquierda, la idea en pocas palabras. A la derecha, inserta un esquema (Insertar › Esquema), una imagen o dibuja con el lápiz. Explica el dibujo en voz alta al repasar.',
    claves: 'dual coding dibujo imagen esquema visual',
    armar: (a) => [
      h(2, o(a, 'Proceso de planilla', 'Tema: ')),
      tabla(a.ancho, {
        anchos: [45, 55],
        cab: ['Idea en pocas palabras', 'Dibujo o esquema'],
        alto: 140,
        filas: [
          [
            o(a, '1. Asistencia y novedades\n2. Cálculo\n3. Revisión\n4. Pago\n5. Declaración (PLAME)'),
            'Inserta aquí un esquema, una imagen o dibuja con el lápiz.',
          ],
        ],
      }),
    ],
  },
  {
    id: 'notas-diapositivas',
    nombre: 'Notas de diapositivas o video',
    grupo: 'lectura',
    paraQue: 'Seguir una clase con diapositivas o un video sin copiar todo.',
    comoSeUsa: 'Una fila por diapositiva o minuto del video: lo que dice, tu nota y lo que no entendiste. Las preguntas sirven después para Conversar con la IA.',
    claves: 'slides diapositivas video clase curso notas',
    armar: (a) => [
      h(2, o(a, 'Curso: Oracle HCM, módulo 1', 'Clase: ')),
      tabla(a.ancho, {
        anchos: [12, 34, 30, 24],
        cab: ['N.° o min.', 'Lo que dice', 'Mi nota', 'Duda'],
        alto: a.ej ? undefined : 50,
        filas: segun(
          a,
          [
            ['3', 'Estructura de la empresa antes que los trabajadores.', 'Es el esqueleto: si está mal, todo hereda el error.', '¿Se puede cambiar después?'],
            ['7', 'Puestos y cargos.', 'Puesto = lugar en la estructura; cargo = función genérica.', ''],
          ],
          8,
          4,
        ),
      }),
    ],
  },
  {
    id: 'flujo',
    nombre: 'Notas de flujo',
    grupo: 'lectura',
    paraQue: 'Anotar un proceso o una explicación conectando ideas con flechas.',
    comoSeUsa: 'Escribe cada paso o idea en una línea y únelos con → (sigue) y ↳ (detalle). No importa el orden perfecto: importa ver cómo se conectan.',
    claves: 'flow notes flujo flechas proceso conexiones',
    armar: (a) => [
      h(2, o(a, 'Proceso de selección', 'Tema: ')),
      ...(a.ej
        ? [
            p('**Requerimiento de personal** → **Reclutamiento** → **Selección** → **Oferta** → **Incorporación (onboarding)**'),
            p('↳ Reclutamiento: avisos, referidos, bolsas de empleo.'),
            p('↳ Selección: filtro de CV → entrevista → pruebas → referencias.'),
            p('↳ Incorporación: alta en T-Registro y en la planilla, inducción, accesos.'),
          ]
        : [p('________ → ________ → ________'), p('↳ '), p('↳ ')]),
    ],
  },
  {
    id: 'nota-perenne',
    nombre: 'Nota perenne (Zettelkasten)',
    grupo: 'lectura',
    paraQue: 'Guardar una sola idea, bien escrita y conectada con otras, para usarla siempre.',
    comoSeUsa: 'El título es una afirmación. Explica la idea con tus palabras, di por qué importa y enlaza las caras con las que se relaciona (Insertar › Enlace). Una idea por nota.',
    claves: 'evergreen zettelkasten nota atomica perenne enlaces',
    armar: (a) => [
      h(2, o(a, 'La rotación se entiende mejor con el costo de reemplazo', 'Idea (escrita como afirmación): ')),
      p(o(a, '**Idea:** el porcentaje de rotación no dice cuánto pierde la empresa; el costo de reemplazar a cada persona (selección, inducción, curva de aprendizaje) sí.', '**Idea:** ')),
      p(o(a, '**Por qué importa:** con el costo, un jefe entiende la urgencia y aprueba acciones de retención.', '**Por qué importa:** ')),
      p(o(a, '**Se conecta con:** People Analytics · Indicadores de RR. HH. · Marca empleadora', '**Se conecta con:** ')),
      p(o(a, '**Fuente:** mis apuntes del tomo 5.', '**Fuente:** ')),
    ],
  },
  {
    id: 'moc',
    nombre: 'Mapa de contenido (MOC)',
    grupo: 'lectura',
    paraQue: 'Una cara índice que reúne y ordena todo lo que tienes de un tema.',
    comoSeUsa: 'Pon los subtemas y, en cada uno, enlaza las caras donde están (Insertar › Enlace › a una cara). Agrega una línea de por qué va cada uno. Se vuelve tu puerta de entrada al tema.',
    claves: 'moc map of content indice mapa de contenido enlaces',
    armar: (a) => [
      h(2, o(a, 'Mapa: Beneficios sociales', 'Mapa: ')),
      h(3, o(a, 'Los que se depositan o pagan en fechas fijas', 'Subtema')),
      vinetas(a.ej ? ['CTS: mayo y noviembre', 'Gratificaciones: julio y diciembre'] : ['', '']),
      h(3, o(a, 'Los que dependen del tiempo trabajado', 'Subtema')),
      vinetas(a.ej ? ['Vacaciones', 'Liquidación de beneficios al cese'] : ['', '']),
      h(3, 'Pendientes'),
      tareas([[o(a, 'Agregar asignación familiar'), false]]),
    ],
  },
  {
    id: 'code',
    nombre: 'CODE (capturar, organizar, destilar, expresar)',
    grupo: 'lectura',
    paraQue: 'Convertir lo que lees en algo que puedas usar o mostrar.',
    comoSeUsa: 'Captura solo lo que te sirve, organízalo por proyecto o tema, destila lo esencial y exprésalo en algo propio (un resumen, un reporte, una publicación).',
    claves: 'code segundo cerebro capturar organizar destilar expresar para',
    armar: (a) => [
      h(2, o(a, 'Indicadores de RR. HH.', 'Tema: ')),
      tabla(a.ancho, {
        anchos: [20, 80],
        cab: ['Paso', 'Lo que hago'],
        lado: true,
        alto: a.ej ? undefined : 60,
        filas: [
          ['**Capturar**', o(a, 'Guardé 3 artículos y un video sobre rotación y ausentismo.')],
          ['**Organizar**', o(a, 'Los puse en el tomo 5, cuaderno Indicadores.')],
          ['**Destilar**', o(a, 'Me quedo con 5 indicadores y su fórmula.')],
          ['**Expresar**', o(a, 'Armo un tablero de ejemplo en Power BI y lo explico en una cara.')],
        ],
      }),
    ],
  },

  /* ------------------------------------------------ Organizar el estudio */
  {
    id: 'kanban-estudio',
    nombre: 'Kanban de estudio',
    grupo: 'organizar',
    paraQue: 'Ver qué temas te faltan, cuáles estás aprendiendo y cuáles ya dominas.',
    comoSeUsa: 'Escribe cada tema en una columna y muévelo (córtalo y pégalo) a la derecha a medida que avanzas. No tengas más de tres en «Aprendiendo».',
    claves: 'kanban tablero columnas pendiente en curso hecho estudio',
    armar: (a) => [
      h(2, o(a, 'Ruta SQL', 'Tablero: ')),
      tabla(a.ancho, {
        anchos: [1, 1, 1, 1],
        cab: ['Por aprender', 'Aprendiendo', 'Repasar', 'Dominado'],
        alto: 160,
        filas: [[o(a, 'Subconsultas\nFunciones de ventana'), o(a, 'JOIN\nGROUP BY'), o(a, 'WHERE con fechas'), o(a, 'SELECT y FROM')]],
      }),
    ],
  },
  {
    id: 'notas-diarias',
    nombre: 'Notas diarias',
    grupo: 'organizar',
    paraQue: 'Registrar lo que haces y aprendes durante el día, con la hora.',
    comoSeUsa: 'Cada vez que cambias de tarea, escribe una línea: qué hiciste, qué aprendiste y qué sigue. Al final del día, marca lo que pasará a repaso.',
    claves: 'daily notes interstitial journaling diario registro horas',
    armar: (a) => [
      h(2, hoyLargo()),
      tabla(a.ancho, {
        anchos: [12, 30, 33, 25],
        cab: ['Hora', 'Qué hice', 'Qué aprendí', 'Lo siguiente'],
        alto: a.ej ? undefined : 40,
        filas: segun(
          a,
          [
            ['9:00', 'Leí la guía de CTS.', 'La gratificación entra como un sexto.', 'Hacer 2 ejercicios con la calculadora.'],
            ['11:30', 'Practiqué SUMIFS.', 'Varias condiciones van en pares.', 'Repasar mañana.'],
          ],
          8,
          4,
        ),
      }),
    ],
  },
  {
    id: 'bullet-journal',
    nombre: 'Bullet Journal (registro rápido)',
    grupo: 'organizar',
    paraQue: 'Anotar tareas, eventos y notas con signos cortos.',
    comoSeUsa: 'Usa los signos: ☐ tarea, ○ evento, – nota. Al terminar una tarea, márcala. Lo que no hiciste lo pasas al día siguiente o lo descartas.',
    claves: 'bullet journal bujo registro rapido tareas eventos signos',
    armar: (a) => [
      h(2, o(a, 'Esta semana', 'Periodo: ')),
      p('**Signos:** ☐ tarea · ○ evento · – nota'),
      tareas(a.ej ? [['Terminar el cuaderno de Gratificaciones', true], ['Cuestionario del tomo 1', false]] : [['', false], ['', false]]),
      vinetas(a.ej ? ['○ Miércoles: charla de People Analytics', '– Revisar la nueva tasa cuando salga la norma'] : ['○ ', '– ']),
    ],
  },
  {
    id: 'gtd',
    nombre: 'GTD (organizar pendientes)',
    grupo: 'organizar',
    paraQue: 'Sacar los pendientes de la cabeza y decidir qué hacer con cada uno.',
    comoSeUsa: 'Captura todo, aclara qué es cada cosa (¿se hace?, ¿cuál es el siguiente paso?), organízalo en listas, revísalo cada semana y haz lo que toca.',
    claves: 'gtd getting things done pendientes capturar aclarar organizar revisar hacer',
    armar: (a) => [
      h(2, 'Pendientes'),
      tabla(a.ancho, {
        anchos: [20, 80],
        cab: ['Paso', 'Qué va aquí'],
        lado: true,
        alto: a.ej ? undefined : 50,
        filas: [
          ['**Capturar**', o(a, 'Curso de Power BI, examen THR81, ordenar el tomo 2.')],
          ['**Aclarar**', o(a, 'Examen THR81: siguiente paso = ver el temario oficial.')],
          ['**Organizar**', o(a, 'Proyectos: Certificación SAP. Algún día: aprender Python.')],
          ['**Revisar**', o(a, 'Domingos, 20 minutos.')],
          ['**Hacer**', ''],
        ],
      }),
      tareas(a.ej ? [['Ver el temario oficial del THR81', false]] : [['', false]]),
    ],
  },
  {
    id: 'johnny-decimal',
    nombre: 'Johnny Decimal (códigos)',
    grupo: 'organizar',
    paraQue: 'Dar a cada tema un código fijo para encontrarlo siempre.',
    comoSeUsa: 'Áreas de 10 en 10 (10–19, 20–29), categorías dentro (11, 12) y cada cosa con su número (11.01). No más de 10 áreas ni 10 categorías por área.',
    claves: 'johnny decimal codigos numeros organizar categorias',
    armar: (a) => [
      tabla(a.ancho, {
        anchos: [18, 22, 15, 45],
        cab: ['Área', 'Categoría', 'Código', 'Qué guarda'],
        alto: a.ej ? undefined : 40,
        filas: segun(
          a,
          [
            ['10–19 Legislación', '11 Beneficios', '11.01', 'CTS'],
            ['', '11 Beneficios', '11.02', 'Gratificaciones'],
            ['20–29 Sistemas', '21 Oracle HCM', '21.01', 'Estructura de la empresa'],
          ],
          6,
          4,
        ),
      }),
    ],
  },

  /* ------------------------------------------------ Analizar y decidir */
  {
    id: '5w1h',
    nombre: '5W1H (qué, quién, cuándo…)',
    grupo: 'analizar',
    paraQue: 'Entender un caso o un proceso completo respondiendo seis preguntas.',
    comoSeUsa: 'Responde cada pregunta en una o dos líneas. Si una queda vacía, ahí falta información.',
    claves: '5w1h que quien cuando donde por que como preguntas caso',
    armar: (a) => [
      h(2, o(a, 'Caso: pago de la gratificación de julio', 'Caso: ')),
      tabla(a.ancho, {
        anchos: [20, 80],
        lado: true,
        alto: a.ej ? undefined : 40,
        filas: [
          ['**¿Qué?**', o(a, 'Pago de la gratificación por Fiestas Patrias.')],
          ['**¿Quién?**', o(a, 'El empleador, a los trabajadores en planilla.')],
          ['**¿Cuándo?**', o(a, 'En julio; **verifica** la fecha límite en la Ley 27735.')],
          ['**¿Dónde?**', o(a, 'En la boleta de julio y en la PLAME.')],
          ['**¿Por qué?**', o(a, 'Lo manda la ley.')],
          ['**¿Cómo?**', o(a, 'Remuneración computable; proporcional si no trabajó todo el semestre.')],
        ],
      }),
    ],
  },
  {
    id: 'matriz',
    nombre: 'Matriz o cuadrícula (comparar)',
    grupo: 'analizar',
    paraQue: 'Cruzar temas con criterios en celdas, por ejemplo para comparar sistemas.',
    comoSeUsa: 'En las filas, lo que comparas; en las columnas, los criterios. Llena cada celda con una frase corta y deja en blanco lo que aún no sabes (eso es lo que falta investigar).',
    claves: 'grid matrix notes matriz cuadricula comparativa erp sistemas criterios',
    armar: (a) => [
      h(2, o(a, 'Comparar plataformas de RR. HH.', 'Comparación: ')),
      tabla(a.ancho, {
        anchos: [22, 26, 26, 26],
        cab: ['', o(a, 'Qué es', 'Criterio 1'), o(a, 'Para qué empresa', 'Criterio 2'), o(a, 'Planilla en Perú', 'Criterio 3')],
        lado: true,
        alto: a.ej ? undefined : 50,
        filas: segun(
          a,
          [
            ['**SAP SuccessFactors**', 'Suite de RR. HH. en la nube de SAP.', 'Empresas grandes, muchas veces con SAP.', 'Por investigar.'],
            ['**Oracle HCM Cloud**', 'Suite de RR. HH. en la nube de Oracle.', 'Empresas grandes y multinacionales.', 'Por investigar.'],
            ['**Buk**', 'Plataforma latinoamericana de RR. HH. y planillas.', 'Empresas medianas.', 'Por investigar.'],
          ],
          4,
          4,
        ),
      }),
    ],
  },
  {
    id: 'eisenhower',
    nombre: 'Matriz de Eisenhower',
    grupo: 'analizar',
    paraQue: 'Decidir qué hacer primero según lo urgente y lo importante.',
    comoSeUsa: 'Pon cada pendiente en su cuadro. Urgente e importante: hazlo ya. Importante no urgente: agéndalo. Urgente no importante: delégalo. Ni urgente ni importante: elimínalo.',
    claves: 'eisenhower urgente importante prioridades matriz 2x2',
    armar: (a) => [
      tabla(a.ancho, {
        anchos: [16, 42, 42],
        cab: ['', 'Urgente', 'No urgente'],
        lado: true,
        alto: 130,
        filas: [
          ['**Importante**', { t: o(a, '**Hazlo ya**\nCerrar la planilla de hoy.', '**Hazlo ya**'), fondo: '#fee2e2' }, { t: o(a, '**Agéndalo**\nEstudiar para la certificación.', '**Agéndalo**'), fondo: '#ffedd5' }],
          ['**No importante**', { t: o(a, '**Delégalo**\nResponder correos de rutina.', '**Delégalo**'), fondo: '#fef9c3' }, { t: o(a, '**Elimínalo**\nOrdenar archivos que nadie usa.', '**Elimínalo**'), fondo: '#f1f5f9' }],
        ],
      }),
    ],
  },
  {
    id: 'ishikawa',
    nombre: 'Causa y efecto (Ishikawa, en tabla)',
    grupo: 'analizar',
    paraQue: 'Buscar las causas de un problema por categorías (las 6 M).',
    comoSeUsa: 'Escribe el problema arriba. En cada categoría anota las causas posibles; luego marca en negrita las que tienen evidencia. Si quieres el dibujo de espina de pescado, arma un esquema al lado.',
    claves: 'ishikawa espina de pescado causa efecto 6m problema',
    armar: (a) => [
      h(2, o(a, 'Problema: muchas renuncias en el primer año', 'Problema: ')),
      tabla(a.ancho, {
        anchos: [24, 76],
        cab: ['Categoría', 'Causas posibles'],
        lado: true,
        alto: a.ej ? undefined : 45,
        filas: [
          ['Método', o(a, 'Inducción corta o sin plan de 90 días.')],
          ['Mano de obra (personas)', o(a, '**Jefes sin formación en liderazgo.**')],
          ['Máquina (sistemas)', o(a, 'Accesos y equipos que llegan tarde.')],
          ['Materiales', o(a, 'Sin manuales del puesto.')],
          ['Medición', o(a, 'No se hacen entrevistas de salida.')],
          ['Medio (entorno)', o(a, 'Sueldos por debajo del mercado.')],
        ],
      }),
    ],
  },
  {
    id: 'brujula',
    nombre: 'Brújula de ideas',
    grupo: 'analizar',
    paraQue: 'Conectar una idea con lo que la origina, lo que la sigue, lo parecido y lo opuesto.',
    comoSeUsa: 'Pon la idea al centro. Norte: de dónde viene. Sur: a dónde lleva. Este: qué se le parece. Oeste: qué se le opone. Sirve para enlazar temas entre tomos.',
    claves: 'idea compass brujula conexiones relacionar',
    armar: (a) => {
      const c = (t: string, f?: string): Celda => ({ t, fondo: f })
      return [
        tabla(a.ancho, {
          anchos: [1, 1, 1],
          alto: 90,
          filas: [
            [c(''), c(o(a, '**Norte · de dónde viene**\nLa ley obliga a dar un ahorro para el cese.', '**Norte · de dónde viene**'), FONDO_RESUMEN), c('')],
            [
              c(o(a, '**Oeste · qué se opone**\nCobrar todo el beneficio cada mes (no es ahorro).', '**Oeste · qué se opone**'), FONDO_RESUMEN),
              c(o(a, '**CTS**', '**Idea**'), FONDO_CAB),
              c(o(a, '**Este · qué se parece**\nEl fondo de pensiones: también es ahorro obligatorio.', '**Este · qué se parece**'), FONDO_RESUMEN),
            ],
            [c(''), c(o(a, '**Sur · a dónde lleva**\nLiquidación al cese y retiro de la cuenta.', '**Sur · a dónde lleva**'), FONDO_RESUMEN), c('')],
          ],
        }),
      ]
    },
  },
  {
    id: 'mapa-conceptual',
    nombre: 'Mapa conceptual (en frases)',
    grupo: 'analizar',
    paraQue: 'Relacionar conceptos con verbos que dicen cómo se conectan.',
    comoSeUsa: 'Cada fila es una frase: concepto + relación (un verbo) + concepto. Al leerla en voz alta debe tener sentido. Luego puedes dibujarlo con Insertar › Esquema.',
    claves: 'mapa conceptual concept map proposiciones relaciones',
    armar: (a) => [
      tabla(a.ancho, {
        anchos: [35, 30, 35],
        cab: ['Concepto', 'Relación', 'Concepto'],
        alto: a.ej ? undefined : 40,
        filas: segun(
          a,
          [
            ['Remuneración computable', 'es la base de', 'la CTS'],
            ['La gratificación', 'entra como un sexto en', 'la remuneración computable'],
            ['La CTS', 'se deposita en', 'una entidad financiera elegida por el trabajador'],
          ],
          6,
          3,
        ),
      }),
    ],
  },
]

/** Contenido listo para insertar: nota de uso (si se pide) + la plantilla. */
export function armarPlantilla(pl: PlantillaApuntes, op: { ejemplo: boolean; nota: boolean; ancho: number }): JSONContent[] {
  const ancho = Math.max(240, Math.min(2000, Math.round(op.ancho) || 600))
  const cuerpo = pl.armar({ ej: op.ejemplo, ancho })
  const uso = op.nota ? [nota(`**${pl.nombre}. Cómo se usa:** ${pl.comoSeUsa}${op.ejemplo ? ' (El ejemplo es de RR. HH.: cámbialo por tu tema.)' : ''}`)] : []
  return [...uso, ...cuerpo, p()]
}

/** Búsqueda sin tildes por nombre, uso y claves. */
export function buscarPlantillas(q: string): PlantillaApuntes[] {
  const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const palabras = n(q).split(/\s+/).filter(Boolean)
  if (!palabras.length) return PLANTILLAS_APUNTES
  return PLANTILLAS_APUNTES.filter((pl) => {
    const t = n(`${pl.nombre} ${pl.paraQue} ${pl.claves ?? ''}`)
    return palabras.every((w) => t.includes(w))
  })
}

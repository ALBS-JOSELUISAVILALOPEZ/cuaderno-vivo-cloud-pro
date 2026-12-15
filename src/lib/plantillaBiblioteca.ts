import type { TipoCuaderno } from '../types'

/**
 * Plantilla de la Biblioteca acordada con José (29-11-2026): 10 tomos (la ruta SAP se agregó el mismo día).
 * 14-12-2026: el Tomo 1 suma 5 libros y 17 cuadernos con los temas del diplomado de derecho laboral (pedido de José).
 * Solo estructura: cada cuaderno nace con una hoja vacía (Cara A y Cara B, sin papel fijo).
 * No lleva contenido de estudio. Los títulos van sin números: el número del tomo lo pone la app según el orden.
 */
export interface PlantillaCuaderno {
  titulo: string
  descripcion?: string
}

export interface PlantillaLibro {
  titulo: string
  descripcion?: string
  cuadernos: (string | PlantillaCuaderno)[]
}

export interface PlantillaTomo {
  titulo: string
  descripcion?: string
  /** Tipo con el que nacen sus cuadernos: estructurado (en secuencia) o sesion (exploratorio). */
  tipo: TipoCuaderno
  libros: PlantillaLibro[]
}

export const cuadernoDe = (c: string | PlantillaCuaderno): PlantillaCuaderno => (typeof c === 'string' ? { titulo: c } : c)

/** Tomos que sembraba la versión anterior de la app (nombres heredados de los prototipos). */
export const TOMOS_DE_EJEMPLO = ['Legislación laboral y nóminas', 'Oracle Fusion HCM', 'Análisis de datos RR. HH.']

export const PLANTILLA_BIBLIOTECA: PlantillaTomo[] = [
  {
    titulo: 'Legislación Laboral, Planillas y Compensaciones (Perú)',
    descripcion: 'La parte teórica de las normas: qué dice cada norma, quién está obligado, qué se declara y en qué plazos.',
    tipo: 'estructurado',
    libros: [
      { titulo: 'Beneficios sociales y liquidaciones', cuadernos: ['CTS', 'Gratificaciones', 'Vacaciones', 'Liquidaciones'] },
      {
        titulo: 'Remuneraciones, planilla y tributación',
        cuadernos: [
          'Remuneraciones',
          'Renta de 5ta categoría',
          'AFP y ONP',
          'EsSalud',
          'PLAME',
          'T-Registro',
          'AFPnet',
          { titulo: 'Igualdad salarial', descripcion: 'Ley 30709: cuadros de categorías y funciones, criterios remunerativos y prevención de la discriminación.' },
        ],
      },
      {
        titulo: 'Contratación, jornada y regímenes especiales',
        cuadernos: [
          'Contratación',
          'Jornada y horas extra',
          'Régimen MYPE',
          'Construcción civil',
          { titulo: 'BUC', descripcion: 'Bonificación Unificada de Construcción, del régimen de construcción civil.' },
          'Modalidades formativas',
          { titulo: 'Intermediación y tercerización', descripcion: 'Regulación, diferencias y responsabilidades de las empresas.' },
          { titulo: 'Teletrabajo', descripcion: 'Ley 31572: modalidades, acuerdos, obligaciones, desconexión digital y seguridad y salud.' },
          { titulo: 'Facultades del empleador y régimen disciplinario', descripcion: 'Poder de dirección, reglamento interno y sanciones.' },
        ],
      },
      {
        titulo: 'Terminación del vínculo y despido',
        cuadernos: [
          { titulo: 'Terminación del vínculo', descripcion: 'Causas de extinción del contrato: renuncia, mutuo disenso, jubilación y cese colectivo. El cálculo del cese va en Liquidaciones.' },
          { titulo: 'Despido', descripcion: 'Clases, causas, procedimiento y protección frente al despido arbitrario.' },
        ],
      },
      {
        titulo: 'Derecho colectivo del trabajo',
        cuadernos: [
          { titulo: 'Libertad sindical', descripcion: 'Constitución de organizaciones sindicales y protección de la actividad sindical.' },
          { titulo: 'Negociación colectiva y huelga', descripcion: 'Convenios colectivos, huelga y solución de conflictos colectivos.' },
        ],
      },
      {
        titulo: 'Seguridad y salud en el trabajo',
        cuadernos: [
          { titulo: 'Sistema de gestión de SST', descripcion: 'Ley 29783: obligaciones del empleador, sistema de gestión y responsabilidades.' },
          { titulo: 'Accidentes de trabajo y enfermedades profesionales', descripcion: 'Calificación, investigación, SCTR, responsabilidad del empleador e indemnizaciones.' },
        ],
      },
      {
        titulo: 'Inspección y proceso laboral',
        cuadernos: [
          { titulo: 'Inspección laboral', descripcion: 'Facultades de SUNAFIL, actuaciones inspectivas, medidas de requerimiento y actas de infracción.' },
          { titulo: 'Procedimiento sancionador', descripcion: 'Infracciones, multas, recursos administrativos y Tribunal de Fiscalización Laboral.' },
          { titulo: 'Nuevo proceso laboral', descripcion: 'Principios, competencia, etapas, audiencias y actividad probatoria.' },
          { titulo: 'Teoría del caso y litigación', descripcion: 'Estrategia procesal, interrogatorios, actuación probatoria y alegatos.' },
        ],
      },
      {
        titulo: 'Cumplimiento laboral',
        cuadernos: [
          { titulo: 'Hostigamiento sexual', descripcion: 'Prevención, canales de denuncia, investigación, medidas de protección y sanciones.' },
          { titulo: 'Medios digitales y protección de datos', descripcion: 'Datos laborales, videovigilancia, monitoreo digital y responsabilidades del empleador.' },
          { titulo: 'Compliance laboral', descripcion: 'Riesgos, políticas internas, auditorías laborales y programas de cumplimiento normativo.' },
        ],
      },
    ],
  },
  {
    titulo: 'ERPs grandes',
    descripcion: 'Cada ERP grande por separado y completo: gestión de personas, clientes, logística, costos, finanzas y demás.',
    tipo: 'sesion',
    libros: [
      { titulo: 'Oracle Fusion', cuadernos: ['Gestión de personas (HCM)', 'Clientes', 'Logística', 'Costos', 'Finanzas'] },
      { titulo: 'SAP S/4HANA', cuadernos: ['Gestión de personas (HCM y SuccessFactors)', 'Clientes', 'Logística', 'Costos', 'Finanzas'] },
    ],
  },
  {
    titulo: 'Plataformas medianas y locales',
    tipo: 'sesion',
    libros: [
      { titulo: 'Buk', cuadernos: ['Buk'] },
      { titulo: 'Talana', cuadernos: ['Talana'] },
      { titulo: 'Otras plataformas', cuadernos: ['GeoVictoria', 'Ofisis', 'Starsoft'] },
    ],
  },
  {
    titulo: 'Comparativas y herramientas independientes',
    descripcion: 'Comparar los ERPs y plataformas: cuál conviene para cada caso, cuál se usa más y cuál menos. Y las herramientas en la práctica: cómo se registra y se declara paso a paso.',
    tipo: 'sesion',
    libros: [
      { titulo: 'ERPs y plataformas comparadas', cuadernos: ['Oracle, SAP, Buk y Talana'] },
      { titulo: 'Calculadoras', cuadernos: ['CTS', 'Compensación', 'Planillas'] },
      { titulo: 'T-Registro, PLAME y registros locales', cuadernos: ['T-Registro', 'PLAME', 'Registros locales'] },
    ],
  },
  {
    titulo: 'People Analytics, Datos y Desarrollo',
    tipo: 'sesion',
    libros: [
      { titulo: 'Excel avanzado, Power BI y SQL', descripcion: 'Aplicados a recursos humanos.', cuadernos: ['Excel avanzado', 'Power BI', 'SQL'] },
      { titulo: 'KPI e ISO 30414', cuadernos: ['KPI', 'ISO 30414'] },
      { titulo: 'Desarrollo web, APIs y automatizaciones', cuadernos: ['Desarrollo web', 'APIs', 'Automatizaciones'] },
    ],
  },
  {
    titulo: 'Gestión Humana, Selección, Psicología',
    tipo: 'sesion',
    libros: [
      { titulo: 'Reclutamiento y selección por competencias', cuadernos: ['Reclutamiento', 'Selección por competencias'] },
      { titulo: 'Psicología organizacional', cuadernos: ['Psicología organizacional'] },
      { titulo: 'Liderazgo y gestión del cambio', cuadernos: ['Liderazgo', 'Gestión del cambio'] },
      { titulo: 'Desarrollo de personas', cuadernos: ['Desarrollo de personas'] },
    ],
  },
  {
    titulo: 'Ruta de aprendizaje Oracle University',
    descripcion: 'Aprender Oracle enfocado en gestión de personas (HCM), paso a paso por rutas de certificación.',
    tipo: 'sesion',
    libros: [
      {
        titulo: 'Ruta Oracle HCM',
        cuadernos: [
          { titulo: 'Paso 0 · Oracle Cloud Applications Overview', descripcion: 'Gratis, 1h24m. Examen Foundations Associate.' },
          { titulo: 'Paso 1 · HCM Process Essentials', descripcion: '4h58m, con examen.' },
          { titulo: 'Paso 2 · Fundamentos de Core HR', descripcion: 'Sin examen, unas 7h: Workforce Structures, Person, Employment.' },
          { titulo: 'Paso 3 · Absence Management 2025', descripcion: '9h46m.' },
          { titulo: 'Paso 4 · Time and Labor 2026', descripcion: '18h03m.' },
          { titulo: 'Paso 5 · Compensation 2026', descripcion: '22h49m.' },
          { titulo: 'Paso 6 · Payroll México 2026', descripcion: '17h13m.' },
          { titulo: 'Paso 7 · Core HR 2026 completo', descripcion: '53h49m.' },
        ],
      },
    ],
  },
  {
    titulo: 'Ruta de aprendizaje SAP',
    descripcion: 'Aprender SAP enfocado en gestión de personas (SuccessFactors HCM), de básico a consultor, por niveles.',
    tipo: 'sesion',
    libros: [
      {
        titulo: 'Ruta SAP SuccessFactors HCM',
        descripcion:
          'Acceso como profesional independiente: suscripción individual a SAP Learning Hub (USD 1,452.00 al año), con acceso 24/7 a sistemas de práctica (como THR81), sesiones en directo con instructores y 4 intentos de examen de certificación al año.',
        cuadernos: [
          { titulo: 'Nivel inicial · HRSF1', descripcion: 'Fundamentos: arquitectura general de la plataforma SuccessFactors.' },
          { titulo: 'Nivel inicial · THR80', descripcion: 'Fundamentos: arquitectura general de la plataforma SuccessFactors.' },
          { titulo: 'Nivel núcleo · THR81 Employee Central', descripcion: 'Core de consultoría: el módulo obligatorio sobre el que se estructuran los datos de los empleados, puestos y organizaciones.' },
          { titulo: 'Nivel especializado · THR79 Gestión de puestos y estructura' },
          { titulo: 'Nivel especializado · THR94 Gestión del tiempo' },
          { titulo: 'Nivel especializado · THR93 Beneficios globales' },
          { titulo: 'Nivel especializado · THR97 / HR816 Incorporación de personal (onboarding)' },
        ],
      },
    ],
  },
  {
    titulo: 'Oracle APEX y ERPs propios',
    descripcion: 'Oracle APEX y los proyectos de ERP propios: cómo se implementó cada uno, qué se aprendió y qué prácticas se vieron.',
    tipo: 'sesion',
    libros: [
      { titulo: 'Oracle APEX', cuadernos: ['Oracle APEX'] },
      { titulo: 'ERP Selección', cuadernos: ['Selección'] },
      { titulo: 'ERP Capacitación, Contratación y Contratos', cuadernos: ['Capacitación', 'Contratación', 'Contratos'] },
      { titulo: 'ERP Inducción, Onboarding y Retención', cuadernos: ['Inducción', 'Onboarding', 'Retención'] },
      { titulo: 'ERP Indicadores, Compensaciones y Planillas', cuadernos: ['Indicadores', 'Compensaciones', 'Planillas'] },
      { titulo: 'ERP Comunicación, Clima Laboral y Legal', cuadernos: ['Comunicación', 'Clima laboral', 'Legal'] },
    ],
  },
  {
    titulo: 'Ingeniería, Educación, Futuro',
    tipo: 'sesion',
    libros: [
      { titulo: 'Ingeniería de datos', descripcion: 'SQL y datos en general, sin casos de RR. HH.', cuadernos: ['SQL', 'ETL'] },
      { titulo: 'Inteligencia artificial', cuadernos: ['Machine learning', 'NLP'] },
      { titulo: 'Estadística aplicada', cuadernos: ['Estadística aplicada'] },
      { titulo: 'Educación formal', cuadernos: ['PADE ESAN', 'Maestrías'] },
      { titulo: 'Visión empresarial', cuadernos: ['Visión empresarial'] },
    ],
  },
]

/** Compara nombres sin fijarse en mayúsculas, tildes ni espacios de más. */
export function normalizarNombre(t: string | undefined): string {
  return (t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export interface ResumenPlantilla {
  tomos: number
  libros: number
  cuadernos: number
}

interface ArbolMinimo {
  tomoIds: string[]
  tomos: Record<string, { titulo: string; libroIds: string[] } | undefined>
  libros: Record<string, { titulo: string; cuadernoIds: string[] } | undefined>
  cuadernos: Record<string, { titulo: string } | undefined>
}

/**
 * Cuenta lo que la plantilla añadiría a esta biblioteca. Un tomo, libro o cuaderno que ya
 * existe con el mismo nombre (en el mismo lugar) no se vuelve a crear.
 */
export function faltantesPlantilla(b: ArbolMinimo, plantilla: PlantillaTomo[] = PLANTILLA_BIBLIOTECA): ResumenPlantilla {
  const r: ResumenPlantilla = { tomos: 0, libros: 0, cuadernos: 0 }
  for (const pt of plantilla) {
    const tomo = b.tomoIds.map((id) => b.tomos[id]).find((t) => t && normalizarNombre(t.titulo) === normalizarNombre(pt.titulo))
    if (!tomo) r.tomos++
    for (const pl of pt.libros) {
      const libro = tomo?.libroIds.map((id) => b.libros[id]).find((l) => l && normalizarNombre(l.titulo) === normalizarNombre(pl.titulo))
      if (!libro) r.libros++
      for (const nc of pl.cuadernos) {
        const existe = libro?.cuadernoIds.some((id) => normalizarNombre(b.cuadernos[id]?.titulo) === normalizarNombre(cuadernoDe(nc).titulo))
        if (!existe) r.cuadernos++
      }
    }
  }
  return r
}

/** Ids de los tomos de ejemplo de la versión anterior que siguen en la Biblioteca. */
export function tomosDeEjemplo(b: ArbolMinimo): string[] {
  const nombres = new Set(TOMOS_DE_EJEMPLO.map(normalizarNombre))
  return b.tomoIds.filter((id) => nombres.has(normalizarNombre(b.tomos[id]?.titulo)))
}

/**
 * Plantilla de la Biblioteca: los 8 tomos acordados con José (29-11-2026).
 * Solo estructura: cada cuaderno nace con una hoja vacía (Cara A · Teoría, Cara B · Práctica).
 * No lleva contenido de estudio. Los títulos van sin números para que no mientan al mover cosas.
 */
export interface PlantillaLibro {
  titulo: string
  cuadernos: string[]
}

export interface PlantillaTomo {
  titulo: string
  libros: PlantillaLibro[]
}

export const TITULO_CARA_A = 'Cara A · Teoría'
export const TITULO_CARA_B = 'Cara B · Práctica'

export const PLANTILLA_8_TOMOS: PlantillaTomo[] = [
  {
    titulo: 'Legislación Laboral, Planillas y Compensaciones (Perú)',
    libros: [
      { titulo: 'Beneficios sociales y liquidaciones', cuadernos: ['CTS', 'Gratificaciones', 'Vacaciones', 'BUC', 'Liquidaciones'] },
      {
        titulo: 'Remuneraciones, planilla y tributación',
        cuadernos: ['Remuneraciones', 'Renta de 5ta categoría', 'AFP y ONP', 'EsSalud', 'PLAME', 'T-Registro', 'AFPnet'],
      },
      {
        titulo: 'Contratación, jornada y regímenes especiales',
        cuadernos: ['Contratación', 'Jornada y horas extra', 'Régimen MYPE', 'Construcción civil', 'Modalidades formativas'],
      },
    ],
  },
  {
    titulo: 'ERPs grandes',
    libros: [
      { titulo: 'Oracle Fusion HCM + APEX', cuadernos: ['Oracle Fusion HCM', 'Oracle APEX'] },
      { titulo: 'SAP S/4HANA HCM y SuccessFactors', cuadernos: ['SAP S/4HANA HCM', 'SAP SuccessFactors'] },
      { titulo: 'Comparativas y flujos compartidos HCM', cuadernos: ['Comparativas', 'Flujos compartidos'] },
    ],
  },
  {
    titulo: 'Plataformas medianas y locales',
    libros: [
      { titulo: 'Buk', cuadernos: ['Buk'] },
      { titulo: 'Talana', cuadernos: ['Talana'] },
      { titulo: 'Otras plataformas', cuadernos: ['GeoVictoria', 'Ofisis', 'Starsoft'] },
    ],
  },
  {
    titulo: 'Comparativas y herramientas independientes',
    libros: [
      { titulo: 'Gestión de personas comparada', cuadernos: ['Oracle, SAP, Buk y Talana'] },
      { titulo: 'Calculadoras', cuadernos: ['CTS', 'Compensación', 'Planillas'] },
      { titulo: 'T-Registro, PLAME y registros locales', cuadernos: ['T-Registro', 'PLAME', 'Registros locales'] },
    ],
  },
  {
    titulo: 'People Analytics, Datos y Desarrollo',
    libros: [
      { titulo: 'Excel avanzado, Power BI y SQL', cuadernos: ['Excel avanzado', 'Power BI', 'SQL'] },
      { titulo: 'KPI e ISO 30414', cuadernos: ['KPI', 'ISO 30414'] },
      { titulo: 'Desarrollo web, APIs y automatizaciones', cuadernos: ['Desarrollo web', 'APIs', 'Automatizaciones'] },
    ],
  },
  {
    titulo: 'Gestión Humana, Selección, Psicología',
    libros: [
      { titulo: 'Reclutamiento y selección por competencias', cuadernos: ['Reclutamiento', 'Selección por competencias'] },
      { titulo: 'Psicología organizacional', cuadernos: ['Psicología organizacional'] },
      { titulo: 'Liderazgo y gestión del cambio', cuadernos: ['Liderazgo', 'Gestión del cambio'] },
      { titulo: 'Desarrollo de personas', cuadernos: ['Desarrollo de personas'] },
    ],
  },
  {
    titulo: 'Rutas de Proyecto (RP) en Oracle',
    libros: [
      {
        titulo: 'Ruta Oracle University',
        cuadernos: [
          'Paso 0 · Cloud Apps Overview',
          'Paso 1 · HCM Process Essentials',
          'Paso 2 · Workforce Structures, Person y Employment',
          'Paso 3 · Absence y Workflows',
          'Paso 4 · Time & Labor',
          'Paso 5 · Compensation',
          'Paso 6 · Payroll',
          'Paso 7 · Core HR 2026',
        ],
      },
      { titulo: 'RP Selección', cuadernos: ['Selección'] },
      { titulo: 'RP Capacitación, Contratación y Contratos', cuadernos: ['Capacitación', 'Contratación', 'Contratos'] },
      { titulo: 'RP Inducción, Onboarding y Retención', cuadernos: ['Inducción', 'Onboarding', 'Retención'] },
      { titulo: 'RP Indicadores, Compensaciones y Planillas', cuadernos: ['Indicadores', 'Compensaciones', 'Planillas'] },
      { titulo: 'RP Comunicación, Clima Laboral y Legal', cuadernos: ['Comunicación', 'Clima laboral', 'Legal'] },
    ],
  },
  {
    titulo: 'Ingeniería, Educación, Futuro',
    libros: [
      { titulo: 'Ingeniería de datos', cuadernos: ['SQL', 'ETL'] },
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
export function faltantesPlantilla(b: ArbolMinimo, plantilla: PlantillaTomo[] = PLANTILLA_8_TOMOS): ResumenPlantilla {
  const r: ResumenPlantilla = { tomos: 0, libros: 0, cuadernos: 0 }
  for (const pt of plantilla) {
    const tomo = b.tomoIds.map((id) => b.tomos[id]).find((t) => t && normalizarNombre(t.titulo) === normalizarNombre(pt.titulo))
    if (!tomo) r.tomos++
    for (const pl of pt.libros) {
      const libro = tomo?.libroIds.map((id) => b.libros[id]).find((l) => l && normalizarNombre(l.titulo) === normalizarNombre(pl.titulo))
      if (!libro) r.libros++
      for (const nc of pl.cuadernos) {
        const existe = libro?.cuadernoIds.some((id) => normalizarNombre(b.cuadernos[id]?.titulo) === normalizarNombre(nc))
        if (!existe) r.cuadernos++
      }
    }
  }
  return r
}

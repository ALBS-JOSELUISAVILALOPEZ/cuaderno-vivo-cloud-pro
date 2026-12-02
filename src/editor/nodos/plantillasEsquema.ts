import type { Forma, PuntoAnclaje, TipoForma } from './Esquema'
import { uid } from '../../lib/ids'

/**
 * Plantillas de esquema (2 dic 2026): procesos, mejora continua, proyectos, ágil y RR. HH. Cada una
 * se arma con formas normales, así que todo se puede mover, escribir y recolorear. Los ejemplos son
 * de RR. HH. y los números son de muestra (no son datos reales).
 */
export interface PlantillaEsquema {
  id: string
  grupo: string
  nombre: string
  desc: string
  ancho: number
  alto: number
  formas: () => Forma[]
}

const ESTILOS = {
  azul: { color: '#1d4ed8', relleno: '#dbeafe' },
  verde: { color: '#15803d', relleno: '#dcfce7' },
  rojo: { color: '#b91c1c', relleno: '#fee2e2' },
  naranja: { color: '#c2410c', relleno: '#ffedd5' },
  morado: { color: '#7c3aed', relleno: '#ede9fe' },
  amarillo: { color: '#a16207', relleno: '#fef9c3' },
  turquesa: { color: '#0f766e', relleno: '#ccfbf1' },
  gris: { color: '#334155', relleno: '#f8fafc' },
  blanco: { color: '#334155', relleno: '#ffffff' },
} as const
type Estilo = keyof typeof ESTILOS
const TINTA = '#334155'

interface Dibujo {
  /** Una forma: tipo, posición, tamaño, texto, colores y lo demás (tam, relleno propio…). */
  f: (tipo: TipoForma, x: number, y: number, w: number, h: number, texto?: string, estilo?: Estilo, extra?: Partial<Forma>) => Forma
  /** Flecha enganchada de una forma a otra (sigue a las formas al moverlas). */
  flecha: (a: Forma, pa: PuntoAnclaje, b: Forma, pb: PuntoAnclaje, texto?: string) => void
  /** Línea sin punta enganchada de una forma a otra. */
  une: (a: Forma, pa: PuntoAnclaje, b: Forma, pb: PuntoAnclaje) => void
  /** Línea suelta (ejes, espinas, guías). */
  trazo: (x1: number, y1: number, x2: number, y2: number, punta?: boolean, color?: string) => void
  /** Texto suelto (alineado a la izquierda). */
  texto: (x: number, y: number, w: number, texto: string, tam?: number, h?: number) => Forma
}

function dibujo(formas: Forma[]): Dibujo {
  const f: Dibujo['f'] = (tipo, x, y, w, h, texto = '', estilo = 'azul', extra = {}) => {
    const n: Forma = { id: uid('f'), tipo, x, y, w, h, texto, ...ESTILOS[estilo], ...extra }
    formas.push(n)
    return n
  }
  const conector = (tipo: 'flecha' | 'linea', a: Forma, pa: PuntoAnclaje, b: Forma, pb: PuntoAnclaje, texto = '') => {
    formas.push({ id: uid('f'), tipo, x: 0, y: 0, w: 0, h: 0, texto, color: TINTA, relleno: 'none', tam: 12, desde: { id: a.id, punto: pa }, hasta: { id: b.id, punto: pb } })
  }
  return {
    f,
    flecha: (a, pa, b, pb, texto) => conector('flecha', a, pa, b, pb, texto),
    une: (a, pa, b, pb) => conector('linea', a, pa, b, pb),
    trazo: (x1, y1, x2, y2, punta = false, color = TINTA) => {
      formas.push({ id: uid('f'), tipo: punta ? 'flecha' : 'linea', x: x1, y: y1, w: x2 - x1, h: y2 - y1, texto: '', color, relleno: 'none' })
    },
    texto: (x, y, w, texto, tam = 13, h = 26) => f('texto', x, y, w, h, texto, 'blanco', { relleno: 'none', color: TINTA, tam }),
  }
}

const armar =
  (dibujar: (d: Dibujo) => void) =>
  (): Forma[] => {
    const formas: Forma[] = []
    dibujar(dibujo(formas))
    return formas
  }

/** Tinte claro de un estilo (para columnas y carriles). */
const claro: Record<string, string> = { verde: '#f0fdf4', rojo: '#fef2f2', naranja: '#fff7ed', azul: '#eff6ff', morado: '#f5f3ff', gris: '#f8fafc', turquesa: '#f0fdfa', amarillo: '#fefce8' }

export const PLANTILLAS_ESQUEMA: PlantillaEsquema[] = [
  // ───────────────────────────── Procesos ─────────────────────────────
  {
    id: 'flujo',
    grupo: 'Procesos',
    nombre: 'Diagrama de flujo con decisión',
    desc: 'Inicio, pasos, una pregunta con Sí y No, y fin.',
    ancho: 640,
    alto: 430,
    formas: armar(({ f, flecha }) => {
      const ini = f('terminal', 250, 20, 140, 44, 'Inicio', 'verde')
      const p1 = f('rect', 230, 92, 180, 54, 'Recibir la solicitud')
      const d = f('rombo', 240, 176, 160, 90, '¿Está completa?', 'naranja')
      const p2 = f('rect', 456, 194, 160, 54, 'Pedir lo que falta')
      const p3 = f('rect', 230, 296, 180, 54, 'Registrar en la planilla')
      const fin = f('terminal', 250, 376, 140, 40, 'Fin', 'rojo')
      flecha(ini, 's', p1, 'n')
      flecha(p1, 's', d, 'n')
      flecha(d, 'e', p2, 'o', 'No')
      flecha(d, 's', p3, 'n', 'Sí')
      flecha(p3, 's', fin, 'n')
      flecha(p2, 'n', p1, 'e')
    }),
  },
  {
    id: 'carriles',
    grupo: 'Procesos',
    nombre: 'Proceso con responsables (BPMN, carriles)',
    desc: 'Un carril por responsable, eventos de inicio y fin, y una compuerta de decisión. Ejemplo: solicitud de vacaciones.',
    ancho: 720,
    alto: 380,
    formas: armar(({ f, flecha }) => {
      f('carril', 10, 10, 700, 120, 'Colaborador', 'gris')
      f('carril', 10, 130, 700, 120, 'Jefe directo', 'gris')
      f('carril', 10, 250, 700, 120, 'RR. HH.', 'gris')
      const ini = f('eventoInicio', 64, 50, 40, 40, 'Inicio', 'verde', { tam: 12 })
      const t1 = f('rect', 130, 40, 150, 60, 'Pide vacaciones', 'azul', { tam: 13 })
      const t2 = f('rect', 130, 160, 150, 60, 'Revisa la solicitud', 'azul', { tam: 13 })
      const g = f('compuertaX', 330, 162, 56, 56, '¿Aprueba?', 'naranja', { tam: 12 })
      const t3 = f('rect', 440, 40, 150, 60, 'Recibe el rechazo', 'azul', { tam: 13 })
      const t4 = f('rect', 440, 280, 150, 60, 'Registra las vacaciones', 'azul', { tam: 13 })
      const fin1 = f('eventoFin', 640, 50, 40, 40, 'Fin', 'rojo', { tam: 12 })
      const fin2 = f('eventoFin', 640, 290, 40, 40, 'Fin', 'rojo', { tam: 12 })
      flecha(ini, 'e', t1, 'o')
      flecha(t1, 's', t2, 'n')
      flecha(t2, 'e', g, 'o')
      flecha(g, 'n', t3, 'o', 'No')
      flecha(g, 'e', t4, 'o', 'Sí')
      flecha(t3, 'e', fin1, 'o')
      flecha(t4, 'e', fin2, 'o')
    }),
  },
  {
    id: 'sipoc',
    grupo: 'Procesos',
    nombre: 'SIPOC',
    desc: 'Proveedores, entradas, proceso, salidas y clientes. Ejemplo: selección de personal.',
    ancho: 720,
    alto: 330,
    formas: armar(({ f, flecha }) => {
      const cols: [string, Estilo, string[]][] = [
        ['Proveedores', 'gris', ['Área que pide personal', 'Bolsas de empleo', 'Consultora']],
        ['Entradas', 'azul', ['Requerimiento de personal', 'Perfil de puesto', 'CV de postulantes']],
        ['Proceso', 'naranja', ['Publicar la vacante', 'Filtrar los CV', 'Entrevistar', 'Elegir y ofertar']],
        ['Salidas', 'verde', ['Persona contratada', 'Informe de selección']],
        ['Clientes', 'morado', ['Área solicitante', 'Planillas (alta)']],
      ]
      cols.forEach(([titulo, e, items], i) => {
        const x = 10 + i * 140
        f('columna', x, 10, 136, 310, titulo, e, { relleno: claro[e] })
        let antes: Forma | null = null
        items.forEach((t, j) => {
          const n = f('rect', x + 8, 56 + j * 58, 120, 46, t, 'blanco', { color: ESTILOS[e].color, tam: 12 })
          if (titulo === 'Proceso' && antes) flecha(antes, 's', n, 'n')
          antes = n
        })
      })
    }),
  },
  {
    id: 'asis-tobe',
    grupo: 'Procesos',
    nombre: 'AS-IS / TO-BE (hoy y mejorado)',
    desc: 'El proceso como está hoy y como quedaría mejorado, para comparar pasos y tiempos (números de muestra).',
    ancho: 720,
    alto: 290,
    formas: armar(({ f, flecha, texto }) => {
      f('carril', 10, 10, 700, 130, 'Hoy (AS-IS)', 'rojo', { relleno: claro.rojo })
      f('carril', 10, 150, 700, 130, 'Mejorado (TO-BE)', 'verde', { relleno: claro.verde })
      const hoy = ['Correo con la solicitud', 'Imprimir y firmar', 'Escanear y enviar', 'Digitar en Excel'].map((t, i) => f('rect', 60 + i * 160, 36, 130, 56, t, 'blanco', { color: '#b91c1c', tam: 13 }))
      const mejor = ['Formulario en línea', 'Aprueba en el sistema', 'Pasa sola a la planilla'].map((t, i) => f('rect', 60 + i * 200, 176, 150, 56, t, 'blanco', { color: '#15803d', tam: 13 }))
      hoy.slice(1).forEach((n, i) => flecha(hoy[i], 'e', n, 'o'))
      mejor.slice(1).forEach((n, i) => flecha(mejor[i], 'e', n, 'o'))
      texto(60, 104, 400, 'Tiempo total: 5 días · 3 personas', 12)
      texto(60, 244, 400, 'Tiempo total: 1 día · 1 persona', 12)
    }),
  },

  // ───────────────────────────── Mejora continua ─────────────────────────────
  {
    id: 'pdca',
    grupo: 'Mejora continua',
    nombre: 'Ciclo PDCA (Deming)',
    desc: 'Planificar, hacer, verificar y actuar, en ciclo.',
    ancho: 620,
    alto: 300,
    formas: armar(({ f, flecha }) => {
      const p = f('elipse', 80, 30, 170, 80, 'Planificar (Plan)', 'azul')
      const h = f('elipse', 370, 30, 170, 80, 'Hacer (Do)', 'verde')
      const v = f('elipse', 370, 190, 170, 80, 'Verificar (Check)', 'naranja')
      const a = f('elipse', 80, 190, 170, 80, 'Actuar (Act)', 'morado')
      f('elipse', 255, 122, 110, 56, 'Mejora continua', 'blanco', { tam: 12 })
      flecha(p, 'e', h, 'o')
      flecha(h, 's', v, 'n')
      flecha(v, 'o', a, 'e')
      flecha(a, 'n', p, 's')
    }),
  },
  {
    id: 'ishikawa',
    grupo: 'Mejora continua',
    nombre: 'Espina de pescado (Ishikawa, 6M)',
    desc: 'Causas agrupadas en 6 categorías que llegan al problema. Ejemplo: alta rotación.',
    ancho: 720,
    alto: 420,
    formas: armar(({ f, trazo, texto }) => {
      trazo(40, 210, 564, 210, true)
      f('rect', 564, 170, 146, 80, 'Problema: alta rotación', 'rojo')
      const arriba: [string, string][] = [['Método', 'Inducción corta'], ['Mano de obra', 'Jefes sin formación'], ['Máquina', 'Sistema lento']]
      const abajo: [string, string][] = [['Material', 'Manual desactualizado'], ['Medición', 'Sin encuesta de salida'], ['Medio ambiente', 'Mal clima laboral']]
      arriba.forEach(([cat, causa], i) => {
        const cx = 130 + i * 160
        f('rect', cx - 60, 20, 120, 36, cat, 'azul', { tam: 13 })
        trazo(cx, 56, cx + 60, 210)
        texto(cx + 36, 120, 140, causa, 12)
      })
      abajo.forEach(([cat, causa], i) => {
        const cx = 130 + i * 160
        f('rect', cx - 60, 364, 120, 36, cat, 'azul', { tam: 13 })
        trazo(cx, 364, cx + 60, 210)
        texto(cx + 36, 274, 140, causa, 12)
      })
    }),
  },
  {
    id: 'dmaic',
    grupo: 'Mejora continua',
    nombre: 'DMAIC (Six Sigma)',
    desc: 'Definir, medir, analizar, mejorar y controlar, con lo que se hace en cada fase.',
    ancho: 700,
    alto: 170,
    formas: armar(({ f }) => {
      const fases: [string, Estilo, string][] = [
        ['Definir', 'azul', 'El problema, la meta y el cliente'],
        ['Medir', 'turquesa', 'Cómo está hoy, con datos'],
        ['Analizar', 'verde', 'Las causas raíz'],
        ['Mejorar', 'naranja', 'Soluciones y piloto'],
        ['Controlar', 'morado', 'Que la mejora se mantenga'],
      ]
      fases.forEach(([n, e, d], i) => {
        const x = 10 + i * 136
        f(i === 0 ? 'pentagono' : 'chevron', x, 16, 140, 56, n, e)
        f('nota', x + 8, 86, 120, 70, d, 'amarillo', { tam: 12 })
      })
    }),
  },
  {
    id: 'cinco-porques',
    grupo: 'Mejora continua',
    nombre: '5 porqués',
    desc: 'Preguntar «¿por qué?» hasta llegar a la causa raíz. Ejemplo de inducción.',
    ancho: 640,
    alto: 400,
    formas: armar(({ f, flecha }) => {
      const pasos: [string, Estilo][] = [
        ['Problema: renuncias en los primeros 3 meses', 'rojo'],
        ['¿Por qué? No tienen claro qué hacer en su puesto', 'azul'],
        ['¿Por qué? La inducción dura solo un día', 'azul'],
        ['¿Por qué? No hay un plan de inducción', 'azul'],
        ['¿Por qué? Nadie es responsable de la inducción', 'azul'],
        ['Causa raíz: la inducción no está en ningún perfil de puesto', 'verde'],
      ]
      const cajas = pasos.map(([t, e], i) => f('rect', 150, 10 + i * 64, 340, 46, t, e, { tam: 13 }))
      cajas.slice(1).forEach((c, i) => flecha(cajas[i], 's', c, 'n'))
    }),
  },

  // ───────────────────────────── Proyectos ─────────────────────────────
  {
    id: 'gantt',
    grupo: 'Proyectos',
    nombre: 'Cronograma (Gantt)',
    desc: 'Tareas por semana con barras y un hito de entrega.',
    ancho: 740,
    alto: 310,
    formas: armar(({ f, trazo, texto }) => {
      const S = 88
      for (let i = 0; i < 6; i++) f('rect', 200 + i * S, 10, S, 30, `Sem ${i + 1}`, 'gris', { tam: 12 })
      for (let i = 0; i <= 6; i++) trazo(200 + i * S, 40, 200 + i * S, 304, false, '#cbd5e1')
      const tareas: [string, number, number, Estilo][] = [
        ['Inicio y alcance', 0, 1.5, 'azul'],
        ['Diseño', 1, 1.5, 'azul'],
        ['Construcción', 2, 2.5, 'naranja'],
        ['Pruebas', 4, 1, 'morado'],
        ['Capacitación', 4.5, 1, 'turquesa'],
      ]
      tareas.forEach(([n, ini, dur, e], j) => {
        const y = 52 + j * 44
        texto(10, y, 180, n)
        f('rect', 200 + ini * S + 2, y, dur * S - 4, 26, '', e)
      })
      texto(10, 272, 180, 'Entrega (hito)')
      f('rombo', 200 + 5.5 * S - 12, 273, 24, 24, '', 'rojo')
    }),
  },
  {
    id: 'edt',
    grupo: 'Proyectos',
    nombre: 'EDT / WBS (desglose del trabajo)',
    desc: 'El proyecto partido en entregables y paquetes de trabajo, numerados.',
    ancho: 720,
    alto: 340,
    formas: armar(({ f, trazo }) => {
      f('rect', 230, 10, 260, 50, '1. Sistema de planillas', 'naranja')
      trazo(360, 60, 360, 80)
      trazo(120, 80, 600, 80)
      const ramas: [string, string[]][] = [
        ['1.1 Análisis', ['1.1.1 Levantar procesos', '1.1.2 Requisitos']],
        ['1.2 Desarrollo', ['1.2.1 Configurar', '1.2.2 Pruebas']],
        ['1.3 Implementación', ['1.3.1 Capacitación', '1.3.2 Salida en vivo', '1.3.3 Soporte']],
      ]
      ramas.forEach(([n, hijos], i) => {
        const x = 20 + i * 240
        trazo(x + 100, 80, x + 100, 104)
        f('rect', x, 104, 200, 46, n, 'azul')
        const ultimo = 176 + (hijos.length - 1) * 52
        trazo(x + 14, 150, x + 14, ultimo + 20)
        hijos.forEach((h, k) => {
          const y = 176 + k * 52
          trazo(x + 14, y + 20, x + 30, y + 20)
          f('rect', x + 30, y, 180, 40, h, 'blanco', { color: '#1d4ed8', tam: 12 })
        })
      })
    }),
  },
  {
    id: 'raci',
    grupo: 'Proyectos',
    nombre: 'Matriz RACI',
    desc: 'Quién hace, quién aprueba, a quién se consulta y a quién se informa en cada tarea.',
    ancho: 640,
    alto: 260,
    formas: armar(({ f, texto }) => {
      const roles = ['Jefe de proyecto', 'Analista', 'RR. HH.', 'Gerencia']
      const filas: [string, string[]][] = [
        ['Definir el alcance', ['R', 'C', 'C', 'A']],
        ['Levantar procesos', ['A', 'R', 'C', 'I']],
        ['Configurar el sistema', ['A', 'R', 'I', 'I']],
        ['Aprobar la salida', ['R', 'I', 'C', 'A']],
      ]
      const color: Record<string, Estilo> = { R: 'naranja', A: 'rojo', C: 'azul', I: 'blanco' }
      f('rect', 10, 10, 166, 36, 'Tarea', 'gris', { tam: 12 })
      roles.forEach((r, i) => f('rect', 180 + i * 110, 10, 106, 36, r, 'gris', { tam: 12 }))
      filas.forEach(([t, letras], j) => {
        const y = 52 + j * 40
        f('rect', 10, y, 166, 34, t, 'blanco', { tam: 12 })
        letras.forEach((l, i) => f('rect', 180 + i * 110, y, 106, 34, l, color[l], { tam: 13 }))
      })
      texto(10, 220, 620, 'R: lo hace · A: aprueba (uno por tarea) · C: se le consulta · I: se le informa', 12)
    }),
  },
  {
    id: 'linea-tiempo',
    grupo: 'Proyectos',
    nombre: 'Línea de tiempo con hitos',
    desc: 'Los hitos del año en una línea, con etiquetas arriba y abajo.',
    ancho: 720,
    alto: 200,
    formas: armar(({ f, trazo, une }) => {
      trazo(30, 110, 690, 110, true)
      const hitos = ['Inicio\n(enero)', 'Diagnóstico\n(marzo)', 'Piloto\n(junio)', 'Despliegue\n(setiembre)', 'Cierre\n(diciembre)']
      hitos.forEach((t, i) => {
        const x = 70 + i * 140
        const h = f('rombo', x - 12, 98, 24, 24, '', 'naranja')
        const arriba = i % 2 === 0
        const e = f('rect', x - 60, arriba ? 40 : 136, 120, 44, t, 'blanco', { color: '#c2410c', tam: 12 })
        if (arriba) une(e, 's', h, 'n')
        else une(e, 'n', h, 's')
      })
    }),
  },
  {
    id: 'grupos-procesos',
    grupo: 'Proyectos',
    nombre: 'Grupos de procesos (PMI)',
    desc: 'Inicio, planificación, ejecución y cierre, con monitoreo y control durante todo el proyecto.',
    ancho: 720,
    alto: 170,
    formas: armar(({ f }) => {
      const etapas: [string, Estilo][] = [
        ['Inicio', 'azul'],
        ['Planificación', 'turquesa'],
        ['Ejecución', 'naranja'],
        ['Cierre', 'verde'],
      ]
      etapas.forEach(([n, e], i) => f(i === 0 ? 'pentagono' : 'chevron', 10 + i * 172, 20, 176, 60, n, e))
      f('rect', 10, 104, 692, 48, 'Monitoreo y control (revisa y corrige en todas las etapas)', 'morado')
    }),
  },
  {
    id: 'interesados',
    grupo: 'Proyectos',
    nombre: 'Matriz de interesados (poder e interés)',
    desc: 'Cómo tratar a cada interesado según su poder y su interés en el proyecto.',
    ancho: 600,
    alto: 320,
    formas: armar(({ f, trazo, texto }) => {
      trazo(60, 280, 60, 16, true)
      trazo(60, 280, 580, 280, true)
      texto(4, 4, 56, 'Poder', 12)
      texto(512, 290, 80, 'Interés', 12)
      f('rect', 72, 20, 240, 120, 'Mantener satisfechos', 'amarillo')
      f('rect', 322, 20, 240, 120, 'Gestionar de cerca', 'rojo')
      f('rect', 72, 150, 240, 120, 'Monitorear', 'gris')
      f('rect', 322, 150, 240, 120, 'Mantener informados', 'azul')
    }),
  },
  {
    id: 'riesgos',
    grupo: 'Proyectos',
    nombre: 'Matriz de riesgos (probabilidad e impacto)',
    desc: 'Nivel del riesgo según qué tan probable es y cuánto afectaría.',
    ancho: 560,
    alto: 300,
    formas: armar(({ f }) => {
      const impacto = ['Impacto bajo', 'Impacto medio', 'Impacto alto']
      const prob = ['Probabilidad alta', 'Probabilidad media', 'Probabilidad baja']
      const nivel: [string, Estilo][] = [
        ['Bajo', 'verde'],
        ['Bajo', 'verde'],
        ['Medio', 'amarillo'],
        ['Alto', 'naranja'],
        ['Crítico', 'rojo'],
      ]
      impacto.forEach((t, i) => f('rect', 130 + i * 140, 10, 136, 30, t, 'gris', { tam: 12 }))
      prob.forEach((t, j) => {
        f('rect', 10, 44 + j * 80, 116, 76, t, 'gris', { tam: 12 })
        impacto.forEach((_, i) => {
          const [n, e] = nivel[2 - j + i]
          f('rect', 130 + i * 140, 44 + j * 80, 136, 76, n, e)
        })
      })
    }),
  },

  // ───────────────────────────── Ágil ─────────────────────────────
  {
    id: 'kanban',
    grupo: 'Ágil',
    nombre: 'Tablero Kanban',
    desc: 'Columnas por estado, con límite de trabajo en curso, y tarjetas que se mueven.',
    ancho: 720,
    alto: 330,
    formas: armar(({ f }) => {
      const cols: [string, Estilo, string[]][] = [
        ['Por hacer', 'gris', ['Encuesta de clima', 'Plan de capacitación 2027', 'Política de teletrabajo']],
        ['En curso (máx. 3)', 'azul', ['Actualizar perfiles de puesto', 'Inducción digital']],
        ['En revisión', 'morado', ['Reporte de rotación']],
        ['Hecho', 'verde', ['Organigrama 2026', 'Banda salarial']],
      ]
      cols.forEach(([t, e, tarjetas], i) => {
        const x = 10 + i * 176
        f('columna', x, 10, 170, 310, t, e, { relleno: claro[e] })
        tarjetas.forEach((c, k) => f('tarjeta', x + 10, 54 + k * 62, 150, 52, c, e === 'verde' ? 'verde' : 'amarillo', { tam: 12, relleno: e === 'verde' ? '#dcfce7' : '#fffbeb' }))
      })
    }),
  },
  {
    id: 'scrum',
    grupo: 'Ágil',
    nombre: 'Ciclo de Scrum',
    desc: 'Eventos y artefactos de Scrum (Guía de Scrum 2020): del product backlog al incremento.',
    ancho: 720,
    alto: 300,
    formas: armar(({ f, flecha }) => {
      const pb = f('documento', 10, 30, 130, 64, 'Product backlog', 'amarillo', { tam: 13 })
      const sp = f('rect', 180, 36, 130, 52, 'Sprint planning', 'azul', { tam: 13 })
      const sb = f('documento', 350, 30, 130, 64, 'Sprint backlog', 'amarillo', { tam: 13 })
      const sprint = f('elipse', 520, 20, 190, 84, 'Sprint (un mes o menos)', 'naranja', { tam: 13 })
      const daily = f('elipse', 545, 136, 140, 56, 'Daily (15 min)', 'turquesa', { tam: 12 })
      const inc = f('rect', 540, 230, 150, 52, 'Incremento', 'verde', { tam: 13 })
      const rev = f('rect', 350, 230, 140, 52, 'Sprint review', 'azul', { tam: 13 })
      const retro = f('rect', 180, 230, 140, 52, 'Retrospectiva', 'azul', { tam: 13 })
      flecha(pb, 'e', sp, 'o')
      flecha(sp, 'e', sb, 'o')
      flecha(sb, 'e', sprint, 'o')
      flecha(sprint, 's', daily, 'n')
      flecha(daily, 'e', sprint, 'e')
      flecha(daily, 's', inc, 'n')
      flecha(inc, 'o', rev, 'e')
      flecha(rev, 'o', retro, 'e')
      flecha(retro, 'n', sp, 's', 'siguiente sprint')
    }),
  },
  {
    id: 'historia-usuario',
    grupo: 'Ágil',
    nombre: 'Historia de usuario',
    desc: 'Tarjeta «Como… quiero… para…» con criterios de aceptación, prioridad y estimación.',
    ancho: 640,
    alto: 250,
    formas: armar(({ f }) => {
      f('tarjeta', 10, 10, 380, 110, 'Como analista de planillas\nquiero importar las marcaciones del reloj\npara no digitarlas a mano', 'amarillo', { tam: 13, relleno: '#fffbeb' })
      f('nota', 10, 130, 380, 110, 'Criterios de aceptación:\n• Acepta archivos .csv\n• Marca las filas con error\n• Tarda menos de 1 minuto', 'turquesa', { tam: 12 })
      f('rect', 410, 10, 220, 44, 'Prioridad: alta', 'rojo', { tam: 13 })
      f('rect', 410, 64, 220, 44, 'Estimación: 5 puntos', 'azul', { tam: 13 })
      f('rect', 410, 118, 220, 44, 'Sprint: 3', 'gris', { tam: 13 })
      f('nota', 410, 172, 220, 68, 'Revisa que sea independiente, negociable, valiosa, estimable, pequeña y comprobable (INVEST)', 'amarillo', { tam: 11 })
    }),
  },

  // ───────────────────────────── Estrategia y RR. HH. ─────────────────────────────
  {
    id: 'foda',
    grupo: 'Estrategia y RR. HH.',
    nombre: 'FODA',
    desc: 'Fortalezas y debilidades (internas), oportunidades y amenazas (externas).',
    ancho: 640,
    alto: 330,
    formas: armar(({ f, texto }) => {
      const cuad: [string, Estilo, number, number, string][] = [
        ['Fortalezas (internas)', 'verde', 10, 10, '• Equipo con experiencia en planillas\n• …'],
        ['Debilidades (internas)', 'naranja', 324, 10, '• Procesos en Excel sin control\n• …'],
        ['Oportunidades (externas)', 'azul', 10, 170, '• Nuevas plataformas de RR. HH.\n• …'],
        ['Amenazas (externas)', 'rojo', 324, 170, '• Competencia por el talento\n• …'],
      ]
      cuad.forEach(([t, e, x, y, ej]) => {
        f('columna', x, y, 306, 150, t, e, { relleno: claro[e] })
        texto(x + 14, y + 52, 280, ej, 13, 60)
      })
    }),
  },
  {
    id: 'organigrama',
    grupo: 'Estrategia y RR. HH.',
    nombre: 'Organigrama',
    desc: 'Gerencia general, gerencias y jefaturas.',
    ancho: 720,
    alto: 320,
    formas: armar(({ f, trazo }) => {
      f('rect', 250, 10, 220, 50, 'Gerencia general', 'naranja')
      trazo(360, 60, 360, 80)
      trazo(120, 80, 600, 80)
      const areas: [string, string[]][] = [
        ['Gerencia de RR. HH.', ['Selección', 'Compensaciones', 'Desarrollo']],
        ['Gerencia de Finanzas', ['Contabilidad', 'Tesorería']],
        ['Gerencia de Operaciones', ['Producción', 'Logística']],
      ]
      areas.forEach(([n, hijos], i) => {
        const x = 20 + i * 240
        trazo(x + 100, 80, x + 100, 100)
        f('rect', x, 100, 200, 50, n, 'azul', { tam: 13 })
        const ultimo = 176 + (hijos.length - 1) * 46
        trazo(x + 14, 150, x + 14, ultimo + 18)
        hijos.forEach((h, k) => {
          const y = 176 + k * 46
          trazo(x + 14, y + 18, x + 30, y + 18)
          f('rect', x + 30, y, 170, 36, h, 'blanco', { color: '#1d4ed8', tam: 13 })
        })
      })
    }),
  },
  {
    id: 'mapa-mental',
    grupo: 'Estrategia y RR. HH.',
    nombre: 'Mapa mental',
    desc: 'Una idea al centro y sus ramas. Ejemplo: gestión del talento.',
    ancho: 700,
    alto: 340,
    formas: armar(({ f, une }) => {
      const c = f('elipse', 260, 135, 180, 70, 'Gestión del talento', 'naranja')
      const ramas: [string, Estilo, number, number, PuntoAnclaje][] = [
        ['Atracción', 'azul', 30, 30, 'o'],
        ['Selección', 'verde', 20, 147, 'o'],
        ['Inducción', 'morado', 30, 264, 'o'],
        ['Desempeño', 'turquesa', 520, 30, 'e'],
        ['Capacitación', 'amarillo', 530, 147, 'e'],
        ['Retención', 'rojo', 520, 264, 'e'],
      ]
      ramas.forEach(([t, e, x, y, lado]) => {
        const r = f('rect', x, y, 150, 46, t, e)
        une(c, lado, r, lado === 'o' ? 'e' : 'o')
      })
    }),
  },
  {
    id: 'embudo',
    grupo: 'Estrategia y RR. HH.',
    nombre: 'Embudo de selección',
    desc: 'Cuántas personas pasan cada etapa de la selección (números de muestra).',
    ancho: 720,
    alto: 320,
    formas: armar(({ f }) => {
      const etapas: [string, Estilo][] = [
        ['Postulantes: 200', 'azul'],
        ['Pasan el filtro de CV: 60', 'azul'],
        ['Entrevista: 20', 'turquesa'],
        ['Evaluaciones: 8', 'turquesa'],
        ['Oferta: 2', 'verde'],
        ['Contratados: 1', 'verde'],
      ]
      etapas.forEach(([t, e], i) => {
        const w = 480 - i * 70
        f('manual', 360 - w / 2, 10 + i * 50, w, 44, t, e, { tam: 13 })
      })
    }),
  },
  {
    id: 'nueve-cajas',
    grupo: 'Estrategia y RR. HH.',
    nombre: 'Matriz de 9 cajas (desempeño y potencial)',
    desc: 'Talento según desempeño y potencial. Los nombres de cada caja cambian según la empresa; estos son de ejemplo.',
    ancho: 600,
    alto: 360,
    formas: armar(({ f, trazo, texto }) => {
      trazo(70, 330, 70, 10, true)
      trazo(70, 330, 590, 330, true)
      texto(2, 0, 66, 'Potencial', 12)
      texto(480, 334, 110, 'Desempeño', 12)
      const cajas = [
        ['Enigma\n¿por qué no rinde?', 'Futura estrella\ndesarrollar', 'Estrella\nretener y promover'],
        ['Dilema\nacompañar de cerca', 'Pilar\nmantener y motivar', 'Alto desempeño\nreconocer'],
        ['Bajo rendimiento\nplan de mejora', 'Efectivo\nmantener', 'Experto confiable\naprovechar su experiencia'],
      ]
      const color: Estilo[] = ['rojo', 'naranja', 'amarillo', 'turquesa', 'verde']
      cajas.forEach((fila, j) => fila.forEach((t, i) => f('rect', 80 + i * 168, 14 + j * 104, 164, 100, t, color[i + 2 - j], { tam: 13 })))
    }),
  },
  {
    id: 'recorrido',
    grupo: 'Estrategia y RR. HH.',
    nombre: 'Recorrido del colaborador',
    desc: 'Las etapas del colaborador en la empresa, de la atracción a la salida.',
    ancho: 720,
    alto: 175,
    formas: armar(({ f }) => {
      const etapas: [string, string][] = [
        ['Atraer', 'Marca empleadora'],
        ['Seleccionar', 'Entrevistas y pruebas'],
        ['Incorporar', 'Inducción'],
        ['Desarrollar', 'Capacitación y carrera'],
        ['Retener', 'Reconocimiento y clima'],
        ['Salida', 'Entrevista de salida'],
      ]
      const e: Estilo[] = ['azul', 'turquesa', 'verde', 'amarillo', 'naranja', 'morado']
      etapas.forEach(([n, d], i) => {
        const x = 10 + i * 116
        f(i === 0 ? 'pentagono' : 'chevron', x, 14, 122, 56, n, e[i], { tam: 13 })
        f('nota', x + 8, 86, 106, 74, d, 'amarillo', { tam: 11 })
      })
    }),
  },
  {
    id: 'lienzo-negocio',
    grupo: 'Estrategia y RR. HH.',
    nombre: 'Lienzo de modelo de negocio',
    desc: 'Los 9 bloques del lienzo de Osterwalder y Pigneur (2010).',
    ancho: 720,
    alto: 340,
    formas: armar(({ f }) => {
      const b = (x: number, y: number, w: number, h: number, t: string, e: Estilo = 'gris') => f('columna', x, y, w, h, t, e, { relleno: claro[e], tam: 12 })
      b(10, 10, 140, 220, 'Socios clave')
      b(150, 10, 140, 110, 'Actividades clave')
      b(150, 120, 140, 110, 'Recursos clave')
      b(290, 10, 140, 220, 'Propuesta de valor', 'naranja')
      b(430, 10, 140, 110, 'Relación con clientes')
      b(430, 120, 140, 110, 'Canales')
      b(570, 10, 140, 220, 'Segmentos de clientes')
      b(10, 230, 350, 100, 'Estructura de costos')
      b(360, 230, 350, 100, 'Fuentes de ingresos')
    }),
  },
]

export const GRUPOS_PLANTILLAS = [...new Set(PLANTILLAS_ESQUEMA.map((p) => p.grupo))]

/** Textos del esquema que trae «Insertar › Esquema» (si el lienzo solo tiene eso, la plantilla lo reemplaza). */
const DEL_EJEMPLO = new Set(['Idea', '', '¿Decisión?'])

/** Borde de abajo de lo que ya hay dibujado (incluye los nombres que van debajo de los eventos BPMN). */
function fondoDe(formas: Forma[]): number {
  let max = 0
  for (const f of formas) {
    const bpmn = f.tipo.startsWith('evento') || f.tipo.startsWith('compuerta')
    max = Math.max(max, f.y, f.y + f.h + (bpmn && f.texto ? 30 : 0))
  }
  return max
}

/**
 * Pone una plantilla en el lienzo. Si el lienzo está vacío o solo tiene el ejemplo inicial sin tocar,
 * lo reemplaza; si ya tiene trabajo, la plantilla va debajo y el lienzo crece (nada se borra).
 */
export function aplicarPlantilla(actuales: Forma[], ancho: number, alto: number, p: PlantillaEsquema): { formas: Forma[]; ancho: number; alto: number } {
  const nuevas = p.formas()
  const soloEjemplo = actuales.length <= 3 && actuales.every((f) => DEL_EJEMPLO.has(f.texto))
  if (!actuales.length || soloEjemplo) return { formas: nuevas, ancho: Math.max(p.ancho, 200), alto: Math.max(p.alto, 120) }
  const dy = Math.ceil(fondoDe(actuales) + 30)
  return {
    formas: [...actuales, ...nuevas.map((f) => ({ ...f, y: f.y + dy }))],
    ancho: Math.max(ancho, p.ancho),
    alto: Math.max(alto, dy + p.alto),
  }
}

import type { JSONContent } from "@tiptap/core";

/** Tamaños de hoja disponibles. "custom" usa anchoMm/altoMm. */
export type TamanoHoja =
  | "A4"
  | "A3"
  | "A5"
  | "Carta"
  | "Legal"
  | "Oficio"
  | "custom";
export type Orientacion = "vertical" | "horizontal";
export type Trama = "liso" | "rayado" | "cuadriculado" | "punteado";
export type ModoCara = "paginado" | "expandible";
export type Alcance =
  | "cara"
  | "hoja"
  | "cuaderno"
  | "libro"
  | "tomo"
  | "global";

export interface Margenes {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Propiedades físicas de una cara. Cada cara tiene las suyas (independientes). */
export interface PropsCara {
  // Grupo 1: tamaño, orientación y márgenes
  tamano: TamanoHoja;
  anchoMm: number;
  altoMm: number;
  orientacion: Orientacion;
  margenes: Margenes;
  // Grupo 2: trama y regla
  trama: Trama;
  tramaMm: number;
  tramaColor: string;
  regla: boolean;
  // Grupo 3: color de la hoja
  colorHoja: string;
  // Grupo 4: letra base de la cara (lo que se escribe sin formato propio)
  fuenteBase: string;
  tamanoBasePx: number;
  interlineado: number;
}

export type TipoCuaderno = "estructurado" | "sesion";

export interface Tomo {
  id: string;
  titulo: string;
  /** De qué trata (prólogo). Opcional y editable. */
  descripcion?: string;
  libroIds: string[];
  creado: number;
}

export interface Libro {
  id: string;
  tomoId: string;
  titulo: string;
  /** De qué trata (prólogo). Opcional y editable. */
  descripcion?: string;
  cuadernoIds: string[];
  creado: number;
}

export interface Cuaderno {
  id: string;
  libroId: string;
  titulo: string;
  /**
   * estructurado = temas en secuencia (p. ej. una ley, artículo por artículo).
   * sesion = «Exploratorio» en pantalla: temas independientes dentro de un mismo curso o programa.
   */
  tipo: TipoCuaderno;
  /** De qué trata (prólogo). Opcional y editable. */
  descripcion?: string;
  hojaIds: string[];
  creado: number;
}

export interface Hoja {
  id: string;
  cuadernoId: string;
  titulo: string;
  caraIds: string[];
  /** true si la creó el paginado automático al desbordarse la hoja anterior */
  autoCreada?: boolean;
  /**
   * Tipo de lo que hay en esta hoja: estructurado, exploratorio o ambos (una cara puede cerrar un
   * artículo y la otra abrir un tema libre). Sin valor, vale el tipo del cuaderno.
   */
  tipos?: TipoCuaderno[];
  /**
   * Qué hacer cuando la última cara se llena (José, 13 dic 2026): «caras» agrega caras a esta misma hoja;
   * «hoja» pasa a la hoja siguiente (o crea una). Sin valor se pregunta la primera vez.
   */
  desborde?: 'caras' | 'hoja';
  creado: number;
}

export interface NotaMarginal {
  id: string;
  texto: string;
  color: string;
  creado: number;
}

export interface ComentarioMsg {
  id: string;
  autor: string;
  texto: string;
  fecha: number;
}

export interface HiloComentario {
  id: string;
  citado: string;
  mensajes: ComentarioMsg[];
  resuelto: boolean;
}

export interface TrazoTinta {
  id: string;
  herramienta: "lapiz" | "resaltador";
  color: string;
  grosor: number;
  puntos: number[]; // x,y,presion,x,y,presion... en mm relativos a la hoja
}

export interface Cara {
  id: string;
  hojaId: string;
  /** "Cara A", "Cara B", "Cara C"… editable */
  titulo: string;
  /** Subtítulos del encabezado (ilimitados). Alimentan el Índice temático. */
  temas: string[];
  tags: string[];
  props: PropsCara;
  modo: ModoCara;
  /** Al pasar de expandible a paginado se congela el alto alcanzado (mm). */
  altoBloqueadoMm?: number;
  /** true si su contenido continúa el flujo de la cara anterior (paginado automático). */
  enlazada?: boolean;
  notas: Record<string, NotaMarginal>;
  comentarios: Record<string, HiloComentario>;
  tinta: TrazoTinta[];
  /** Alto medido (px) en modo expandible, para reservar espacio sin montar el editor. */
  altoMedidoPx?: number;
  actualizado: number;
}

/** Un cálculo guardado en el historial de las calculadoras. */
export interface CalculoGuardado {
  id: string;
  /** Calculadora (cts, gratificacion…). */ tipo: string;
  /** Nombre que le diste, p. ej. «CTS mayo Transensa obras». */ nombre: string;
  /** Fecha y hora en que se guardó (milisegundos). */ fecha: number;
  /** Datos escritos. */ entradas: Record<string, string | number | boolean>;
  /** Total al guardar (para verlo en la lista sin recalcular). */ total?: number;
}

/** Resultado de un cuestionario con IA (Herramientas › Cuestionario). */
export interface ResultadoCuestionario {
  id: string;
  /** Cuándo se entregó (milisegundos). */ fecha: number;
  titulo: string;
  /** Qué se evaluó, en palabras («Cuaderno Legislación laboral», «Tema: Oracle HCM»). */ alcance: string;
  /** Número de preguntas. */ n: number;
  puntos: number;
  /** Nota sobre 20. */ nota: number;
  segundos: number;
  /** Simulacro con tiempo: minutos de límite. */ limiteMin?: number;
  /** Puntos y preguntas por cara: id de la cara → [puntos, preguntas]. */ porCara: Record<string, [number, number]>;
  /** Cada pregunta (solo en los más recientes): enunciado, tipo, puntaje, tu respuesta, la correcta, comentario y cara. */
  detalle?: { e: string; t: string; p: number | null; r?: string; ok?: string; c?: string; cara?: string }[];
}

/* ───────────── Mis niveles (protocolo de niveles por bloque) ───────────── */

/** herramienta = se mide por niveles (Excel, Power BI…); teoria = conocimientos concretos (legislación…). */
export type TipoFicha = "herramienta" | "teoria";
/** prueba = Prueba de nivel de la app; el resto se registra a mano. */
export type TipoEvidencia = "prueba" | "cuestionario" | "caso" | "explicacion" | "proyecto" | "certificado" | "curso";
export type Confianza = "sabia" | "descarte" | "adivine";

/** Una respuesta de la Prueba de nivel: opción elegida (-1 = «No lo sé»), confianza, segundos y cambios. */
export interface RespuestaPrueba {
  /** Índice de la pregunta en el banco. */ i: number;
  /** Opción elegida en el orden del banco (0 es la correcta); -1 = «No lo sé». */ o: number;
  c?: Confianza;
  seg: number;
  /** Cambios de respuesta: de qué opción a cuál y por qué. */ cambios?: { de: number; a: number; motivo: string }[];
}

export interface DetallePrueba {
  /** Herramienta del banco (excel, pbi, sql…). */ banco: string;
  /** Qué preguntas del banco salieron, en orden (desde el 2 dic 2026; antes eran las primeras). */ sel?: number[];
  segundos: number;
  /** Nivel que leyó la prueba en toda la herramienta. */ nivelGeneral: number;
  /** Nivel que respalda la prueba en cada bloque (clave del bloque → nivel). Un bloque sin preguntas no aparece. */ porBloque: Record<string, number>;
  /** Puntos y preguntas por nivel (1, 2, 3). */ porNivel: Record<string, [number, number]>;
  /** Cómo llegaba a la prueba (no cambia la nota; sirve para leer el resultado). */ disposicion?: { energia?: number; motivo?: string };
  respuestas: RespuestaPrueba[];
}

export interface EvidenciaNivel {
  id: string;
  tipo: TipoEvidencia;
  /** Cuándo ocurrió (milisegundos). */ fecha: number;
  /** Nivel al que apunta (1 Básico … 5 Dominio). */ nivel: number;
  /** Bloque al que respalda; sin bloque = toda la herramienta. */ bloqueId?: string;
  aprobada: boolean;
  porcentaje?: number;
  detalle: string;
  enlace?: string;
  /** Cara del cuaderno donde está el trabajo. */ caraId?: string;
  prueba?: DetallePrueba;
}

/** Un conocimiento concreto (fichas de teoría) y hasta dónde llegas con él. */
export interface FilaConocimiento {
  id: string;
  texto: string;
  /** 0 sin empezar, 1 reconozco, 2 explico, 3 aplico, 4 resuelvo, 5 sustento, 6 enseño. */ estado: number;
  caraId?: string;
}

export interface BloqueNivel {
  id: string;
  /** Clave de la plantilla (une las preguntas del banco con el bloque aunque le cambies el nombre). */ clave?: string;
  nombre: string;
  /** Qué entra en el bloque. */ temas?: string;
  /** Nivel al que quieres llegar. */ meta?: number;
  /** Solo en teoría: conocimientos concretos. */ filas?: FilaConocimiento[];
  /** Solo en teoría: norma o fuente revisada. */ fuente?: string;
  /** Solo en teoría: cuándo revisaste la fuente (milisegundos). */ revisadoEl?: number;
}

export interface FichaNivel {
  id: string;
  nombre: string;
  tipo: TipoFicha;
  /** Plantilla de la que salió (excel, pbi…). */ plantilla?: string;
  bloques: BloqueNivel[];
  evidencias: EvidenciaNivel[];
  creado: number;
  actualizado: number;
}

/** Reglas del protocolo, editables en Mis niveles › Reglas. */
export interface ReglasNiveles {
  /** Porcentaje mínimo para aprobar una prueba. */ umbral: number;
  /** Días entre la primera prueba aprobada y la repetición. */ diasRepeticion: number;
  /** Días tras los que un nivel pasa a «por revisar». */ diasVigencia: number;
  /** Lo que vale un acierto por descarte (un acierto sabido vale 1; uno adivinado, 0). */ pesoDescarte: number;
}

export interface Biblioteca {
  version: number;
  meta: {
    creado: number;
    actualizado: number;
    autor: string;
    /** false = la Biblioteca no antepone «Tomo N ·» */ numerarTomos?: boolean;
    /** Última versión del protocolo elegida al insertar. */ versionProtocolo?: string;
    /** Norma para el aspecto de los títulos (APA 7, IEEE…); ver lib/normasTitulos. */ normaTitulos?: string;
    /** Cálculos guardados con nombre, fecha y hora (los más nuevos primero). En la nube va en su propia fila. */ historialCalc?: CalculoGuardado[];
    /** Cuestionarios con IA ya entregados (los más nuevos primero). En la nube va en su propia fila. */ historialCuestionarios?: ResultadoCuestionario[];
    /** Fichas de Mis niveles. En la nube va en su propia fila. */ misNiveles?: FichaNivel[];
    /** Reglas del protocolo de niveles (si faltan, las de fábrica). */ reglasNiveles?: ReglasNiveles;
    /** Avance en los ejercicios de Mis niveles. En la nube va en su propia fila. */ progresoEjercicios?: import('./lib/ejercicios/tipos').ProgresoEjercicio[];
  };
  tomoIds: string[];
  tomos: Record<string, Tomo>;
  libros: Record<string, Libro>;
  cuadernos: Record<string, Cuaderno>;
  hojas: Record<string, Hoja>;
  caras: Record<string, Cara>;
}

export type Contenidos = Record<string, JSONContent>;

export interface Snapshot {
  id: string;
  nombre: string;
  fecha: number;
  auto: boolean;
  biblioteca: Biblioteca;
  contenidos: Contenidos;
}

export type NivelNodo = "tomo" | "libro" | "cuaderno" | "hoja" | "cara";

export interface RespaldoJSON {
  formato: "cuaderno-vivo-cloud-pro";
  version: number;
  metadata: {
    exportado: string;
    creado: string;
    ultimaModificacion: string;
    autor: string;
    app: string;
  };
  biblioteca: Biblioteca;
  contenidos: Contenidos;
}

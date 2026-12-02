/**
 * Plantillas de fichas y banco de preguntas de Mis niveles.
 *
 * De dónde sale cada cosa (para poder verificarlo):
 * - Bloques de Power BI: los cuatro grupos de «habilidades medidas» del examen PL-300 de Microsoft;
 *   DAX va aparte porque se practica distinto (propuesta propia).
 * - Bloques de Power Platform: los grupos del examen PL-900.
 * - Bloques de Excel: los temarios de Microsoft Office Specialist (Excel Associate y Expert).
 * - SQL, M365/AD y Procesos: temario propio (MS-900 se retiró el 31 mar 2026; no hay un examen
 *   vigente de consultas T-SQL). Los temarios se citan de memoria: verifícalos en learn.microsoft.com.
 * - Las 45 primeras preguntas son las de la prueba «Diagnóstico de nivel» (1 dic 2026); las demás están en
 *   nivelesBancoMas.ts (2 dic 2026). La opción 0 es la correcta; en pantalla se muestran mezcladas.
 */

import { PREGUNTAS_MAS } from './nivelesBancoMas'

export interface PlantillaBloque {
  clave: string
  nombre: string
  temas: string
  /** Nivel donde empieza este bloque (1 básico … 5 dominio): ordena la ficha por niveles. Propuesta propia. */
  nivel?: number
  /** Solo teoría: conocimientos concretos para empezar. */
  filas?: string[]
  /** Solo teoría: norma de referencia (verifica la versión vigente). */
  fuente?: string
}

export interface PlantillaFicha {
  id: string
  nombre: string
  tipo: 'herramienta' | 'teoria'
  /** De dónde sale el temario. */
  referencia: string
  /** Certificación oficial que sirve de meta «Profesional» (de memoria; verifícala). */
  certificacion?: string
  bloques: PlantillaBloque[]
}

export interface PreguntaBanco {
  /** Nivel: 1 básico, 2 intermedio, 3 avanzado. */
  n: number
  /** Tema corto (para «repasa…»). */
  k: string
  /** Clave del bloque de la plantilla. */
  b: string
  q: string
  /** Opciones; la 0 es la correcta. */
  o: string[]
  /** Explicación. */
  e: string
}

export interface BancoHerramienta {
  /** Igual que el id de su plantilla. */
  id: string
  nombre: string
  /** Hasta qué nivel llega la prueba (2 = solo conceptos hasta intermedio). */
  max: number
  /** Qué decir según el nivel que leyó la prueba (0 = por debajo de básico). */
  frases: string[]
  preguntas: PreguntaBanco[]
  /** Cuántas preguntas tenía el banco antes del 2 dic 2026 (las pruebas de antes usaron esas, en orden). */
  base?: number
  /** Solo en el banco de un intento: posición de cada pregunta en el banco completo. */
  sel?: number[]
}

export const PLANTILLAS: PlantillaFicha[] = [
  {
    id: 'excel',
    nombre: 'Excel',
    tipo: 'herramienta',
    certificacion: 'Microsoft Office Specialist: Excel Associate y Excel Expert (de memoria; verifícala en la página oficial).',
    referencia: 'Temarios de Microsoft Office Specialist: Excel Associate y Excel Expert (de memoria; verifícalos).',
    bloques: [
      { clave: 'libros', nivel: 1, nombre: 'Libros, hojas y tablas', temas: 'Formato, tablas de Excel, validación de datos, ordenar y filtrar, proteger.' },
      { clave: 'formulas', nivel: 1, nombre: 'Fórmulas y referencias', temas: 'Referencias relativas y absolutas, SUMA, PROMEDIO, CONTAR.SI, SI, Y/O, nombres.' },
      { clave: 'busqueda', nivel: 2, nombre: 'Búsqueda y condicionales', temas: 'BUSCARX (XLOOKUP), INDICE + COINCIDIR, SUMAR.SI.CONJUNTO, SI.ERROR, tablas de límites.' },
      { clave: 'dinamicas', nivel: 3, nombre: 'Funciones dinámicas, texto y fechas', temas: 'FILTRAR, UNICOS, ORDENAR, LET; TEXTO, FECHA, SIFECHA, DIAS.LAB.' },
      { clave: 'tablasdin', nivel: 2, nombre: 'Tablas y gráficos dinámicos', temas: 'Tablas dinámicas, segmentadores, «Mostrar valores como», gráficos dinámicos.' },
      { clave: 'pq', nivel: 3, nombre: 'Power Query', temas: 'Obtener datos, transformar, anexar y combinar, desde carpeta, actualizar.' },
      { clave: 'auto', nivel: 4, nombre: 'Automatización', temas: 'Macros, VBA, Office Scripts, Power Automate con Excel.' },
    ],
  },
  {
    id: 'pbi',
    nombre: 'Power BI',
    tipo: 'herramienta',
    certificacion: 'PL-300: Microsoft Power BI Data Analyst (de memoria; verifícala en la página oficial).',
    referencia: 'Habilidades medidas del examen PL-300 de Microsoft (de memoria; verifícalas). DAX va aparte por propuesta propia.',
    bloques: [
      { clave: 'preparar', nivel: 1, nombre: 'Preparar los datos', temas: 'Power Query: conectar, limpiar, tipos, combinar, perfil de datos.' },
      { clave: 'modelar', nivel: 2, nombre: 'Modelar los datos', temas: 'Modelo estrella, relaciones, tabla calendario, cardinalidad.' },
      { clave: 'dax', nivel: 2, nombre: 'DAX', temas: 'Medidas y columnas, CALCULATE, contexto de filtro, inteligencia de tiempo.' },
      { clave: 'visualizar', nivel: 1, nombre: 'Visualizar y analizar', temas: 'Elegir el visual, segmentadores, interacciones, diseño de informes.' },
      { clave: 'administrar', nivel: 3, nombre: 'Administrar y proteger', temas: 'Áreas de trabajo, publicar, puerta de enlace, actualización, RLS.' },
    ],
  },
  {
    id: 'sql',
    nombre: 'SQL Server',
    tipo: 'herramienta',
    certificacion: 'No hay un examen vigente solo de consultas T-SQL; la referencia más cercana es DP-300 (administración de bases de datos en Azure SQL) (de memoria; verifícala en la página oficial).',
    referencia: 'Temario propio a partir de la documentación de T-SQL (no hay un examen vigente solo de consultas).',
    bloques: [
      { clave: 'basicas', nivel: 1, nombre: 'Consultas básicas', temas: 'SELECT, WHERE, ORDER BY, TOP, NULL, alias.' },
      { clave: 'uniones', nivel: 2, nombre: 'Uniones', temas: 'INNER, LEFT, RIGHT y FULL JOIN; dónde va cada filtro.' },
      { clave: 'agrupacion', nivel: 2, nombre: 'Agrupación', temas: 'GROUP BY, HAVING, COUNT, SUM, AVG.' },
      { clave: 'subconsultas', nivel: 3, nombre: 'Subconsultas y CTE', temas: 'Subconsultas, EXISTS, WITH (CTE).' },
      { clave: 'ventana', nivel: 3, nombre: 'Funciones de ventana', temas: 'ROW_NUMBER, RANK, DENSE_RANK, OVER (PARTITION BY).' },
      { clave: 'modificar', nivel: 2, nombre: 'Modificar datos y transacciones', temas: 'INSERT, UPDATE, DELETE, BEGIN TRAN, ROLLBACK.' },
      { clave: 'rendimiento', nivel: 4, nombre: 'Vistas, índices y rendimiento', temas: 'Vistas, índices, filtros que usan el índice.' },
    ],
  },
  {
    id: 'pp',
    nombre: 'Power Platform',
    tipo: 'herramienta',
    certificacion: 'PL-900 (Fundamentals) y, para quien construye, PL-200 (de memoria; verifícala en la página oficial).',
    referencia: 'Habilidades medidas del examen PL-900 de Microsoft (de memoria; verifícalas).',
    bloques: [
      { clave: 'componentes', nivel: 1, nombre: 'Valor y componentes', temas: 'Entornos, conectores, directivas de datos (DLP), administración.' },
      { clave: 'dataverse', nivel: 3, nombre: 'Dataverse', temas: 'Tablas, relaciones, seguridad por roles.' },
      { clave: 'apps', nivel: 2, nombre: 'Power Apps', temas: 'Apps de lienzo y basadas en modelo, Power Fx.' },
      { clave: 'automate', nivel: 1, nombre: 'Power Automate', temas: 'Flujos instantáneos, automatizados, programados y de escritorio; aprobaciones.' },
      { clave: 'copilot', nivel: 3, nombre: 'Copilot Studio y Power Pages', temas: 'Agentes conversacionales y sitios web.' },
    ],
  },
  {
    id: 'm365',
    nombre: 'M365 y Active Directory',
    tipo: 'herramienta',
    certificacion: 'MS-102: Microsoft 365 Administrator (de memoria; verifícala en la página oficial).',
    referencia: 'Temario propio (MS-900 se retiró el 31 mar 2026). Para el nivel avanzado, la referencia es el examen de administrador de Microsoft 365.',
    bloques: [
      { clave: 'centro', nivel: 1, nombre: 'Centro de administración', temas: 'Usuarios, licencias, grupos y roles.' },
      { clave: 'identidad', nivel: 2, nombre: 'Identidad y seguridad', temas: 'Entra ID, MFA, acceso condicional, soporte de inicio de sesión.' },
      { clave: 'ad', nivel: 3, nombre: 'Active Directory', temas: 'Unidades organizativas, grupos, directivas de grupo (GPO).' },
      { clave: 'dns', nivel: 2, nombre: 'Dominios y DNS', temas: 'Verificar un dominio, registros TXT, MX, CNAME y SPF.' },
      { clave: 'colaboracion', nivel: 1, nombre: 'Colaboración', temas: 'Exchange, SharePoint, OneDrive y Teams.' },
    ],
  },
  {
    id: 'proc',
    nombre: 'Procesos y requerimientos',
    tipo: 'herramienta',
    certificacion: 'BPMN: OCEB 2 (OMG). Requerimientos: IREB CPRE Foundation Level. Ágil: Professional Scrum Master (PSM I) (de memoria; verifícala en la página oficial).',
    referencia: 'BPMN 2.0 (OMG), Guía Scrum y Kanban; temario propio (de memoria).',
    bloques: [
      { clave: 'agil', nivel: 1, nombre: 'Kanban, Scrum y JIRA', temas: 'Tablero, límite de trabajo en curso, épicas, historias, sprints.' },
      { clave: 'bpmn', nivel: 2, nombre: 'BPMN', temas: 'Eventos, tareas, compuertas, carriles.' },
      { clave: 'requerimientos', nivel: 1, nombre: 'Requerimientos', temas: 'Historias de usuario, criterios de aceptación, funcionales y no funcionales.' },
      { clave: 'arquitectura', nivel: 3, nombre: 'Arquitectura', temas: 'Monolito y microservicios, APIs.' },
    ],
  },
  {
    id: 'leg-pe',
    nombre: 'Legislación laboral (Perú)',
    tipo: 'teoria',
    referencia: 'Normas peruanas. Revisa la versión vigente de cada una y anota la fecha en que la revisaste.',
    bloques: [
      {
        clave: 'cts',
        nombre: 'CTS',
        temas: 'Compensación por tiempo de servicios.',
        fuente: 'TUO del D. Leg. 650, D. S. 001-97-TR (verifica la versión vigente)',
        filas: ['Quiénes tienen derecho a la CTS', 'Qué entra en la remuneración computable', 'Cuándo se deposita y qué pasa si no se deposita a tiempo'],
      },
      {
        clave: 'grati',
        nombre: 'Gratificaciones',
        temas: 'Fiestas Patrias y Navidad.',
        fuente: 'Ley 27735 y su reglamento (verifica la versión vigente)',
        filas: ['Quiénes tienen derecho y cuándo se pagan', 'Cómo se calcula la gratificación trunca', 'Qué es la bonificación extraordinaria'],
      },
      {
        clave: 'vacaciones',
        nombre: 'Vacaciones',
        temas: 'Descanso vacacional.',
        fuente: 'D. Leg. 713 y su reglamento (verifica la versión vigente)',
        filas: ['Requisitos para ganar el descanso', 'Vacaciones truncas y no gozadas', 'Fraccionamiento y venta de días'],
      },
      {
        clave: 'jornada',
        nombre: 'Jornada y horas extra',
        temas: 'Jornada máxima, sobretiempo y recargos.',
        fuente: 'TUO del D. Leg. 854, D. S. 007-2002-TR (verifica la versión vigente)',
        filas: ['Jornada máxima y quiénes están excluidos', 'Recargos del sobretiempo', 'Cómo se registra y compensa el sobretiempo'],
      },
      {
        clave: 'quinta',
        nombre: 'Renta de quinta categoría',
        temas: 'Retención mensual del impuesto.',
        fuente: 'TUO de la Ley del Impuesto a la Renta, D. S. 179-2004-EF (verifica la versión vigente)',
        filas: ['Qué ingresos son de quinta categoría', 'Cómo se proyecta la renta anual y se reparte la retención', 'Qué gastos se pueden deducir'],
      },
    ],
  },
]

export const plantilla = (id: string | undefined) => PLANTILLAS.find((p) => p.id === id)

export const BANCO: BancoHerramienta[] = [
  {
    id: 'excel',
    nombre: 'Excel',
    max: 3,
    frases: [
      'En Excel estoy reforzando lo básico: fórmulas, referencias y conteos.',
      'En Excel tengo nivel básico: fórmulas, referencias y conteos. Estoy practicando búsquedas y tablas dinámicas.',
      'En Excel tengo nivel intermedio: búsquedas con BUSCARX, SUMAR.SI.CONJUNTO y tablas dinámicas. En Power Query estoy empezando.',
      'En Excel tengo nivel intermedio sólido y manejo conceptos avanzados como FILTRAR y Power Query. El avanzado lo confirmaría con un caso práctico.',
    ],
    preguntas: [
      { n: 1, k: 'promedio con celdas vacías', b: 'formulas', q: 'A1:A4 tiene 2, 4, una celda vacía y 6. ¿Qué devuelve `=PROMEDIO(A1:A4)`?', o: ['4', '3', '12', 'Error'], e: 'PROMEDIO ignora las celdas vacías: (2 + 4 + 6) / 3 = 4. Si la celda tuviera 0, sí contaría.' },
      { n: 1, k: 'referencias absolutas', b: 'formulas', q: 'Copias `=A1*$B$1` de C1 a C2. ¿Qué fórmula queda en C2?', o: ['`=A2*$B$1`', '`=A2*$B$2`', '`=A1*$B$1`', '`=A2*B2`'], e: 'A1 es relativa y baja a A2. $B$1 es absoluta y no se mueve.' },
      { n: 1, k: 'contar por texto', b: 'formulas', q: '¿Qué fórmula cuenta cuántas celdas de C2:C100 dicen «Activo»?', o: ['`=CONTAR.SI(C2:C100;"Activo")`', '`=CONTAR(C2:C100)`', '`=CONTARA(C2:C100)`', '`=SUMAR.SI(C2:C100;"Activo")`'], e: 'CONTAR.SI (COUNTIF) cuenta con una condición. CONTAR solo cuenta números y CONTARA cuenta todo lo que no está vacío.' },
      { n: 2, k: 'BUSCARX con «no encontrado»', b: 'busqueda', q: 'Tienes un DNI en H2 y una tabla Empleados. ¿Qué fórmula trae el sueldo y muestra «No existe» si no lo encuentra?', o: ['`=BUSCARX(H2;Empleados[DNI];Empleados[Sueldo];"No existe")`', '`=BUSCARV(H2;Empleados;"No existe")`', '`=COINCIDIR(H2;Empleados[Sueldo];0)`', '`=BUSCARX(Empleados[DNI];H2;Empleados[Sueldo])`'], e: 'BUSCARX(valor; dónde buscar; qué devolver; si no se encuentra). En inglés: XLOOKUP.' },
      { n: 2, k: 'SUMAR.SI.CONJUNTO con fechas', b: 'busqueda', q: '¿Qué hace `=SUMAR.SI.CONJUNTO(Horas[Horas];Horas[Area];J1;Horas[Fecha];">="&J2)`?', o: ['Suma las horas del área escrita en J1 desde la fecha de J2', 'Cuenta las filas del área de J1', 'Suma las horas de J1 y de J2', 'Da error por usar &'], e: 'Primero va la columna a sumar y luego pares de rango y criterio. El & une el operador con la fecha de la celda, sin escribir la fecha dentro de la fórmula.' },
      { n: 2, k: 'tabla dinámica: % del total', b: 'tablasdin', q: 'En una tabla dinámica quieres ver cada área como porcentaje del total de su columna. ¿Qué haces?', o: ['Mostrar valores como › % del total de columnas', 'Agregar una columna con =A2/total', 'Formato de celdas › Porcentaje', 'Ordenar de mayor a menor'], e: '«Mostrar valores como» recalcula dentro de la tabla dinámica y se mantiene al filtrar. El formato de celdas solo cambia cómo se ve el número.' },
      { n: 3, k: 'FILTRAR con dos condiciones', b: 'dinamicas', q: '¿Qué devuelve `=FILTRAR(Empleados;(Empleados[Area]="Ventas")*(Empleados[Estado]="Activo");"Sin datos")`?', o: ['Las filas de Ventas que están activas', 'Las filas de Ventas o las activas', 'La cantidad de filas que cumplen', 'Error, porque * solo multiplica números'], e: 'Cada condición da VERDADERO o FALSO (1 o 0). El * funciona como «y»; el + funcionaría como «o».' },
      { n: 3, k: 'límites sin valores fijos', b: 'busqueda', q: 'Quieres que los límites de los rangos de sueldo se cambien sin tocar fórmulas. ¿Qué es lo mejor?', o: ['Una tabla de límites y BUSCARX con coincidencia «exacta o siguiente menor» (-1)', 'SI anidados con los montos escritos', 'Formato condicional por colores', 'Un filtro manual cada mes'], e: 'Con la tabla de límites, cambias un número en la tabla y todas las fórmulas se actualizan. Es la idea de no dejar valores fijos dentro del cálculo.' },
      { n: 3, k: 'Power Query: carpeta', b: 'pq', q: 'Tienes 12 archivos mensuales con las mismas columnas en una carpeta. ¿Cómo los juntas en Power Query?', o: ['Obtener datos › Desde carpeta, y combinar los archivos (anexar)', 'Copiar y pegar cada mes a mano', 'Combinar consultas (merge) por fecha', 'Una tabla dinámica por archivo'], e: '«Desde carpeta» apila todos los archivos y, al llegar uno nuevo, basta con actualizar. Combinar (merge) une columnas, no filas.' },
    ],
  },
  {
    id: 'pbi',
    nombre: 'Power BI',
    max: 3,
    frases: [
      'En Power BI estoy empezando: conozco la interfaz y los visuales básicos.',
      'En Power BI tengo nivel básico: limpio datos en Power Query y armo informes con segmentadores. Estoy reforzando DAX y modelado.',
      'En Power BI tengo nivel intermedio: modelo estrella, medidas con CALCULATE y diseño de informes.',
      'En Power BI tengo nivel intermedio y manejo conceptos avanzados como la tabla calendario, RLS y la puerta de enlace. Los confirmaría en un proyecto real.',
    ],
    preguntas: [
      { n: 1, k: 'Power Query', b: 'preparar', q: '¿Dónde se limpian y transforman los datos antes de cargarlos?', o: ['En Power Query (Transformar datos)', 'En la vista de informe', 'En el panel de filtros', 'En el servicio de Power BI'], e: 'Power Query prepara los datos: tipos, columnas, duplicados, combinaciones. Cada paso queda guardado y se repite al actualizar.' },
      { n: 1, k: 'segmentador', b: 'visualizar', q: 'Quieres que el usuario filtre el informe por área con un clic. ¿Qué visual usas?', o: ['Un segmentador (slicer)', 'Una tarjeta', 'Una tabla', 'Un medidor'], e: 'El segmentador filtra los demás visuales de la página, y se puede sincronizar entre páginas.' },
      { n: 1, k: 'elegir el gráfico', b: 'visualizar', q: '¿Qué visual conviene para comparar las horas extra de 8 áreas?', o: ['Barras ordenadas de mayor a menor', 'Un gráfico circular de 8 partes', 'Un mapa', 'Una tarjeta'], e: 'Las barras ordenadas permiten comparar longitudes de un vistazo. Con 8 partes, un circular se vuelve difícil de leer.' },
      { n: 2, k: 'medida vs columna', b: 'dax', q: '«Total de horas» debe cambiar según los filtros del informe. ¿Qué creas?', o: ['Una medida', 'Una columna calculada', 'Da igual', 'Nada; se hace en Excel'], e: 'La medida se calcula según el contexto de filtro de cada visual. La columna se calcula fila por fila al actualizar y sirve para agrupar.' },
      { n: 2, k: 'modelo estrella', b: 'modelar', q: 'En un modelo estrella, ¿qué es la tabla HorasExtra (fecha, empleado, horas)?', o: ['La tabla de hechos', 'Una dimensión', 'La tabla calendario', 'Una tabla puente'], e: 'Hechos: eventos con números que se suman. Dimensiones: lo que describe y filtra (empleado, área, fecha).' },
      { n: 2, k: 'CALCULATE', b: 'dax', q: '¿Qué hace `CALCULATE(COUNTROWS(Empleados); Empleados[Estado]="Activo")`?', o: ['Cuenta los empleados activos y respeta los demás filtros', 'Cuenta todas las filas de la tabla', 'Crea una columna nueva', 'Borra a los cesados'], e: 'CALCULATE evalúa la expresión con un filtro agregado, sin quitar los filtros que ya vienen del visual o de los segmentadores.' },
      { n: 3, k: 'tabla calendario', b: 'modelar', q: 'Quieres comparar cada mes con el mes anterior. ¿Qué necesitas en el modelo?', o: ['Una tabla calendario marcada como tabla de fechas y relacionada', 'Solo la columna de fecha de la tabla de hechos', 'Un segmentador de fechas', 'Cambiar a DirectQuery'], e: 'Las funciones de inteligencia de tiempo como DATEADD necesitan una tabla de fechas continua y marcada.' },
      { n: 3, k: 'RLS', b: 'administrar', q: 'Cada jefe debe ver solo los datos de su área en el mismo informe. ¿Qué usas?', o: ['Seguridad de nivel de fila (RLS)', 'Un informe distinto por jefe', 'Ocultar páginas', 'Un segmentador bloqueado'], e: 'RLS define roles con un filtro DAX (fijo o con USERPRINCIPALNAME) y se prueba con «Ver como».' },
      { n: 3, k: 'puerta de enlace', b: 'administrar', q: 'Los datos están en un SQL Server dentro de la empresa y el informe publicado debe actualizarse cada día. ¿Qué hace falta?', o: ['Una puerta de enlace de datos local (gateway)', 'Nada, se actualiza solo', 'Exportar a Excel cada día', 'Cambiar a gráfico de líneas'], e: 'El servicio de Power BI está en la nube; para leer una fuente local necesita la puerta de enlace.' },
    ],
  },
  {
    id: 'sql',
    nombre: 'SQL Server',
    max: 3,
    frases: [
      'En SQL estoy empezando: entiendo para qué sirve y practico SELECT y WHERE.',
      'En SQL tengo nivel básico: consultas con filtros, orden y valores nulos. Estoy practicando JOIN y GROUP BY.',
      'En SQL tengo nivel intermedio: JOIN, GROUP BY con HAVING y combinaciones de tablas.',
      'En SQL tengo nivel intermedio y manejo conceptos avanzados como funciones de ventana e índices. Lo confirmaría resolviendo casos reales.',
    ],
    preguntas: [
      { n: 1, k: 'WHERE', b: 'basicas', q: '¿Qué consulta trae solo a los empleados activos?', o: ["`SELECT * FROM Empleados WHERE Estado = 'Activo'`", '`SELECT Activo FROM Empleados`', "`SELECT * WHERE Estado = 'Activo' FROM Empleados`", "`SELECT * FROM Empleados ORDER BY 'Activo'`"], e: 'El orden de escritura es SELECT, FROM, WHERE. WHERE filtra filas.' },
      { n: 1, k: 'ORDER BY', b: 'basicas', q: '¿Cómo ordenas del sueldo más alto al más bajo?', o: ['`ORDER BY Sueldo DESC`', '`ORDER BY Sueldo ASC`', '`GROUP BY Sueldo`', '`SORT Sueldo DOWN`'], e: 'DESC es descendente. ASC (ascendente) es el valor por defecto.' },
      { n: 1, k: 'IS NULL', b: 'basicas', q: '¿Cómo encuentras a los empleados sin área (AreaID vacío)?', o: ['`WHERE AreaID IS NULL`', '`WHERE AreaID = NULL`', "`WHERE AreaID = ''`", '`WHERE AreaID = 0`'], e: 'NULL no es igual a nada, ni a otro NULL, así que «= NULL» no devuelve filas. Se usa IS NULL.' },
      { n: 2, k: 'WHERE vs HAVING', b: 'agrupacion', q: '¿Cuál es la diferencia entre WHERE y HAVING?', o: ['WHERE filtra filas antes de agrupar; HAVING filtra grupos después', 'Son lo mismo', 'HAVING es más rápido', 'WHERE solo sirve con números'], e: 'Por eso una condición sobre COUNT o SUM va en HAVING.' },
      { n: 2, k: 'LEFT JOIN', b: 'uniones', q: 'Quieres a todos los empleados, tengan o no horas extra. ¿Qué JOIN usas?', o: ['`Empleados LEFT JOIN HorasExtra`', '`Empleados INNER JOIN HorasExtra`', '`HorasExtra LEFT JOIN Empleados`', '`CROSS JOIN`'], e: 'LEFT conserva todo lo de la tabla de la izquierda y pone NULL donde no hay pareja. INNER deja solo lo que coincide.' },
      { n: 2, k: 'GROUP BY + HAVING', b: 'agrupacion', q: '¿Qué consulta muestra las áreas con más de 10 empleados?', o: ['`SELECT AreaID, COUNT(*) FROM Empleados GROUP BY AreaID HAVING COUNT(*) > 10`', '`SELECT AreaID, COUNT(*) FROM Empleados WHERE COUNT(*) > 10 GROUP BY AreaID`', '`SELECT AreaID FROM Empleados GROUP BY AreaID WHERE COUNT(*) > 10`', '`SELECT AreaID FROM Empleados ORDER BY COUNT(*) > 10`'], e: 'Las funciones de agregado no pueden ir en WHERE; el filtro sobre el grupo va en HAVING, después de GROUP BY.' },
      { n: 3, k: 'filtro en LEFT JOIN', b: 'uniones', q: "Haces Empleados LEFT JOIN HorasExtra y pones en el WHERE `h.Fecha >= '2026-11-01'`. ¿Qué pasa?", o: ['Desaparecen los empleados sin horas: se comporta como INNER JOIN', 'No cambia nada', 'Da error', 'Duplica las filas'], e: 'Para los que no tienen horas, h.Fecha es NULL y el WHERE los descarta. El filtro de fecha debe ir en el ON.' },
      { n: 3, k: 'funciones de ventana', b: 'ventana', q: 'Quieres el sueldo más alto de cada área, incluyendo empates. ¿Qué usas?', o: ['`DENSE_RANK() OVER (PARTITION BY AreaID ORDER BY Sueldo DESC)`', '`MAX(Sueldo)` sin GROUP BY', '`TOP 1` sin más', '`ORDER BY AreaID`'], e: 'La función de ventana numera dentro de cada área sin agrupar filas; luego te quedas con el puesto 1.' },
      { n: 3, k: 'índices y fechas', b: 'rendimiento', q: "¿Por qué `FechaIngreso >= '2025-01-01' AND FechaIngreso < '2026-01-01'` suele ser mejor que `YEAR(FechaIngreso) = 2025`?", o: ['Porque permite usar un índice sobre la fecha', 'Porque es más corto', 'Porque YEAR no existe en SQL Server', 'Porque trae más filas'], e: 'Aplicar una función a la columna obliga a revisar fila por fila; el rango deja que el motor busque directo en el índice.' },
    ],
  },
  {
    id: 'pp',
    nombre: 'Power Platform',
    max: 2,
    frases: [
      'Power Platform lo estoy conociendo: sé que agrupa Power Apps, Power Automate y Power BI.',
      'En Power Platform conozco los conceptos: Power Apps, Power Automate y Dataverse, y para qué sirve cada uno. No he construido una solución en producción.',
      'En Power Platform manejo bien los conceptos, incluidos los tipos de apps, de flujos y las directivas de datos. Me falta práctica construyendo soluciones.',
    ],
    preguntas: [
      { n: 1, k: 'Power Automate', b: 'automate', q: '¿Qué herramienta automatiza «cuando llega una solicitud, enviar la aprobación al jefe»?', o: ['Power Automate', 'Power Apps', 'Power BI', 'Dataverse'], e: 'Power Automate crea flujos con un desencadenador y acciones, como aprobaciones y correos.' },
      { n: 1, k: 'Dataverse', b: 'dataverse', q: '¿Qué es Dataverse?', o: ['La base de datos de Power Platform, con tablas y seguridad por roles', 'Un tipo de gráfico', 'Un lenguaje de fórmulas', 'El correo de Microsoft 365'], e: 'Dataverse guarda los datos de las apps y flujos, con relaciones y permisos.' },
      { n: 1, k: 'Power Apps', b: 'apps', q: '¿Qué se crea con Power Apps?', o: ['Aplicaciones con poco código', 'Informes de datos', 'Directivas de seguridad', 'Dominios de correo'], e: 'Power Apps permite crear aplicaciones de negocio con poco código, usando fórmulas Power Fx.' },
      { n: 2, k: 'lienzo vs basada en modelo', b: 'apps', q: '¿Diferencia entre una app de lienzo y una basada en modelo?', o: ['Lienzo: diseño libre y varias fuentes; basada en modelo: se genera desde Dataverse', 'Son iguales', 'Lienzo solo funciona en la web', 'La basada en modelo no usa datos'], e: 'La de lienzo se dibuja pantalla por pantalla; la basada en modelo arma formularios y vistas desde las tablas de Dataverse.' },
      { n: 2, k: 'flujo programado', b: 'automate', q: 'Un flujo que corre todos los lunes a las 8 a. m. es un flujo…', o: ['Programado', 'Instantáneo', 'Automatizado por un evento', 'De escritorio'], e: 'Instantáneo = con un botón; automatizado = cuando pasa algo; programado = por horario; de escritorio = automatiza clics (RPA).' },
      { n: 2, k: 'directivas de datos', b: 'componentes', q: '¿Para qué sirven las directivas de datos (DLP) en Power Platform?', o: ['Para decidir qué conectores pueden usarse juntos y proteger los datos', 'Para hacer copias de seguridad', 'Para acelerar las apps', 'Para crear usuarios'], e: 'Evitan, por ejemplo, que un flujo saque datos de la empresa hacia un servicio no autorizado.' },
    ],
  },
  {
    id: 'm365',
    nombre: 'M365 y Active Directory',
    max: 2,
    frases: [
      'La administración de Microsoft 365 y Active Directory la estoy conociendo.',
      'En Microsoft 365 y Active Directory conozco los conceptos: usuarios, licencias, MFA y unidades organizativas. No he administrado un entorno real.',
      'En Microsoft 365 y Active Directory manejo los conceptos y sé qué revisar en casos típicos de soporte. Me falta práctica en un entorno real.',
    ],
    preguntas: [
      { n: 1, k: 'centro de administración', b: 'centro', q: '¿Dónde se crean usuarios y se asignan licencias de Microsoft 365?', o: ['En el centro de administración de Microsoft 365', 'En Power BI Desktop', 'En Excel', 'En el panel de control de Windows'], e: 'Desde ahí se gestionan usuarios, licencias, grupos y roles.' },
      { n: 1, k: 'MFA', b: 'identidad', q: '¿Qué es la autenticación multifactor (MFA)?', o: ['Pedir una segunda prueba además de la contraseña', 'Cambiar la contraseña cada mes', 'Tener dos cuentas', 'Un antivirus'], e: 'Por ejemplo, un código en el celular o una aprobación en una app.' },
      { n: 1, k: 'unidad organizativa', b: 'ad', q: 'En Active Directory, ¿qué es una unidad organizativa (OU)?', o: ['Un contenedor para organizar usuarios y equipos y aplicarles directivas', 'Un tipo de licencia', 'Un buzón compartido', 'Un servidor'], e: 'La OU organiza y recibe directivas de grupo (GPO). El grupo, en cambio, sirve para dar permisos.' },
      { n: 2, k: 'soporte de inicio de sesión', b: 'identidad', q: 'Un usuario no puede iniciar sesión. ¿Qué revisas primero?', o: ['Si la cuenta está bloqueada o deshabilitada y si la contraseña venció', 'Reinstalar Office', 'Borrar el usuario y crearlo de nuevo', 'Cambiar el dominio'], e: 'Primero lo que no rompe nada: bloqueo, contraseña, licencia, MFA y sincronización. Si no se resuelve, escalar con lo revisado.' },
      { n: 2, k: 'Entra ID', b: 'identidad', q: '¿Qué es Microsoft Entra ID?', o: ['La identidad en la nube de Microsoft, antes llamada Azure AD', 'Un antivirus', 'El nombre nuevo de Excel', 'Un servidor de correo local'], e: 'Gestiona inicios de sesión de Microsoft 365 y otras apps; en empresas híbridas se sincroniza con Active Directory.' },
      { n: 2, k: 'DNS para M365', b: 'dns', q: 'Para verificar un dominio propio en Microsoft 365 y recibir correo, ¿qué registros DNS se usan?', o: ['TXT para verificar y MX para el correo', 'Solo un registro A', 'CNAME para verificar y PTR para el correo', 'Ninguno, se hace solo'], e: 'Además se agregan CNAME (como autodiscover) y el TXT de SPF para que el correo no caiga en spam.' },
    ],
  },
  {
    id: 'proc',
    nombre: 'Procesos y requerimientos',
    max: 2,
    frases: [
      'Kanban y BPMN los estoy conociendo.',
      'Conozco Kanban, BPMN e historias de usuario a nivel de conceptos.',
      'Manejo Kanban, BPMN y el levantamiento de requerimientos a nivel de conceptos. Me falta aplicarlos en un proyecto con equipo.',
    ],
    preguntas: [
      { n: 1, k: 'límite de trabajo en curso', b: 'agil', q: 'En Kanban, ¿para qué sirve el límite de trabajo en curso?', o: ['Para no empezar demasiadas tareas a la vez y ver dónde se atasca el flujo', 'Para contar horas extra', 'Para asignar sueldos', 'Para cerrar el sprint'], e: 'Si una columna llega a su límite, el equipo termina antes de empezar algo nuevo.' },
      { n: 1, k: 'BPMN: compuerta', b: 'bpmn', q: 'En un diagrama BPMN, ¿qué representa un rombo?', o: ['Una compuerta: una decisión o división del flujo', 'Una tarea', 'El inicio del proceso', 'Un documento'], e: 'Círculo = evento, rectángulo redondeado = tarea, rombo = compuerta, carriles = quién hace cada parte.' },
      { n: 1, k: 'historia de usuario', b: 'requerimientos', q: '¿Cómo se escribe una historia de usuario?', o: ['Como [rol] quiero [acción] para [beneficio]', 'Requisito 1.2.3', 'Tarea: hacer X', 'Error: falla Y'], e: 'Se completa con criterios de aceptación que dicen cuándo está terminada.' },
      { n: 2, k: 'requerimiento no funcional', b: 'requerimientos', q: '«El informe debe cargar en menos de 3 segundos» es un requerimiento…', o: ['No funcional', 'Funcional', 'Ninguno', 'Ambos'], e: 'Funcional = qué hace el sistema. No funcional = cómo debe hacerlo: rapidez, seguridad, disponibilidad.' },
      { n: 2, k: 'microservicios', b: 'arquitectura', q: '¿Qué son los microservicios?', o: ['Servicios pequeños e independientes que se comunican por API y se despliegan por separado', 'Un solo programa grande', 'Un tipo de base de datos', 'Una red de Wi-Fi'], e: 'Lo opuesto es un monolito. A cambio de independencia, suman complejidad.' },
      { n: 2, k: 'JIRA: épica', b: 'agil', q: 'En JIRA, ¿qué agrupa varias historias de usuario relacionadas?', o: ['Una épica', 'Una subtarea', 'Un error (bug)', 'Un comentario'], e: 'Épica > historia > tarea > subtarea.' },
    ],
  },
]

// Las preguntas nuevas van al final: las pruebas guardadas recuerdan sus preguntas por posición.
for (const b of BANCO) {
  b.base = b.preguntas.length
  b.preguntas.push(...(PREGUNTAS_MAS[b.id] ?? []))
}

export const bancoDe = (id: string | undefined) => BANCO.find((b) => b.id === id)

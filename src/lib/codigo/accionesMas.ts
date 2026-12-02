import type { Campo } from './plantillas'

/**
 * Más acciones guiadas por lenguaje, agrupadas por tema. Cada una se arma con los datos que escribes
 * (o con los de ejemplo, de RR. HH. y planillas) y pasa el verificador sin errores (lo prueba
 * plantillas.test.ts). Ojo: en el código, {palabra} es un dato a llenar; por eso aquí no se usan
 * llaves pegadas a una palabra para otra cosa (en JavaScript se escribe { dni } con espacios, en
 * Python .format o f"{ x }" con espacios, y en Bash $VAR sin llaves).
 */
export interface AccionMas {
  nombre: string
  desc: string
  campos: Campo[]
  codigo: string
  grupo: string
}

const c = (id: string, etiqueta: string, defecto: string, ayuda?: string): Campo => ({ id, etiqueta, defecto, ayuda })
const a = (grupo: string, nombre: string, desc: string, campos: Campo[], codigo: string): AccionMas => ({ grupo, nombre, desc, campos, codigo })

/** Grupo de las acciones que ya había (por nombre). */
export const GRUPO_BASE: Record<string, Record<string, string>> = {
  excel: {
    'Años de servicio': 'Fechas y tiempo de servicio',
    'Tiempo de servicio (años, meses y días)': 'Fechas y tiempo de servicio',
    'Buscar un dato por DNI o código': 'Buscar datos',
    'Buscar con BUSCARX': 'Buscar datos',
    'Sumar con una condición': 'Sumar y contar',
    'Contar con dos condiciones': 'Sumar y contar',
    'SI con tramos': 'Lógica',
    'Redondear a 2 decimales': 'Números',
    'Fecha de fin de mes': 'Fechas y tiempo de servicio',
    'Días laborables entre dos fechas': 'Fechas y tiempo de servicio',
  },
  dax: {
    'Medida simple': 'Medidas básicas',
    'Medida con filtro (CALCULATE)': 'Filtros y contexto',
    'División segura': 'Medidas básicas',
    'Variables (VAR / RETURN)': 'Medidas básicas',
    'Acumulado del año': 'Inteligencia de tiempo',
    'Suma fila por fila (SUMX)': 'Iteradores',
    'Tabla calendario': 'Tablas',
  },
  sql: {
    'Consultar con filtro': 'Consultas',
    'Agrupar y totalizar': 'Agrupar y resumir',
    'Unir dos tablas (JOIN)': 'Uniones',
    'Insertar una fila': 'Cambiar datos',
    'Actualizar con WHERE': 'Cambiar datos',
    'Borrar con WHERE': 'Cambiar datos',
    'CASE (si… entonces)': 'Consultas',
    'Ranking por grupo (ROW_NUMBER)': 'Análisis (funciones de ventana)',
    'Consulta por pasos (WITH)': 'Consultas',
    'Crear una tabla': 'Tablas, vistas e índices',
  },
  python: {
    Función: 'Lo básico',
    'Si… entonces (if / elif / else)': 'Lo básico',
    'Recorrer una lista (for)': 'Lo básico',
    'Lista por comprensión': 'Listas y diccionarios',
    'Leer un Excel o CSV con pandas': 'Datos con pandas',
    'Agrupar con pandas': 'Datos con pandas',
    'Manejar errores (try / except)': 'Errores y pruebas',
    Clase: 'Clases',
  },
  plsql: {
    'Bloque anónimo': 'Bloques y variables',
    'IF / ELSIF / ELSE': 'Decisiones y bucles',
    'Recorrer filas (cursor FOR)': 'Decisiones y bucles',
    Procedimiento: 'Procedimientos y funciones',
    Función: 'Procedimientos y funciones',
    'Manejar errores (EXCEPTION)': 'Errores',
  },
  javascript: {
    Función: 'Lo básico',
    'Función flecha': 'Lo básico',
    'Si… entonces (if / else)': 'Lo básico',
    'Recorrer una lista (for…of)': 'Lo básico',
    'Filtrar, transformar y sumar': 'Listas (arrays)',
    'Pedir datos a una API (fetch)': 'Asíncrono',
    Clase: 'Objetos',
  },
  typescript: {
    'Tipo de datos (interface)': 'Tipos',
    'Función con tipos': 'Funciones',
    'Si… entonces (if / else)': 'Funciones',
    'Filtrar y sumar con tipos': 'Funciones',
    'Pedir datos a una API (fetch)': 'Asíncrono',
  },
  json: { Objeto: 'Estructuras', 'Lista de objetos': 'Estructuras', 'Objeto anidado': 'Estructuras' },
  xml: { 'Página HTML básica': 'HTML', Tabla: 'HTML', Formulario: 'HTML', Lista: 'HTML', 'Enlace e imagen': 'HTML' },
  css: { Regla: 'Estilo', 'Fila flexible (flex)': 'Diseño', 'Rejilla (grid)': 'Diseño', 'Para celular (media query)': 'Diseño', 'Variables de color': 'Estilo' },
  bash: { 'Script básico': 'Lo básico', 'Si… entonces (if)': 'Decisiones', 'Recorrer archivos (for)': 'Archivos', Función: 'Lo básico' },
  vbnet: { 'Macro (Sub)': 'Lo básico', 'Función propia': 'Funciones', 'Recorrer filas': 'Recorrer', 'Si… entonces (If)': 'Decisiones' },
  r: { 'Tabla de datos': 'Datos', 'Leer un CSV': 'Datos', Función: 'Lo básico', 'Si… entonces (if)': 'Lo básico', 'Gráfico (ggplot2)': 'Gráficos' },
  java: { 'Programa principal': 'Lo básico', Método: 'Lo básico', 'Recorrer una lista': 'Lo básico', 'Si… entonces (if)': 'Lo básico' },
  csharp: { Clase: 'Clases', 'Si… entonces (if)': 'Lo básico' },
  cpp: { 'Programa principal': 'Lo básico', Función: 'Lo básico', 'Si… entonces (if)': 'Lo básico', 'Recorrer un vector': 'Colecciones' },
  markdown: { Títulos: 'Formato', Lista: 'Formato', Tabla: 'Formato', 'Enlace e imagen': 'Formato' },
}

export const ACCIONES_MAS: Record<string, AccionMas[]> = {
  // ───────────────────────────── SQL (estándar; funciona en Oracle, SQL Server, PostgreSQL, MySQL con detalles) ─────────────────────────────
  sql: [
    a('Consultas', 'Valores distintos', 'Lista sin repetir (las áreas que existen, los cargos…).', [c('col', 'Columna', 'area'), c('tabla', 'Tabla', 'empleados')], 'SELECT DISTINCT {col}\nFROM {tabla}\nORDER BY {col};'),
    a('Consultas', 'Entre dos valores (BETWEEN)', 'Filas cuyo valor está en un rango (fechas, sueldos).', [c('cols', 'Columnas', 'dni, nombre, fecha_ingreso'), c('tabla', 'Tabla', 'empleados'), c('col', 'Columna', 'fecha_ingreso'), c('desde', 'Desde', "DATE '2025-01-01'"), c('hasta', 'Hasta', "DATE '2025-12-31'")], 'SELECT {cols}\nFROM {tabla}\nWHERE {col} BETWEEN {desde} AND {hasta};'),
    a('Consultas', 'Varios valores (IN)', 'Filas cuyo valor está en una lista.', [c('tabla', 'Tabla', 'empleados'), c('col', 'Columna', 'area'), c('lista', 'Lista', "'Ventas', 'Operaciones', 'RR. HH.'")], 'SELECT *\nFROM {tabla}\nWHERE {col} IN ({lista});'),
    a('Consultas', 'Buscar texto (LIKE)', 'Contiene, empieza o termina con un texto (% = cualquier cosa).', [c('tabla', 'Tabla', 'empleados'), c('col', 'Columna', 'nombre'), c('patron', 'Patrón', "'%PÉREZ%'")], 'SELECT *\nFROM {tabla}\nWHERE UPPER({col}) LIKE {patron};'),
    a('Consultas', 'Vacíos y no vacíos (IS NULL)', 'Filas sin dato en una columna (o con dato).', [c('tabla', 'Tabla', 'empleados'), c('col', 'Columna', 'fecha_cese')], 'SELECT *\nFROM {tabla}\nWHERE {col} IS NULL;  -- activos: sin fecha de cese'),
    a('Consultas', 'Reemplazar vacíos (COALESCE)', 'Pone un valor cuando la columna está vacía.', [c('col', 'Columna', 'comision'), c('valor', 'Valor si está vacío', '0'), c('tabla', 'Tabla', 'empleados')], 'SELECT nombre, sueldo + COALESCE({col}, {valor}) AS ingreso\nFROM {tabla};'),
    a('Consultas', 'Primeras N filas', 'Las N más altas (estándar FETCH FIRST; en SQL Server es TOP).', [c('tabla', 'Tabla', 'empleados'), c('orden', 'Ordenar por', 'sueldo DESC'), c('n', 'Cuántas', '10')], 'SELECT *\nFROM {tabla}\nORDER BY {orden}\nFETCH FIRST {n} ROWS ONLY;'),
    a('Consultas', 'Que existan en otra tabla (EXISTS)', 'Empleados que tienen al menos una fila en otra tabla.', [c('t1', 'Tabla principal', 'empleados e'), c('t2', 'Otra tabla', 'asistencias s'), c('on', 'Cómo se relacionan', 's.dni = e.dni')], 'SELECT *\nFROM {t1}\nWHERE EXISTS (\n    SELECT 1\n    FROM {t2}\n    WHERE {on}\n);'),
    a('Consultas', 'Que NO existan en otra tabla', 'Lo que falta: p. ej. empleados sin boleta este mes.', [c('t1', 'Tabla principal', 'empleados e'), c('t2', 'Otra tabla', 'boletas b'), c('on', 'Cómo se relacionan', "b.dni = e.dni AND b.periodo = '2026-11'")], 'SELECT *\nFROM {t1}\nWHERE NOT EXISTS (\n    SELECT 1\n    FROM {t2}\n    WHERE {on}\n);'),
    a('Uniones', 'LEFT JOIN: todos aunque no tengan pareja', 'Todos los de la tabla 1, con lo de la tabla 2 si hay.', [c('cols', 'Columnas', 'e.nombre, c.nombre AS cargo'), c('t1', 'Tabla 1', 'empleados e'), c('t2', 'Tabla 2', 'cargos c'), c('on', 'Cómo se unen', 'e.cargo_id = c.id')], 'SELECT {cols}\nFROM {t1}\nLEFT JOIN {t2} ON {on};'),
    a('Uniones', 'Tres tablas', 'Une empleados, áreas y cargos en una sola consulta.', [c('t1', 'Tabla 1', 'empleados e'), c('t2', 'Tabla 2', 'areas a'), c('on2', 'Unión 2', 'e.area_id = a.id'), c('t3', 'Tabla 3', 'cargos c'), c('on3', 'Unión 3', 'e.cargo_id = c.id')], 'SELECT e.dni, e.nombre, a.nombre AS area, c.nombre AS cargo\nFROM {t1}\nJOIN {t2} ON {on2}\nJOIN {t3} ON {on3};'),
    a('Uniones', 'Unir resultados (UNION ALL)', 'Pone una lista debajo de otra (mismas columnas).', [c('q1', 'Consulta 1', "SELECT dni, nombre, 'Planilla' AS origen FROM empleados"), c('q2', 'Consulta 2', "SELECT dni, nombre, 'Locador' AS origen FROM locadores")], '{q1}\nUNION ALL\n{q2};'),
    a('Uniones', 'Una tabla consigo misma', 'Empleado y su jefe en la misma tabla.', [c('tabla', 'Tabla', 'empleados'), c('clave', 'Columna del jefe', 'jefe_id')], 'SELECT e.nombre AS empleado, j.nombre AS jefe\nFROM {tabla} e\nLEFT JOIN {tabla} j ON j.id = e.{clave};'),
    a('Agrupar y resumir', 'Contar por grupo', 'Cuántas personas hay por área, cargo o sede.', [c('grupo', 'Agrupar por', 'area'), c('tabla', 'Tabla', 'empleados')], 'SELECT {grupo}, COUNT(*) AS personas\nFROM {tabla}\nGROUP BY {grupo}\nORDER BY personas DESC;'),
    a('Agrupar y resumir', 'Mínimo, máximo y promedio', 'Rango de sueldos por grupo.', [c('grupo', 'Agrupar por', 'cargo'), c('col', 'Columna', 'sueldo'), c('tabla', 'Tabla', 'empleados')], 'SELECT {grupo},\n       MIN({col}) AS minimo,\n       MAX({col}) AS maximo,\n       ROUND(AVG({col}), 2) AS promedio\nFROM {tabla}\nGROUP BY {grupo};'),
    a('Agrupar y resumir', 'Contar con condiciones (pivote con CASE)', 'Una columna por cada caso: hombres y mujeres por área.', [c('grupo', 'Filas', 'area'), c('col', 'Columna a separar', 'sexo'), c('v1', 'Valor 1', "'F'"), c('v2', 'Valor 2', "'M'"), c('tabla', 'Tabla', 'empleados')], 'SELECT {grupo},\n       SUM(CASE WHEN {col} = {v1} THEN 1 ELSE 0 END) AS cuenta_1,\n       SUM(CASE WHEN {col} = {v2} THEN 1 ELSE 0 END) AS cuenta_2,\n       COUNT(*) AS total\nFROM {tabla}\nGROUP BY {grupo};'),
    a('Agrupar y resumir', 'Duplicados', 'Encuentra DNI (u otro dato) repetidos.', [c('col', 'Columna', 'dni'), c('tabla', 'Tabla', 'empleados')], 'SELECT {col}, COUNT(*) AS veces\nFROM {tabla}\nGROUP BY {col}\nHAVING COUNT(*) > 1;'),
    a('Agrupar y resumir', 'Subtotales y total (ROLLUP)', 'Totales por área y cargo, con subtotal por área y total general.', [c('g1', 'Grupo 1', 'area'), c('g2', 'Grupo 2', 'cargo'), c('col', 'Columna', 'sueldo'), c('tabla', 'Tabla', 'empleados')], 'SELECT {g1}, {g2}, SUM({col}) AS total\nFROM {tabla}\nGROUP BY ROLLUP ({g1}, {g2})\nORDER BY {g1}, {g2};'),
    a('Análisis (funciones de ventana)', 'Total del grupo en cada fila', 'Muestra el total del área junto a cada persona (sin agrupar).', [c('col', 'Columna', 'sueldo'), c('grupo', 'Grupo', 'area'), c('tabla', 'Tabla', 'empleados')], 'SELECT nombre, {grupo}, {col},\n       SUM({col}) OVER (PARTITION BY {grupo}) AS total_grupo,\n       ROUND(100 * {col} / SUM({col}) OVER (PARTITION BY {grupo}), 1) AS porcentaje\nFROM {tabla};'),
    a('Análisis (funciones de ventana)', 'Acumulado (suma corrida)', 'Suma que va creciendo mes a mes.', [c('fecha', 'Columna de orden', 'periodo'), c('col', 'Columna', 'monto'), c('tabla', 'Tabla', 'planilla_mensual')], 'SELECT {fecha}, {col},\n       SUM({col}) OVER (ORDER BY {fecha} ROWS UNBOUNDED PRECEDING) AS acumulado\nFROM {tabla};'),
    a('Análisis (funciones de ventana)', 'Mes anterior (LAG) y variación', 'Compara cada mes con el anterior.', [c('fecha', 'Columna de orden', 'periodo'), c('col', 'Columna', 'costo_planilla'), c('tabla', 'Tabla', 'resumen_mensual')], 'SELECT {fecha}, {col},\n       LAG({col}) OVER (ORDER BY {fecha}) AS anterior,\n       {col} - LAG({col}) OVER (ORDER BY {fecha}) AS variacion\nFROM {tabla};'),
    a('Análisis (funciones de ventana)', 'Puesto con empates (RANK / DENSE_RANK)', 'Ranking donde los iguales comparten puesto.', [c('col', 'Ordenar por', 'sueldo DESC'), c('tabla', 'Tabla', 'empleados')], 'SELECT nombre, sueldo,\n       RANK() OVER (ORDER BY {col}) AS puesto,\n       DENSE_RANK() OVER (ORDER BY {col}) AS puesto_seguido\nFROM {tabla};'),
    a('Análisis (funciones de ventana)', 'Cuartiles (NTILE)', 'Reparte en 4 grupos iguales (útil para bandas salariales).', [c('n', 'Grupos', '4'), c('col', 'Ordenar por', 'sueldo'), c('tabla', 'Tabla', 'empleados')], 'SELECT nombre, sueldo,\n       NTILE({n}) OVER (ORDER BY {col}) AS cuartil\nFROM {tabla};'),
    a('Análisis (funciones de ventana)', 'Promedio móvil de 3 meses', 'Suaviza la rotación o el ausentismo mes a mes.', [c('fecha', 'Orden', 'periodo'), c('col', 'Columna', 'tasa_rotacion'), c('tabla', 'Tabla', 'indicadores')], 'SELECT {fecha}, {col},\n       AVG({col}) OVER (ORDER BY {fecha} ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS promedio_3m\nFROM {tabla};'),
    a('Fechas', 'Antigüedad en años (Oracle)', 'Años completos de servicio a hoy.', [c('col', 'Fecha de ingreso', 'fecha_ingreso'), c('tabla', 'Tabla', 'empleados')], 'SELECT nombre,\n       TRUNC(MONTHS_BETWEEN(SYSDATE, {col}) / 12) AS anios\nFROM {tabla};'),
    a('Fechas', 'Agrupar por mes', 'Totales por año y mes (EXTRACT es estándar).', [c('col', 'Columna de fecha', 'fecha'), c('val', 'Valor', 'horas'), c('tabla', 'Tabla', 'asistencias')], 'SELECT EXTRACT(YEAR FROM {col}) AS anio,\n       EXTRACT(MONTH FROM {col}) AS mes,\n       SUM({val}) AS total\nFROM {tabla}\nGROUP BY EXTRACT(YEAR FROM {col}), EXTRACT(MONTH FROM {col})\nORDER BY anio, mes;'),
    a('Fechas', 'Ingresos del último mes', 'Altas de los últimos 30 días.', [c('tabla', 'Tabla', 'empleados'), c('col', 'Columna', 'fecha_ingreso'), c('dias', 'Días', '30')], 'SELECT *\nFROM {tabla}\nWHERE {col} >= CURRENT_DATE - {dias};'),
    a('Texto', 'Unir textos', 'Nombre completo con || (Oracle, PostgreSQL); en SQL Server se usa +.', [c('c1', 'Columna 1', 'apellidos'), c('c2', 'Columna 2', 'nombres'), c('tabla', 'Tabla', 'empleados')], "SELECT {c1} || ', ' || {c2} AS nombre_completo\nFROM {tabla};"),
    a('Texto', 'Limpiar y cortar texto', 'Quita espacios, pone mayúsculas y toma una parte.', [c('col', 'Columna', 'nombre'), c('tabla', 'Tabla', 'empleados')], 'SELECT TRIM({col}) AS limpio,\n       UPPER({col}) AS mayusculas,\n       SUBSTR({col}, 1, 10) AS primeros_10,\n       LENGTH({col}) AS largo\nFROM {tabla};'),
    a('Cambiar datos', 'Insertar desde otra consulta', 'Copia filas de una tabla a otra.', [c('destino', 'Tabla destino', 'historico_sueldos'), c('cols', 'Columnas', 'dni, sueldo, fecha'), c('origen', 'Consulta de origen', 'SELECT dni, sueldo, CURRENT_DATE FROM empleados')], 'INSERT INTO {destino} ({cols})\n{origen};'),
    a('Cambiar datos', 'Insertar o actualizar (MERGE)', 'Si ya existe lo actualiza; si no, lo inserta.', [c('destino', 'Tabla destino', 'empleados d'), c('origen', 'Origen', 'carga_mensual o'), c('on', 'Cómo se reconocen', 'd.dni = o.dni')], 'MERGE INTO {destino}\nUSING {origen}\nON ({on})\nWHEN MATCHED THEN\n    UPDATE SET d.sueldo = o.sueldo\nWHEN NOT MATCHED THEN\n    INSERT (dni, nombre, sueldo)\n    VALUES (o.dni, o.nombre, o.sueldo);'),
    a('Cambiar datos', 'Transacción (confirmar o deshacer)', 'Varios cambios que se guardan juntos o ninguno.', [c('c1', 'Cambio 1', "UPDATE empleados SET sueldo = sueldo * 1.03 WHERE area = 'Ventas'"), c('c2', 'Cambio 2', "INSERT INTO bitacora (accion) VALUES ('Aumento 3% Ventas')")], '{c1};\n{c2};\nCOMMIT;\n-- si algo salió mal, en lugar de COMMIT: ROLLBACK;'),
    a('Tablas, vistas e índices', 'Crear una vista', 'Guarda una consulta con nombre para reutilizarla.', [c('vista', 'Nombre', 'v_activos'), c('consulta', 'Consulta', 'SELECT dni, nombre, area FROM empleados WHERE fecha_cese IS NULL')], 'CREATE VIEW {vista} AS\n{consulta};'),
    a('Tablas, vistas e índices', 'Crear un índice', 'Acelera las búsquedas por una columna.', [c('nombre', 'Nombre', 'ix_empleados_dni'), c('tabla', 'Tabla', 'empleados'), c('col', 'Columna', 'dni')], 'CREATE INDEX {nombre} ON {tabla} ({col});'),
    a('Tablas, vistas e índices', 'Agregar una columna', 'Añade una columna a una tabla que ya existe.', [c('tabla', 'Tabla', 'empleados'), c('col', 'Columna y tipo', 'correo VARCHAR(120)')], 'ALTER TABLE {tabla} ADD {col};'),
    a('Tablas, vistas e índices', 'Clave foránea', 'Asegura que el área exista en su tabla.', [c('tabla', 'Tabla', 'empleados'), c('nombre', 'Nombre', 'fk_empleados_area'), c('col', 'Columna', 'area_id'), c('ref', 'Tabla de referencia', 'areas (id)')], 'ALTER TABLE {tabla}\nADD CONSTRAINT {nombre}\nFOREIGN KEY ({col}) REFERENCES {ref};'),
    a('Oracle HCM (tablas de ejemplo)', 'Personas con su asignación vigente', 'Consulta típica en Oracle HCM (BI Publisher / OTBI SQL). Verifica los nombres en tu instancia.', [c('fecha', 'A la fecha', 'TRUNC(SYSDATE)')], 'SELECT papf.person_number, ppnf.full_name, paam.assignment_number\nFROM per_all_people_f papf\nJOIN per_person_names_f ppnf\n  ON ppnf.person_id = papf.person_id\n AND ppnf.name_type = \'GLOBAL\'\n AND {fecha} BETWEEN ppnf.effective_start_date AND ppnf.effective_end_date\nJOIN per_all_assignments_m paam\n  ON paam.person_id = papf.person_id\n AND paam.primary_flag = \'Y\'\n AND paam.assignment_type = \'E\'\n AND {fecha} BETWEEN paam.effective_start_date AND paam.effective_end_date\nWHERE {fecha} BETWEEN papf.effective_start_date AND papf.effective_end_date;'),
  ],

  // ───────────────────────────── PL/SQL (Oracle) ─────────────────────────────
  plsql: [
    a('Bloques y variables', 'Variable con el tipo de una columna (%TYPE)', 'La variable toma el tipo exacto de la columna.', [c('var', 'Variable', 'v_sueldo'), c('col', 'Tabla.columna', 'empleados.sueldo'), c('dni', 'DNI', "'12345678'")], 'DECLARE\n    {var} {col}%TYPE;\nBEGIN\n    SELECT sueldo INTO {var}\n    FROM empleados\n    WHERE dni = {dni};\n    DBMS_OUTPUT.PUT_LINE(\'Sueldo: \' || {var});\nEXCEPTION\n    WHEN NO_DATA_FOUND THEN\n        DBMS_OUTPUT.PUT_LINE(\'No existe ese DNI\');\nEND;\n/'),
    a('Bloques y variables', 'Fila completa (%ROWTYPE)', 'Lee toda la fila en una sola variable.', [c('tabla', 'Tabla', 'empleados'), c('cond', 'Condición', "dni = '12345678'")], 'DECLARE\n    r {tabla}%ROWTYPE;\nBEGIN\n    SELECT * INTO r FROM {tabla} WHERE {cond};\n    DBMS_OUTPUT.PUT_LINE(r.nombre || \' gana \' || r.sueldo);\nEND;\n/'),
    a('Decisiones y bucles', 'Cursor explícito', 'Abre, recorre y cierra un cursor con nombre.', [c('consulta', 'Consulta', 'SELECT dni, sueldo FROM empleados')], 'DECLARE\n    CURSOR c_emp IS {consulta};\n    r c_emp%ROWTYPE;\nBEGIN\n    OPEN c_emp;\n    LOOP\n        FETCH c_emp INTO r;\n        EXIT WHEN c_emp%NOTFOUND;\n        DBMS_OUTPUT.PUT_LINE(r.dni || \' \' || r.sueldo);\n    END LOOP;\n    CLOSE c_emp;\nEND;\n/'),
    a('Procedimientos y funciones', 'Procedimiento que actualiza y confirma', 'Hace un cambio, cuenta las filas y confirma (o deshace si falla).', [c('nombre', 'Nombre', 'pr_aumentar_area'), c('params', 'Parámetros', 'p_area VARCHAR2, p_pct NUMBER')], 'CREATE OR REPLACE PROCEDURE {nombre}({params})\nIS\nBEGIN\n    UPDATE empleados\n    SET sueldo = sueldo * (1 + p_pct / 100)\n    WHERE area = p_area;\n    DBMS_OUTPUT.PUT_LINE(SQL%ROWCOUNT || \' filas actualizadas\');\n    COMMIT;\nEXCEPTION\n    WHEN OTHERS THEN\n        ROLLBACK;\n        RAISE;\nEND {nombre};\n/'),
    a('Procedimientos y funciones', 'Paquete (especificación)', 'Agrupa funciones y procedimientos de un tema.', [c('nombre', 'Nombre', 'pkg_planilla')], 'CREATE OR REPLACE PACKAGE {nombre} AS\n    FUNCTION cts_mensual(p_sueldo NUMBER) RETURN NUMBER;\n    PROCEDURE cerrar_periodo(p_periodo VARCHAR2);\nEND {nombre};\n/'),
    a('Procedimientos y funciones', 'Paquete (cuerpo)', 'El código de las funciones y procedimientos declarados en la especificación.', [c('nombre', 'Nombre', 'pkg_planilla')], 'CREATE OR REPLACE PACKAGE BODY {nombre} AS\n    FUNCTION cts_mensual(p_sueldo NUMBER) RETURN NUMBER IS\n    BEGIN\n        RETURN ROUND(p_sueldo / 12, 2);\n    END cts_mensual;\n\n    PROCEDURE cerrar_periodo(p_periodo VARCHAR2) IS\n    BEGIN\n        UPDATE periodos SET estado = \'CERRADO\' WHERE periodo = p_periodo;\n        COMMIT;\n    END cerrar_periodo;\nEND {nombre};\n/'),
    a('Errores', 'Error propio (RAISE_APPLICATION_ERROR)', 'Detiene con un mensaje claro si un dato no es válido.', [c('cond', 'Condición de error', 'v_sueldo < 1130'), c('msg', 'Mensaje', "'El sueldo es menor que la RMV'")], 'DECLARE\n    v_sueldo NUMBER := 1000;\nBEGIN\n    IF {cond} THEN\n        RAISE_APPLICATION_ERROR(-20001, {msg});\n    END IF;\nEND;\n/'),
    a('Disparadores', 'Trigger de auditoría', 'Guarda quién cambió el sueldo y cuándo.', [c('nombre', 'Nombre', 'trg_aud_sueldo'), c('tabla', 'Tabla', 'empleados')], 'CREATE OR REPLACE TRIGGER {nombre}\nAFTER UPDATE OF sueldo ON {tabla}\nFOR EACH ROW\nBEGIN\n    INSERT INTO auditoria_sueldos (dni, anterior, nuevo, usuario, fecha)\n    VALUES (:OLD.dni, :OLD.sueldo, :NEW.sueldo, USER, SYSDATE);\nEND;\n/'),
    a('Rendimiento', 'Cargar muchas filas (BULK COLLECT y FORALL)', 'Lee y actualiza miles de filas de una vez: mucho más rápido que fila por fila.', [c('tabla', 'Tabla', 'empleados'), c('cond', 'Condición', "area = 'Ventas'"), c('cambio', 'Cambio', 'bono = 100')], 'DECLARE\n    TYPE t_dnis IS TABLE OF {tabla}.dni%TYPE;\n    v_dnis t_dnis;\nBEGIN\n    SELECT dni BULK COLLECT INTO v_dnis\n    FROM {tabla}\n    WHERE {cond};\n\n    FORALL i IN 1 .. v_dnis.COUNT\n        UPDATE {tabla} SET {cambio} WHERE dni = v_dnis(i);\n\n    DBMS_OUTPUT.PUT_LINE(v_dnis.COUNT || \' filas actualizadas\');\n    COMMIT;\nEND;\n/'),
  ],

  // ───────────────────────────── Python ─────────────────────────────
  python: [
    a('Lo básico', 'Pedir un dato y convertirlo', 'Lee un número escrito por el usuario.', [c('var', 'Variable', 'sueldo'), c('msg', 'Pregunta', 'Sueldo: ')], "{var} = float(input('{msg}'))\nprint('Leído:', {var})\n"),
    a('Lo básico', 'Mientras se cumpla (while)', 'Repite hasta que deje de cumplirse una condición.', [c('var', 'Contador', 'mes'), c('hasta', 'Hasta', '12')], '{var} = 1\nwhile {var} <= {hasta}:\n    print({var})\n    {var} += 1\n'),
    a('Lo básico', 'Texto con valores (f-string)', 'Arma un texto con variables y formato de moneda (miles con coma y 2 decimales).', [c('nombre', 'Nombre', 'Ana Pérez'), c('monto', 'Monto', '2500.5')], "nombre = '{nombre}'\nsueldo = {monto}\nprint(f'{ nombre } gana S/ { sueldo:,.2f }')\n"),
    a('Listas y diccionarios', 'Diccionario (clave → valor)', 'Guarda datos por clave, como una ficha.', [c('var', 'Nombre', 'empleado'), c('dni', 'DNI', '12345678'), c('nombre', 'Nombre de la persona', 'Ana Pérez'), c('sueldo', 'Sueldo', '2500')], "{var} = {\n    'dni': '{dni}',\n    'nombre': '{nombre}',\n    'sueldo': {sueldo},\n}\nprint({var}['nombre'])\n{var}['sueldo'] = round({var}['sueldo'] * 1.03, 2)\nfor clave, valor in {var}.items():\n    print(clave, '=', valor)\n"),
    a('Listas y diccionarios', 'Ordenar una lista', 'Ordena por una clave (de mayor a menor).', [c('lista', 'Lista', 'empleados'), c('clave', 'Ordenar por', "'sueldo'")], 'ordenados = sorted({lista}, key=lambda e: e[{clave}], reverse=True)\n'),
    a('Listas y diccionarios', 'Contar cuántos hay de cada uno', 'Frecuencias con Counter.', [c('lista', 'Lista', 'areas')], 'from collections import Counter\n\nconteo = Counter({lista})\nprint(conteo.most_common(5))\n'),
    a('Listas y diccionarios', 'Agrupar en un diccionario', 'Junta los elementos por una clave.', [c('lista', 'Lista', 'empleados'), c('clave', 'Agrupar por', "'area'")], "from collections import defaultdict\n\npor_grupo = defaultdict(list)\nfor e in {lista}:\n    por_grupo[e[{clave}]].append(e)\n"),
    a('Datos con pandas', 'Filtrar filas', 'Filas que cumplen una o varias condiciones.', [c('cond', 'Condición', "(df['sueldo'] > 2000) & (df['area'] == 'Ventas')")], 'filtrado = df[{cond}]\nprint(len(filtrado), "filas")\n'),
    a('Datos con pandas', 'Columna calculada', 'Agrega una columna nueva con una fórmula.', [c('col', 'Nueva columna', 'cts_mensual'), c('formula', 'Fórmula', "(df['sueldo'] + df['grati'] / 6) / 12")], "df['{col}'] = {formula}\n"),
    a('Datos con pandas', 'Columna según condición', 'Como un SI de Excel por fila (numpy.where).', [c('col', 'Nueva columna', 'tramo'), c('cond', 'Condición', "df['sueldo'] >= 5000"), c('si', 'Si se cumple', "'Alto'"), c('no', 'Si no', "'Normal'")], "import numpy as np\n\ndf['{col}'] = np.where({cond}, {si}, {no})\n"),
    a('Datos con pandas', 'Tabla dinámica (pivot_table)', 'Filas, columnas y valores como en Excel.', [c('filas', 'Filas', 'area'), c('cols', 'Columnas', 'sexo'), c('vals', 'Valores', 'sueldo'), c('func', 'Cálculo', "'mean'")], "tabla = df.pivot_table(index='{filas}', columns='{cols}', values='{vals}', aggfunc={func}, margins=True)\nprint(tabla.round(2))\n"),
    a('Datos con pandas', 'Unir dos tablas (merge)', 'Como BUSCARV o un JOIN.', [c('otra', 'Otra tabla', 'areas'), c('clave', 'Columna en común', 'area_id'), c('como', 'Tipo', "'left'")], "unido = df.merge({otra}, on='{clave}', how={como})\n"),
    a('Datos con pandas', 'Limpiar datos', 'Quita duplicados, vacíos y espacios.', [c('clave', 'Columna clave', 'dni')], "df = df.drop_duplicates(subset='{clave}')\ndf = df.dropna(subset=['{clave}'])\ndf['nombre'] = df['nombre'].str.strip().str.upper()\n"),
    a('Datos con pandas', 'Fechas en pandas', 'Convierte a fecha y calcula años de servicio.', [c('col', 'Columna de fecha', 'fecha_ingreso')], "df['{col}'] = pd.to_datetime(df['{col}'], dayfirst=True)\nhoy = pd.Timestamp.today()\ndf['anios'] = (hoy - df['{col}']).dt.days // 365\n"),
    a('Datos con pandas', 'Guardar en Excel', 'Escribe una o varias hojas en un archivo.', [c('archivo', 'Archivo', 'reporte.xlsx'), c('hoja', 'Hoja', 'Resumen')], "with pd.ExcelWriter('{archivo}') as escritor:\n    df.to_excel(escritor, sheet_name='{hoja}', index=False)\n"),
    a('Archivos', 'Leer un archivo de texto', 'Lee todas las líneas de un archivo.', [c('archivo', 'Archivo', 'datos.txt')], "with open('{archivo}', encoding='utf-8') as f:\n    for linea in f:\n        print(linea.strip())\n"),
    a('Archivos', 'Escribir un CSV', 'Guarda filas en un CSV que abre Excel.', [c('archivo', 'Archivo', 'salida.csv'), c('filas', 'Filas', 'filas')], "import csv\n\nwith open('{archivo}', 'w', newline='', encoding='utf-8-sig') as f:\n    escritor = csv.writer(f, delimiter=';')\n    escritor.writerow(['dni', 'nombre', 'sueldo'])\n    escritor.writerows({filas})\n"),
    a('Archivos', 'Recorrer los archivos de una carpeta', 'Procesa todos los Excel de una carpeta.', [c('carpeta', 'Carpeta', 'boletas'), c('patron', 'Patrón', '*.xlsx')], "from pathlib import Path\n\nfor archivo in Path('{carpeta}').glob('{patron}'):\n    print(archivo.name)\n"),
    a('Fechas', 'Fechas con datetime', 'Hoy, sumar días y diferencia entre fechas.', [c('ini', 'Fecha de ingreso', '2020, 3, 15')], 'from datetime import date, timedelta\n\ningreso = date({ini})\nhoy = date.today()\ndias = (hoy - ingreso).days\nen_90_dias = hoy + timedelta(days=90)\nprint(dias, en_90_dias.isoformat())\n'),
    a('Texto', 'Buscar con expresiones regulares', 'Encuentra DNI (8 dígitos) dentro de un texto.', [c('texto', 'Texto', "'DNI 12345678 y 87654321'"), c('patron', 'Patrón', "r'\\b\\d{8}\\b'")], 'import re\n\nencontrados = re.findall({patron}, {texto})\nprint(encontrados)\n'),
    a('Errores y pruebas', 'Validar un dato', 'Lanza un error claro si el dato no es válido.', [c('var', 'Variable', 'sueldo'), c('cond', 'Debe cumplir', 'sueldo >= 1130'), c('msg', 'Mensaje', "'El sueldo es menor que la RMV'")], 'def validar({var}):\n    if not ({cond}):\n        raise ValueError({msg})\n    return {var}\n'),
    a('Errores y pruebas', 'Prueba automática (assert)', 'Comprueba que una función da lo esperado.', [c('llamada', 'Llamada', 'calcular_cts(2500, 6)'), c('esperado', 'Resultado esperado', '1250')], 'def test_calculo():\n    assert {llamada} == {esperado}\n'),
    a('Clases', 'Clase con dataclass', 'Datos con tipo y sin escribir __init__.', [c('nombre', 'Nombre', 'Empleado')], 'from dataclasses import dataclass\n\n\n@dataclass\nclass {nombre}:\n    dni: str\n    nombre: str\n    sueldo: float = 0.0\n\n    def anual(self) -> float:\n        return self.sueldo * 14\n'),
    a('Internet y API', 'Consultar una API (requests)', 'Pide datos JSON a un servicio web.', [c('url', 'Dirección', 'https://api.ejemplo.com/empleados')], "import requests\n\nr = requests.get('{url}', timeout=20)\nr.raise_for_status()\ndatos = r.json()\nprint(len(datos))\n"),
  ],

  // ───────────────────────────── Excel (fórmulas en español; entre paréntesis, el nombre en inglés) ─────────────────────────────
  excel: [
    a('Buscar datos', 'Buscar a la izquierda (INDICE + COINCIDIR)', 'Trae un dato aunque esté a la izquierda (INDEX + MATCH).', [c('traer', 'Columna a traer', 'A2:A500'), c('buscado', 'Valor buscado', 'H2'), c('donde', 'Donde buscar', 'C2:C500')], '=INDICE({traer},COINCIDIR({buscado},{donde},0))'),
    a('Buscar datos', 'Buscar con dos condiciones', 'DNI y periodo a la vez (BUSCARX con & ).', [c('v1', 'Valor 1', 'H2'), c('v2', 'Valor 2', 'I2'), c('r1', 'Rango 1', 'A2:A500'), c('r2', 'Rango 2', 'B2:B500'), c('traer', 'Traer de', 'E2:E500')], '=BUSCARX({v1}&"|"&{v2},{r1}&"|"&{r2},{traer},"No existe")'),
    a('Buscar datos', 'Filtrar una lista (FILTRAR)', 'Devuelve todas las filas que cumplen (FILTER).', [c('rango', 'Datos', 'A2:E500'), c('cond', 'Condición', 'C2:C500="Ventas"')], '=FILTRAR({rango},{cond},"Sin resultados")'),
    a('Buscar datos', 'Únicos y ordenados', 'Lista sin repetir y en orden (UNIQUE + SORT).', [c('rango', 'Rango', 'C2:C500')], '=ORDENAR(UNICOS({rango}))'),
    a('Sumar y contar', 'Sumar con varias condiciones', 'SUMAR.SI.CONJUNTO (SUMIFS): área y mes.', [c('suma', 'Rango a sumar', 'E2:E500'), c('r1', 'Rango 1', 'C2:C500'), c('c1', 'Criterio 1', '"Ventas"'), c('r2', 'Rango 2', 'D2:D500'), c('c2', 'Criterio 2', '">="&FECHA(2026,11,1)')], '=SUMAR.SI.CONJUNTO({suma},{r1},{c1},{r2},{c2})'),
    a('Sumar y contar', 'Sumar productos (SUMAPRODUCTO)', 'Horas por tarifa en una sola fórmula (SUMPRODUCT).', [c('r1', 'Rango 1', 'B2:B31'), c('r2', 'Rango 2', 'C2:C31')], '=SUMAPRODUCTO({r1},{r2})'),
    a('Sumar y contar', 'Promedio con condición', 'PROMEDIO.SI.CONJUNTO (AVERAGEIFS).', [c('prom', 'Rango a promediar', 'E2:E500'), c('r1', 'Rango', 'C2:C500'), c('c1', 'Criterio', '"Ventas"')], '=PROMEDIO.SI.CONJUNTO({prom},{r1},{c1})'),
    a('Sumar y contar', 'Contar no vacíos y vacíos', 'CONTARA y CONTAR.BLANCO (COUNTA, COUNTBLANK).', [c('rango', 'Rango', 'A2:A500')], '=CONTARA({rango})-CONTAR.BLANCO({rango})'),
    a('Lógica', 'Varios tramos (SI.CONJUNTO)', 'Sin anidar SI (IFS).', [c('celda', 'Celda', 'E2'), c('t1', 'Tramo alto desde', '5000'), c('t2', 'Tramo medio desde', '2000')], '=SI.CONJUNTO({celda}>={t1},"Alto",{celda}>={t2},"Medio",VERDADERO,"Bajo")'),
    a('Lógica', 'Y / O', 'Cumple las dos (Y) o alguna (O) (AND, OR).', [c('c1', 'Condición 1', 'E2>=1130'), c('c2', 'Condición 2', 'F2="Activo"')], '=SI(Y({c1},{c2}),"Cumple","No cumple")'),
    a('Lógica', 'Nombres dentro de la fórmula (LET)', 'Calcula una vez y reutiliza (LET).', [c('sueldo', 'Sueldo', 'E2'), c('grati', 'Gratificación', 'F2')], '=LET(rc,{sueldo}+{grati}/6,REDONDEAR(rc/12,2))'),
    a('Texto', 'Unir textos con separador', 'UNIRCADENAS (TEXTJOIN).', [c('sep', 'Separador', '", "'), c('rango', 'Rango', 'B2:D2')], '=UNIRCADENAS({sep},VERDADERO,{rango})'),
    a('Texto', 'Limpiar y poner mayúsculas', 'ESPACIOS + MAYUSC (TRIM, UPPER).', [c('celda', 'Celda', 'B2')], '=MAYUSC(ESPACIOS(LIMPIAR({celda})))'),
    a('Texto', 'Dar formato a un número', 'TEXTO (TEXT): moneda o fecha como texto.', [c('celda', 'Celda', 'E2'), c('formato', 'Formato', '"S/ #,##0.00"')], '=TEXTO({celda},{formato})'),
    a('Fechas y tiempo de servicio', 'Edad o años a una fecha', 'FRAC.AÑO (YEARFRAC) redondeado hacia abajo.', [c('ini', 'Fecha de nacimiento o ingreso', 'C2'), c('fin', 'A la fecha', 'HOY()')], '=ENTERO(FRAC.AÑO({ini},{fin},1))'),
    a('Fechas y tiempo de servicio', 'Sumar meses a una fecha', 'FECHA.MES (EDATE): fin de periodo de prueba.', [c('fecha', 'Fecha', 'C2'), c('meses', 'Meses', '3')], '=FECHA.MES({fecha},{meses})'),
    a('Números', 'Redondear hacia arriba o abajo', 'REDONDEAR.MAS / REDONDEAR.MENOS (ROUNDUP, ROUNDDOWN).', [c('valor', 'Valor', 'E2*0.13')], '=REDONDEAR.MENOS({valor},2)'),
  ],

  // ───────────────────────────── DAX (Power BI) ─────────────────────────────
  dax: [
    a('Medidas básicas', 'Contar personas distintas', 'DISTINCTCOUNT: headcount sin duplicados.', [c('medida', 'Nombre', 'Headcount'), c('col', 'Columna', "Empleados[DNI]")], '{medida} = DISTINCTCOUNT({col})'),
    a('Medidas básicas', 'Promedio', 'AVERAGE de una columna.', [c('medida', 'Nombre', 'Sueldo promedio'), c('col', 'Columna', "Empleados[Sueldo]")], '{medida} = AVERAGE({col})'),
    a('Filtros y contexto', 'Porcentaje del total (ALL)', 'Participación de cada área en el total.', [c('medida', 'Nombre', '% del total'), c('base', 'Medida base', '[Headcount]'), c('tabla', 'Tabla a ignorar', 'Empleados')], '{medida} =\nDIVIDE(\n    {base},\n    CALCULATE({base}, ALL({tabla}))\n)'),
    a('Filtros y contexto', 'Varios filtros a la vez', 'CALCULATE con dos condiciones.', [c('medida', 'Nombre', 'Activos de Lima'), c('base', 'Medida base', '[Headcount]'), c('f1', 'Filtro 1', 'Empleados[Estado] = "Activo"'), c('f2', 'Filtro 2', 'Empleados[Sede] = "Lima"')], '{medida} =\nCALCULATE(\n    {base},\n    {f1},\n    {f2}\n)'),
    a('Filtros y contexto', 'Filtro con FILTER', 'Condición sobre una medida o expresión fila por fila.', [c('medida', 'Nombre', 'Planilla sueldos altos'), c('tabla', 'Tabla', 'Empleados'), c('cond', 'Condición', 'Empleados[Sueldo] > 5000')], '{medida} =\nCALCULATE(\n    SUM(Empleados[Sueldo]),\n    FILTER({tabla}, {cond})\n)'),
    a('Filtros y contexto', 'Valor seleccionado en el filtro', 'SELECTEDVALUE para títulos dinámicos.', [c('medida', 'Nombre', 'Área elegida'), c('col', 'Columna', 'Areas[Area]'), c('otro', 'Si no hay una sola', '"Todas las áreas"')], '{medida} = SELECTEDVALUE({col}, {otro})'),
    a('Inteligencia de tiempo', 'Mismo periodo del año anterior', 'SAMEPERIODLASTYEAR para comparar.', [c('medida', 'Nombre', 'Planilla AA'), c('base', 'Medida base', '[Costo planilla]'), c('fechas', 'Columna de fechas', "Calendario[Fecha]")], '{medida} = CALCULATE({base}, SAMEPERIODLASTYEAR({fechas}))'),
    a('Inteligencia de tiempo', 'Variación contra el año anterior', 'Diferencia en porcentaje.', [c('medida', 'Nombre', 'Variación % AA'), c('actual', 'Medida actual', '[Costo planilla]'), c('anterior', 'Medida del año anterior', '[Planilla AA]')], '{medida} =\nVAR actual = {actual}\nVAR anterior = {anterior}\nRETURN\n    DIVIDE(actual - anterior, anterior)'),
    a('Inteligencia de tiempo', 'Últimos 12 meses', 'DATESINPERIOD para una ventana móvil.', [c('medida', 'Nombre', 'Ceses 12M'), c('base', 'Medida base', '[Ceses]'), c('fechas', 'Fechas', "Calendario[Fecha]")], '{medida} =\nCALCULATE(\n    {base},\n    DATESINPERIOD({fechas}, MAX({fechas}), -12, MONTH)\n)'),
    a('Indicadores de RR. HH.', 'Tasa de rotación', 'Ceses del periodo entre el promedio de personal.', [c('medida', 'Nombre', 'Rotación %'), c('ceses', 'Medida de ceses', '[Ceses]'), c('ini', 'Headcount inicial', '[HC inicio]'), c('fin', 'Headcount final', '[HC fin]')], '{medida} =\nDIVIDE(\n    {ceses},\n    ({ini} + {fin}) / 2\n)'),
    a('Indicadores de RR. HH.', 'Headcount a una fecha', 'Activos al cierre: ingresaron antes y no cesaron.', [c('medida', 'Nombre', 'HC fin'), c('ingreso', 'Fecha de ingreso', "Empleados[FechaIngreso]"), c('cese', 'Fecha de cese', "Empleados[FechaCese]")], '{medida} =\nVAR corte = MAX(Calendario[Fecha])\nRETURN\n    CALCULATE(\n        COUNTROWS(Empleados),\n        {ingreso} <= corte,\n        ISBLANK({cese}) || {cese} > corte,\n        REMOVEFILTERS(Calendario)\n    )'),
    a('Iteradores', 'Ranking (RANKX)', 'Puesto de cada área según una medida.', [c('medida', 'Nombre', 'Puesto'), c('tabla', 'Lista a ordenar', 'ALL(Areas[Area])'), c('base', 'Según', '[Costo planilla]')], '{medida} = RANKX({tabla}, {base}, , DESC, Dense)'),
    a('Iteradores', 'Promedio fila por fila (AVERAGEX)', 'Promedio de una expresión calculada por fila.', [c('medida', 'Nombre', 'Costo promedio'), c('tabla', 'Tabla', 'Empleados'), c('expr', 'Expresión', 'Empleados[Sueldo] * 1.09')], '{medida} = AVERAGEX({tabla}, {expr})'),
    a('Tablas', 'Columna calculada con tramos (SWITCH)', 'Clasifica cada fila (columna calculada).', [c('col', 'Nombre', 'Tramo'), c('val', 'Columna', "Empleados[Sueldo]")], '{col} =\nSWITCH(\n    TRUE(),\n    {val} >= 5000, "Alto",\n    {val} >= 2000, "Medio",\n    "Bajo"\n)'),
    a('Tablas', 'Tabla resumen (SUMMARIZECOLUMNS)', 'Tabla calculada con totales por grupo.', [c('tabla', 'Nombre', 'Resumen por área'), c('grupo', 'Agrupar por', "Areas[Area]"), c('base', 'Medida', '[Costo planilla]')], '{tabla} =\nSUMMARIZECOLUMNS(\n    {grupo},\n    "Total", {base}\n)'),
  ],

  // ───────────────────────────── JavaScript ─────────────────────────────
  javascript: [
    a('Lo básico', 'Texto con valores (plantilla)', 'Arma un texto con variables entre comillas invertidas.', [c('var', 'Variable', 'nombre'), c('valor', 'Valor', "'Ana'")], 'const {var} = {valor};\nconst mensaje = `Hola ${ {var} }, tu boleta ya está lista`;\nconsole.log(mensaje);\n'),
    a('Listas (arrays)', 'Ordenar (sort)', 'Ordena por una propiedad numérica.', [c('lista', 'Lista', 'empleados'), c('prop', 'Propiedad', 'sueldo')], 'const ordenados = [...{lista}].sort((a, b) => b.{prop} - a.{prop});\n'),
    a('Listas (arrays)', 'Buscar uno (find)', 'El primero que cumple.', [c('lista', 'Lista', 'empleados'), c('cond', 'Condición', "e.dni === '12345678'")], 'const encontrado = {lista}.find((e) => {cond});\n'),
    a('Listas (arrays)', 'Agrupar por una clave', 'Objeto con listas por grupo.', [c('lista', 'Lista', 'empleados'), c('clave', 'Agrupar por', 'area')], 'const porGrupo = {lista}.reduce((acc, e) => {\n  (acc[e.{clave}] ??= []).push(e);\n  return acc;\n}, Object.create(null));\n'),
    a('Objetos', 'Desestructurar', 'Saca propiedades a variables.', [c('obj', 'Objeto', 'empleado')], 'const { dni, nombre, sueldo = 0 } = {obj};\n'),
    a('Asíncrono', 'Esperar varias promesas', 'Promise.all: todo a la vez.', [c('p1', 'Promesa 1', "fetch('/api/areas')"), c('p2', 'Promesa 2', "fetch('/api/cargos')")], 'const [r1, r2] = await Promise.all([{p1}, {p2}]);\n'),
    a('Página web (DOM)', 'Responder a un clic', 'Ejecuta algo al pulsar un botón.', [c('sel', 'Selector', "'#calcular'"), c('accion', 'Qué hacer', "console.log('clic')")], 'document.querySelector({sel}).addEventListener(\'click\', () => {\n  {accion};\n});\n'),
    a('Fechas y números', 'Moneda y fecha en español de Perú', 'Intl para formato local.', [c('monto', 'Monto', '2500.5')], "const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format({monto});\nconst hoy = new Date().toLocaleDateString('es-PE');\nconsole.log(soles, hoy);\n"),
    a('Errores', 'Clase de error propia', 'Errores con nombre para atenderlos aparte.', [c('nombre', 'Nombre', 'DatoInvalido')], 'class {nombre} extends Error {\n  constructor(mensaje) {\n    super(mensaje);\n    this.name = \'{nombre}\';\n  }\n}\n'),
  ],

  // ───────────────────────────── TypeScript ─────────────────────────────
  typescript: [
    a('Tipos', 'Tipo de unión', 'Solo algunos valores permitidos.', [c('nombre', 'Nombre', 'Regimen'), c('valores', 'Valores', "'general' | 'mype-pequena' | 'mype-micro'")], 'type {nombre} = {valores};\n'),
    a('Tipos', 'Enum', 'Lista cerrada con nombres.', [c('nombre', 'Nombre', 'Estado')], 'enum {nombre} {\n  Activo = \'ACTIVO\',\n  Cesado = \'CESADO\',\n  Licencia = \'LICENCIA\',\n}\n'),
    a('Funciones', 'Función genérica', 'Sirve para cualquier tipo (T).', [c('nombre', 'Nombre', 'primero')], 'function {nombre}<T>(lista: T[]): T | undefined {\n  return lista[0];\n}\n'),
    a('Tipos', 'Record (diccionario tipado)', 'Claves y valores con tipo.', [c('nombre', 'Nombre', 'tasas'), c('clave', 'Tipo de clave', 'string')], 'const {nombre}: Record<{clave}, number> = {\n  onp: 0.13,\n  essalud: 0.09,\n};\n'),
    a('Tipos', 'Partial, Pick y Omit', 'Tipos derivados de otro.', [c('base', 'Tipo base', 'Empleado')], 'type Cambios = Partial<{base}>;\ntype Ficha = Pick<{base}, \'dni\' | \'nombre\'>;\ntype SinSueldo = Omit<{base}, \'sueldo\'>;\n'),
    a('Clases', 'Clase con modificadores', 'private, readonly y constructor corto.', [c('nombre', 'Nombre', 'Planilla')], 'class {nombre} {\n  private readonly items: number[] = [];\n\n  constructor(public periodo: string) {}\n\n  agregar(monto: number): void {\n    this.items.push(monto);\n  }\n\n  get total(): number {\n    return this.items.reduce((s, x) => s + x, 0);\n  }\n}\n'),
  ],

  // ───────────────────────────── Bash ─────────────────────────────
  bash: [
    a('Archivos', 'Buscar texto en archivos (grep)', 'Muestra las líneas que contienen un texto.', [c('texto', 'Texto', '12345678'), c('donde', 'Dónde', '*.csv')], 'grep -n "{texto}" {donde}\n'),
    a('Archivos', 'Copia de respaldo con fecha', 'Comprime una carpeta con la fecha en el nombre.', [c('carpeta', 'Carpeta', 'planillas')], 'fecha=$(date +%Y-%m-%d)\ntar -czf "respaldo-$fecha.tar.gz" {carpeta}\n'),
    a('Decisiones', 'Si existe un archivo', 'Comprueba antes de usarlo.', [c('archivo', 'Archivo', 'datos.csv')], 'if [ -f "{archivo}" ]; then\n  echo "Existe"\nelse\n  echo "No existe" >&2\n  exit 1\nfi\n'),
    a('Lo básico', 'Variables y parámetros', 'Usa lo que se pasa al script ($1, $2).', [c('defecto', 'Valor por defecto', 'reporte.csv')], 'archivo="$1"\nif [ -z "$archivo" ]; then\n  archivo="{defecto}"\nfi\necho "Usando: $archivo"\n'),
    a('Datos', 'Columna de un CSV (cut)', 'Saca una columna separada por ;.', [c('col', 'Número de columna', '2'), c('archivo', 'Archivo', 'empleados.csv')], 'cut -d";" -f{col} {archivo} | sort | uniq -c\n'),
    a('Datos', 'Sumar una columna (awk)', 'Total de una columna numérica (sin contar el encabezado).', [c('col', 'Número de columna', '3'), c('archivo', 'Archivo', 'planilla.csv')], "awk -F';' -v col={col} 'NR > 1 { s += $col } END { printf \"%.2f\\n\", s }' {archivo}\n"),
  ],

  // ───────────────────────────── R ─────────────────────────────
  r: [
    a('Datos', 'Filtrar y ordenar (dplyr)', 'Filas que cumplen y en orden.', [c('cond', 'Condición', 'sueldo > 2000'), c('orden', 'Ordenar por', 'desc(sueldo)')], 'library(dplyr)\n\nresultado <- datos %>%\n  filter({cond}) %>%\n  arrange({orden})\n'),
    a('Datos', 'Agrupar y resumir (dplyr)', 'Totales por grupo.', [c('grupo', 'Agrupar por', 'area'), c('col', 'Columna', 'sueldo')], 'library(dplyr)\n\nresumen <- datos %>%\n  group_by({grupo}) %>%\n  summarise(personas = n(), promedio = mean({col}, na.rm = TRUE))\n'),
    a('Datos', 'Columna nueva (mutate)', 'Agrega una columna calculada.', [c('col', 'Nueva columna', 'cts_mensual'), c('formula', 'Fórmula', '(sueldo + grati / 6) / 12')], 'library(dplyr)\n\ndatos <- datos %>% mutate({col} = {formula})\n'),
    a('Estadística', 'Resumen estadístico', 'Mínimo, cuartiles, media, máximo y desviación estándar.', [c('col', 'Columna', 'sueldo')], 'x <- datos[["{col}"]]\nsummary(x)\nsd(x, na.rm = TRUE)\nquantile(x, c(0.1, 0.5, 0.9), na.rm = TRUE)\n'),
    a('Estadística', 'Correlación y regresión', 'Relación entre dos variables y una recta que la explica.', [c('y', 'Variable a explicar', 'sueldo'), c('x', 'Variable que explica', 'anios_servicio')], 'cor(datos[["{y}"]], datos[["{x}"]], use = "complete.obs")\nmodelo <- lm({y} ~ {x}, data = datos)\nsummary(modelo)\n'),
  ],

  // ───────────────────────────── Java ─────────────────────────────
  java: [
    a('Clases', 'Record (datos inmutables)', 'Clase de datos en una línea (Java 16+).', [c('nombre', 'Nombre', 'Empleado')], 'public record {nombre}(String dni, String nombre, double sueldo) {}\n'),
    a('Colecciones', 'Lista y recorrerla', 'ArrayList con for-each.', [c('tipo', 'Tipo', 'String'), c('nombre', 'Nombre', 'areas')], 'import java.util.ArrayList;\nimport java.util.List;\n\nList<{tipo}> {nombre} = new ArrayList<>();\n{nombre}.add("Ventas");\nfor ({tipo} x : {nombre}) {\n    System.out.println(x);\n}\n'),
    a('Colecciones', 'Mapa (clave → valor)', 'HashMap para buscar por clave.', [c('nombre', 'Nombre', 'sueldos')], 'import java.util.HashMap;\nimport java.util.Map;\n\nMap<String, Double> {nombre} = new HashMap<>();\n{nombre}.put("12345678", 2500.0);\ndouble s = {nombre}.getOrDefault("12345678", 0.0);\n'),
    a('Colecciones', 'Streams: filtrar y sumar', 'Programación funcional sobre listas.', [c('lista', 'Lista', 'empleados'), c('cond', 'Condición', 'e.sueldo() > 2000')], 'double total = {lista}.stream()\n    .filter(e -> {cond})\n    .mapToDouble(e -> e.sueldo())\n    .sum();\n'),
    a('Errores', 'try / catch / finally', 'Atiende errores y libera recursos.', [c('intento', 'Lo que puede fallar', 'int n = Integer.parseInt(texto);')], 'try {\n    {intento}\n} catch (NumberFormatException e) {\n    System.err.println("No es un número: " + e.getMessage());\n} finally {\n    System.out.println("Fin");\n}\n'),
    a('Texto', 'Texto con formato (String.format)', 'Monto con miles y 2 decimales.', [c('nombre', 'Nombre', '"Ana Pérez"'), c('monto', 'Monto', '2500.5')], 'String linea = String.format("%s gana S/ %,.2f", {nombre}, {monto});\nSystem.out.println(linea);\n'),
    a('Archivos', 'Leer un CSV línea por línea', 'Files.readAllLines y split por ;.', [c('archivo', 'Archivo', 'empleados.csv')], 'import java.nio.file.Files;\nimport java.nio.file.Path;\nimport java.util.List;\n\nList<String> lineas = Files.readAllLines(Path.of("{archivo}"));\nfor (String linea : lineas.subList(1, lineas.size())) {\n    String[] partes = linea.split(";");\n    System.out.println(partes[0] + " -> " + partes[1]);\n}\n'),
    a('Fechas', 'Fechas con java.time', 'Años de servicio con Period.', [c('ini', 'Fecha de ingreso', '2020, 3, 15')], 'import java.time.LocalDate;\nimport java.time.Period;\n\nLocalDate ingreso = LocalDate.of({ini});\nint anios = Period.between(ingreso, LocalDate.now()).getYears();\n'),
  ],

  // ───────────────────────────── C# ─────────────────────────────
  csharp: [
    a('Clases', 'Record', 'Datos inmutables en una línea.', [c('nombre', 'Nombre', 'Empleado')], 'public record {nombre}(string Dni, string Nombre, decimal Sueldo);\n'),
    a('Colecciones', 'Lista y LINQ', 'Filtrar, ordenar y sumar.', [c('lista', 'Lista', 'empleados'), c('cond', 'Condición', 'e.Sueldo > 2000')], 'var altos = {lista}\n    .Where(e => {cond})\n    .OrderByDescending(e => e.Sueldo)\n    .ToList();\nvar total = altos.Sum(e => e.Sueldo);\n'),
    a('Colecciones', 'Agrupar con LINQ', 'Totales por grupo.', [c('lista', 'Lista', 'empleados')], 'var porArea = {lista}\n    .GroupBy(e => e.Area)\n    .Select(g => new { Area = g.Key, Total = g.Sum(e => e.Sueldo) });\n'),
    a('Colecciones', 'Diccionario', 'Buscar por clave con TryGetValue.', [c('nombre', 'Nombre', 'sueldos')], 'using System.Collections.Generic;\n\nvar {nombre} = new Dictionary<string, decimal>\n{\n    ["12345678"] = 2500m,\n    ["87654321"] = 3100m,\n};\nif ({nombre}.TryGetValue("12345678", out var sueldo))\n    Console.WriteLine(sueldo);\n'),
    a('Fechas', 'Años de servicio (DateTime)', 'Años completos entre el ingreso y hoy.', [c('ini', 'Fecha de ingreso', '2020, 3, 15')], 'var ingreso = new DateTime({ini});\nvar hoy = DateTime.Today;\nint anios = hoy.Year - ingreso.Year;\nif (ingreso.Date > hoy.AddYears(-anios)) anios--;\nConsole.WriteLine($"Años de servicio: { anios }");\n'),
    a('Texto', 'Texto con formato', 'Moneda peruana con la cultura es-PE.', [c('monto', 'Monto', '2500.5m')], 'using System.Globalization;\n\nvar cultura = new CultureInfo("es-PE");\nConsole.WriteLine(({monto}).ToString("C2", cultura));\n'),
    a('Errores', 'try / catch', 'Atiende errores.', [c('intento', 'Lo que puede fallar', 'var n = int.Parse(texto);')], 'try\n{\n    {intento}\n}\ncatch (FormatException ex)\n{\n    Console.WriteLine("No es un número: " + ex.Message);\n}\n'),
    a('Asíncrono', 'Método async', 'Espera sin bloquear (HttpClient).', [c('url', 'Dirección', 'https://api.ejemplo.com/empleados')], 'using System.Net.Http;\n\nstatic async Task<string> CargarAsync()\n{\n    using var http = new HttpClient();\n    return await http.GetStringAsync("{url}");\n}\n'),
  ],

  // ───────────────────────────── C++ ─────────────────────────────
  cpp: [
    a('Colecciones', 'Mapa (std::map)', 'Clave → valor ordenado.', [c('nombre', 'Nombre', 'sueldos')], '#include <map>\n#include <string>\n\nstd::map<std::string, double> {nombre};\n'),
    a('Algoritmos', 'Ordenar y sumar', 'sort y accumulate.', [c('lista', 'Vector', 'sueldos')], '#include <algorithm>\n#include <numeric>\n\nstd::sort({lista}.begin(), {lista}.end());\ndouble total = std::accumulate({lista}.begin(), {lista}.end(), 0.0);\n'),
    a('Clases', 'Clase', 'Datos y métodos.', [c('nombre', 'Nombre', 'Empleado')], '#include <string>\n\nclass {nombre} {\npublic:\n    {nombre}(std::string n, double s) : nombre(n), sueldo(s) {}\n    double anual() const { return sueldo * 14; }\nprivate:\n    std::string nombre;\n    double sueldo;\n};\n'),
  ],

  // ───────────────────────────── VBA (Excel) ─────────────────────────────
  vbnet: [
    a('Recorrer', 'Recorrer las hojas del libro', 'Hace algo en cada hoja.', [c('accion', 'Qué hacer', 'Debug.Print ws.Name')], 'Sub RecorrerHojas()\n    Dim ws As Worksheet\n    For Each ws In ThisWorkbook.Worksheets\n        {accion}\n    Next ws\nEnd Sub'),
    a('Datos', 'Filtrar con AutoFilter', 'Aplica un filtro a una columna.', [c('rango', 'Rango', 'Range("A1:F500")'), c('campo', 'Número de columna', '3'), c('criterio', 'Criterio', '"Ventas"')], 'Sub Filtrar()\n    {rango}.AutoFilter Field:={campo}, Criteria1:={criterio}\nEnd Sub'),
    a('Datos', 'Copiar valores a otra hoja', 'Pega solo valores (sin fórmulas).', [c('origen', 'Origen', 'Worksheets("Planilla").Range("A1:F500")'), c('destino', 'Destino', 'Worksheets("Copia").Range("A1")')], 'Sub CopiarValores()\n    {origen}.Copy\n    {destino}.PasteSpecial Paste:=xlPasteValues\n    Application.CutCopyMode = False\nEnd Sub'),
    a('Archivos', 'Guardar como PDF', 'Exporta una hoja a PDF.', [c('hoja', 'Hoja', 'Boleta'), c('archivo', 'Archivo', 'ThisWorkbook.Path & "\\boleta.pdf"')], 'Sub GuardarPDF()\n    Worksheets("{hoja}").ExportAsFixedFormat Type:=xlTypePDF, Filename:={archivo}\nEnd Sub'),
    a('Errores', 'Manejar errores', 'On Error GoTo con mensaje.', [c('accion', 'Lo que puede fallar', 'Worksheets("NoExiste").Activate')], 'Sub ConControl()\n    On Error GoTo Fallo\n    {accion}\n    Exit Sub\nFallo:\n    MsgBox "Error: " & Err.Description, vbExclamation\nEnd Sub'),
  ],

  // ───────────────────────────── CSS ─────────────────────────────
  css: [
    a('Diseño', 'Tarjetas que se acomodan (grid auto-fill)', 'Tantas columnas como quepan; bajan solas en el celular.', [c('sel', 'Selector', '.tarjetas'), c('min', 'Ancho mínimo', '220px')], '{sel} {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax({min}, 1fr));\n  gap: 16px;\n}\n'),
    a('Diseño', 'Centrar con flex', 'Centra horizontal y verticalmente.', [c('sel', 'Selector', '.caja')], '{sel} {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n}\n'),
    a('Estilo', 'Tabla legible', 'Filas alternadas y encabezado fijo.', [c('sel', 'Selector', 'table.planilla')], '{sel} {\n  border-collapse: collapse;\n  width: 100%;\n}\n{sel} th {\n  position: sticky;\n  top: 0;\n  background: #fff7f2;\n}\n{sel} tr:nth-child(even) {\n  background: #fdeee6;\n}\n'),
    a('Estilo', 'Transición al pasar el mouse', 'Cambio suave de color.', [c('sel', 'Selector', '.boton')], '{sel} {\n  transition: background-color 0.2s ease;\n}\n{sel}:hover {\n  background-color: #ea580c;\n}\n'),
  ],

  // ───────────────────────────── HTML / XML ─────────────────────────────
  xml: [
    a('HTML', 'Lista desplegable', 'select con opciones.', [c('id', 'Id', 'regimen')], '<label for="{id}">Régimen</label>\n<select id="{id}" name="{id}">\n  <option value="general">General</option>\n  <option value="pequena">Pequeña empresa</option>\n  <option value="micro">Microempresa</option>\n</select>\n'),
    a('XML', 'Documento XML', 'Encabezado y datos anidados.', [c('raiz', 'Raíz', 'planilla')], '<?xml version="1.0" encoding="UTF-8"?>\n<{raiz} periodo="2026-11">\n  <empleado dni="12345678">\n    <nombre>Ana Pérez</nombre>\n    <sueldo>2500.00</sueldo>\n  </empleado>\n</{raiz}>\n'),
  ],

  // ───────────────────────────── JSON ─────────────────────────────
  json: [
    a('Validación', 'Esquema (JSON Schema)', 'Describe qué campos son obligatorios y de qué tipo, para validar datos.', [c('titulo', 'Título', 'Empleado')], '{\n  "$schema": "https://json-schema.org/draft/2020-12/schema",\n  "title": "{titulo}",\n  "type": "object",\n  "required": ["dni", "nombre", "sueldo"],\n  "properties": {\n    "dni": { "type": "string", "minLength": 8, "maxLength": 8 },\n    "nombre": { "type": "string" },\n    "sueldo": { "type": "number", "minimum": 0 }\n  }\n}\n'),
    a('Configuración', 'Ajustes de una app', 'Valores de configuración típicos.', [c('version', 'Versión', '1.0.0')], '{\n  "version": "{version}",\n  "idioma": "es-PE",\n  "moneda": "PEN",\n  "parametros": { "uit": 5500, "rmv": 1130 }\n}\n'),
  ],

  // ───────────────────────────── Markdown ─────────────────────────────
  markdown: [
    a('Formato', 'Lista de tareas', 'Casillas para marcar.', [c('t1', 'Tarea 1', 'Revisar planilla'), c('t2', 'Tarea 2', 'Enviar PLAME')], '- [x] {t1}\n- [ ] {t2}\n'),
    a('Formato', 'Bloque de código', 'Código con resaltado.', [c('lang', 'Lenguaje', 'sql'), c('codigo', 'Código', 'SELECT * FROM empleados;')], '```{lang}\n{codigo}\n```\n'),
    a('Formato', 'Nota destacada', 'Cita con un aviso.', [c('texto', 'Texto', 'Verifica la norma vigente antes de calcular.')], '> **Importante:** {texto}\n'),
  ],
}

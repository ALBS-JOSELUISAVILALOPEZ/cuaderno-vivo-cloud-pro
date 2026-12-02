/**
 * Glosario de funciones y cláusulas de los ejercicios (José, 2 dic 2026): «presentar la función o la
 * cláusula, para qué sirve y cómo se usa, sin dar la respuesta». También sirve para explicar al final,
 * palabra por palabra, qué pusiste y por qué.
 *
 * Fuentes (para verificar): soporte de Microsoft para Excel (support.microsoft.com, «Funciones de Excel
 * por categoría»), la referencia de DAX (learn.microsoft.com/dax), la de Power Fx
 * (learn.microsoft.com/power-platform/power-fx) y la de T-SQL (learn.microsoft.com/sql/t-sql).
 * Los ejemplos usan otros datos (ventas, productos, alumnos) para no dar la respuesta del ejercicio.
 */

export type Lenguaje = 'excel' | 'dax' | 'powerfx' | 'sql'

export interface Argumento {
  nombre: string
  /** Qué va en ese lugar. */
  que: string
  opcional?: boolean
}

export interface EntradaGlosario {
  /** Nombre como se escribe (Excel en español; DAX, Power Fx y SQL en inglés). */
  nombre: string
  /** El nombre en inglés de Excel (BUSCARX → XLOOKUP). */
  ingles?: string
  lenguaje: Lenguaje
  /** Para qué sirve, en una frase que sigue a «porque…». */
  paraQue: string
  /** Cómo se escribe. */
  sintaxis: string
  args?: Argumento[]
  /** Un ejemplo con otros datos y lo que da. */
  ejemplo: string
  /** Un error común o un detalle que conviene saber. */
  ojo?: string
}

const x = (nombre: string, ingles: string, paraQue: string, sintaxis: string, args: Argumento[], ejemplo: string, ojo?: string): EntradaGlosario => ({ nombre, ingles, lenguaje: 'excel', paraQue, sintaxis, args, ejemplo, ...(ojo ? { ojo } : {}) })
const d = (nombre: string, paraQue: string, sintaxis: string, args: Argumento[], ejemplo: string, ojo?: string): EntradaGlosario => ({ nombre, lenguaje: 'dax', paraQue, sintaxis, args, ejemplo, ...(ojo ? { ojo } : {}) })
const s = (nombre: string, paraQue: string, sintaxis: string, ejemplo: string, ojo?: string, args?: Argumento[]): EntradaGlosario => ({ nombre, lenguaje: 'sql', paraQue, sintaxis, ejemplo, ...(args ? { args } : {}), ...(ojo ? { ojo } : {}) })
const a = (nombre: string, que: string, opcional = false): Argumento => ({ nombre, que, ...(opcional ? { opcional } : {}) })

export const GLOSARIO: EntradaGlosario[] = [
  // ───────── Excel ─────────
  x('SUMA', 'SUM', 'suma todos los números de un rango', 'SUMA(número1; [número2]; …)', [a('número1', 'el rango o los números que se suman'), a('número2', 'más rangos o números', true)], '=SUMA(B2:B10) suma las ventas de B2 a B10.', 'Los textos y las celdas vacías del rango no se suman.'),
  x('CONTAR.SI', 'COUNTIF', 'cuenta las celdas de un rango que cumplen una condición', 'CONTAR.SI(rango; criterio)', [a('rango', 'dónde se busca'), a('criterio', 'qué deben cumplir: un texto entre comillas, un número o una comparación como ">100"')], '=CONTAR.SI(C2:C30; "Aprobado") cuenta cuántos alumnos dicen «Aprobado».', 'No distingue mayúsculas de minúsculas.'),
  x('CONTAR.SI.CONJUNTO', 'COUNTIFS', 'cuenta las filas que cumplen varias condiciones a la vez', 'CONTAR.SI.CONJUNTO(rango1; criterio1; [rango2; criterio2]; …)', [a('rango1', 'la primera columna que se revisa'), a('criterio1', 'lo que debe cumplir esa columna'), a('rango2', 'otra columna, del mismo alto', true), a('criterio2', 'lo que debe cumplir esa otra columna', true)], '=CONTAR.SI.CONJUNTO(B2:B30; "Lima"; D2:D30; ">500") cuenta las ventas de Lima mayores a 500.', 'Todos los rangos deben tener el mismo número de filas.'),
  x('SUMAR.SI', 'SUMIF', 'suma solo los valores de las filas que cumplen una condición', 'SUMAR.SI(rango; criterio; [rango_suma])', [a('rango', 'la columna donde se revisa la condición'), a('criterio', 'lo que debe cumplir'), a('rango_suma', 'la columna que se suma (si no se pone, se suma el mismo rango)', true)], '=SUMAR.SI(B2:B30; "Lima"; D2:D30) suma los montos de las ventas de Lima.'),
  x('SUMAR.SI.CONJUNTO', 'SUMIFS', 'suma los valores de las filas que cumplen varias condiciones', 'SUMAR.SI.CONJUNTO(rango_suma; rango1; criterio1; [rango2; criterio2]; …)', [a('rango_suma', 'la columna que se suma'), a('rango1', 'la primera columna que se revisa'), a('criterio1', 'lo que debe cumplir'), a('rango2', 'otra columna que se revisa', true), a('criterio2', 'lo que debe cumplir esa otra', true)], '=SUMAR.SI.CONJUNTO(D2:D30; B2:B30; "Lima"; C2:C30; "Enero") suma lo vendido en Lima en enero.', 'Ojo: aquí el rango que se suma va primero (en SUMAR.SI va al final).'),
  x('SI', 'IF', 'devuelve una cosa si una condición se cumple y otra si no', 'SI(prueba_lógica; valor_si_verdadero; [valor_si_falso])', [a('prueba_lógica', 'la condición, como B2>=11'), a('valor_si_verdadero', 'lo que sale si se cumple'), a('valor_si_falso', 'lo que sale si no se cumple', true)], '=SI(B2>=11; "Aprobado"; "Desaprobado")', 'Los textos van entre comillas; los números, no.'),
  x('SI.ERROR', 'IFERROR', 'muestra otra cosa cuando una fórmula da error (#N/A, #DIV/0!…)', 'SI.ERROR(valor; valor_si_error)', [a('valor', 'la fórmula que podría dar error'), a('valor_si_error', 'lo que se muestra si da error')], '=SI.ERROR(B2/C2; 0) muestra 0 si C2 está vacía.', 'Tapa cualquier error, también los que avisan de algo mal escrito.'),
  x('SI.ND', 'IFNA', 'muestra otra cosa solo cuando el resultado es #N/A (no encontrado)', 'SI.ND(valor; valor_si_nd)', [a('valor', 'la búsqueda que podría no encontrar nada'), a('valor_si_nd', 'lo que se muestra si no se encuentra')], '=SI.ND(BUSCARV(F2; A2:B50; 2; FALSO); "No está")', 'A diferencia de SI.ERROR, deja ver los demás errores.'),
  x('BUSCARV', 'VLOOKUP', 'busca un valor en la primera columna de una tabla y devuelve lo que hay en otra columna de esa fila', 'BUSCARV(valor_buscado; matriz_tabla; indicador_columnas; [rango])', [a('valor_buscado', 'lo que se busca'), a('matriz_tabla', 'la tabla; lo buscado debe estar en su primera columna'), a('indicador_columnas', 'el número de la columna que se devuelve (1 = la primera de la tabla)'), a('rango', 'FALSO para coincidencia exacta; VERDADERO o vacío para aproximada', true)], '=BUSCARV("P-104"; A2:C40; 3; FALSO) devuelve el precio (3.ª columna) del producto P-104.', 'Con VERDADERO (o sin poner nada) busca aproximado y la primera columna debe estar ordenada de menor a mayor.'),
  x('BUSCARX', 'XLOOKUP', 'busca un valor en una columna y devuelve lo que está en la misma fila de otra columna', 'BUSCARX(valor_buscado; matriz_buscada; matriz_devuelta; [si_no_se_encuentra]; [modo_de_coincidencia]; [modo_de_búsqueda])', [a('valor_buscado', 'lo que se busca'), a('matriz_buscada', 'la columna donde se busca'), a('matriz_devuelta', 'la columna de donde se toma el resultado'), a('si_no_se_encuentra', 'lo que sale si no está', true), a('modo_de_coincidencia', '0 exacta; -1 exacta o la siguiente menor; 1 exacta o la siguiente mayor', true), a('modo_de_búsqueda', '1 de arriba abajo; -1 de abajo arriba', true)], '=BUSCARX("P-104"; A2:A40; C2:C40; "Sin precio") devuelve el precio del producto P-104.', 'Busca exacto por defecto (BUSCARV no). Está en Excel 2021 y Microsoft 365.'),
  x('COINCIDIR', 'MATCH', 'dice en qué posición de un rango está un valor', 'COINCIDIR(valor_buscado; matriz_buscada; [tipo_de_coincidencia])', [a('valor_buscado', 'lo que se busca'), a('matriz_buscada', 'la fila o columna donde se busca'), a('tipo_de_coincidencia', '0 exacta; 1 el mayor que sea menor o igual (ordenado); -1 el menor que sea mayor o igual', true)], '=COINCIDIR("Marzo"; A1:L1; 0) devuelve 3.', 'Devuelve una posición (un número), no el dato. Por eso suele ir dentro de INDICE.'),
  x('INDICE', 'INDEX', 'devuelve el valor que está en una fila (y columna) dada de un rango', 'INDICE(matriz; núm_fila; [núm_columna])', [a('matriz', 'el rango de donde se toma el valor'), a('núm_fila', 'la posición de la fila dentro del rango'), a('núm_columna', 'la posición de la columna, si el rango tiene varias', true)], '=INDICE(C2:C40; 5) devuelve el 5.º valor de C2:C40 (la celda C6).'),
  x('FILTRAR', 'FILTER', 'devuelve todas las filas de un rango que cumplen una condición (se derraman hacia abajo)', 'FILTRAR(matriz; incluir; [si_está_vacío])', [a('matriz', 'las filas y columnas que se quieren ver'), a('incluir', 'la condición, una por fila, como B2:B40="Lima"'), a('si_está_vacío', 'lo que sale si ninguna fila cumple', true)], '=FILTRAR(A2:D40; B2:B40="Lima"; "Ninguna") muestra las ventas de Lima.', 'Varias condiciones: (cond1)*(cond2) es «y»; (cond1)+(cond2) es «o». Solo en Excel 2021 y Microsoft 365.'),
  x('UNICOS', 'UNIQUE', 'devuelve la lista sin repetidos de un rango', 'UNICOS(matriz; [por_columna]; [exactamente_una_vez])', [a('matriz', 'el rango con repetidos'), a('por_columna', 'VERDADERO compara columnas en vez de filas', true), a('exactamente_una_vez', 'VERDADERO deja solo los que aparecen una sola vez', true)], '=UNICOS(B2:B40) lista cada ciudad una vez.'),
  x('ORDENAR', 'SORT', 'devuelve un rango ordenado sin tocar el original', 'ORDENAR(matriz; [índice_de_orden]; [criterio_de_orden]; [por_columna])', [a('matriz', 'el rango que se ordena'), a('índice_de_orden', 'por qué columna del rango se ordena (1 = la primera)', true), a('criterio_de_orden', '1 de menor a mayor; -1 de mayor a menor', true), a('por_columna', 'VERDADERO ordena columnas en vez de filas', true)], '=ORDENAR(A2:C40; 3; -1) ordena por la 3.ª columna, de mayor a menor.'),
  x('ENTERO', 'INT', 'quita los decimales redondeando hacia abajo', 'ENTERO(número)', [a('número', 'el número que se redondea')], '=ENTERO(7,9) da 7; =ENTERO(-7,1) da -8.'),
  x('REDONDEAR.MENOS', 'ROUNDDOWN', 'redondea hacia cero con los decimales que digas', 'REDONDEAR.MENOS(número; núm_decimales)', [a('número', 'el número que se redondea'), a('núm_decimales', 'cuántos decimales quedan (0 = ninguno)')], '=REDONDEAR.MENOS(3,789; 1) da 3,7.'),
  x('HOY', 'TODAY', 'devuelve la fecha de hoy (cambia sola cada día)', 'HOY()', [], '=HOY()-A2 da los días desde la fecha de A2.', 'No lleva nada entre los paréntesis, pero los paréntesis van.'),
  x('SIFECHA', 'DATEDIF', 'calcula el tiempo entre dos fechas en años, meses o días completos', 'SIFECHA(fecha_inicial; fecha_final; unidad)', [a('fecha_inicial', 'la fecha más antigua'), a('fecha_final', 'la más reciente'), a('unidad', '"Y" años, "M" meses, "D" días, "YM" meses sin contar años, "MD" días sin contar meses')], '=SIFECHA(B2; HOY(); "Y") da los años cumplidos desde B2.', 'Excel no la muestra al escribir (no tiene ayuda en pantalla), pero funciona. Si la fecha inicial es mayor, da #¡NUM!.'),
  x('FRAC.AÑO', 'YEARFRAC', 'devuelve los años entre dos fechas, con decimales', 'FRAC.AÑO(fecha_inicial; fecha_final; [base])', [a('fecha_inicial', 'la fecha más antigua'), a('fecha_final', 'la más reciente'), a('base', 'cómo se cuentan los días: 0 o vacío = 30/360 (EE. UU.); 1 = días reales', true)], '=FRAC.AÑO(B2; HOY(); 1) da por ejemplo 2,45 años.'),
  x('PROMEDIO', 'AVERAGE', 'saca el promedio (la suma entre la cantidad) de un rango', 'PROMEDIO(número1; [número2]; …)', [a('número1', 'el rango o los números'), a('número2', 'más rangos o números', true)], '=PROMEDIO(C2:C30) da la nota promedio del salón.', 'Las celdas vacías no cuentan; las que tienen 0, sí.'),
  x('CONTAR', 'COUNT', 'cuenta cuántas celdas de un rango tienen números', 'CONTAR(valor1; [valor2]; …)', [a('valor1', 'el rango donde se cuenta'), a('valor2', 'más rangos', true)], '=CONTAR(C2:C30) da cuántos alumnos tienen nota.', 'No cuenta textos; para contar celdas no vacías de cualquier tipo, CONTARA.'),
  x('CONTARA', 'COUNTA', 'cuenta cuántas celdas de un rango no están vacías (números o textos)', 'CONTARA(valor1; [valor2]; …)', [a('valor1', 'el rango donde se cuenta'), a('valor2', 'más rangos', true)], '=CONTARA(B2:B30) da cuántos alumnos hay en la lista.'),
  x('MAX', 'MAX', 'devuelve el número más grande de un rango', 'MAX(número1; [número2]; …)', [a('número1', 'el rango o los números'), a('número2', 'más rangos o números', true)], '=MAX(D2:D30) da la venta más alta.'),
  x('MIN', 'MIN', 'devuelve el número más chico de un rango', 'MIN(número1; [número2]; …)', [a('número1', 'el rango o los números'), a('número2', 'más rangos o números', true)], '=MIN(D2:D30) da la venta más baja.'),
  x('Y', 'AND', 'da VERDADERO solo si todas las condiciones se cumplen', 'Y(valor_lógico1; [valor_lógico2]; …)', [a('valor_lógico1', 'la primera condición'), a('valor_lógico2', 'otra condición', true)], '=SI(Y(B2>=11; C2="Sí"); "Pasa"; "No pasa")'),
  x('O', 'OR', 'da VERDADERO si al menos una de las condiciones se cumple', 'O(valor_lógico1; [valor_lógico2]; …)', [a('valor_lógico1', 'la primera condición'), a('valor_lógico2', 'otra condición', true)], '=SI(O(B2="Lima"; B2="Callao"); "Local"; "Provincia")'),
  x('REDONDEAR', 'ROUND', 'redondea un número a los decimales que digas (5 o más sube)', 'REDONDEAR(número; núm_decimales)', [a('número', 'el número que se redondea'), a('núm_decimales', 'cuántos decimales quedan (0 = ninguno)')], '=REDONDEAR(3,456; 2) da 3,46.', 'Cambia el valor; el formato de celda solo cambia cómo se ve.'),
  // ───────── DAX (Power BI) ─────────
  d('CALCULATE', 'calcula una expresión cambiando los filtros (agrega, quita o reemplaza filtros)', 'CALCULATE(expresión, [filtro1], [filtro2], …)', [a('expresión', 'lo que se calcula, normalmente una medida o un SUM'), a('filtro1', 'una condición o una tabla que cambia el filtro', true)], 'CALCULATE([Ventas], Tienda[Ciudad] = "Lima") da las ventas solo de Lima.', 'Es la función más importante de DAX: casi toda medida con condiciones la usa.'),
  d('SUM', 'suma una columna (respetando los filtros del informe)', 'SUM(Tabla[Columna])', [a('Tabla[Columna]', 'la columna de números que se suma')], 'SUM(Ventas[Monto])'),
  d('SUMX', 'recorre una tabla fila por fila, calcula algo en cada fila y suma los resultados', 'SUMX(tabla, expresión)', [a('tabla', 'las filas que se recorren'), a('expresión', 'lo que se calcula en cada fila')], 'SUMX(Ventas, Ventas[Cantidad] * Ventas[Precio]) da el total vendido.', 'SUM suma una columna que ya existe; SUMX calcula algo por fila antes de sumar.'),
  d('COUNTROWS', 'cuenta cuántas filas tiene una tabla (con los filtros de ese momento)', 'COUNTROWS(tabla)', [a('tabla', 'la tabla o una tabla filtrada')], 'COUNTROWS(Ventas) da el número de ventas.'),
  d('DISTINCTCOUNT', 'cuenta cuántos valores distintos tiene una columna', 'DISTINCTCOUNT(Tabla[Columna])', [a('Tabla[Columna]', 'la columna con repetidos')], 'DISTINCTCOUNT(Ventas[Cliente]) da cuántos clientes compraron.'),
  d('DISTINCT', 'devuelve una tabla con los valores sin repetir de una columna', 'DISTINCT(Tabla[Columna])', [a('Tabla[Columna]', 'la columna con repetidos')], 'COUNTROWS(DISTINCT(Ventas[Cliente]))'),
  d('VALUES', 'devuelve los valores distintos de una columna que quedan con los filtros actuales', 'VALUES(Tabla[Columna])', [a('Tabla[Columna]', 'la columna')], 'COUNTROWS(VALUES(Producto[Categoría]))'),
  d('DIVIDE', 'divide sin dar error cuando el divisor es cero o está vacío', 'DIVIDE(numerador, denominador, [resultado_alternativo])', [a('numerador', 'lo que se divide'), a('denominador', 'entre qué se divide'), a('resultado_alternativo', 'lo que sale si el divisor es 0 (si no se pone, sale vacío)', true)], 'DIVIDE([Ganancia], [Ventas]) da el margen.'),
  d('FILTER', 'devuelve solo las filas de una tabla que cumplen una condición', 'FILTER(tabla, condición)', [a('tabla', 'las filas que se revisan'), a('condición', 'lo que debe cumplir cada fila')], 'CALCULATE([Ventas], FILTER(Producto, Producto[Precio] > 100))'),
  d('ALL', 'quita los filtros de una tabla o columna (por ejemplo, para el total general de un %)', 'ALL(tabla o Tabla[Columna])', [a('tabla o columna', 'de dónde se quitan los filtros')], 'DIVIDE([Ventas], CALCULATE([Ventas], ALL(Tienda))) da el % de cada tienda sobre el total.'),
  d('REMOVEFILTERS', 'quita los filtros dentro de CALCULATE (lo mismo que ALL usado así, con un nombre más claro)', 'REMOVEFILTERS(tabla o Tabla[Columna])', [a('tabla o columna', 'de dónde se quitan los filtros')], 'CALCULATE([Ventas], REMOVEFILTERS(Tienda))'),
  d('TOTALYTD', 'acumula una expresión desde el 1 de enero hasta la fecha del filtro (acumulado del año)', 'TOTALYTD(expresión, Calendario[Fecha])', [a('expresión', 'lo que se acumula'), a('Calendario[Fecha]', 'la columna de fechas de la tabla calendario')], 'TOTALYTD([Ventas], Calendario[Fecha])', 'Necesita una tabla calendario marcada como tabla de fechas.'),
  d('DATESYTD', 'devuelve las fechas desde el inicio del año hasta la fecha del filtro (se usa dentro de CALCULATE)', 'DATESYTD(Calendario[Fecha])', [a('Calendario[Fecha]', 'la columna de fechas')], 'CALCULATE([Ventas], DATESYTD(Calendario[Fecha]))'),
  d('DATEADD', 'mueve las fechas del filtro hacia atrás o adelante (para comparar con otro periodo)', 'DATEADD(Calendario[Fecha], número, intervalo)', [a('Calendario[Fecha]', 'la columna de fechas'), a('número', 'cuántos periodos (negativo = hacia atrás)'), a('intervalo', 'YEAR, QUARTER, MONTH o DAY')], 'CALCULATE([Ventas], DATEADD(Calendario[Fecha], -1, YEAR)) da las ventas del mismo periodo del año anterior.'),
  d('PARALLELPERIOD', 'devuelve el periodo completo anterior o siguiente (el mes o el año entero)', 'PARALLELPERIOD(Calendario[Fecha], número, intervalo)', [a('Calendario[Fecha]', 'la columna de fechas'), a('número', 'cuántos periodos (negativo = hacia atrás)'), a('intervalo', 'YEAR, QUARTER o MONTH')], 'CALCULATE([Ventas], PARALLELPERIOD(Calendario[Fecha], -1, YEAR)) da las ventas de todo el año anterior.', 'DATEADD mueve las fechas tal cual; PARALLELPERIOD toma el periodo entero.'),
  d('PREVIOUSMONTH', 'devuelve todas las fechas del mes anterior al del filtro', 'PREVIOUSMONTH(Calendario[Fecha])', [a('Calendario[Fecha]', 'la columna de fechas')], 'CALCULATE([Ventas], PREVIOUSMONTH(Calendario[Fecha]))'),
  // ───────── Power Fx (Power Apps) ─────────
  { nombre: 'Filter', lenguaje: 'powerfx', paraQue: 'devuelve los registros de una tabla u origen de datos que cumplen una condición', sintaxis: 'Filter(origen, condición1, [condición2], …)', args: [a('origen', 'la tabla, lista o colección'), a('condición1', 'lo que debe cumplir cada registro'), a('condición2', 'más condiciones (todas deben cumplirse)', true)], ejemplo: 'Filter(Productos, Precio > 100)', ojo: 'En Power Apps en español el separador puede ser «;». Con orígenes grandes, algunas condiciones no se delegan (avisa con un triángulo).' },
  // ───────── SQL (T-SQL) ─────────
  s('SELECT', 'eliges qué columnas (o cálculos) quieres ver en el resultado', 'SELECT columna1, columna2 …', 'SELECT Nombre, Precio FROM Productos', 'SELECT * trae todas las columnas; en un informe es mejor nombrar solo las que necesitas.'),
  s('FROM', 'dices de qué tabla salen los datos', 'FROM Tabla [alias]', 'FROM Productos p'),
  s('WHERE', 'filtras las filas: solo quedan las que cumplen la condición (antes de agrupar)', 'WHERE condición', "WHERE Ciudad = 'Lima' AND Precio > 100", 'Los textos y fechas van entre comillas simples.'),
  s('GROUP BY', 'juntas las filas que tienen el mismo valor para calcular un total por grupo', 'GROUP BY columna', 'SELECT Ciudad, COUNT(*) FROM Clientes GROUP BY Ciudad', 'Toda columna del SELECT que no esté dentro de COUNT, SUM, AVG… debe ir en el GROUP BY.'),
  s('HAVING', 'filtras los grupos ya calculados (WHERE filtra filas; HAVING, grupos)', 'HAVING condición_sobre_el_total', 'GROUP BY Ciudad HAVING COUNT(*) > 10'),
  s('ORDER BY', 'ordenas el resultado (ASC de menor a mayor, DESC de mayor a menor)', 'ORDER BY columna [ASC | DESC]', 'ORDER BY Precio DESC', 'Sin ORDER BY, SQL Server no garantiza ningún orden.'),
  s('INNER JOIN', 'unes dos tablas y quedan solo las filas que tienen pareja en las dos', 'FROM TablaA a INNER JOIN TablaB b ON a.clave = b.clave', 'FROM Ventas v INNER JOIN Productos p ON v.ProductoId = p.Id'),
  s('LEFT JOIN', 'unes dos tablas y quedan todas las filas de la izquierda, tengan o no pareja (las que no, salen con NULL)', 'FROM TablaA a LEFT JOIN TablaB b ON a.clave = b.clave', 'FROM Clientes c LEFT JOIN Ventas v ON v.ClienteId = c.Id', 'Para hallar los que NO tienen pareja: LEFT JOIN … WHERE b.clave IS NULL.'),
  s('ON', 'dices qué columnas deben coincidir para unir las tablas', 'ON a.columna = b.columna', 'ON v.ProductoId = p.Id'),
  s('TOP', 'te quedas con las primeras n filas del resultado (con ORDER BY, las primeras de ese orden)', 'SELECT TOP (n) …', 'SELECT TOP 3 Nombre, Precio FROM Productos ORDER BY Precio DESC', 'Es de SQL Server; en MySQL o PostgreSQL se usa LIMIT.'),
  s('AS', 'le pones un nombre (alias) a una columna calculada o a una tabla', 'expresión AS nombre', 'SELECT COUNT(*) AS Total'),
  s('AND', 'pides que se cumplan las dos condiciones', 'condición1 AND condición2', "WHERE Ciudad = 'Lima' AND Precio > 100"),
  s('BETWEEN', 'pides un valor dentro de un rango (incluye los dos extremos)', 'columna BETWEEN desde AND hasta', 'WHERE Precio BETWEEN 50 AND 100'),
  s('LIKE', 'buscas textos que se parecen a un patrón (% = cualquier texto; _ = un carácter)', "columna LIKE 'patrón'", "WHERE Nombre LIKE 'Ma%'"),
  s('IS NULL', 'buscas las celdas vacías (NULL no se compara con =)', 'columna IS NULL', 'WHERE FechaBaja IS NULL', 'Columna = NULL nunca es verdad; siempre IS NULL o IS NOT NULL.'),
  s('CASE', 'pones un valor u otro según una condición, fila por fila (como el SI de Excel)', 'CASE WHEN condición THEN valor [WHEN …] ELSE otro END', "CASE WHEN Precio > 100 THEN 'Caro' ELSE 'Barato' END AS Tipo", 'Cada CASE termina con END.'),
  s('COUNT', 'cuentas filas (COUNT(*)) o valores no vacíos de una columna', 'COUNT(*) o COUNT(columna)', 'SELECT COUNT(*) FROM Clientes', undefined, [a('*', 'todas las filas')]),
  s('SUM', 'sumas una columna (por grupo si hay GROUP BY)', 'SUM(columna)', 'SELECT SUM(Monto) FROM Ventas', undefined, [a('columna', 'la columna de números')]),
  s('AVG', 'sacas el promedio de una columna (sin contar los NULL)', 'AVG(columna)', 'SELECT AVG(Precio) FROM Productos', 'Si la columna es entera, SQL Server da un promedio entero: AVG(Precio * 1.0) da decimales.', [a('columna', 'la columna de números')]),
  s('MIN', 'sacas el valor más chico de una columna (por grupo si hay GROUP BY)', 'MIN(columna)', 'SELECT MIN(Precio) FROM Productos', undefined, [a('columna', 'la columna')]),
  s('MAX', 'sacas el valor más grande de una columna (por grupo si hay GROUP BY)', 'MAX(columna)', 'SELECT MAX(Precio) FROM Productos', undefined, [a('columna', 'la columna')]),
]

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()

/** Busca una función o cláusula (sin importar tildes ni mayúsculas; Excel también en inglés). */
export function entrada(nombre: string, lenguaje?: Lenguaje): EntradaGlosario | undefined {
  const n = norm(nombre)
  return GLOSARIO.find((e) => (!lenguaje || e.lenguaje === lenguaje) && (norm(e.nombre) === n || (e.ingles && norm(e.ingles) === n)))
}

const CLAUSULAS_SQL = ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'INNER JOIN', 'LEFT JOIN', 'ON', 'TOP', 'AS', 'AND', 'BETWEEN', 'LIKE', 'IS NULL', 'CASE']

/**
 * Las funciones o cláusulas que aparecen en un texto (fórmula o consulta), en el orden en que aparecen
 * y sin repetir. Sirve para la teoría del ejercicio.
 */
export function usadas(texto: string, lenguaje: Lenguaje): EntradaGlosario[] {
  const out: EntradaGlosario[] = []
  const poner = (e: EntradaGlosario | undefined) => {
    if (e && !out.includes(e)) out.push(e)
  }
  // sin lo que va entre comillas (un texto no es una función)
  const t = texto.replace(/"[^"]*"|'[^']*'/g, ' ')
  if (lenguaje === 'sql') {
    const T = norm(t).replace(/\s+/g, ' ')
    const hallados: { i: number; e: EntradaGlosario }[] = []
    for (const c of CLAUSULAS_SQL) {
      const i = T.search(new RegExp(`\\b${c.replace(' ', '\\s+')}\\b`))
      if (i >= 0) hallados.push({ i, e: entrada(c, 'sql')! })
    }
    for (const m of T.matchAll(/\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/g)) hallados.push({ i: m.index ?? 0, e: entrada(m[1], 'sql')! })
    hallados.sort((p, q) => p.i - q.i).forEach((h) => poner(h.e))
    return out
  }
  for (const m of t.matchAll(/([A-Za-zÁÉÍÓÚÑáéíóúñ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9._]*)\s*\(/g)) poner(entrada(m[1], lenguaje))
  return out
}

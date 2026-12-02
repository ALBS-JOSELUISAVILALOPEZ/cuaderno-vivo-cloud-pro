import { sinTildes } from "./catalogo";
import { ACCIONES_MAS, GRUPO_BASE } from "./accionesMas";
import { ACCIONES_JAVA } from "./accionesJava";
import { ACCIONES_LENGUAJES } from "./accionesLenguajes";

/**
 * Ayudas para «Crear fórmula» y las «acciones» guiadas de cada lenguaje.
 * Todo es texto de ejemplo para aprender: se revisa con el verificador antes de insertarlo.
 */

// ───────────────────────── Datos de cada función (Excel y DAX) ─────────────────────────

export interface Argumento {
  /** Nombre tal como sale en la sintaxis (sin corchetes). */
  nombre: string;
  opcional: boolean;
  /** Se puede repetir (número1, [número2], …). */
  repetible: boolean;
  /** Cuántos datos se repiten juntos (SUMAR.SI.CONJUNTO repite «rango_criterios, criterio»: 2). */
  grupo?: number;
}

/** Convierte «número1, [número2], …» en una lista de datos. */
export function leerArgumentos(args: string): Argumento[] {
  const partes = args
    .split(/,\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: Argumento[] = [];
  for (const p of partes) {
    const limpio = p.replace(/[[\]]/g, "").trim();
    if (limpio === "…" || limpio === "...") {
      const ult = out[out.length - 1];
      if (ult) {
        ult.repetible = true;
        // se repite el grupo de datos que terminan en el mismo número (rango_criterios1, criterio1)
        const d = ult.nombre.match(/(\d+)$/)?.[1];
        let g = 1;
        if (d)
          while (
            g < out.length &&
            out[out.length - 1 - g].nombre.match(/(\d+)$/)?.[1] === d
          )
            g++;
        ult.grupo = g;
      }
      continue;
    }
    out.push({
      nombre: limpio,
      opcional: p.startsWith("[") || p.endsWith("]"),
      repetible: false,
    });
  }
  return out;
}

/** Los datos de la función con «extra» repeticiones más del grupo que se repite. */
export function casillasDe(
  args: Argumento[],
  extra: number,
): { nombre: string; opcional: boolean }[] {
  const out = args.map((a) => ({ nombre: a.nombre, opcional: a.opcional }));
  const r = args.findIndex((a) => a.repetible);
  if (r < 0 || extra <= 0) return out;
  const g = args[r].grupo ?? 1;
  const n0 = Number(args[r].nombre.match(/(\d+)$/)?.[1] ?? 1);
  const nuevos: { nombre: string; opcional: boolean }[] = [];
  for (let i = 0; i < extra; i++)
    for (let j = 0; j < g; j++) {
      const base = args[r - g + 1 + j].nombre;
      nuevos.push({
        nombre: /\d+$/.test(base)
          ? base.replace(/\d+$/, String(n0 + 1 + i))
          : `${base}${n0 + 1 + i}`,
        opcional: true,
      });
    }
  out.splice(r + 1, 0, ...nuevos);
  return out;
}

const clave = (n: string) =>
  sinTildes(n.toLowerCase())
    .replace(/[[\]…]/g, "")
    .trim()
    .replace(/\d+$/, "")
    .replace(/\s*\|.*$/, "")
    .trim();

/** Qué poner en cada dato, en palabras sencillas. */
const AYUDA: Record<string, string> = {
  numero: "Un número (1500), una celda (A1), un rango (A1:A10) u otra fórmula.",
  valor:
    'El dato: un número, un texto entre comillas ("Lima"), una celda u otra fórmula.',
  valores: "Las celdas o la lista de valores.",
  matriz: "Un rango de celdas, como A2:D100.",
  texto: 'Un texto entre comillas ("Lima") o la celda que lo tiene.',
  fecha:
    'Una fecha: la celda que la tiene (A2), FECHA(2026,12,11) o "11/12/2026" (día/mes/año).',
  fecha_inicial:
    'La fecha de inicio: celda (A2), FECHA(2020,1,15) o "15/01/2020".',
  fecha_final: 'La fecha de fin: celda (B2), HOY() o "31/12/2026".',
  fechas:
    "La columna de fechas (en DAX, la de tu tabla calendario: Calendario[Fecha]).",
  ref: "Una celda o un rango (A1 o B2:C10).",
  referencia: "Una celda o un rango (A1 o B2:C10).",
  tipo: "Un número que elige la variante (mira la sintaxis).",
  criterio:
    'La condición entre comillas: ">1500", "Lima", "<>0". Con una celda: ">"&A1.',
  rango: "Las celdas donde se mira la condición, p. ej. A2:A100.",
  rango_criterios: "Las celdas donde se mira esta condición, p. ej. C2:C100.",
  rango_suma:
    "Las celdas que se suman (del mismo tamaño que el rango de la condición).",
  rango_promedio:
    "Las celdas que se promedian (del mismo tamaño que el rango de la condición).",
  rango_max: "Las celdas de donde se toma el mayor.",
  rango_min: "Las celdas de donde se toma el menor.",
  logico: 'Una comparación que da VERDADERO o FALSO: A1>0, B2="Sí".',
  prueba: 'Una comparación que da VERDADERO o FALSO: A1>0, B2="Sí".',
  prueba_logica:
    'La condición: A2>=1500, B2="Lima", Y(A2>0,B2>0)… Da VERDADERO o FALSO.',
  valor_si_verdadero:
    'Lo que sale si la condición se cumple (número, "texto", celda o fórmula).',
  valor_si_falso: "Lo que sale si no se cumple. Si lo dejas vacío, sale FALSO.",
  valor_si_error: 'Lo que sale si hay error, p. ej. 0, "" o "No existe".',
  valor_si_nd: "Lo que sale si da #N/D (no encontrado).",
  valor_buscado:
    "Lo que buscas (un DNI, un código): el valor o la celda que lo tiene.",
  matriz_tabla:
    "La tabla donde buscas; la primera columna tiene lo buscado. Fíjala con $ ($A$2:$D$100) si copiarás la fórmula. De otra hoja: Hoja2!A:D.",
  indicador_columnas:
    "El número de la columna que quieres traer, contando desde la primera de la tabla (1).",
  indicador_filas:
    "El número de la fila que quieres traer, contando desde la primera de la tabla (1).",
  ordenado:
    "FALSO (o 0) = coincidencia exacta, lo normal para DNI o códigos. VERDADERO = aproximada (tablas por tramos).",
  matriz_buscada: "La columna (o fila) donde se busca, p. ej. A2:A100.",
  matriz_devuelta:
    "La columna (o fila) de donde se trae el dato, del mismo tamaño, p. ej. D2:D100.",
  si_no_se_encuentra: 'Lo que sale si no lo encuentra, p. ej. "No existe".',
  modo_de_coincidencia:
    "0 = exacta (por defecto), -1 = exacta o la menor siguiente, 1 = exacta o la mayor siguiente, 2 = comodines (* ?).",
  modo_de_busqueda: "1 = de arriba abajo (por defecto), -1 = de abajo arriba.",
  tipo_de_coincidencia:
    "0 = exacta; 1 = el mayor que sea menor o igual (lista ordenada); -1 = al revés.",
  vector_de_busqueda: "La fila o columna donde se busca.",
  vector_de_resultado: "La fila o columna de donde se trae el dato.",
  num_fila: "El número de fila dentro del rango (la primera es 1).",
  num_columna: "El número de columna dentro del rango (la primera es 1).",
  num_col: "El número de columna dentro del rango (la primera es 1).",
  num_decimales:
    "Cuántos decimales dejar: 2 para céntimos, 0 para enteros, -1 para decenas.",
  num_de_decimales: "Cuántos decimales mostrar.",
  decimales: "Cuántos decimales.",
  num_caracteres: "Cuántos caracteres tomar.",
  posicion_inicial: "Desde qué carácter empezar (el primero es 1).",
  texto_original: "El texto donde se cambia algo.",
  texto_nuevo: "Lo que se pone en su lugar.",
  texto_buscado: "Lo que se busca, entre comillas.",
  dentro_del_texto: "El texto donde se busca.",
  num_instancia: "Cuál aparición cambiar (si lo dejas vacío, todas).",
  num_de_instancia: "Cuál aparición usar.",
  delimitador: 'El separador entre textos, entre comillas: ", " o " - ".',
  ignorar_vacias: "VERDADERO para saltar las celdas vacías.",
  formato: 'El formato entre comillas: "dd/mm/aaaa", "0.00", "S/ #,##0.00".',
  hora: "Una hora: la celda o NSHORA(8,0,0).",
  minuto: "Los minutos (0 a 59).",
  segundo: "Los segundos (0 a 59).",
  ano: "El año con 4 cifras: 2026.",
  mes: "El mes: 1 a 12.",
  dia: "El día: 1 a 31.",
  meses: "Cuántos meses sumar (negativo para restar).",
  dias: "Cuántos días.",
  feriados: "Opcional: el rango con las fechas de feriados.",
  fin_de_semana:
    "Qué días son de descanso: 1 = sábado y domingo, 11 = solo domingo.",
  unidad:
    '"Y" años, "M" meses, "D" días, "YM" meses sin contar años, "MD" días sin contar meses.',
  base: "Cómo contar los días: 1 = días reales (lo usual), 0 = 30/360.",
  tasa: "La tasa por periodo: 1% mensual = 1% o 0.01.",
  nper: "Cuántos pagos (periodos) hay en total.",
  va: "Valor actual: lo que vale hoy (p. ej. el préstamo).",
  vf: "Valor futuro: lo que queda al final (si no, 0).",
  pago: "El pago de cada periodo (negativo si es dinero que sale).",
  periodo: "El número del periodo (1, 2, 3…).",
  k: "La posición: 1 = el primero (el mayor o el menor), 2 = el segundo…",
  orden: "Cómo ordenar: 1 = de menor a mayor, -1 = de mayor a menor.",
  filas: "Cuántas filas.",
  columnas: "Cuántas columnas.",
  num_funcion:
    "9 = suma, 1 = promedio, 2 = contar números, 3 = contar no vacías (sumando 100 ignora filas ocultas: 109).",
  expresion: "Lo que se calcula: una fórmula, una columna o una medida.",
  resultado: "Lo que sale si coincide.",
  predeterminado: "Lo que sale si no coincide ninguno.",
  incluir:
    "La condición que deben cumplir las filas que se quedan, p. ej. C2:C100>1500.",
  si_vacio: 'Lo que sale si ninguna fila cumple, p. ej. "Sin datos".',
  divisor: "El número por el que se divide.",
  numerador: "Lo de arriba de la división.",
  denominador: "Lo de abajo (si es 0, DIVIDE no da error).",
  potencia: "El exponente.",
  multiplo: "El múltiplo al que se redondea (0.05, 10…).",
  cifra_significativa: "El múltiplo al que se redondea.",
  // DAX
  tabla:
    "Una tabla del modelo: Ventas, Planilla… (o una función que devuelve tabla, como FILTER).",
  columna: "Una columna con su tabla: Planilla[Sueldo].",
  filtro:
    'Una condición sobre una columna: Planilla[Area] = "Ventas", o una tabla filtrada.',
  condicion: "Una comparación que da TRUE o FALSE.",
  intervalo: "DAY, MONTH, QUARTER o YEAR.",
  inicio: "Desde dónde empezar.",
  fin: "Hasta dónde.",
  fin_de_ano: 'Opcional: fecha de cierre del año fiscal, p. ej. "31/03".',
  nombre: 'Un nombre entre comillas, como "Total".',
  buscar: "Lo que se busca.",
  resultado_alterno: "Lo que sale si hay error o no hay resultado.",
  columna_resultado: "La columna de donde se trae el dato.",
  columna_busqueda: "La columna donde se busca.",
  orden_por: "La columna o expresión por la que se ordena.",
  columna_agrupar: "La columna por la que se agrupa.",
};

export function ayudaArgumento(nombre: string): string {
  return (
    AYUDA[clave(nombre)] ??
    "Un valor, una celda (A1), un rango (A1:B10) u otra fórmula."
  );
}

// ───────────────────────── Referencias a otra hoja ─────────────────────────

/**
 * Cómo se fija una referencia al copiar la fórmula (lo que hace F4 en Excel, en este orden):
 * todo $A$1 → solo la fila A$1 → solo la columna $A1 → nada A1.
 */
export type Fijar = "no" | "todo" | "fila" | "columna";
export const MODOS_FIJAR: { valor: Fijar; etiqueta: string; ejemplo: string; ayuda: string }[] = [
  { valor: "no", etiqueta: "Sin fijar", ejemplo: "A1", ayuda: "Al copiar la fórmula, cambian la columna y la fila." },
  { valor: "todo", etiqueta: "Fijar todo", ejemplo: "$A$1", ayuda: "Al copiar, siempre apunta a la misma celda (F4 una vez)." },
  { valor: "fila", etiqueta: "Fijar solo la fila", ejemplo: "A$1", ayuda: "Al copiar hacia abajo la fila no cambia; hacia el costado la columna sí (F4 dos veces)." },
  { valor: "columna", etiqueta: "Fijar solo la columna", ejemplo: "$A1", ayuda: "Al copiar hacia el costado la columna no cambia; hacia abajo la fila sí (F4 tres veces)." },
];

/** Arma una referencia como 'Hoja 1'!$A$1:$B$10. */
export function armarReferencia(
  hoja: string,
  desde: string,
  hasta: string,
  fija: boolean | Fijar,
  libro = "",
): string {
  const modo: Fijar = fija === true ? "todo" : fija === false ? "no" : fija;
  const col = modo === "todo" || modo === "columna" ? "$" : "";
  const fil = modo === "todo" || modo === "fila" ? "$" : "";
  const celda = (c: string) => {
    const m = c
      .trim()
      .toUpperCase()
      .match(/^\$?([A-Z]{1,3})?\$?(\d+)?$/);
    if (!m || (!m[1] && !m[2])) return c.trim();
    return `${m[1] ? `${col}${m[1]}` : ""}${m[2] ? `${fil}${m[2]}` : ""}`;
  };
  const rango = desde.trim()
    ? `${celda(desde)}${hasta.trim() ? `:${celda(hasta)}` : ""}`
    : "";
  const h = hoja.trim();
  const l = libro.trim();
  if (!h && !l) return rango;
  const nombre = `${l ? `[${l.replace(/^\[|\]$/g, "")}]` : ""}${h}`;
  const simple =
    !l &&
    /^[A-Za-zÁÉÍÓÚÑáéíóúñ_][\wÁÉÍÓÚÑáéíóúñ.]*$/.test(h) &&
    !/^[A-Za-z]{1,3}\d+$/.test(h);
  return `${simple ? nombre : `'${nombre.replace(/'/g, "''")}'`}!${rango}`;
}

/** Une los datos en una llamada: quita los opcionales vacíos del final. */
export function armarLlamada(
  nombre: string,
  valores: string[],
  sep: string,
): string {
  const v = [...valores];
  while (v.length && !v[v.length - 1].trim()) v.pop();
  return `${nombre}(${v.map((x) => x.trim()).join(sep === ";" ? "; " : ", ")})`;
}

// ───────────────────────── Acciones guiadas ─────────────────────────

export interface Campo {
  id: string;
  etiqueta: string;
  defecto: string;
  ayuda?: string;
}

export interface Accion {
  nombre: string;
  /** Para qué sirve, en una línea. */
  desc: string;
  campos: Campo[];
  /** El código con {id} donde va cada campo. */
  codigo: string;
  /** Tema para agrupar la lista (Consultas, Fechas, Archivos…). */
  grupo?: string;
}

const c = (
  id: string,
  etiqueta: string,
  defecto: string,
  ayuda?: string,
): Campo => ({ id, etiqueta, defecto, ayuda });

/** Llena la plantilla con lo que escribiste. */
export function armarAccion(
  a: Accion,
  valores: Record<string, string>,
): string {
  return a.codigo.replace(/\{(\w+)\}/g, (_, id: string) => {
    const v = valores[id];
    return v !== undefined && v !== ""
      ? v
      : (a.campos.find((x) => x.id === id)?.defecto ?? "");
  });
}

export const ACCIONES: Record<string, Accion[]> = {
  excel: [
    {
      nombre: "Años de servicio",
      desc: "Años completos entre el ingreso y hoy.",
      campos: [c("ingreso", "Celda de la fecha de ingreso", "B2")],
      codigo: '=SIFECHA({ingreso},HOY(),"Y")',
    },
    {
      nombre: "Tiempo de servicio (años, meses y días)",
      desc: "Texto como «3 años, 2 meses y 5 días».",
      campos: [
        c("ingreso", "Fecha de ingreso", "B2"),
        c("cese", "Fecha de cese", "C2"),
      ],
      codigo:
        '=SIFECHA({ingreso},{cese},"Y")&" años, "&SIFECHA({ingreso},{cese},"YM")&" meses y "&SIFECHA({ingreso},{cese},"MD")&" días"',
    },
    {
      nombre: "Buscar un dato por DNI o código",
      desc: "Trae el sueldo (u otro dato) de la fila del DNI, sin error si no existe.",
      campos: [
        c("buscado", "Celda con el DNI", "A2"),
        c("tabla", "Tabla donde buscar", "Planilla!$A$2:$F$500"),
        c("col", "Número de columna a traer", "4"),
        c("si_no", "Si no existe", '"No existe"'),
      ],
      codigo: "=SI.ERROR(BUSCARV({buscado},{tabla},{col},FALSO),{si_no})",
    },
    {
      nombre: "Buscar con BUSCARX",
      desc: "Versión moderna (Excel 365): busca en una columna y trae de otra.",
      campos: [
        c("buscado", "Valor buscado", "A2"),
        c("donde", "Columna donde buscar", "Planilla!$A$2:$A$500"),
        c("traer", "Columna a traer", "Planilla!$D$2:$D$500"),
        c("si_no", "Si no existe", '"No existe"'),
      ],
      codigo: "=BUSCARX({buscado},{donde},{traer},{si_no})",
    },
    {
      nombre: "Sumar con una condición",
      desc: "Suma solo las filas que cumplen algo (p. ej. un área).",
      campos: [
        c("rango", "Dónde se mira la condición", "C2:C100"),
        c("criterio", "Condición", '"Ventas"'),
        c("suma", "Qué se suma", "D2:D100"),
      ],
      codigo: "=SUMAR.SI({rango},{criterio},{suma})",
    },
    {
      nombre: "Contar con dos condiciones",
      desc: "Cuántas filas cumplen dos cosas a la vez.",
      campos: [
        c("r1", "Rango 1", "C2:C100"),
        c("c1", "Condición 1", '"Ventas"'),
        c("r2", "Rango 2", "D2:D100"),
        c("c2", "Condición 2", '">1500"'),
      ],
      codigo: "=CONTAR.SI.CONJUNTO({r1},{c1},{r2},{c2})",
    },
    {
      nombre: "SI con tramos",
      desc: "Clasifica por tramos (alto, medio, bajo).",
      campos: [
        c("celda", "Celda", "D2"),
        c("t1", "Tramo alto desde", "5000"),
        c("t2", "Tramo medio desde", "2000"),
      ],
      codigo: '=SI({celda}>={t1},"Alto",SI({celda}>={t2},"Medio","Bajo"))',
    },
    {
      nombre: "Redondear a 2 decimales",
      desc: "Para montos en soles.",
      campos: [c("valor", "Valor o fórmula", "D2*0.13")],
      codigo: "=REDONDEAR({valor},2)",
    },
    {
      nombre: "Fecha de fin de mes",
      desc: "El último día del mes de una fecha.",
      campos: [c("fecha", "Fecha", "B2"), c("meses", "Meses después", "0")],
      codigo: "=FIN.MES({fecha},{meses})",
    },
    {
      nombre: "Días laborables entre dos fechas",
      desc: "Lunes a viernes, sin feriados.",
      campos: [
        c("ini", "Inicio", "B2"),
        c("fin", "Fin", "C2"),
        c("fer", "Rango de feriados", "Feriados!$A$2:$A$20"),
      ],
      codigo: "=DIAS.LAB({ini},{fin},{fer})",
    },
  ],
  dax: [
    {
      nombre: "Medida simple",
      desc: "Suma una columna.",
      campos: [
        c("medida", "Nombre de la medida", "Total Sueldos"),
        c("col", "Columna", "Planilla[Sueldo]"),
      ],
      codigo: "{medida} = SUM({col})",
    },
    {
      nombre: "Medida con filtro (CALCULATE)",
      desc: "Suma solo lo que cumple una condición.",
      campos: [
        c("medida", "Nombre", "Sueldos Ventas"),
        c("col", "Columna", "Planilla[Sueldo]"),
        c("filtro", "Filtro", 'Planilla[Area] = "Ventas"'),
      ],
      codigo: "{medida} =\nCALCULATE(\n    SUM({col}),\n    {filtro}\n)",
    },
    {
      nombre: "División segura",
      desc: "Porcentaje sin error cuando el divisor es 0.",
      campos: [
        c("medida", "Nombre", "% Rotación"),
        c("num", "Numerador", "[Ceses]"),
        c("den", "Denominador", "[Headcount Promedio]"),
      ],
      codigo: "{medida} = DIVIDE({num}, {den}, 0)",
    },
    {
      nombre: "Variables (VAR / RETURN)",
      desc: "Guarda cálculos intermedios para leer mejor.",
      campos: [
        c("medida", "Nombre", "Variación %"),
        c("actual", "Valor actual", "[Total Sueldos]"),
        c(
          "anterior",
          "Valor anterior",
          "CALCULATE([Total Sueldos], DATEADD(Calendario[Fecha], -1, YEAR))",
        ),
      ],
      codigo:
        "{medida} =\nVAR Actual = {actual}\nVAR Anterior = {anterior}\nRETURN\n    DIVIDE(Actual - Anterior, Anterior)",
    },
    {
      nombre: "Acumulado del año",
      desc: "Total acumulado desde enero.",
      campos: [
        c("medida", "Nombre", "Sueldos YTD"),
        c("base", "Medida base", "[Total Sueldos]"),
        c("fechas", "Columna de fechas", "Calendario[Fecha]"),
      ],
      codigo: "{medida} = TOTALYTD({base}, {fechas})",
    },
    {
      nombre: "Suma fila por fila (SUMX)",
      desc: "Multiplica por fila y luego suma.",
      campos: [
        c("medida", "Nombre", "Costo Total"),
        c("tabla", "Tabla", "Planilla"),
        c("expr", "Expresión por fila", "Planilla[Sueldo] * 1.09"),
      ],
      codigo: "{medida} = SUMX({tabla}, {expr})",
    },
    {
      nombre: "Tabla calendario",
      desc: "Tabla de fechas para la inteligencia de tiempo.",
      campos: [
        c("ini", "Desde", "DATE(2024, 1, 1)"),
        c("fin", "Hasta", "DATE(2026, 12, 31)"),
      ],
      codigo:
        'Calendario =\nADDCOLUMNS(\n    CALENDAR({ini}, {fin}),\n    "Año", YEAR([Date]),\n    "Mes", MONTH([Date]),\n    "Nombre mes", FORMAT([Date], "mmmm")\n)',
    },
  ],
  sql: [
    {
      nombre: "Consultar con filtro",
      desc: "Trae columnas de una tabla que cumplen una condición.",
      campos: [
        c("cols", "Columnas", "dni, nombre, sueldo"),
        c("tabla", "Tabla", "empleados"),
        c("cond", "Condición", "sueldo > 1500"),
        c("orden", "Ordenar por", "sueldo DESC"),
      ],
      codigo: "SELECT {cols}\nFROM {tabla}\nWHERE {cond}\nORDER BY {orden};",
    },
    {
      nombre: "Agrupar y totalizar",
      desc: "Totales por grupo (por área, por mes…).",
      campos: [
        c("grupo", "Agrupar por", "area"),
        c("calc", "Cálculo", "SUM(sueldo) AS total, COUNT(*) AS personas"),
        c("tabla", "Tabla", "empleados"),
        c("having", "Solo grupos con", "COUNT(*) > 5"),
      ],
      codigo:
        "SELECT {grupo}, {calc}\nFROM {tabla}\nGROUP BY {grupo}\nHAVING {having}\nORDER BY {grupo};",
    },
    {
      nombre: "Unir dos tablas (JOIN)",
      desc: "Combina filas que coinciden en una columna.",
      campos: [
        c("cols", "Columnas", "e.nombre, a.nombre AS area"),
        c("t1", "Tabla 1", "empleados e"),
        c("t2", "Tabla 2", "areas a"),
        c("on", "Cómo se unen", "e.area_id = a.id"),
        c(
          "tipo",
          "Tipo de unión",
          "INNER JOIN",
          "INNER JOIN (solo coincidencias) o LEFT JOIN (todas las de la tabla 1).",
        ),
      ],
      codigo: "SELECT {cols}\nFROM {t1}\n{tipo} {t2} ON {on};",
    },
    {
      nombre: "Insertar una fila",
      desc: "Agrega un registro.",
      campos: [
        c("tabla", "Tabla", "empleados"),
        c("cols", "Columnas", "dni, nombre, sueldo"),
        c("vals", "Valores", "'12345678', 'Ana Pérez', 2500"),
      ],
      codigo: "INSERT INTO {tabla} ({cols})\nVALUES ({vals});",
    },
    {
      nombre: "Actualizar con WHERE",
      desc: "Cambia datos de las filas que cumplen la condición (sin WHERE cambia todas).",
      campos: [
        c("tabla", "Tabla", "empleados"),
        c("set", "Cambio", "sueldo = sueldo * 1.05"),
        c("cond", "Solo donde", "area = 'Ventas'"),
      ],
      codigo: "UPDATE {tabla}\nSET {set}\nWHERE {cond};",
    },
    {
      nombre: "Borrar con WHERE",
      desc: "Borra solo las filas que cumplen la condición.",
      campos: [
        c("tabla", "Tabla", "asistencias"),
        c("cond", "Solo donde", "fecha < DATE '2024-01-01'"),
      ],
      codigo: "DELETE FROM {tabla}\nWHERE {cond};",
    },
    {
      nombre: "CASE (si… entonces)",
      desc: "Clasifica dentro de la consulta.",
      campos: [c("col", "Columna", "sueldo"), c("tabla", "Tabla", "empleados")],
      codigo:
        "SELECT nombre,\n       CASE\n           WHEN {col} >= 5000 THEN 'Alto'\n           WHEN {col} >= 2000 THEN 'Medio'\n           ELSE 'Bajo'\n       END AS tramo\nFROM {tabla};",
    },
    {
      nombre: "Ranking por grupo (ROW_NUMBER)",
      desc: "Numera dentro de cada grupo, p. ej. el mejor pagado por área.",
      campos: [
        c("grupo", "Grupo", "area"),
        c("orden", "Orden", "sueldo DESC"),
        c("tabla", "Tabla", "empleados"),
      ],
      codigo:
        "SELECT *\nFROM (\n    SELECT e.*,\n           ROW_NUMBER() OVER (PARTITION BY {grupo} ORDER BY {orden}) AS puesto\n    FROM {tabla} e\n) t\nWHERE puesto = 1;",
    },
    {
      nombre: "Consulta por pasos (WITH)",
      desc: "Divide una consulta larga en partes con nombre.",
      campos: [
        c("paso", "Nombre del paso", "por_area"),
        c(
          "consulta",
          "Primera consulta",
          "SELECT area, AVG(sueldo) AS promedio FROM empleados GROUP BY area",
        ),
      ],
      codigo:
        "WITH {paso} AS (\n    {consulta}\n)\nSELECT *\nFROM {paso}\nORDER BY 2 DESC;",
    },
    {
      nombre: "Crear una tabla",
      desc: "Define columnas y la clave primaria.",
      campos: [
        c("tabla", "Tabla", "empleados"),
        c(
          "cols",
          "Columnas",
          "nombre VARCHAR(100) NOT NULL,\n    sueldo DECIMAL(10,2)",
        ),
      ],
      codigo: "CREATE TABLE {tabla} (\n    id INT PRIMARY KEY,\n    {cols}\n);",
    },
  ],
  plsql: [
    {
      nombre: "Bloque anónimo",
      desc: "Variables y lógica en un bloque BEGIN … END.",
      campos: [
        c("var", "Variable", "v_total NUMBER := 0"),
        c(
          "cuerpo",
          "Qué hace",
          "SELECT SUM(sueldo) INTO v_total FROM empleados;\n    DBMS_OUTPUT.PUT_LINE('Total: ' || v_total);",
        ),
      ],
      codigo: "DECLARE\n    {var};\nBEGIN\n    {cuerpo}\nEND;\n/",
    },
    {
      nombre: "IF / ELSIF / ELSE",
      desc: "Decide según una condición.",
      campos: [
        c("cond1", "Condición 1", "v_sueldo >= 5000"),
        c("cond2", "Condición 2", "v_sueldo >= 2000"),
      ],
      codigo:
        "IF {cond1} THEN\n    v_tramo := 'Alto';\nELSIF {cond2} THEN\n    v_tramo := 'Medio';\nELSE\n    v_tramo := 'Bajo';\nEND IF;",
    },
    {
      nombre: "Recorrer filas (cursor FOR)",
      desc: "Hace algo por cada fila de una consulta.",
      campos: [
        c("consulta", "Consulta", "SELECT nombre, sueldo FROM empleados"),
        c(
          "accion",
          "Qué hacer con cada fila",
          "DBMS_OUTPUT.PUT_LINE(r.nombre || ': ' || r.sueldo);",
        ),
      ],
      codigo:
        "BEGIN\n    FOR r IN ({consulta}) LOOP\n        {accion}\n    END LOOP;\nEND;\n/",
    },
    {
      nombre: "Procedimiento",
      desc: "Guarda una tarea con parámetros.",
      campos: [
        c("nombre", "Nombre", "subir_sueldo"),
        c("params", "Parámetros", "p_id IN NUMBER, p_pct IN NUMBER"),
      ],
      codigo:
        "CREATE OR REPLACE PROCEDURE {nombre} ({params}) IS\nBEGIN\n    UPDATE empleados\n    SET sueldo = sueldo * (1 + p_pct / 100)\n    WHERE id = p_id;\nEND {nombre};\n/",
    },
    {
      nombre: "Función",
      desc: "Devuelve un valor calculado.",
      campos: [
        c("nombre", "Nombre", "anios_servicio"),
        c("params", "Parámetros", "p_ingreso IN DATE"),
      ],
      codigo:
        "CREATE OR REPLACE FUNCTION {nombre} ({params}) RETURN NUMBER IS\nBEGIN\n    RETURN TRUNC(MONTHS_BETWEEN(SYSDATE, p_ingreso) / 12);\nEND {nombre};\n/",
    },
    {
      nombre: "Manejar errores (EXCEPTION)",
      desc: "Qué hacer si no hay datos o falla algo.",
      campos: [
        c(
          "consulta",
          "Consulta",
          "SELECT sueldo INTO v_sueldo FROM empleados WHERE id = 10;",
        ),
      ],
      codigo:
        "BEGIN\n    {consulta}\nEXCEPTION\n    WHEN NO_DATA_FOUND THEN\n        DBMS_OUTPUT.PUT_LINE('No existe');\n    WHEN OTHERS THEN\n        DBMS_OUTPUT.PUT_LINE('Error: ' || SQLERRM);\nEND;\n/",
    },
  ],
  python: [
    {
      nombre: "Función",
      desc: "Define una función que devuelve un resultado.",
      campos: [
        c("nombre", "Nombre", "calcular_cts"),
        c("params", "Parámetros", "sueldo, meses"),
        c("ret", "Qué devuelve", "sueldo / 12 * meses"),
      ],
      codigo: "def {nombre}({params}):\n    return {ret}\n",
    },
    {
      nombre: "Si… entonces (if / elif / else)",
      desc: "Decide según condiciones.",
      campos: [
        c("var", "Variable", "sueldo"),
        c("t1", "Tramo alto desde", "5000"),
        c("t2", "Tramo medio desde", "2000"),
      ],
      codigo:
        "if {var} >= {t1}:\n    tramo = 'Alto'\nelif {var} >= {t2}:\n    tramo = 'Medio'\nelse:\n    tramo = 'Bajo'\n",
    },
    {
      nombre: "Recorrer una lista (for)",
      desc: "Hace algo con cada elemento.",
      campos: [
        c("item", "Cada elemento", "empleado"),
        c("lista", "Lista", "empleados"),
        c("accion", "Qué hacer", "print(empleado)"),
      ],
      codigo: "for {item} in {lista}:\n    {accion}\n",
    },
    {
      nombre: "Lista por comprensión",
      desc: "Crea una lista filtrada en una línea.",
      campos: [
        c("expr", "Qué guardar", 'e["nombre"]'),
        c("item", "Cada elemento", "e"),
        c("lista", "Lista", "empleados"),
        c("cond", "Condición", 'e["sueldo"] > 1500'),
      ],
      codigo: "resultado = [{expr} for {item} in {lista} if {cond}]\n",
    },
    {
      nombre: "Leer un Excel o CSV con pandas",
      desc: "Carga un archivo en una tabla (DataFrame).",
      campos: [
        c("archivo", "Archivo", "planilla.xlsx"),
        c("hoja", "Hoja", "Enero"),
      ],
      codigo:
        "import pandas as pd\n\ndf = pd.read_excel('{archivo}', sheet_name='{hoja}')\nprint(df.head())\n",
    },
    {
      nombre: "Agrupar con pandas",
      desc: "Totales por grupo, como una tabla dinámica.",
      campos: [
        c("grupo", "Agrupar por", "area"),
        c("col", "Columna", "sueldo"),
      ],
      codigo:
        "resumen = df.groupby('{grupo}')['{col}'].agg(['count', 'sum', 'mean'])\nprint(resumen)\n",
    },
    {
      nombre: "Manejar errores (try / except)",
      desc: "Evita que el programa se caiga.",
      campos: [
        c("intento", "Lo que puede fallar", "valor = int(texto)"),
        c("si_falla", "Si falla", "print('No es un número')"),
      ],
      codigo: "try:\n    {intento}\nexcept ValueError:\n    {si_falla}\n",
    },
    {
      nombre: "Clase",
      desc: "Agrupa datos y funciones.",
      campos: [c("nombre", "Nombre", "Empleado")],
      codigo:
        "class {nombre}:\n    def __init__(self, nombre, sueldo):\n        self.nombre = nombre\n        self.sueldo = sueldo\n\n    def anual(self):\n        return self.sueldo * 14\n",
    },
  ],
  javascript: [
    {
      nombre: "Función",
      desc: "Define una función.",
      campos: [
        c("nombre", "Nombre", "calcularCts"),
        c("params", "Parámetros", "sueldo, meses"),
        c("ret", "Qué devuelve", "sueldo / 12 * meses"),
      ],
      codigo: "function {nombre}({params}) {\n  return {ret}\n}\n",
    },
    {
      nombre: "Función flecha",
      desc: "Forma corta de una función.",
      campos: [
        c("nombre", "Nombre", "doble"),
        c("params", "Parámetros", "x"),
        c("ret", "Qué devuelve", "x * 2"),
      ],
      codigo: "const {nombre} = ({params}) => {ret}\n",
    },
    {
      nombre: "Si… entonces (if / else)",
      desc: "Decide según una condición.",
      campos: [
        c("cond", "Condición", "sueldo >= 2000"),
        c("si", "Si se cumple", "tramo = 'Medio'"),
        c("no", "Si no", "tramo = 'Bajo'"),
      ],
      codigo: "if ({cond}) {\n  {si}\n} else {\n  {no}\n}\n",
    },
    {
      nombre: "Recorrer una lista (for…of)",
      desc: "Hace algo con cada elemento.",
      campos: [
        c("item", "Cada elemento", "empleado"),
        c("lista", "Lista", "empleados"),
        c("accion", "Qué hacer", "console.log(empleado.nombre)"),
      ],
      codigo: "for (const {item} of {lista}) {\n  {accion}\n}\n",
    },
    {
      nombre: "Filtrar, transformar y sumar",
      desc: "filter, map y reduce.",
      campos: [
        c("lista", "Lista", "empleados"),
        c("cond", "Condición", "e.area === 'Ventas'"),
        c("campo", "Qué sumar", "e.sueldo"),
      ],
      codigo:
        "const total = {lista}\n  .filter((e) => {cond})\n  .map((e) => {campo})\n  .reduce((a, b) => a + b, 0)\n",
    },
    {
      nombre: "Pedir datos a una API (fetch)",
      desc: "Lee datos de internet con async/await.",
      campos: [c("url", "Dirección", "https://api.ejemplo.com/datos")],
      codigo:
        "async function cargar() {\n  try {\n    const r = await fetch('{url}')\n    if (!r.ok) throw new Error('HTTP ' + r.status)\n    return await r.json()\n  } catch (e) {\n    console.error('No se pudo cargar', e)\n  }\n}\n",
    },
    {
      nombre: "Clase",
      desc: "Agrupa datos y métodos.",
      campos: [c("nombre", "Nombre", "Empleado")],
      codigo:
        "class {nombre} {\n  constructor(nombre, sueldo) {\n    this.nombre = nombre\n    this.sueldo = sueldo\n  }\n\n  anual() {\n    return this.sueldo * 14\n  }\n}\n",
    },
  ],
  typescript: [
    {
      nombre: "Tipo de datos (interface)",
      desc: "Describe la forma de un objeto.",
      campos: [
        c("nombre", "Nombre", "Empleado"),
        c(
          "campos",
          "Campos",
          "dni: string\n  nombre: string\n  sueldo: number",
        ),
      ],
      codigo: "interface {nombre} {\n  {campos}\n}\n",
    },
    {
      nombre: "Función con tipos",
      desc: "Parámetros y resultado con tipo.",
      campos: [
        c("nombre", "Nombre", "calcularCts"),
        c("params", "Parámetros", "sueldo: number, meses: number"),
        c("tipo", "Tipo del resultado", "number"),
        c("ret", "Qué devuelve", "sueldo / 12 * meses"),
      ],
      codigo: "function {nombre}({params}): {tipo} {\n  return {ret}\n}\n",
    },
    {
      nombre: "Si… entonces (if / else)",
      desc: "Decide según una condición.",
      campos: [
        c("cond", "Condición", "sueldo >= 2000"),
        c("si", "Si se cumple", "tramo = 'Medio'"),
        c("no", "Si no", "tramo = 'Bajo'"),
      ],
      codigo: "if ({cond}) {\n  {si}\n} else {\n  {no}\n}\n",
    },
    {
      nombre: "Filtrar y sumar con tipos",
      desc: "filter y reduce sobre una lista tipada.",
      campos: [
        c("lista", "Lista", "empleados"),
        c("tipo", "Tipo", "Empleado"),
        c("cond", "Condición", "e.sueldo > 1500"),
      ],
      codigo:
        "const total: number = {lista}\n  .filter((e: {tipo}) => {cond})\n  .reduce((suma: number, e: {tipo}) => suma + e.sueldo, 0)\n",
    },
    {
      nombre: "Pedir datos a una API (fetch)",
      desc: "async/await con tipo de respuesta.",
      campos: [
        c("url", "Dirección", "https://api.ejemplo.com/datos"),
        c("tipo", "Tipo", "Empleado[]"),
      ],
      codigo:
        "async function cargar(): Promise<{tipo} | null> {\n  try {\n    const r = await fetch('{url}')\n    if (!r.ok) throw new Error('HTTP ' + r.status)\n    return (await r.json()) as {tipo}\n  } catch (e) {\n    console.error('No se pudo cargar', e)\n    return null\n  }\n}\n",
    },
  ],
  json: [
    {
      nombre: "Objeto",
      desc: 'Pares "clave": valor.',
      campos: [
        c("dni", "DNI", "12345678"),
        c("nombre", "Nombre", "Ana Pérez"),
        c("sueldo", "Sueldo", "2500"),
      ],
      codigo:
        '{\n  "dni": "{dni}",\n  "nombre": "{nombre}",\n  "sueldo": {sueldo},\n  "activo": true\n}',
    },
    {
      nombre: "Lista de objetos",
      desc: "Varios registros.",
      campos: [c("a", "Nombre 1", "Ana"), c("b", "Nombre 2", "Luis")],
      codigo:
        '[\n  { "nombre": "{a}", "sueldo": 2500 },\n  { "nombre": "{b}", "sueldo": 3100 }\n]',
    },
    {
      nombre: "Objeto anidado",
      desc: "Un objeto dentro de otro, y una lista.",
      campos: [c("area", "Área", "Ventas")],
      codigo:
        '{\n  "area": "{area}",\n  "jefe": { "nombre": "Ana", "correo": "ana@empresa.pe" },\n  "equipo": ["Luis", "Rosa", "Juan"]\n}',
    },
  ],
  xml: [
    {
      nombre: "Página HTML básica",
      desc: "Estructura mínima de una página.",
      campos: [c("titulo", "Título", "Mi página")],
      codigo:
        '<!DOCTYPE html>\n<html lang="es">\n  <head>\n    <meta charset="utf-8" />\n    <title>{titulo}</title>\n  </head>\n  <body>\n    <h1>{titulo}</h1>\n    <p>Hola.</p>\n  </body>\n</html>',
    },
    {
      nombre: "Tabla",
      desc: "Encabezados y filas.",
      campos: [c("c1", "Columna 1", "Nombre"), c("c2", "Columna 2", "Sueldo")],
      codigo:
        "<table>\n  <thead>\n    <tr><th>{c1}</th><th>{c2}</th></tr>\n  </thead>\n  <tbody>\n    <tr><td>Ana</td><td>2500</td></tr>\n  </tbody>\n</table>",
    },
    {
      nombre: "Formulario",
      desc: "Campos con etiqueta y botón.",
      campos: [
        c("campo", "Campo", "nombre"),
        c("etiqueta", "Etiqueta", "Nombre"),
      ],
      codigo:
        '<form>\n  <label for="{campo}">{etiqueta}</label>\n  <input id="{campo}" name="{campo}" type="text" />\n  <button type="submit">Enviar</button>\n</form>',
    },
    {
      nombre: "Lista",
      desc: "Lista con viñetas.",
      campos: [c("a", "Elemento 1", "Excel"), c("b", "Elemento 2", "SQL")],
      codigo: "<ul>\n  <li>{a}</li>\n  <li>{b}</li>\n</ul>",
    },
    {
      nombre: "Enlace e imagen",
      desc: "Un enlace y una imagen con texto alternativo.",
      campos: [
        c("url", "Dirección", "https://www.gob.pe"),
        c("texto", "Texto", "Gob.pe"),
      ],
      codigo:
        '<a href="{url}">{texto}</a>\n<img src="foto.png" alt="Descripción de la foto" />',
    },
  ],
  css: [
    {
      nombre: "Regla",
      desc: "Estilo para una clase.",
      campos: [
        c("sel", "Selector", ".tarjeta"),
        c("color", "Color", "#dc2626"),
      ],
      codigo:
        "{sel} {\n  color: {color};\n  padding: 12px;\n  border-radius: 8px;\n}",
    },
    {
      nombre: "Fila flexible (flex)",
      desc: "Elementos en fila con espacio entre ellos.",
      campos: [c("sel", "Selector", ".barra")],
      codigo:
        "{sel} {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}",
    },
    {
      nombre: "Rejilla (grid)",
      desc: "Columnas que se acomodan solas.",
      campos: [
        c("sel", "Selector", ".galeria"),
        c("min", "Ancho mínimo", "200px"),
      ],
      codigo:
        "{sel} {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax({min}, 1fr));\n  gap: 12px;\n}",
    },
    {
      nombre: "Para celular (media query)",
      desc: "Cambia el estilo en pantallas angostas.",
      campos: [c("ancho", "Hasta", "600px"), c("sel", "Selector", ".menu")],
      codigo:
        "@media (max-width: {ancho}) {\n  {sel} {\n    display: none;\n  }\n}",
    },
    {
      nombre: "Variables de color",
      desc: "Colores reutilizables.",
      campos: [c("acento", "Color principal", "#dc2626")],
      codigo:
        ":root {\n  --acento: {acento};\n}\n\n.boton {\n  background: var(--acento);\n}",
    },
  ],
  bash: [
    {
      nombre: "Script básico",
      desc: "Encabezado y variables.",
      campos: [
        c("var", "Variable", "CARPETA"),
        c("val", "Valor", '"$HOME/planillas"'),
      ],
      codigo:
        '#!/usr/bin/env bash\nset -euo pipefail\n\n{var}={val}\necho "Trabajando en ${var}"',
    },
    {
      nombre: "Si… entonces (if)",
      desc: "Revisa si existe un archivo.",
      campos: [c("archivo", "Archivo", "planilla.csv")],
      codigo:
        'if [ -f "{archivo}" ]; then\n  echo "Existe"\nelse\n  echo "No existe"\nfi',
    },
    {
      nombre: "Recorrer archivos (for)",
      desc: "Hace algo con cada archivo.",
      campos: [c("patron", "Archivos", "*.csv")],
      codigo: 'for f in {patron}; do\n  echo "Procesando $f"\ndone',
    },
    {
      nombre: "Función",
      desc: "Agrupa comandos.",
      campos: [c("nombre", "Nombre", "respaldar")],
      codigo:
        '{nombre}() {\n  local origen="$1"\n  cp -r "$origen" "$origen.bak"\n}\n\n{nombre} documentos',
    },
  ],
  vbnet: [
    {
      nombre: "Macro (Sub)",
      desc: "Un procedimiento que se ejecuta.",
      campos: [c("nombre", "Nombre", "Saludar"), c("msg", "Mensaje", '"Hola"')],
      codigo: "Sub {nombre}()\n    MsgBox {msg}\nEnd Sub",
    },
    {
      nombre: "Función propia",
      desc: "Se usa como una fórmula en la hoja.",
      campos: [
        c("nombre", "Nombre", "CTS"),
        c("params", "Parámetros", "sueldo As Double, meses As Integer"),
      ],
      codigo:
        "Function {nombre}({params}) As Double\n    {nombre} = sueldo / 12 * meses\nEnd Function",
    },
    {
      nombre: "Recorrer filas",
      desc: "Lee la columna A desde la fila 2 hasta la última.",
      campos: [c("hoja", "Hoja", "Planilla")],
      codigo:
        'Sub Recorrer()\n    Dim ws As Worksheet\n    Dim i As Long, ultima As Long\n    Set ws = ThisWorkbook.Sheets("{hoja}")\n    ultima = ws.Cells(ws.Rows.Count, "A").End(xlUp).Row\n    For i = 2 To ultima\n        If ws.Cells(i, 4).Value > 1500 Then\n            ws.Cells(i, 5).Value = "Sí"\n        End If\n    Next i\nEnd Sub',
    },
    {
      nombre: "Si… entonces (If)",
      desc: "Decide según una condición.",
      campos: [c("cond", "Condición", 'Range("D2").Value >= 2000')],
      codigo:
        'If {cond} Then\n    MsgBox "Medio o alto"\nElse\n    MsgBox "Bajo"\nEnd If',
    },
  ],
  r: [
    {
      nombre: "Tabla de datos",
      desc: "Crea un data.frame.",
      campos: [c("nombre", "Nombre", "planilla")],
      codigo:
        '{nombre} <- data.frame(\n  nombre = c("Ana", "Luis"),\n  sueldo = c(2500, 3100)\n)\nsummary({nombre})',
    },
    {
      nombre: "Leer un CSV",
      desc: "Carga un archivo.",
      campos: [c("archivo", "Archivo", "planilla.csv")],
      codigo: 'datos <- read.csv("{archivo}", encoding = "UTF-8")\nhead(datos)',
    },
    {
      nombre: "Función",
      desc: "Define una función.",
      campos: [
        c("nombre", "Nombre", "cts"),
        c("params", "Parámetros", "sueldo, meses"),
      ],
      codigo: "{nombre} <- function({params}) {\n  sueldo / 12 * meses\n}",
    },
    {
      nombre: "Si… entonces (if)",
      desc: "Decide según una condición.",
      campos: [c("cond", "Condición", "sueldo >= 2000")],
      codigo:
        'if ({cond}) {\n  tramo <- "Medio"\n} else {\n  tramo <- "Bajo"\n}',
    },
    {
      nombre: "Gráfico (ggplot2)",
      desc: "Barras por grupo.",
      campos: [c("x", "Eje X", "area"), c("y", "Eje Y", "sueldo")],
      codigo:
        "library(ggplot2)\nggplot(datos, aes(x = {x}, y = {y})) +\n  geom_col()",
    },
  ],
  java: [
    {
      nombre: "Programa principal",
      desc: "Clase con main.",
      campos: [c("clase", "Clase", "Principal")],
      codigo:
        'public class {clase} {\n    public static void main(String[] args) {\n        System.out.println("Hola");\n    }\n}',
    },
    {
      nombre: "Método",
      desc: "Una función dentro de la clase.",
      campos: [
        c("nombre", "Nombre", "calcularCts"),
        c("params", "Parámetros", "double sueldo, int meses"),
      ],
      codigo:
        "static double {nombre}({params}) {\n    return sueldo / 12 * meses;\n}",
    },
    {
      nombre: "Recorrer una lista",
      desc: "for sobre un ArrayList.",
      campos: [c("tipo", "Tipo", "String"), c("lista", "Lista", "nombres")],
      codigo:
        "List<{tipo}> {lista} = new ArrayList<>();\nfor ({tipo} x : {lista}) {\n    System.out.println(x);\n}",
    },
    {
      nombre: "Si… entonces (if)",
      desc: "Decide según una condición.",
      campos: [c("cond", "Condición", "sueldo >= 2000")],
      codigo:
        'if ({cond}) {\n    tramo = "Medio";\n} else {\n    tramo = "Bajo";\n}',
    },
  ],
  csharp: [
    {
      nombre: "Clase",
      desc: "Propiedades y método.",
      campos: [c("nombre", "Nombre", "Empleado")],
      codigo:
        'public class {nombre}\n{\n    public string Nombre { get; set; } = "";\n    public decimal Sueldo { get; set; }\n\n    public decimal Anual() => Sueldo * 14;\n}',
    },
    {
      nombre: "Si… entonces (if)",
      desc: "Decide según una condición.",
      campos: [c("cond", "Condición", "sueldo >= 2000")],
      codigo:
        'if ({cond})\n{\n    tramo = "Medio";\n}\nelse\n{\n    tramo = "Bajo";\n}',
    },
  ],
  cpp: [
    {
      nombre: "Programa principal",
      desc: "main con salida en pantalla.",
      campos: [c("msg", "Mensaje", "Hola")],
      codigo:
        '#include <iostream>\n\nint main() {\n    std::cout << "{msg}" << std::endl;\n    return 0;\n}',
    },
    {
      nombre: "Función",
      desc: "Define una función.",
      campos: [
        c("nombre", "Nombre", "cts"),
        c("params", "Parámetros", "double sueldo, int meses"),
      ],
      codigo: "double {nombre}({params}) {\n    return sueldo / 12 * meses;\n}",
    },
    {
      nombre: "Recorrer un vector",
      desc: "for sobre los elementos.",
      campos: [c("lista", "Vector", "sueldos")],
      codigo:
        "#include <vector>\n\nstd::vector<double> {lista} = {2500, 3100};\nfor (double s : {lista}) {\n    std::cout << s << std::endl;\n}",
    },
    {
      nombre: "Si… entonces (if)",
      desc: "Decide según una condición.",
      campos: [c("cond", "Condición", "sueldo >= 2000")],
      codigo:
        'if ({cond}) {\n    tramo = "Medio";\n} else {\n    tramo = "Bajo";\n}',
    },
  ],
  markdown: [
    {
      nombre: "Títulos",
      desc: "Niveles de título.",
      campos: [c("t", "Título", "Planilla")],
      codigo: "# {t}\n\n## Subtítulo\n\n### Sección",
    },
    {
      nombre: "Lista",
      desc: "Viñetas y numerada.",
      campos: [c("a", "Elemento", "Excel")],
      codigo: "- {a}\n- SQL\n\n1. Primero\n2. Segundo",
    },
    {
      nombre: "Tabla",
      desc: "Columnas con barras.",
      campos: [c("c1", "Columna 1", "Nombre"), c("c2", "Columna 2", "Sueldo")],
      codigo: "| {c1} | {c2} |\n| --- | ---: |\n| Ana | 2500 |",
    },
    {
      nombre: "Enlace e imagen",
      desc: "Texto con enlace.",
      campos: [
        c("texto", "Texto", "Gob.pe"),
        c("url", "Dirección", "https://www.gob.pe"),
      ],
      codigo: "[{texto}]({url})\n\n![Descripción](imagen.png)",
    },
  ],
};

// Las que ya había toman su tema por nombre; luego van las de accionesMas.ts (también con tema).
for (const [lang, lista] of Object.entries(ACCIONES)) {
  const temas = GRUPO_BASE[lang] ?? {};
  for (const a of lista) a.grupo ??= temas[a.nombre];
}
for (const [lang, mas] of [
  ...Object.entries(ACCIONES_MAS),
  ...Object.entries(ACCIONES_JAVA),
  ...Object.entries(ACCIONES_LENGUAJES),
]) {
  const ya = new Set((ACCIONES[lang] ??= []).map((a) => a.nombre));
  ACCIONES[lang].push(...mas.filter((a) => !ya.has(a.nombre)));
}

/** Etiqueta del botón según el lenguaje. */
export const tieneFunciones = (lang: string) =>
  lang === "excel" || lang === "dax";

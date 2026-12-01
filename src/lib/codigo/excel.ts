import type { Diagnostico, Sugerencia } from "./tipos";
import { analizarLexico, comillasTipograficas, parecido } from "./comun";
import {
  FUNCIONES_EXCEL,
  funcionExcel,
  nombresExcel,
  sinTildes,
  type FuncionExcel,
} from "./catalogo";

/**
 * Revisa fórmulas de Excel. Cada línea que empieza con = es una fórmula (puede seguir en las líneas
 * de abajo mientras tenga paréntesis abiertos). Las demás líneas se toman como notas y no se revisan,
 * salvo que empiecen con una función conocida (entonces se avisa que falta el =).
 */
export type Tipo =
  | "num"
  | "str"
  | "ref"
  | "nombre"
  | "func"
  | "bool"
  | "err"
  | "op"
  | "sep"
  | "abre"
  | "cierra"
  | "llave";
export interface Tok {
  t: Tipo;
  v: string;
  a: number;
  b: number;
  esp: boolean;
}

const OPERADORES_MALOS: Record<
  string,
  { bueno: string; que: string; porque: string; como: string }
> = {
  "==": {
    bueno: "=",
    que: "«==» no existe en Excel.",
    porque:
      "En Excel se compara con un solo signo igual (el primero de la fórmula solo la inicia).",
    como: '=SI(A2=10,"Sí","No")',
  },
  "!=": {
    bueno: "<>",
    que: "«!=» no existe en Excel.",
    porque: "En Excel «distinto de» se escribe <> (menor y mayor juntos).",
    como: '=SI(A2<>"","Lleno","Vacío")',
  },
  "=>": {
    bueno: ">=",
    que: "«=>» está al revés.",
    porque:
      "En Excel primero va el signo y después el igual: >= (mayor o igual).",
    como: '=SI(A2>=18,"Mayor","Menor")',
  },
  "=<": {
    bueno: "<=",
    que: "«=<» está al revés.",
    porque:
      "En Excel primero va el signo y después el igual: <= (menor o igual).",
    como: '=SI(A2<=0,"Revisar","OK")',
  },
  "><": {
    bueno: "<>",
    que: "«><» está al revés.",
    porque: "En Excel «distinto de» se escribe <>.",
    como: '=SI(A2<>B2,"Diferente","Igual")',
  },
  "&&": {
    bueno: "Y(…)",
    que: "«&&» no existe en Excel.",
    porque:
      "Para exigir dos condiciones Excel usa la función Y (AND en inglés); el & solo une textos.",
    como: '=SI(Y(A2>0,B2>0),"Ambos","No")',
  },
  "||": {
    bueno: "O(…)",
    que: "«||» no existe en Excel.",
    porque:
      "Para aceptar una u otra condición Excel usa la función O (OR en inglés).",
    como: '=SI(O(A2="Lima",A2="Callao"),"Capital","Provincia")',
  },
  "**": {
    bueno: "^",
    que: "«**» no existe en Excel.",
    porque:
      "En Excel la potencia se escribe con ^ (o con la función POTENCIA).",
    como: "=A2^2",
  },
};

const BOOLEANOS = new Set(["TRUE", "FALSE", "VERDADERO", "FALSO"]);
const MAX_COL = 16384;
const MAX_FILA = 1048576;

function colNum(letras: string): number {
  let n = 0;
  for (const ch of letras.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

/** Partes del bloque que son fórmulas: [desde, hasta, tieneIgual]. */
export function formulas(texto: string): [number, number, boolean][] {
  const out: [number, number, boolean][] = [];
  const lineas: [number, number][] = [];
  let ini = 0;
  for (let i = 0; i <= texto.length; i++)
    if (i === texto.length || texto[i] === "\n") {
      lineas.push([ini, i]);
      ini = i + 1;
    }
  let actual: [number, number, boolean] | null = null;
  let prof = 0;
  let enTexto = false;
  const medir = (a: number, b: number) => {
    for (let i = a; i < b; i++) {
      const c = texto[i];
      if (c === '"') enTexto = !enTexto;
      else if (!enTexto && (c === "(" || c === "{")) prof++;
      else if (!enTexto && (c === ")" || c === "}"))
        prof = Math.max(0, prof - 1);
    }
  };
  for (const [a, b] of lineas) {
    const l = texto.slice(a, b);
    const t = l.trim();
    if (actual && (prof > 0 || /^[),;+\-*/^&<>]/.test(t)) && t) {
      actual[1] = b;
      medir(a, b);
      continue;
    }
    if (actual) {
      out.push(actual);
      actual = null;
    }
    if (!t || /^(\/\/|#(?![A-Z¡¿])|--|')/i.test(t)) continue;
    // «C2: =A2*2» o «C2 → =A2*2»: la etiqueta de celda no es parte de la fórmula
    const et = l.match(/^\s*(?:[A-Za-z]{1,3}\d+\s*(?::|→|->)\s*)?=/);
    if (et) {
      const desde = a + et[0].length - 1;
      actual = [desde, b, true];
      prof = 0;
      enTexto = false;
      medir(desde, b);
      continue;
    }
    const fn = t.match(/^([A-Za-zÁÉÍÓÚÑáéíóúñ_][\w.ÁÉÍÓÚÑáéíóúñ]*)\(/);
    if (fn && funcionExcel(fn[1])) {
      const desde = a + l.indexOf(t[0]);
      actual = [desde, b, false];
      prof = 0;
      enTexto = false;
      medir(desde, b);
    }
  }
  if (actual) out.push(actual);
  return out;
}

const RE_REF =
  /(?:(?:'(?:[^']|'')+'|[A-Za-zÀ-ÿ_][\wÀ-ÿ.]*)!)?(?:\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}|\$?\d+:\$?\d+)(?![\wÀ-ÿ.([])/y;
const RE_ID = /[A-Za-zÀ-ÿ_\\][\wÀ-ÿ.]*/y;
const RE_NUM = /(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/y;
const RE_NUM_COMA = /(?:\d+(?:,\d+)?|,\d+)(?:[eE][+-]?\d+)?/y;
const RE_ERR =
  /#(?:N\/A|¡?DIV\/0!|¡?VALOR!|VALUE!|¡?REF!|¿?NOMBRE\?|NAME\?|¡?NUM!|¡?NULO!|NULL!|¡?DESBORDAMIENTO!|SPILL!|¡?CALC!|GETTING_DATA|N\/D)/iy;

function prueba(re: RegExp, s: string, i: number): string | null {
  re.lastIndex = i;
  const m = re.exec(s);
  return m ? m[0] : null;
}

function validarRef(v: string, a: number, b: number, d: Diagnostico[]) {
  const sinHoja = v.includes("!") ? v.slice(v.lastIndexOf("!") + 1) : v;
  for (const parte of sinHoja.split(":")) {
    const m = parte.match(/^\$?([A-Za-z]{1,3})?\$?(\d+)?$/);
    if (!m) continue;
    if (m[1] && colNum(m[1]) > MAX_COL)
      d.push({
        desde: a,
        hasta: b,
        severidad: "error",
        que: `La columna ${m[1].toUpperCase()} no existe.`,
        porque: "Excel llega hasta la columna XFD (16 384 columnas).",
        como: "Ejemplos de celdas válidas: A1, $B$2, XFD10.",
        hacer: `Revisa la letra de la columna en «${v}».`,
      });
    if (m[2] !== undefined) {
      const f = Number(m[2]);
      if (f < 1 || f > MAX_FILA)
        d.push({
          desde: a,
          hasta: b,
          severidad: "error",
          que:
            f < 1
              ? `La fila ${m[2]} no existe: las filas empiezan en 1.`
              : `La fila ${m[2]} no existe.`,
          porque:
            f < 1
              ? "En Excel la primera fila es la 1 (A1), no la 0."
              : "Excel llega hasta la fila 1 048 576.",
          como:
            /^\d+:\d+$/.test(sinHoja) &&
            /^0\d/.test(sinHoja.split(":")[1] ?? "")
              ? 'Si querías una hora, va entre comillas o con NSHORA: "8:00" o NSHORA(8,0,0).'
              : "Ejemplo válido: A1:B10.",
          hacer: `Corrige el número de fila en «${v}».`,
        });
    }
  }
}

export function tokenizar(
  f: string,
  sep: "," | ";",
  d: Diagnostico[],
  inicio: number,
): Tok[] {
  const toks: Tok[] = [];
  let i = inicio;
  let esp = false;
  const push = (t: Tipo, v: string, a: number) => {
    toks.push({ t, v, a, b: a + v.length, esp });
    esp = false;
  };
  while (i < f.length) {
    const c = f[i];
    if (/\s/.test(c)) {
      esp = true;
      i++;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < f.length) {
        if (f[j] === '"') {
          if (f[j + 1] === '"') {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      push("str", f.slice(i, Math.min(f.length, j + 1)), i);
      i = j + 1;
      continue;
    }
    if (c === "#") {
      const e = prueba(RE_ERR, f, i);
      if (e) {
        push("err", e, i);
        i += e.length;
        continue;
      }
      const prev = toks[toks.length - 1];
      if (prev && (prev.t === "ref" || prev.t === "cierra") && !esp) {
        // A2# : rango desbordado
        prev.v += "#";
        prev.b++;
        i++;
        continue;
      }
    }
    const ref = prueba(RE_REF, f, i);
    if (ref) {
      push("ref", ref, i);
      i += ref.length;
      continue;
    }
    if (c === "'") {
      const fin = f.indexOf("'", i + 1);
      d.push({
        desde: i,
        hasta: fin > i ? fin + 1 : i + 1,
        severidad: "error",
        que: "Las comillas simples no sirven para escribir textos en Excel.",
        porque:
          "En Excel los textos van entre comillas dobles. Las simples solo encierran nombres de hoja con espacios: 'Hoja 1'!A1.",
        como: '=SI(A2="Sí","Aprobado","Pendiente")',
        hacer: 'Cambia las comillas simples por comillas dobles (").',
      });
      const j = fin > i ? fin + 1 : f.length;
      push("str", f.slice(i, j), i);
      i = j;
      continue;
    }
    if (
      /\d/.test(c) ||
      (c === "." && /\d/.test(f[i + 1] ?? "")) ||
      (sep === ";" && c === "," && /\d/.test(f[i + 1] ?? ""))
    ) {
      const n = prueba(sep === ";" ? RE_NUM_COMA : RE_NUM, f, i) ?? c;
      push("num", n, i);
      i += n.length;
      continue;
    }
    if (/[A-Za-zÀ-ÿ_\\]/.test(c)) {
      const id = prueba(RE_ID, f, i) ?? c;
      const j = i + id.length;
      if (f[j] === "[") {
        // Tabla[Columna] (referencia estructurada)
        let prof = 0;
        let k = j;
        for (; k < f.length; k++) {
          if (f[k] === "[") prof++;
          else if (f[k] === "]" && --prof === 0) break;
        }
        push("ref", f.slice(i, k + 1), i);
        i = k + 1;
        continue;
      }
      let k = j;
      while (f[k] === " ") k++;
      if (f[k] === "(") {
        push("func", id, i);
        i = j;
        continue;
      }
      push(BOOLEANOS.has(id.toUpperCase()) ? "bool" : "nombre", id, i);
      i = j;
      continue;
    }
    if (c === "[") {
      let prof = 0;
      let k = i;
      for (; k < f.length; k++) {
        if (f[k] === "[") prof++;
        else if (f[k] === "]" && --prof === 0) break;
      }
      push("ref", f.slice(i, k + 1), i);
      i = k + 1;
      continue;
    }
    if (c === "(") {
      push("abre", c, i);
      i++;
      continue;
    }
    if (c === ")") {
      push("cierra", c, i);
      i++;
      continue;
    }
    if (c === "{") {
      // matriz constante {1,2;3,4}: se toma entera como un valor
      const fin = f.indexOf("}", i);
      const j = fin < 0 ? f.length : fin + 1;
      push("llave", f.slice(i, j), i);
      i = j;
      continue;
    }
    if (c === sep) {
      push("sep", c, i);
      i++;
      continue;
    }
    if (c === "," || c === ";") {
      d.push({
        desde: i,
        hasta: i + 1,
        severidad: "error",
        que: `Mezclas separadores: en esta fórmula los datos se separan con «${sep}», pero aquí hay «${c}».`,
        porque:
          "Excel usa un solo separador según la configuración regional: en Perú suele ser la coma; en otros países, el punto y coma.",
        como: sep === "," ? '=SI(A2>0,"Sí","No")' : '=SI(A2>0;"Sí";"No")',
        hacer: `Usa el mismo separador («${sep}») en toda la fórmula.`,
      });
      push("sep", c, i);
      i++;
      continue;
    }
    const dos = f.slice(i, i + 2);
    if (OPERADORES_MALOS[dos]) {
      const o = OPERADORES_MALOS[dos];
      d.push({
        desde: i,
        hasta: i + 2,
        severidad: "error",
        que: o.que,
        porque: o.porque,
        como: `Ejemplo: ${o.como}`,
        hacer: `Cambia «${dos}» por ${o.bueno}.`,
      });
      push("op", dos, i);
      i += 2;
      continue;
    }
    if (dos === "<>" || dos === "<=" || dos === ">=") {
      push("op", dos, i);
      i += 2;
      continue;
    }
    if ("+-*/^&=<>%:@".includes(c)) {
      push("op", c, i);
      i++;
      continue;
    }
    if (c === "!") {
      d.push({
        desde: i,
        hasta: i + 1,
        severidad: "error",
        que: "Este «!» está suelto.",
        porque:
          "En Excel el ! solo separa el nombre de la hoja de la celda (Hoja1!A1). Para negar se usa la función NO (NOT).",
        como: "=Hoja2!B5  ·  =NO(A2>10)  ·  ='Planilla marzo'!C3",
        hacer:
          "Si es una hoja, escribe su nombre pegado antes del !; si querías negar, usa NO(…).",
      });
      i++;
      continue;
    }
    if (!"“”‘’«»".includes(c))
      d.push({
        desde: i,
        hasta: i + 1,
        severidad: "error",
        que: `Excel no entiende el carácter «${c}» en una fórmula.`,
        porque:
          "Fuera de las comillas, una fórmula solo admite celdas, números, funciones, operadores (+ - * / ^ & = < > %) y separadores.",
        como: '=SUMA(A2:A10)*0,5 o =A2&" "&B2',
        hacer: `Bórralo, o si es parte de un texto, pon el texto entre comillas dobles.`,
      });
    i++;
  }
  return toks;
}

interface Marco {
  tipo: "func" | "grupo";
  tok?: Tok;
  fn?: FuncionExcel;
  args: Tok[][];
  abre: Tok;
}

function sintaxis(fn: FuncionExcel, nombre: string, sep: string): string {
  const usaEs =
    sinTildes(nombre.toUpperCase()) === sinTildes(fn.es) ||
    nombre.toUpperCase() === fn.es;
  const n = usaEs ? fn.es : fn.en;
  return `${n}(${sep === ";" ? fn.args.replace(/, /g, "; ") : fn.args})`;
}

/** Separador de la fórmula: si hay ; fuera de textos y llaves, la fórmula usa ;. */
export function separadorDe(f: string): "," | ";" {
  let enTexto = false;
  let llave = 0;
  for (const c of f) {
    if (c === '"') enTexto = !enTexto;
    else if (!enTexto && c === "{") llave++;
    else if (!enTexto && c === "}") llave--;
    else if (!enTexto && llave <= 0 && c === ";") return ";";
  }
  return ",";
}

/** Funciones de Excel que reciben fechas (nombre en inglés). */
const CON_FECHA = new Set([
  "YEAR",
  "MONTH",
  "DAY",
  "WEEKDAY",
  "WEEKNUM",
  "ISOWEEKNUM",
  "EOMONTH",
  "EDATE",
  "DATEDIF",
  "DAYS",
  "DAYS360",
  "NETWORKDAYS",
  "NETWORKDAYS.INTL",
  "WORKDAY",
  "WORKDAY.INTL",
  "YEARFRAC",
  "DATEVALUE",
]);

const DIAS_MES = (a: number, m: number) =>
  new Date(Date.UTC(a, m, 0)).getUTCDate();

/**
 * Revisa un texto que parece fecha ("11/12/2026", "2026-12-11"). En Perú Excel lee día/mes/año.
 * Devuelve qué está mal, o null si es una fecha válida (o no parece fecha).
 */
export function problemaFecha(txt: string): string | null {
  const m = txt.trim().match(/^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})$/);
  if (!m) return null;
  const isoAnio = m[1].length >= 3;
  const [d, mes, a] = isoAnio ? [m[3], m[2], m[1]] : [m[1], m[2], m[3]];
  if (a.length !== 2 && a.length !== 4)
    return `el año «${a}» tiene ${a.length} cifra${a.length === 1 ? "" : "s"} (escribe 4, por ejemplo 2026)`;
  const nMes = Number(mes);
  if (nMes < 1 || nMes > 12) return `el mes ${mes} no existe (va de 1 a 12)`;
  const anio = a.length === 2 ? 2000 + Number(a) : Number(a);
  const nDia = Number(d);
  const tope = DIAS_MES(anio, nMes);
  if (nDia < 1 || nDia > tope)
    return `el día ${d} no existe en ese mes (tiene ${tope} días)`;
  return null;
}

function revisarFechas(m: Marco, sep: string, d: Diagnostico[]) {
  const fn = m.fn;
  if (!fn || !m.tok) return;
  if (CON_FECHA.has(fn.en)) {
    for (const ar of m.args) {
      if (ar.length !== 1 || ar[0].t !== "str") continue;
      const t = ar[0];
      const problema = problemaFecha(t.v.replace(/^"|"$/g, ""));
      if (!problema) continue;
      d.push({
        desde: t.a,
        hasta: t.b,
        severidad: "error",
        que: `${t.v} no es una fecha válida: ${problema}.`,
        porque: `Con una fecha que no existe, ${m.tok.v.toUpperCase()} da #¡VALOR! (#VALUE!). En Perú Excel lee las fechas como día/mes/año.`,
        como: `=${m.tok.v.toUpperCase()}("11/12/2026")  ·  =${m.tok.v.toUpperCase()}(FECHA(2026${sep}12${sep}11))  ·  =${m.tok.v.toUpperCase()}(A2)`,
        hacer:
          "Corrige la fecha (día/mes/año con 4 cifras en el año), o mejor usa FECHA(año, mes, día) o una celda con la fecha.",
      });
    }
  }
  if (fn.en === "DATE" && m.args.length === 3) {
    const [a, mes, dia] = m.args.map((ar) =>
      ar.length === 1 && ar[0].t === "num"
        ? Number(ar[0].v.replace(",", "."))
        : null,
    );
    const t = m.args[0][0];
    if (a != null && a >= 100 && a < 1000 && t)
      d.push({
        desde: t.a,
        hasta: t.b,
        severidad: "aviso",
        que: `El año ${a} tiene 3 cifras: Excel lo toma como ${1900 + a}.`,
        porque:
          "En FECHA, un año entre 0 y 1899 se suma a 1900 (FECHA(202,…) es el año 2102).",
        como: `=FECHA(2026${sep}12${sep}11)`,
        hacer: "Escribe el año con 4 cifras.",
      });
    const tm = m.args[1][0];
    if (mes != null && (mes < 1 || mes > 12) && tm)
      d.push({
        desde: tm.a,
        hasta: tm.b,
        severidad: "aviso",
        que: `El mes ${mes} no está entre 1 y 12.`,
        porque:
          "Excel no da error: pasa al año siguiente o al anterior (FECHA(2026,13,1) es el 1/1/2027). Casi siempre es un error de tipeo.",
        como: `=FECHA(2026${sep}12${sep}11)`,
        hacer: "Revisa el mes; si querías sumar meses, usa FECHA.MES (EDATE).",
      });
    const td = m.args[2][0];
    if (dia != null && (dia < 1 || dia > 31) && td)
      d.push({
        desde: td.a,
        hasta: td.b,
        severidad: "aviso",
        que: `El día ${dia} no está entre 1 y 31.`,
        porque:
          "Excel no da error: pasa al mes siguiente o al anterior. Casi siempre es un error de tipeo.",
        como: `=FECHA(2026${sep}12${sep}11)`,
        hacer: "Revisa el día; si querías sumar días, suma a la fecha: =A2+10.",
      });
  }
}

function revisarFormula(f: string, tieneIgual: boolean, d: Diagnostico[]) {
  const sep = separadorDe(f);
  const lex = analizarLexico(
    f,
    { comillas: ['"'], escape: "doble", pares: "(){}" },
    "Excel",
  );
  d.push(...lex.diagnosticos);
  d.push(...comillasTipograficas(f, "Excel"));
  const cuerpo = tieneIgual ? 1 : 0;
  if (!tieneIgual) {
    const fin = f.search(/\(/);
    d.push({
      desde: 0,
      hasta: fin > 0 ? fin : Math.min(f.length, 1),
      severidad: "aviso",
      que: "Falta el = al inicio.",
      porque:
        "En Excel toda fórmula empieza con el signo igual; sin él, la celda muestra el texto tal cual y no calcula.",
      como: "=SUMA(A2:A10)",
      hacer: "Escribe = antes de la función.",
    });
  }
  const toks = tokenizar(f, sep, d, cuerpo);
  if (!toks.length) {
    if (tieneIgual && !lex.diagnosticos.length)
      d.push({
        desde: 0,
        hasta: 1,
        severidad: "error",
        que: "La fórmula está vacía.",
        porque: "Después del = tiene que ir lo que Excel va a calcular.",
        como: "=A2*0,1 o =SUMA(B2:B20)",
        hacer: "Escribe la operación o la función después del =.",
      });
    return;
  }
  const balanceado = !lex.diagnosticos.some(
    (x) =>
      x.severidad === "error" && /Abriste|Sobra este|Cierras con/.test(x.que),
  );
  // nombres creados con LET o LAMBDA (no son errores)
  const propios = new Set<string>();
  const marcos: Marco[] = [];
  const cerrados: Marco[] = [];
  let prev: "inicio" | "valor" | "op" = "inicio";
  let ultimoOp: Tok | null = null;
  let ultimoValor: Tok | null = null;
  const arg = () => {
    const m = marcos[marcos.length - 1];
    return m ? m.args[m.args.length - 1] : null;
  };
  const faltaOperador = (t: Tok) => {
    if (!ultimoValor) return;
    if (ultimoValor.t === "ref" && t.t === "ref" && t.esp) {
      d.push({
        desde: ultimoValor.a,
        hasta: t.b,
        severidad: "aviso",
        que: `El espacio entre ${ultimoValor.v} y ${t.v} es el operador de intersección.`,
        porque:
          "En Excel un espacio entre dos rangos devuelve solo las celdas que tienen en común; casi siempre es un error de tipeo.",
        como: "=SUMA(A2:A10,C2:C10) (con coma) o =A2+B2 (con operador).",
        hacer:
          "Si querías dos datos, sepáralos con coma; si querías operar, pon el operador (+, -, *, /).",
      });
      return;
    }
    d.push({
      desde: ultimoValor.a,
      hasta: t.b,
      severidad: "error",
      que: `Entre «${ultimoValor.v}» y «${t.v}» falta un operador o un separador.`,
      porque:
        "Excel no sabe qué hacer con dos valores seguidos: ¿sumarlos, multiplicarlos, o son dos datos distintos de una función?",
      como: `=${ultimoValor.v}*${t.v}  o  =SUMA(${ultimoValor.v}${sep}${t.v})`,
      hacer: `Escribe el operador (+ - * / & …) o el separador «${sep}» entre los dos.`,
    });
  };
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    const a = arg();
    switch (t.t) {
      case "num":
      case "str":
      case "ref":
      case "nombre":
      case "bool":
      case "err":
      case "llave":
        if (prev === "valor") faltaOperador(t);
        a?.push(t);
        prev = "valor";
        ultimoValor = t;
        break;
      case "func": {
        if (prev === "valor") faltaOperador(t);
        a?.push(t);
        const sig = toks[k + 1];
        const fn = funcionExcel(t.v);
        marcos.push({ tipo: "func", tok: t, fn, args: [[]], abre: sig });
        k++; // el ( va con la función
        prev = "inicio";
        ultimoValor = null;
        break;
      }
      case "abre":
        if (prev === "valor") faltaOperador(t);
        a?.push(t);
        marcos.push({ tipo: "grupo", args: [[]], abre: t });
        prev = "inicio";
        ultimoValor = null;
        break;
      case "cierra": {
        const m = marcos.pop();
        if (prev === "op" && ultimoOp) d.push(faltaValorDespues(ultimoOp));
        else if (m?.tipo === "grupo" && prev === "inicio")
          d.push({
            desde: m.abre.a,
            hasta: t.b,
            severidad: "error",
            que: "Estos paréntesis están vacíos.",
            porque:
              "Un paréntesis sin función solo sirve para agrupar una operación, así que debe tener algo dentro.",
            como: "=(A2+B2)*C2",
            hacer: "Escribe la operación dentro o borra los paréntesis.",
          });
        if (m) cerrados.push(m);
        prev = "valor";
        ultimoValor = m?.tok
          ? { ...m.tok, v: `${m.tok.v}(…)`, b: t.b }
          : { ...t, v: "(…)" };
        arg()?.push(t);
        break;
      }
      case "sep": {
        const m = marcos[marcos.length - 1];
        if (prev === "op" && ultimoOp) d.push(faltaValorDespues(ultimoOp));
        if (!m)
          d.push({
            desde: t.a,
            hasta: t.b,
            severidad: "error",
            que: `Este «${t.v}» está fuera de una función.`,
            porque: `El separador «${t.v}» solo sirve para separar los datos dentro de los paréntesis de una función.`,
            como: `=SUMA(A2${sep}B2${sep}C2)  o  =A2+B2+C2`,
            hacer:
              "Si querías sumar o unir, usa un operador (+ o &); si no, revisa si cerraste el paréntesis antes de tiempo.",
          });
        else if (m.tipo === "func") m.args.push([]);
        prev = "inicio";
        ultimoValor = null;
        break;
      }
      case "op": {
        if (t.v === "%") {
          if (prev !== "valor")
            d.push({
              desde: t.a,
              hasta: t.b,
              severidad: "error",
              que: "El % no tiene a qué número aplicarse.",
              porque:
                "En Excel el % va pegado después de un número o una celda (10% = 0,1).",
              como: "=A2*10%",
              hacer: "Pon el número antes del %.",
            });
          break;
        }
        if (prev !== "valor") {
          if (t.v === "+" || t.v === "-" || t.v === "@") {
            prev = "op";
            ultimoOp = t;
            a?.push(t);
            break;
          }
          d.push({
            desde: t.a,
            hasta: t.b,
            severidad: "error",
            que: `Antes de «${t.v}» falta un valor.`,
            porque: `«${t.v}» opera entre dos valores (uno a cada lado) y aquí no hay nada a la izquierda.`,
            como: `=A2${t.v === ":" ? ":" : t.v}B2`,
            hacer: `Escribe la celda o el número que va antes de «${t.v}», o borra el operador.`,
          });
        }
        prev = "op";
        ultimoOp = t;
        a?.push(t);
        break;
      }
    }
  }
  if (prev === "op" && ultimoOp) d.push(faltaValorDespues(ultimoOp));
  // nombres de LET y LAMBDA
  for (const m of cerrados) {
    const n = m.fn?.en;
    if (n === "LET" || n === "LAMBDA") {
      const ult = m.args.length - 1;
      m.args.forEach((ar, idx) => {
        if (idx === ult) return;
        if (n === "LET" && idx % 2 === 1) return;
        if (ar.length === 1 && ar[0].t === "nombre")
          propios.add(ar[0].v.toUpperCase());
      });
    }
  }
  // fechas escritas como texto que no existen, y FECHA con datos raros
  for (const m of cerrados) if (m.tipo === "func") revisarFechas(m, sep, d);
  // funciones: que existan y reciban la cantidad correcta de datos
  for (const m of cerrados) {
    if (m.tipo !== "func" || !m.tok) continue;
    const t = m.tok;
    if (!m.fn) {
      if (propios.has(t.v.toUpperCase())) continue;
      const p = parecido(
        t.v.toUpperCase().replace(/^_XLFN\./, ""),
        nombresExcel(),
      );
      const tope = t.v.length <= 3 ? 1 : t.v.length <= 8 ? 2 : 3;
      if (p && p.dist <= tope) {
        const fn = funcionExcel(p.nombre)!;
        d.push({
          desde: t.a,
          hasta: t.b,
          severidad: p.dist <= 1 ? "error" : "aviso",
          que: `No reconozco la función «${t.v}». ¿Quisiste decir ${p.nombre}?`,
          porque: `Si el nombre está mal escrito, Excel muestra #¿NOMBRE? (#NAME?). ${p.nombre}: ${fn.desc}`,
          como: `Sintaxis: ${sintaxis(fn, p.nombre, sep)}`,
          hacer: `Cambia «${t.v}» por ${p.nombre}. Si «${t.v}» existe en tu versión de Excel, ignora este aviso.`,
        });
      } else
        d.push({
          desde: t.a,
          hasta: t.b,
          severidad: "aviso",
          que: `No conozco la función «${t.v}».`,
          porque:
            "No está en la lista de funciones que reviso (unas 200, en español e inglés). Si está mal escrita, Excel mostrará #¿NOMBRE?.",
          como: "Escribe = y las primeras letras para ver la lista de funciones, con su sintaxis.",
          hacer:
            "Revisa cómo se escribe. Si es una función tuya (LAMBDA con nombre) o de un complemento, está bien.",
        });
      continue;
    }
    if (!balanceado) continue;
    const vacio = m.args.length === 1 && m.args[0].length === 0;
    const n = vacio ? 0 : m.args.length;
    const fn = m.fn;
    if (n < fn.min || (fn.max >= 0 && n > fn.max)) {
      const rango =
        fn.max < 0
          ? `al menos ${fn.min}`
          : fn.min === fn.max
            ? `${fn.min}`
            : `entre ${fn.min} y ${fn.max}`;
      const nombre = t.v.toUpperCase();
      const pistaSi =
        fn.en === "IF" && n > 3
          ? " Para varias condiciones usa SI.CONJUNTO (IFS) o un SI dentro de otro."
          : "";
      d.push({
        desde: t.a,
        hasta: t.b,
        severidad: "error",
        que: `${nombre} recibe ${rango} dato${(fn.max === 1 || fn.max < 0) && fn.min === 1 ? "" : "s"} y aquí ${n === 1 ? "hay 1" : `hay ${n}`}.`,
        porque: `Cada función espera una cantidad de datos (argumentos) separados por «${sep}». ${n < fn.min ? "Faltan datos." : "Sobran datos."}${pistaSi}`,
        como: `Sintaxis: ${sintaxis(fn, t.v, sep)} — lo que va entre [ ] es opcional. ${fn.desc}`,
        hacer:
          n > (fn.max < 0 ? Infinity : fn.max)
            ? "Revisa las comas: quizá sobra una o cerraste un paréntesis tarde."
            : "Completa los datos que faltan, en el orden de la sintaxis.",
      });
    }
  }
  // nombres sueltos: textos sin comillas o funciones sin paréntesis
  let avisos = 0;
  const COMPARA = new Set(["=", "<>", "<", ">", "<=", ">=", "&"]);
  toks.forEach((t, k) => {
    if (t.t !== "nombre" || propios.has(t.v.toUpperCase()) || avisos > 3)
      return;
    const comparado =
      COMPARA.has(toks[k - 1]?.v ?? "") || COMPARA.has(toks[k + 1]?.v ?? "");
    const fn = comparado ? undefined : funcionExcel(t.v);
    if (fn) {
      avisos++;
      d.push({
        desde: t.a,
        hasta: t.b,
        severidad: "error",
        que: `${t.v.toUpperCase()} es una función, pero le faltan los paréntesis.`,
        porque:
          "Las funciones de Excel siempre llevan paréntesis con sus datos, aunque estén vacíos: HOY().",
        como: `Sintaxis: ${sintaxis(fn, t.v, sep)}`,
        hacer:
          fn.max === 0
            ? `Escribe ${t.v}() con los paréntesis vacíos.`
            : `Escribe ${t.v}( y sus datos, y cierra con ).`,
      });
    } else if (/^[A-Za-zÁÉÍÓÚÑáéíóúñ]+$/.test(t.v) && t.v.length > 1) {
      avisos++;
      d.push({
        desde: t.a,
        hasta: t.b,
        severidad: "aviso",
        que: `«${t.v}» no es una celda ni una función.`,
        porque:
          "Si es un texto, Excel necesita las comillas; si no, lo busca como un nombre definido y, si no existe, muestra #¿NOMBRE?.",
        como: `=SI(A2="${t.v}",1,0)`,
        hacer: `Si es un texto, escríbelo entre comillas dobles: "${t.v}". Si es un nombre definido (Fórmulas › Administrador de nombres), está bien.`,
      });
    }
  });
  for (const t of toks) if (t.t === "ref") validarRef(t.v, t.a, t.b, d);
}

function faltaValorDespues(op: Tok): Diagnostico {
  return {
    desde: op.a,
    hasta: op.b,
    severidad: "error",
    que: `Después de «${op.v}» falta un valor.`,
    porque: `«${op.v}» necesita algo a su derecha para operar.`,
    como: `=A2${op.v}B2`,
    hacer: `Escribe la celda o el número que sigue, o borra «${op.v}».`,
  };
}

export function verificarExcel(texto: string): Diagnostico[] {
  const out: Diagnostico[] = [];
  for (const [a, b, igual] of formulas(texto)) {
    const d: Diagnostico[] = [];
    revisarFormula(texto.slice(a, b), igual, d);
    for (const x of d)
      out.push({
        ...x,
        desde: x.desde + a,
        hasta: Math.max(x.desde + 1, x.hasta) + a,
      });
  }
  return out;
}

/** Funciones que empiezan con lo que se lleva escrito (en español o inglés, sin importar tildes). */
export function sugerirExcel(prefijo: string, sep = ","): Sugerencia[] {
  const p = sinTildes(prefijo.toUpperCase());
  const out: (Sugerencia & { peso: number })[] = [];
  for (const f of FUNCIONES_EXCEL) {
    const es = sinTildes(f.es).startsWith(p);
    const en = f.en.startsWith(p);
    if (!es && !en) continue;
    const nombre = es ? f.es : f.en;
    out.push({
      texto: nombre,
      alterno: f.en !== f.es ? (es ? f.en : f.es) : undefined,
      sintaxis: `${nombre}(${sep === ";" ? f.args.replace(/, /g, "; ") : f.args})`,
      descripcion: f.desc,
      funcion: true,
      peso: (es ? 0 : 1) + nombre.length / 100,
    });
  }
  return out
    .sort((a, b) => a.peso - b.peso || a.texto.localeCompare(b.texto))
    .map(({ peso: _p, ...s }) => s);
}

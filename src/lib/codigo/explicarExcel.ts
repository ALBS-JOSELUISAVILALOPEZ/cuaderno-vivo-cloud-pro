import type { Diagnostico } from "./tipos";
import { funcionExcel, sinTildes, type FuncionExcel } from "./catalogo";
import {
  formulas,
  problemaFecha,
  separadorDe,
  tokenizar,
  type Tok,
} from "./excel";

/**
 * «Qué hace esta fórmula»: la explica en palabras y, si solo usa valores escritos (sin celdas),
 * calcula el resultado como lo haría Excel (en Perú: fechas día/mes/año). Con celdas, explica qué
 * hace con lo que haya en ellas y da un ejemplo.
 */

type Nodo =
  | { k: "num"; v: number; txt: string }
  | { k: "str"; v: string }
  | { k: "bool"; v: boolean }
  | { k: "ref"; v: string }
  | { k: "nombre"; v: string }
  | { k: "err"; v: string }
  | { k: "matriz"; v: string }
  | { k: "vacio" }
  | { k: "func"; nombre: string; fn?: FuncionExcel; args: Nodo[] }
  | { k: "op"; op: string; a: Nodo; b: Nodo }
  | { k: "un"; op: string; a: Nodo };

export interface ExplicacionFormula {
  /** La fórmula tal como está escrita. */
  formula: string;
  /** Línea del bloque donde empieza. */
  linea: number;
  /** Qué hace, en palabras. */
  explicacion: string;
  /** Resultado que daría Excel (solo si no depende de celdas). */
  resultado?: string;
  /** Ejemplo con valores, cuando depende de celdas. */
  ejemplo?: string;
  /** Funciones que usa, con sus dos nombres y su sintaxis. */
  funciones: {
    nombre: string;
    alterno?: string;
    idiomaAlterno?: "inglés" | "español";
    sintaxis: string;
    desc: string;
  }[];
}

// ───────────────────────── Leer la fórmula ─────────────────────────

class ErrorLectura extends Error {}

const PRECEDENCIA: Record<string, number> = {
  "=": 1,
  "<>": 1,
  "<": 1,
  ">": 1,
  "<=": 1,
  ">=": 1,
  "&": 2,
  "+": 3,
  "-": 3,
  "*": 4,
  "/": 4,
  "^": 5,
};

function leer(toks: Tok[], sep: string): Nodo {
  let i = 0;
  const ver = () => toks[i];
  const tomar = () => toks[i++];
  const expr = (min: number): Nodo => {
    let izq = unario();
    for (;;) {
      const t = ver();
      if (!t || t.t !== "op" || !(t.v in PRECEDENCIA)) break;
      const p = PRECEDENCIA[t.v];
      if (p < min) break;
      tomar();
      const der = expr(p + 1);
      izq = { k: "op", op: t.v, a: izq, b: der };
    }
    return izq;
  };
  const unario = (): Nodo => {
    const t = ver();
    if (t && t.t === "op" && (t.v === "-" || t.v === "+" || t.v === "@")) {
      tomar();
      return { k: "un", op: t.v, a: unario() };
    }
    let n = primario();
    while (ver()?.t === "op" && ver()!.v === "%") {
      tomar();
      n = { k: "un", op: "%", a: n };
    }
    return n;
  };
  const primario = (): Nodo => {
    const t = tomar();
    if (!t) throw new ErrorLectura("fin");
    switch (t.t) {
      case "num":
        return { k: "num", v: Number(t.v.replace(",", ".")), txt: t.v };
      case "str":
        return { k: "str", v: t.v.replace(/^"|"$/g, "").replace(/""/g, '"') };
      case "bool":
        return { k: "bool", v: /^(TRUE|VERDADERO)$/i.test(t.v) };
      case "ref":
        return { k: "ref", v: t.v };
      case "nombre":
        return { k: "nombre", v: t.v };
      case "err":
        return { k: "err", v: t.v };
      case "llave":
        return { k: "matriz", v: t.v };
      case "abre": {
        const n = expr(0);
        if (tomar()?.t !== "cierra") throw new ErrorLectura(")");
        return n;
      }
      case "func": {
        if (tomar()?.t !== "abre") throw new ErrorLectura("(");
        const args: Nodo[] = [];
        if (ver()?.t === "cierra") tomar();
        else
          for (;;) {
            const s = ver();
            if (s && (s.t === "sep" || s.t === "cierra"))
              args.push({ k: "vacio" });
            else args.push(expr(0));
            const c = tomar();
            if (!c) throw new ErrorLectura(")");
            if (c.t === "cierra") break;
            if (c.t !== "sep" || c.v !== sep) throw new ErrorLectura("sep");
          }
        return { k: "func", nombre: t.v, fn: funcionExcel(t.v), args };
      }
      default:
        throw new ErrorLectura(t.v);
    }
  };
  const n = expr(0);
  if (i < toks.length) throw new ErrorLectura("sobra");
  return n;
}

// ───────────────────────── Calcular (solo con valores escritos) ─────────────────────────

type Valor = number | string | boolean | { fecha: number } | { error: string };
const ERR = (e: string): Valor => ({ error: e });
const esError = (v: Valor): v is { error: string } =>
  typeof v === "object" && "error" in v;
const esFecha = (v: Valor): v is { fecha: number } =>
  typeof v === "object" && "fecha" in v;

/** Número de serie de Excel (días desde el 30/12/1899). */
const serial = (a: number, m: number, d: number) =>
  Math.round((Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000);
const desdeSerial = (s: number) => {
  const f = new Date(Date.UTC(1899, 11, 30) + Math.floor(s) * 86400000);
  return {
    a: f.getUTCFullYear(),
    m: f.getUTCMonth() + 1,
    d: f.getUTCDate(),
    sem: f.getUTCDay(),
  };
};

function textoAFecha(t: string): number | null {
  const m = t.trim().match(/^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})$/);
  if (!m || problemaFecha(t)) return null;
  const iso = m[1].length >= 3;
  const [d, mes, a] = iso ? [m[3], m[2], m[1]] : [m[1], m[2], m[3]];
  const anio = a.length === 2 ? 2000 + Number(a) : Number(a);
  return serial(anio, Number(mes), Number(d));
}

function aNumero(v: Valor): number | { error: string } {
  if (esError(v)) return v;
  if (esFecha(v)) return v.fecha;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  const t = v.trim();
  if (t === "") return 0;
  const f = textoAFecha(t);
  if (f != null) return f;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? n : { error: "#¡VALOR!" };
}
const aFecha = (v: Valor): number | { error: string } => {
  if (typeof v === "string") {
    const f = textoAFecha(v);
    if (f != null) return f;
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) && v.trim() !== "" ? n : { error: "#¡VALOR!" };
  }
  return aNumero(v);
};
const aTexto = (v: Valor): string => {
  if (esError(v)) return v.error;
  if (esFecha(v)) return String(v.fecha);
  if (typeof v === "boolean") return v ? "VERDADERO" : "FALSO";
  if (typeof v === "number") return formatoNumero(v);
  return v;
};
const aLogico = (v: Valor): boolean | { error: string } => {
  if (esError(v)) return v;
  if (typeof v === "boolean") return v;
  if (typeof v === "string")
    return /^verdadero|true$/i.test(v)
      ? true
      : /^falso|false$/i.test(v)
        ? false
        : { error: "#¡VALOR!" };
  return aNumero(v) !== 0;
};

function formatoNumero(n: number): string {
  if (!Number.isFinite(n)) return "#¡NUM!";
  const r = Math.round(n * 1e10) / 1e10;
  return String(r);
}

const redondear = (
  n: number,
  d: number,
  modo: "normal" | "arriba" | "abajo",
) => {
  const f = Math.pow(10, d);
  const x = Math.abs(n) * f;
  const r =
    modo === "normal"
      ? Math.round(x + 1e-9)
      : modo === "arriba"
        ? Math.ceil(x - 1e-9)
        : Math.floor(x + 1e-9);
  return (Math.sign(n) * r) / f;
};

/** Funciones que se pueden calcular sin ver la hoja. */
const CALC: Record<string, (a: Valor[]) => Valor> = {
  SUM: (a) => numeros(a, (xs) => xs.reduce((s, x) => s + x, 0)),
  AVERAGE: (a) =>
    numeros(a, (xs) =>
      xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN,
    ),
  MAX: (a) => numeros(a, (xs) => (xs.length ? Math.max(...xs) : 0)),
  MIN: (a) => numeros(a, (xs) => (xs.length ? Math.min(...xs) : 0)),
  PRODUCT: (a) => numeros(a, (xs) => xs.reduce((s, x) => s * x, 1)),
  COUNT: (a) => a.filter((v) => typeof v === "number" || esFecha(v)).length,
  COUNTA: (a) => a.filter((v) => !(typeof v === "string" && v === "")).length,
  ROUND: (a) => num2(a, (x, d) => redondear(x, d, "normal")),
  ROUNDUP: (a) => num2(a, (x, d) => redondear(x, d, "arriba")),
  ROUNDDOWN: (a) => num2(a, (x, d) => redondear(x, d, "abajo")),
  INT: (a) => num1(a, Math.floor),
  TRUNC: (a) => num2(a, (x, d) => redondear(x, d || 0, "abajo"), 0),
  ABS: (a) => num1(a, Math.abs),
  SQRT: (a) => num1(a, (x) => (x < 0 ? NaN : Math.sqrt(x))),
  POWER: (a) => num2(a, (x, y) => Math.pow(x, y)),
  MOD: (a) => num2(a, (x, y) => (y === 0 ? NaN : x - y * Math.floor(x / y))),
  PI: () => Math.PI,
  IF: (a) => {
    const c = aLogico(a[0] ?? false);
    if (esError(c as Valor)) return c as Valor;
    return c ? (a[1] ?? 0) : a.length > 2 ? a[2] : false;
  },
  AND: (a) => logicos(a, (xs) => xs.every(Boolean)),
  OR: (a) => logicos(a, (xs) => xs.some(Boolean)),
  NOT: (a) => logicos(a.slice(0, 1), (xs) => !xs[0]),
  IFERROR: (a) => (esError(a[0]) ? a[1] : a[0]),
  TRUE: () => true,
  FALSE: () => false,
  CONCATENATE: (a) => a.map(aTexto).join(""),
  CONCAT: (a) => a.map(aTexto).join(""),
  UPPER: (a) => aTexto(a[0]).toUpperCase(),
  LOWER: (a) => aTexto(a[0]).toLowerCase(),
  PROPER: (a) =>
    aTexto(a[0])
      .toLowerCase()
      .replace(
        /(^|[^a-záéíóúñ])([a-záéíóúñ])/g,
        (_m, p, l) => p + l.toUpperCase(),
      ),
  TRIM: (a) => aTexto(a[0]).trim().replace(/ +/g, " "),
  LEN: (a) => aTexto(a[0]).length,
  LEFT: (a) => aTexto(a[0]).slice(0, a.length > 1 ? Number(aNumero(a[1])) : 1),
  RIGHT: (a) => {
    const t = aTexto(a[0]);
    const n = a.length > 1 ? Number(aNumero(a[1])) : 1;
    return n <= 0 ? "" : t.slice(-n);
  },
  MID: (a) =>
    aTexto(a[0]).substr(
      Math.max(0, Number(aNumero(a[1])) - 1),
      Math.max(0, Number(aNumero(a[2]))),
    ),
  REPT: (a) =>
    aTexto(a[0]).repeat(Math.max(0, Math.floor(Number(aNumero(a[1]))))),
  SUBSTITUTE: (a) => aTexto(a[0]).split(aTexto(a[1])).join(aTexto(a[2])),
  VALUE: (a) => aNumero(a[0]) as Valor,
  TODAY: () => {
    const h = new Date();
    return { fecha: serial(h.getFullYear(), h.getMonth() + 1, h.getDate()) };
  },
  DATE: (a) => {
    const [y, m, d] = a.map(aNumero);
    if ([y, m, d].some((x) => typeof x !== "number")) return ERR("#¡VALOR!");
    let anio = Math.floor(y as number);
    if (anio < 1900) anio += 1900;
    return {
      fecha: Math.round(
        (Date.UTC(anio, Math.floor(m as number) - 1, Math.floor(d as number)) -
          Date.UTC(1899, 11, 30)) /
          86400000,
      ),
    };
  },
  YEAR: (a) => parteFecha(a[0], (f) => f.a),
  MONTH: (a) => parteFecha(a[0], (f) => f.m),
  DAY: (a) => parteFecha(a[0], (f) => f.d),
  WEEKDAY: (a) => {
    const tipo = a.length > 1 ? Number(aNumero(a[1])) : 1;
    return parteFecha(a[0], (f) =>
      tipo === 2
        ? ((f.sem + 6) % 7) + 1
        : tipo === 3
          ? (f.sem + 6) % 7
          : f.sem + 1,
    );
  },
  EDATE: (a) => {
    const s = aFecha(a[0]);
    const n = aNumero(a[1]);
    if (typeof s !== "number" || typeof n !== "number") return ERR("#¡VALOR!");
    const f = desdeSerial(s);
    const total = f.m - 1 + Math.trunc(n);
    const anio = f.a + Math.floor(total / 12);
    const mes = (((total % 12) + 12) % 12) + 1;
    const dia = Math.min(f.d, new Date(Date.UTC(anio, mes, 0)).getUTCDate());
    return { fecha: serial(anio, mes, dia) };
  },
  EOMONTH: (a) => {
    const s = aFecha(a[0]);
    const n = aNumero(a[1]);
    if (typeof s !== "number" || typeof n !== "number") return ERR("#¡VALOR!");
    const f = desdeSerial(s);
    const total = f.m - 1 + Math.trunc(n);
    const anio = f.a + Math.floor(total / 12);
    const mes = (((total % 12) + 12) % 12) + 1;
    return {
      fecha: serial(anio, mes, new Date(Date.UTC(anio, mes, 0)).getUTCDate()),
    };
  },
  DAYS: (a) => {
    const f = aFecha(a[0]);
    const i = aFecha(a[1]);
    return typeof f === "number" && typeof i === "number"
      ? Math.floor(f) - Math.floor(i)
      : ERR("#¡VALOR!");
  },
  DATEVALUE: (a) => {
    const f = typeof a[0] === "string" ? textoAFecha(a[0]) : null;
    return f == null ? ERR("#¡VALOR!") : { fecha: f };
  },
  DATEDIF: (a) => {
    const i = aFecha(a[0]);
    const f = aFecha(a[1]);
    const u = aTexto(a[2] ?? "").toUpperCase();
    if (typeof i !== "number" || typeof f !== "number") return ERR("#¡VALOR!");
    if (f < i) return ERR("#¡NUM!");
    const A = desdeSerial(i);
    const B = desdeSerial(f);
    let meses = (B.a - A.a) * 12 + (B.m - A.m);
    if (B.d < A.d) meses--;
    if (u === "D") return f - i;
    if (u === "M") return meses;
    if (u === "Y") return Math.floor(meses / 12);
    if (u === "YM") return meses % 12;
    return ERR("#¡NUM!");
  },
};

function numeros(a: Valor[], fn: (xs: number[]) => number): Valor {
  const xs: number[] = [];
  for (const v of a) {
    if (esError(v)) return v;
    if (typeof v === "string") {
      const n = aNumero(v);
      if (typeof n !== "number") return n;
      xs.push(n);
    } else if (esFecha(v)) xs.push(v.fecha);
    else if (typeof v === "boolean") xs.push(v ? 1 : 0);
    else xs.push(v);
  }
  const r = fn(xs);
  return Number.isNaN(r) ? ERR("#¡DIV/0!") : r;
}
function num1(a: Valor[], fn: (x: number) => number): Valor {
  const x = aNumero(a[0] ?? 0);
  if (typeof x !== "number") return x;
  const r = fn(x);
  return Number.isNaN(r) ? ERR("#¡NUM!") : r;
}
function num2(
  a: Valor[],
  fn: (x: number, y: number) => number,
  defecto?: number,
): Valor {
  const x = aNumero(a[0] ?? 0);
  const y = a.length > 1 ? aNumero(a[1]) : (defecto ?? 0);
  if (typeof x !== "number") return x;
  if (typeof y !== "number") return y;
  const r = fn(x, y);
  return Number.isNaN(r) ? ERR("#¡NUM!") : r;
}
function logicos(a: Valor[], fn: (xs: boolean[]) => boolean): Valor {
  const xs: boolean[] = [];
  for (const v of a) {
    const b = aLogico(v);
    if (typeof b !== "boolean") return b;
    xs.push(b);
  }
  return fn(xs);
}
function parteFecha(
  v: Valor | undefined,
  fn: (f: ReturnType<typeof desdeSerial>) => number,
): Valor {
  if (v === undefined) return ERR("#¡VALOR!");
  const s = aFecha(v);
  if (typeof s !== "number") return s;
  if (s < 0) return ERR("#¡NUM!");
  return fn(desdeSerial(s));
}

class NoSeCalcula extends Error {}

function calcular(n: Nodo): Valor {
  switch (n.k) {
    case "num":
      return n.v;
    case "str":
      return n.v;
    case "bool":
      return n.v;
    case "err":
      return ERR(n.v);
    case "vacio":
      return "";
    case "ref":
    case "nombre":
    case "matriz":
      throw new NoSeCalcula();
    case "un": {
      const v = calcular(n.a);
      if (n.op === "@" || n.op === "+") return v;
      const x = aNumero(v);
      if (typeof x !== "number") return x;
      return n.op === "%" ? x / 100 : -x;
    }
    case "op": {
      const a = calcular(n.a);
      const b = calcular(n.b);
      if (esError(a)) return a;
      if (esError(b)) return b;
      if (n.op === "&") return aTexto(a) + aTexto(b);
      if (["=", "<>", "<", ">", "<=", ">="].includes(n.op)) {
        const comp =
          typeof a === "string" && typeof b === "string"
            ? a.toLowerCase().localeCompare(b.toLowerCase())
            : Number(aNumero(a)) - Number(aNumero(b));
        return n.op === "="
          ? comp === 0
          : n.op === "<>"
            ? comp !== 0
            : n.op === "<"
              ? comp < 0
              : n.op === ">"
                ? comp > 0
                : n.op === "<="
                  ? comp <= 0
                  : comp >= 0;
      }
      const x = aNumero(a);
      const y = aNumero(b);
      if (typeof x !== "number") return x;
      if (typeof y !== "number") return y;
      const r =
        n.op === "+"
          ? x + y
          : n.op === "-"
            ? x - y
            : n.op === "*"
              ? x * y
              : n.op === "/"
                ? y === 0
                  ? NaN
                  : x / y
                : Math.pow(x, y);
      if (Number.isNaN(r)) return ERR(n.op === "/" ? "#¡DIV/0!" : "#¡NUM!");
      // una fecha más o menos días sigue siendo fecha
      if (
        (n.op === "+" || n.op === "-") &&
        (esFecha(a) !== esFecha(b) || (esFecha(a) && n.op === "+"))
      )
        return { fecha: r };
      return r;
    }
    case "func": {
      if (!n.fn) return ERR("#¿NOMBRE?");
      const f = CALC[n.fn.en];
      if (!f) throw new NoSeCalcula();
      if (n.fn.en === "IF") {
        // como Excel: solo calcula la rama que corresponde
        const c = aLogico(calcular(n.args[0] ?? { k: "bool", v: false }));
        if (typeof c !== "boolean") return c;
        return c
          ? calcular(n.args[1] ?? { k: "num", v: 0, txt: "0" })
          : n.args.length > 2
            ? calcular(n.args[2])
            : false;
      }
      if (n.fn.en === "IFERROR") {
        const v = calcular(n.args[0]);
        return esError(v) ? calcular(n.args[1]) : v;
      }
      return f(n.args.map(calcular));
    }
  }
}

const fechaTexto = (s: number) => {
  const f = desdeSerial(s);
  return `${String(f.d).padStart(2, "0")}/${String(f.m).padStart(2, "0")}/${f.a}`;
};
/** El resultado como lo mostraría Excel. dec: el separador decimal (',' si la fórmula usa ';'). */
function mostrar(v: Valor, dec: string): string {
  if (esError(v)) return v.error;
  if (esFecha(v)) return fechaTexto(v.fecha);
  if (typeof v === "boolean") return v ? "VERDADERO" : "FALSO";
  if (typeof v === "number") return formatoNumero(v).replace(".", dec);
  return v === "" ? "un texto vacío" : `«${v}» (texto)`;
}

// ───────────────────────── Explicar en palabras ─────────────────────────

const OPS: Record<string, string> = {
  "+": "más",
  "-": "menos",
  "*": "por",
  "/": "entre",
  "^": "elevado a",
  "&": "unido a",
  "=": "es igual a",
  "<>": "es distinto de",
  "<": "es menor que",
  ">": "es mayor que",
  "<=": "es menor o igual que",
  ">=": "es mayor o igual que",
};

function refEnPalabras(r: string): string {
  const i = r.lastIndexOf("!");
  const hoja =
    i >= 0 ? r.slice(0, i).replace(/^'|'$/g, "").replace(/''/g, "'") : "";
  const celdas = i >= 0 ? r.slice(i + 1) : r;
  const fijo = celdas.includes("$") ? " (fija con $)" : "";
  const limpio = celdas.replace(/\$/g, "");
  const que = /\[/.test(limpio)
    ? `la columna ${limpio}`
    : limpio.includes(":")
      ? `el rango ${limpio}`
      : `la celda ${limpio}`;
  return `${que}${fijo}${hoja ? ` de la hoja «${hoja}»` : ""}`;
}

function decir(n: Nodo): string {
  switch (n.k) {
    case "num":
      return n.txt;
    case "str":
      return n.v === "" ? 'un texto vacío ("")' : `«${n.v}»`;
    case "bool":
      return n.v ? "VERDADERO" : "FALSO";
    case "ref":
      return refEnPalabras(n.v);
    case "nombre":
      return `el nombre «${n.v}»`;
    case "err":
      return `el error ${n.v}`;
    case "matriz":
      return `la lista ${n.v}`;
    case "vacio":
      return "nada (dato vacío)";
    case "un":
      return n.op === "-"
        ? `menos ${decir(n.a)}`
        : n.op === "%"
          ? `${decir(n.a)} por ciento`
          : decir(n.a);
    case "op": {
      // los paréntesis importan: (1 + 2) × 3 no es 1 + 2 × 3
      const p = PRECEDENCIA[n.op] ?? 0;
      const lado = (x: Nodo, der: boolean) => {
        const q = x.k === "op" ? (PRECEDENCIA[x.op] ?? 0) : 9;
        return q < p || (der && q === p && n.op !== "+" && n.op !== "*")
          ? `(${decir(x)})`
          : decir(x);
      };
      return `${lado(n.a, false)} ${OPS[n.op] ?? n.op} ${lado(n.b, true)}`;
    }
    case "func":
      return decirFuncion(n);
  }
}

const lista = (xs: Nodo[], y = "y") => {
  const p = xs.map(decir);
  return p.length <= 1
    ? (p[0] ?? "nada")
    : `${p.slice(0, -1).join(", ")} ${y} ${p[p.length - 1]}`;
};

/** Una condición dentro de SI: «se cumplen las dos: …» en vez de «VERDADERO si …». */
function condicion(n?: Nodo): string {
  if (!n) return "…";
  if (n.k === "func" && n.fn?.en === "AND")
    return `se cumple${n.args.length > 1 ? "n" : ""} ${n.args.length === 2 ? "las dos" : n.args.length > 2 ? "todas" : ""} (${lista(n.args)})`.replace(
      "  ",
      " ",
    );
  if (n.k === "func" && n.fn?.en === "OR")
    return `se cumple al menos una (${lista(n.args, "o")})`;
  if (n.k === "func" && n.fn?.en === "NOT")
    return `no se cumple que ${condicion(n.args[0])}`;
  return decir(n);
}

/** Arregla «de el» → «del» y «a el» → «al». */
const pulir = (s: string) =>
  s.replace(/\bde el\b/g, "del").replace(/\ba el\b/g, "al");

function decirFuncion(n: Extract<Nodo, { k: "func" }>): string {
  const a = n.args;
  const d = (i: number) => (a[i] ? decir(a[i]) : "…");
  switch (n.fn?.en) {
    case "SUM":
      return `la suma de ${lista(a)}`;
    case "AVERAGE":
      return `el promedio de ${lista(a)}`;
    case "MAX":
      return `el valor más alto de ${lista(a)}`;
    case "MIN":
      return `el valor más bajo de ${lista(a)}`;
    case "COUNT":
      return `cuántos números hay en ${lista(a)}`;
    case "COUNTA":
      return `cuántas celdas no vacías hay en ${lista(a)}`;
    case "COUNTIF":
      return `cuántas celdas de ${d(0)} cumplen ${d(1)}`;
    case "SUMIF":
      return `la suma de ${a[2] ? d(2) : d(0)} en las filas donde ${d(0)} cumple ${d(1)}`;
    case "AVERAGEIF":
      return `el promedio de ${a[2] ? d(2) : d(0)} donde ${d(0)} cumple ${d(1)}`;
    case "IF":
      return `si ${condicion(a[0])}, entonces ${d(1)}; si no, ${a.length > 2 ? d(2) : "FALSO"}`;
    case "IFS": {
      const pares: string[] = [];
      for (let i = 0; i + 1 < a.length; i += 2)
        pares.push(
          a[i].k === "bool" && (a[i] as { v: boolean }).v
            ? `en cualquier otro caso, ${d(i + 1)}`
            : `si ${condicion(a[i])}, ${d(i + 1)}`,
        );
      return pares.join("; ");
    }
    case "IFERROR":
      return `${d(0)}, y si eso da error, ${d(1)}`;
    case "AND":
      return `VERDADERO si se cumplen todas: ${lista(a)}`;
    case "OR":
      return `VERDADERO si se cumple al menos una: ${lista(a)}`;
    case "NOT":
      return `lo contrario de ${d(0)}`;
    case "ROUND":
      return `${d(0)} redondeado a ${d(1)} decimales`;
    case "ROUNDUP":
      return `${d(0)} redondeado hacia arriba a ${d(1)} decimales`;
    case "ROUNDDOWN":
      return `${d(0)} redondeado hacia abajo a ${d(1)} decimales`;
    case "TODAY":
      return "la fecha de hoy (cambia cada día)";
    case "NOW":
      return "la fecha y hora de este momento";
    case "DATE":
      return `la fecha del día ${d(2)}, mes ${d(1)} y año ${d(0)}`;
    case "YEAR":
      return `el año de ${d(0)}`;
    case "MONTH":
      return `el número de mes (1 a 12) de ${d(0)}`;
    case "DAY":
      return `el día del mes de ${d(0)}`;
    case "WEEKDAY":
      return `el día de la semana de ${d(0)} como número${a[1] && decir(a[1]) === "2" ? " (lunes = 1)" : " (domingo = 1)"}`;
    case "EDATE":
      return `la fecha ${d(1)} meses después de ${d(0)}`;
    case "EOMONTH":
      return `el último día del mes que queda ${d(1)} meses después de ${d(0)}`;
    case "DATEDIF":
      return `el tiempo entre ${d(0)} y ${d(1)} en ${unidadDatedif(a[2])}`;
    case "DAYS":
      return `los días que hay desde ${d(1)} hasta ${d(0)}`;
    case "NETWORKDAYS":
      return `los días laborables (lunes a viernes) entre ${d(0)} y ${d(1)}${a[2] ? `, sin contar los feriados de ${d(2)}` : ""}`;
    case "VLOOKUP":
      return `busca ${d(0)} en la primera columna de ${d(1)} y devuelve lo que está en la columna ${d(2)} de esa fila${a[3] && /FALS|^0$/i.test(decir(a[3])) ? " (coincidencia exacta)" : a[3] ? "" : " (coincidencia aproximada: pon FALSO al final para la exacta)"}`;
    case "XLOOKUP":
      return `busca ${d(0)} en ${d(1)} y devuelve lo que está en la misma posición de ${d(2)}${a[3] ? `; si no lo encuentra, ${d(3)}` : ""}`;
    case "MATCH":
      return `la posición de ${d(0)} dentro de ${d(1)}`;
    case "INDEX":
      return `el valor de ${d(0)} en la fila ${d(1)}${a[2] ? ` y la columna ${d(2)}` : ""}`;
    case "CONCATENATE":
    case "CONCAT":
      return `une ${lista(a)} en un solo texto`;
    case "TEXTJOIN":
      return `une ${lista(a.slice(2))} separando con ${d(0)}`;
    case "LEFT":
      return `los primeros ${a[1] ? d(1) : "1"} caracteres de ${d(0)}`;
    case "RIGHT":
      return `los últimos ${a[1] ? d(1) : "1"} caracteres de ${d(0)}`;
    case "MID":
      return `${d(2)} caracteres de ${d(0)}, desde la posición ${d(1)}`;
    case "LEN":
      return `cuántos caracteres tiene ${d(0)}`;
    case "UPPER":
      return `${d(0)} en MAYÚSCULAS`;
    case "LOWER":
      return `${d(0)} en minúsculas`;
    case "TRIM":
      return `${d(0)} sin espacios de sobra`;
    case "TEXT":
      return `${d(0)} escrito como texto con el formato ${d(1)}`;
    case "SUMPRODUCT":
      return `la suma de los productos de ${lista(a)} (fila por fila)`;
    case "SUMIFS":
      return `la suma de ${d(0)} en las filas que cumplen todas las condiciones`;
    case "COUNTIFS":
      return "cuántas filas cumplen todas las condiciones";
    default: {
      if (!n.fn)
        return `${n.nombre.toUpperCase()}(${a.map(decir).join(", ")}) (función que no conozco)`;
      const desc = n.fn.desc.replace(/\.$/, "");
      return `${nombreDe(n)}: ${desc.charAt(0).toLowerCase() + desc.slice(1)}${a.length ? `, con ${lista(a)}` : ""}`;
    }
  }
}

function unidadDatedif(n?: Nodo): string {
  const u = n?.k === "str" ? n.v.toUpperCase() : "";
  return u === "Y"
    ? "años completos"
    : u === "M"
      ? "meses completos"
      : u === "D"
        ? "días"
        : u === "YM"
          ? "meses (sin contar los años)"
          : u === "MD"
            ? "días (sin contar meses ni años)"
            : u === "YD"
              ? "días (sin contar los años)"
              : "la unidad indicada";
}

const nombreDe = (n: Extract<Nodo, { k: "func" }>) => n.nombre.toUpperCase();

/** Ejemplo para funciones de un dato que dependen de una celda. */
const EJEMPLOS: Record<string, [string, string]> = {
  YEAR: ["11/12/2026", "2026"],
  MONTH: ["11/12/2026", "12"],
  DAY: ["11/12/2026", "11"],
  WEEKDAY: ["11/12/2026 (viernes)", "6"],
  LEN: ["Lima", "4"],
  UPPER: ["lima", "LIMA"],
  LOWER: ["LIMA", "lima"],
  PROPER: ["josé pérez", "José Pérez"],
  TRIM: ["  Ana   Paz ", "Ana Paz"],
  INT: ["8,75", "8"],
  ABS: ["-15", "15"],
  SQRT: ["81", "9"],
  DATEVALUE: ["11/12/2026", "11/12/2026 (como fecha)"],
};

function funcionesUsadas(
  n: Nodo,
  out: Map<string, ExplicacionFormula["funciones"][number]>,
  sep: string,
) {
  if (n.k === "func") {
    if (n.fn && !out.has(n.fn.en)) {
      const usaEs = sinTildes(n.nombre.toUpperCase()) === sinTildes(n.fn.es);
      const nombre = usaEs ? n.fn.es : n.fn.en;
      const alterno =
        n.fn.en !== n.fn.es ? (usaEs ? n.fn.en : n.fn.es) : undefined;
      out.set(n.fn.en, {
        nombre,
        alterno,
        idiomaAlterno: alterno ? (usaEs ? "inglés" : "español") : undefined,
        sintaxis: `${nombre}(${sep === ";" ? n.fn.args.replace(/, /g, "; ") : n.fn.args})`,
        desc: n.fn.desc,
      });
    }
    n.args.forEach((a) => funcionesUsadas(a, out, sep));
  } else if (n.k === "op") {
    funcionesUsadas(n.a, out, sep);
    funcionesUsadas(n.b, out, sep);
  } else if (n.k === "un") funcionesUsadas(n.a, out, sep);
}

function primeraLetra(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Explica una fórmula suelta (con o sin el = inicial). */
export function explicarFormula(
  formula: string,
): Omit<ExplicacionFormula, "linea"> | null {
  const f = formula.trim();
  if (!f) return null;
  const conIgual = f.startsWith("=");
  const sep = separadorDe(f);
  const d: Diagnostico[] = [];
  const toks = tokenizar(f, sep, d, conIgual ? 1 : 0);
  if (!toks.length) return null;
  let raiz: Nodo;
  try {
    raiz = leer(toks, sep);
  } catch {
    return null;
  }
  const funciones = new Map<string, ExplicacionFormula["funciones"][number]>();
  funcionesUsadas(raiz, funciones, sep);
  let explicacion: string;
  if (raiz.k === "func" && (raiz.fn?.en === "IF" || raiz.fn?.en === "IFS"))
    explicacion = `${primeraLetra(decir(raiz))}.`;
  else if (
    raiz.k === "func" &&
    ["VLOOKUP", "XLOOKUP", "CONCATENATE", "CONCAT", "TEXTJOIN"].includes(
      raiz.fn?.en ?? "",
    )
  )
    explicacion = `${primeraLetra(decir(raiz))}.`;
  else if (
    raiz.k === "op" &&
    ["=", "<>", "<", ">", "<=", ">="].includes(raiz.op)
  )
    explicacion = `Dice VERDADERO si ${decir(raiz)}; si no, FALSO.`;
  else explicacion = `Da ${decir(raiz)}.`;
  let resultado: string | undefined;
  let ejemplo: string | undefined;
  try {
    resultado = mostrar(calcular(raiz), sep === ";" ? "," : ".");
  } catch (e) {
    if (!(e instanceof NoSeCalcula)) throw e;
    const refs = new Set<string>();
    const juntar = (n: Nodo) => {
      if (n.k === "ref") refs.add(n.v);
      else if (n.k === "func") n.args.forEach(juntar);
      else if (n.k === "op") {
        juntar(n.a);
        juntar(n.b);
      } else if (n.k === "un") juntar(n.a);
    };
    juntar(raiz);
    const ej =
      raiz.k === "func" &&
      raiz.fn &&
      raiz.args.length === 1 &&
      raiz.args[0].k === "ref"
        ? EJEMPLOS[raiz.fn.en]
        : undefined;
    if (ej && raiz.k === "func" && raiz.args[0].k === "ref")
      ejemplo = `Por ejemplo, si ${raiz.args[0].v} tiene ${ej[0]}, el resultado es ${ej[1]}.`;
    else if (refs.size)
      ejemplo = `El resultado depende de lo que haya en ${[...refs].slice(0, 4).join(", ")}${refs.size > 4 ? "…" : ""}.`;
  }
  return {
    formula: f,
    explicacion: pulir(explicacion),
    resultado,
    ejemplo,
    funciones: [...funciones.values()],
  };
}

/** Explica cada fórmula del bloque. */
export function explicarExcel(texto: string): ExplicacionFormula[] {
  const out: ExplicacionFormula[] = [];
  for (const [a, b] of formulas(texto).slice(0, 30)) {
    const e = explicarFormula(texto.slice(a, b));
    if (e) out.push({ ...e, linea: texto.slice(0, a).split("\n").length });
  }
  return out;
}

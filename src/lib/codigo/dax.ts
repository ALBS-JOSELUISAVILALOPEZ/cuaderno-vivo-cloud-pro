import type { Diagnostico, Sugerencia } from "./tipos";
import { analizarLexico, comillasTipograficas, parecido } from "./comun";
import {
  FUNCIONES_DAX,
  funcionDax,
  funcionExcel,
  PALABRAS_DAX,
  type FuncionDax,
} from "./catalogo";

/**
 * Revisa medidas y expresiones DAX (Power BI, Power Pivot). Un bloque puede tener varias medidas,
 * cada una con la forma «Nombre = expresión» (o «:=»).
 */
type Tipo =
  | "num"
  | "str"
  | "ref"
  | "id"
  | "func"
  | "op"
  | "sep"
  | "abre"
  | "cierra"
  | "llave"
  | "var"
  | "return";
interface Tok {
  t: Tipo;
  v: string;
  a: number;
  b: number;
}

const MALOS: Record<string, [string, string, string]> = {
  "!=": ["<>", "«!=» no existe en DAX.", "En DAX «distinto de» se escribe <>."],
  "=>": [
    ">=",
    "«=>» está al revés.",
    "Primero va el signo y después el igual: >=.",
  ],
  "=<": [
    "<=",
    "«=<» está al revés.",
    "Primero va el signo y después el igual: <=.",
  ],
  "><": ["<>", "«><» está al revés.", "«Distinto de» se escribe <>."],
};

const CLAVES_CONSULTA =
  /^(EVALUATE|DEFINE|MEASURE|ORDER|BY|START|AT|ASC|DESC|COLUMN|TABLE)$/i;

interface Medida {
  desde: number;
  hasta: number;
}

function lineas(t: string): [number, number][] {
  const out: [number, number][] = [];
  let ini = 0;
  for (let i = 0; i <= t.length; i++)
    if (i === t.length || t[i] === "\n") {
      out.push([ini, i]);
      ini = i + 1;
    }
  return out;
}

/** Separa el bloque en medidas (la parte después de cada «Nombre =»). */
function medidas(texto: string, limpio: string, d: Diagnostico[]): Medida[] {
  if (/^\s*(EVALUATE|DEFINE)\b/im.test(limpio))
    return [{ desde: 0, hasta: texto.length }];
  const out: Medida[] = [];
  let prof = 0;
  let previa = "";
  for (const [a, b] of lineas(texto)) {
    const l = limpio.slice(a, b);
    const t = l.trim();
    if (prof === 0 && t) {
      const cab = l.match(
        /^(\s*)([^=()[\]{}"\n]*?(?:'[^'\n]*'|[\w ]*)?(?:\[[^\]\n]*\])?)\s*(:?=)(?!=)/,
      );
      const nombre = cab?.[2]?.trim() ?? "";
      const sigue = /(\b(VAR|RETURN|IN|NOT)|[-+*/^&,(=<>|])\s*$/i.test(previa);
      if (
        cab &&
        !sigue &&
        !/^(VAR|RETURN)\b/i.test(nombre) &&
        !/[<>!]$/.test(nombre)
      ) {
        if (out.length) out[out.length - 1].hasta = a;
        if (!nombre)
          d.push({
            desde: a + cab[1].length,
            hasta: a + cab[0].length,
            severidad: "error",
            que: "Falta el nombre de la medida antes del =.",
            porque:
              "En Power BI cada medida se escribe «Nombre = expresión»; sin nombre no se puede crear.",
            como: "Total Ventas = SUM(Ventas[Monto])",
            hacer: "Escribe el nombre de la medida antes del =.",
          });
        out.push({ desde: a + cab[0].length, hasta: texto.length });
      } else if (!out.length) out.push({ desde: a, hasta: texto.length });
    }
    for (const c of l) {
      if (c === "(" || c === "{") prof++;
      else if (c === ")" || c === "}") prof = Math.max(0, prof - 1);
    }
    if (t) previa = t;
  }
  return out;
}

function tokenizar(
  texto: string,
  limpio: string,
  a: number,
  b: number,
  d: Diagnostico[],
): Tok[] {
  const toks: Tok[] = [];
  let i = a;
  const push = (t: Tipo, v: string, desde: number) =>
    toks.push({ t, v, a: desde, b: desde + v.length });
  while (i < b) {
    const c = limpio[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '"') {
      const fin = limpio.indexOf('"', i + 1);
      const j = fin < 0 || fin >= b ? b : fin + 1;
      push("str", texto.slice(i, j), i);
      i = j;
      continue;
    }
    if (c === "'" || c === "[") {
      // 'Tabla'[Columna], Tabla[Columna] o [Medida]
      let j = i;
      if (c === "'") {
        const fin = limpio.indexOf("'", i + 1);
        j = fin < 0 || fin >= b ? b : fin + 1;
      }
      if (limpio[j] === "[") {
        const fin = limpio.indexOf("]", j);
        j = fin < 0 || fin >= b ? b : fin + 1;
      }
      push("ref", texto.slice(i, j), i);
      i = j;
      continue;
    }
    if (/\d/.test(c) || (c === "." && /\d/.test(limpio[i + 1] ?? ""))) {
      const m = limpio
        .slice(i, b)
        .match(/^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/);
      const v = m ? m[0] : c;
      push("num", v, i);
      i += v.length;
      continue;
    }
    if (/[A-Za-z_À-ÿ]/.test(c)) {
      const m = limpio.slice(i, b).match(/^[A-Za-z_À-ÿ][\wÀ-ÿ.]*/)!;
      const v = m[0];
      let j = i + v.length;
      if (limpio[j] === "[") {
        const fin = limpio.indexOf("]", j);
        j = fin < 0 || fin >= b ? b : fin + 1;
        push("ref", texto.slice(i, j), i);
        i = j;
        continue;
      }
      let k = j;
      while (limpio[k] === " " || limpio[k] === "\t" || limpio[k] === "\n") k++;
      const up = v.toUpperCase();
      if (limpio[k] === "(" && up !== "IN" && up !== "RETURN" && up !== "VAR")
        push("func", v, i);
      else if (up === "VAR") push("var", v, i);
      else if (up === "RETURN") push("return", v, i);
      else if (up === "IN" || up === "NOT" || up === "AND" || up === "OR")
        push("op", v, i);
      else push("id", v, i);
      i = j;
      continue;
    }
    const dos = limpio.slice(i, i + 2);
    if (MALOS[dos]) {
      const [bueno, que, porque] = MALOS[dos];
      d.push({
        desde: i,
        hasta: i + 2,
        severidad: "error",
        que,
        porque,
        como: `Ejemplo: IF([Ventas] ${bueno} 0, "Sí", "No")`,
        hacer: `Cambia «${dos}» por ${bueno}.`,
      });
      push("op", dos, i);
      i += 2;
      continue;
    }
    if (["==", "<>", "<=", ">=", "&&", "||"].includes(dos)) {
      push("op", dos, i);
      i += 2;
      continue;
    }
    if ("+-*/^&=<>".includes(c)) {
      push("op", c, i);
      i++;
      continue;
    }
    if (c === "," || c === ";") {
      push("sep", c, i);
      i++;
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
      const fin = limpio.indexOf("}", i);
      const j = fin < 0 || fin >= b ? b : fin + 1;
      push("llave", texto.slice(i, j), i);
      i = j;
      continue;
    }
    if (!"“”‘’«»}".includes(c))
      d.push({
        desde: i,
        hasta: i + 1,
        severidad: "error",
        que: `DAX no entiende el carácter «${c}».`,
        porque:
          "Fuera de las comillas, DAX solo admite funciones, columnas Tabla[Columna], medidas [Medida], números, operadores y comas.",
        como: "Margen = DIVIDE([Utilidad], [Ventas])",
        hacer:
          "Bórralo, o si es parte de un texto, pon el texto entre comillas dobles.",
      });
    i++;
  }
  return toks;
}

interface Marco {
  fn?: FuncionDax;
  tok?: Tok;
  args: number;
  vacio: boolean;
  var?: Tok;
  abre?: Tok;
}

function revisar(toks: Tok[], d: Diagnostico[]) {
  const marcos: Marco[] = [{ args: 1, vacio: true }];
  let prev: "inicio" | "valor" | "op" = "inicio";
  let ultimoOp: Tok | null = null;
  let ultimo: Tok | null = null;
  const sinValor = (op: Tok): Diagnostico => ({
    desde: op.a,
    hasta: op.b,
    severidad: "error",
    que: `Después de «${op.v}» falta un valor.`,
    porque: `«${op.v}» necesita algo a su derecha.`,
    como:
      op.t === "var"
        ? "VAR Total = SUM(Ventas[Monto])"
        : `[Ventas] ${op.v} 100`,
    hacer: `Escribe lo que sigue a «${op.v}» o bórralo.`,
  });
  const valor = (t: Tok) => {
    if (prev === "valor" && ultimo)
      d.push({
        desde: ultimo.a,
        hasta: t.b,
        severidad: "error",
        que: `Entre «${ultimo.v}» y «${t.v}» falta un operador o una coma.`,
        porque: "DAX no sabe qué hacer con dos valores seguidos.",
        como: `${ultimo.v} + ${t.v}   o   SUMX(${ultimo.v}, ${t.v})`,
        hacer:
          "Escribe el operador (+ - * / & && ||) o la coma que los separa.",
      });
    marcos[marcos.length - 1].vacio = false;
    prev = "valor";
    ultimo = t;
  };
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    const m = marcos[marcos.length - 1];
    switch (t.t) {
      case "num":
      case "str":
      case "ref":
      case "llave":
        valor(t);
        break;
      case "id": {
        const up = t.v.toUpperCase();
        if (CLAVES_CONSULTA.test(up)) {
          prev = up === "ASC" || up === "DESC" ? "valor" : "inicio";
          break;
        }
        if (up === "VERDADERO" || up === "FALSO")
          d.push({
            desde: t.a,
            hasta: t.b,
            severidad: "error",
            que: `En DAX no existe ${up}.`,
            porque: "DAX va siempre en inglés.",
            como: up === "VERDADERO" ? "TRUE()" : "FALSE()",
            hacer: `Cambia ${t.v} por ${up === "VERDADERO" ? "TRUE()" : "FALSE()"}.`,
          });
        else if (/^[A-Z]{1,3}\d+$/i.test(t.v))
          d.push({
            desde: t.a,
            hasta: t.b,
            severidad: "aviso",
            que: `«${t.v}» parece una celda de Excel.`,
            porque: "DAX no trabaja con celdas sino con columnas y medidas.",
            como: "Ventas[Monto]  ·  'Tabla Planilla'[Sueldo]  ·  [Total Ventas]",
            hacer:
              "Escribe la columna como Tabla[Columna] o la medida como [Medida].",
          });
        valor(t);
        break;
      }
      case "func": {
        valor(t);
        const fn = funcionDax(t.v);
        if (!fn) noConocida(t, d);
        const abre = toks[k + 1];
        k++;
        marcos.push({ fn, tok: t, args: 1, vacio: true, abre });
        prev = "inicio";
        ultimo = null;
        break;
      }
      case "abre":
        valor(t);
        marcos.push({ args: 1, vacio: true, abre: t });
        prev = "inicio";
        ultimo = null;
        break;
      case "cierra": {
        if (prev === "op" && ultimoOp) d.push(sinValor(ultimoOp));
        if (m.var) d.push(sinReturn(m.var));
        if (marcos.length > 1) marcos.pop();
        if (m.fn && m.tok) {
          const n = m.vacio && m.args === 1 ? 0 : m.args;
          if (n < m.fn.min || (m.fn.max >= 0 && n > m.fn.max)) {
            const rango =
              m.fn.max < 0
                ? `al menos ${m.fn.min}`
                : m.fn.min === m.fn.max
                  ? `${m.fn.min}`
                  : `entre ${m.fn.min} y ${m.fn.max}`;
            d.push({
              desde: m.tok.a,
              hasta: m.tok.b,
              severidad: "error",
              que: `${m.fn.nombre} recibe ${rango} dato${m.fn.min === 1 && (m.fn.max === 1 || m.fn.max < 0) ? "" : "s"} y aquí hay ${n}.`,
              porque: `Cada función espera una cantidad de datos separados por comas. ${n < m.fn.min ? "Faltan datos." : "Sobran datos."}${m.fn.nombre === "AND" || m.fn.nombre === "OR" ? ` Para más de dos condiciones usa ${m.fn.nombre === "AND" ? "&&" : "||"}.` : ""}`,
              como: `Sintaxis: ${m.fn.nombre}(${m.fn.args}) — lo que va entre [ ] es opcional. ${m.fn.desc}`,
              hacer:
                n < m.fn.min
                  ? "Completa los datos que faltan, en el orden de la sintaxis."
                  : "Revisa las comas: quizá sobra una o cerraste un paréntesis tarde.",
            });
          }
        }
        prev = "valor";
        ultimo = m.tok
          ? { ...m.tok, v: `${m.tok.v}(…)`, b: t.b }
          : { ...t, v: "(…)" };
        break;
      }
      case "sep":
        if (prev === "op" && ultimoOp) d.push(sinValor(ultimoOp));
        if (m.var) {
          d.push(sinReturn(m.var));
          m.var = undefined;
        }
        if (marcos.length === 1)
          d.push({
            desde: t.a,
            hasta: t.b,
            severidad: "error",
            que: "Esta coma está fuera de una función.",
            porque:
              "La coma solo separa los datos dentro de los paréntesis de una función.",
            como: 'CALCULATE([Ventas], Ventas[Región] = "Lima")',
            hacer: "Revisa si cerraste un paréntesis antes de tiempo.",
          });
        m.args++;
        prev = "inicio";
        ultimo = null;
        break;
      case "var": {
        if (prev === "op" && ultimoOp) d.push(sinValor(ultimoOp));
        const nombre = toks[k + 1];
        if (!nombre || nombre.t !== "id") {
          d.push({
            desde: t.a,
            hasta: (nombre ?? t).b,
            severidad: "error",
            que: "Después de VAR va el nombre de la variable.",
            porque:
              "VAR guarda un resultado con un nombre para usarlo después de RETURN. El nombre va sin espacios, sin comillas y sin corchetes.",
            como: "VAR TotalVentas = SUM(Ventas[Monto])\nRETURN TotalVentas * 0.18",
            hacer: "Escribe un nombre de una sola palabra (puedes usar _).",
          });
        } else {
          k++;
          const igual = toks[k + 1];
          if (!igual || igual.v !== "=")
            d.push({
              desde: nombre.a,
              hasta: (igual ?? nombre).b,
              severidad: "error",
              que: `Después de «VAR ${nombre.v}» va el signo =.`,
              porque: "La variable se escribe «VAR nombre = cálculo».",
              como: `VAR ${nombre.v} = SUM(Ventas[Monto])`,
              hacer:
                "Escribe = después del nombre (si el nombre tiene espacios, únelos con _).",
            });
          else k++;
        }
        m.var = t;
        prev = "op";
        ultimoOp = t;
        ultimo = null;
        break;
      }
      case "return":
        if (prev === "op" && ultimoOp) d.push(sinValor(ultimoOp));
        if (!m.var)
          d.push({
            desde: t.a,
            hasta: t.b,
            severidad: "error",
            que: "RETURN sin VAR.",
            porque:
              "RETURN cierra un grupo de variables (VAR); si no hay VAR antes, sobra.",
            como: "VAR x = [Ventas]\nRETURN x * 2",
            hacer: "Borra RETURN o declara las variables con VAR antes.",
          });
        m.var = undefined;
        prev = "op";
        ultimoOp = t;
        ultimo = null;
        break;
      case "op": {
        const up = t.v.toUpperCase();
        if (prev !== "valor") {
          if (t.v === "-" || t.v === "+" || up === "NOT") {
            prev = "op";
            ultimoOp = t;
            break;
          }
          d.push({
            desde: t.a,
            hasta: t.b,
            severidad: "error",
            que: `Antes de «${t.v}» falta un valor.`,
            porque: `«${t.v}» opera entre dos valores.`,
            como: `[Ventas] ${t.v} 100`,
            hacer: `Escribe lo que va antes de «${t.v}» o bórralo.`,
          });
        }
        prev = "op";
        ultimoOp = t;
        break;
      }
    }
  }
  const raiz = marcos[0];
  if (prev === "op" && ultimoOp) d.push(sinValor(ultimoOp));
  if (raiz.var) d.push(sinReturn(raiz.var));
}

function sinReturn(v: Tok): Diagnostico {
  return {
    desde: v.a,
    hasta: v.b,
    severidad: "error",
    que: "Declaraste VAR pero falta RETURN.",
    porque:
      "Después de las variables, DAX necesita RETURN con el resultado final; sin él la medida no devuelve nada.",
    como: "VAR Ventas = SUM(Ventas[Monto])\nVAR Meta = 1000\nRETURN DIVIDE(Ventas, Meta)",
    hacer:
      "Agrega una línea RETURN con el cálculo final, después de la última VAR.",
  };
}

function noConocida(t: Tok, d: Diagnostico[]) {
  const ex = funcionExcel(t.v);
  if (ex && funcionDax(ex.en)) {
    d.push({
      desde: t.a,
      hasta: t.b,
      severidad: "error",
      que: `${t.v.toUpperCase()} es el nombre en español de Excel; en DAX se escribe ${ex.en}.`,
      porque:
        "DAX no se traduce: sus funciones van siempre en inglés, aunque Power BI esté en español.",
      como: `Sintaxis: ${ex.en}(${funcionDax(ex.en)!.args})`,
      hacer: `Cambia ${t.v} por ${ex.en}.`,
    });
    return;
  }
  const p = parecido(
    t.v.toUpperCase(),
    FUNCIONES_DAX.map((f) => f.nombre),
  );
  const tope = t.v.length <= 3 ? 1 : t.v.length <= 8 ? 2 : 3;
  if (p && p.dist <= tope) {
    const fn = funcionDax(p.nombre)!;
    d.push({
      desde: t.a,
      hasta: t.b,
      severidad: p.dist <= 1 ? "error" : "aviso",
      que: `No reconozco la función «${t.v}». ¿Quisiste decir ${p.nombre}?`,
      porque: `Si el nombre está mal escrito, Power BI marca la medida con error. ${p.nombre}: ${fn.desc}`,
      como: `Sintaxis: ${p.nombre}(${fn.args})`,
      hacer: `Cambia «${t.v}» por ${p.nombre}. Si «${t.v}» existe en tu versión de Power BI, ignora este aviso.`,
    });
  } else
    d.push({
      desde: t.a,
      hasta: t.b,
      severidad: "aviso",
      que: `No conozco la función «${t.v}».`,
      porque: "No está en la lista de funciones DAX que reviso (unas 150).",
      como: "Escribe las primeras letras para ver la lista de funciones con su sintaxis.",
      hacer:
        "Revisa cómo se escribe. Si existe en tu versión de Power BI, está bien.",
    });
}

export function verificarDax(texto: string): Diagnostico[] {
  const lex = analizarLexico(
    texto,
    {
      comillas: ['"', "'"],
      escape: "doble",
      lineaComentario: ["//", "--"],
      bloqueComentario: [["/*", "*/"]],
      pares: "(){}",
      delimitados: [["[", "]"]],
    },
    "DAX",
  );
  const d: Diagnostico[] = [
    ...lex.diagnosticos,
    ...comillasTipograficas(texto, "DAX"),
  ];
  const balanceado = !lex.diagnosticos.length;
  for (const m of medidas(texto, lex.limpio, d)) {
    const toks = tokenizar(texto, lex.limpio, m.desde, m.hasta, d);
    if (!toks.length) {
      d.push({
        desde: Math.max(0, m.desde - 1),
        hasta: Math.max(1, m.desde),
        severidad: "error",
        que: "La medida está vacía.",
        porque: "Después del = va el cálculo.",
        como: "Total Ventas = SUM(Ventas[Monto])",
        hacer: "Escribe la expresión después del =.",
      });
      continue;
    }
    if (balanceado) revisar(toks, d);
    else
      for (const t of toks)
        if (t.t === "func" && !funcionDax(t.v)) noConocida(t, d);
  }
  return d;
}

export function sugerirDax(prefijo: string): Sugerencia[] {
  const p = prefijo.toUpperCase();
  const fns = FUNCIONES_DAX.filter((f) => f.nombre.startsWith(p))
    .sort(
      (a, b) =>
        a.nombre.length - b.nombre.length || a.nombre.localeCompare(b.nombre),
    )
    .map((f) => ({
      texto: f.nombre,
      sintaxis: `${f.nombre}(${f.args})`,
      descripcion: f.desc,
      funcion: true,
    }));
  const claves = PALABRAS_DAX.filter((k) => k.startsWith(p) && k !== p).map(
    (k) => ({ texto: k }),
  );
  return [...claves, ...fns];
}

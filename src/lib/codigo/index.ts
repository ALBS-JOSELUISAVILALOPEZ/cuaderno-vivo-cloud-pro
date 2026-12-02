import type { Diagnostico, Sugerencia, Verificacion } from "./tipos";
import {
  analizarLexico,
  comillasTipograficas,
  ordenar,
  type ConfigLexico,
} from "./comun";
import { verificarExcel, sugerirExcel } from "./excel";
import { verificarDax, sugerirDax } from "./dax";
import { verificarPython } from "./python";
import { verificarJs } from "./js";
import { verificarCpp } from "./cpp";
import { verificarJson } from "./json";
import { verificarR } from "./r";
import { verificarSql } from "./sql";
import { verificarVba } from "./vba";
import { PALABRAS, funcionDax, funcionExcel, sinTildes } from "./catalogo";

export type { Diagnostico, Sugerencia, Verificacion } from "./tipos";
export {
  explicarExcel,
  explicarFormula,
  type ExplicacionFormula,
} from "./explicarExcel";

/** Lo que se revisa en cada lenguaje, dicho con honestidad: se revisa la escritura, no se ejecuta. */
export const ALCANCE: Record<string, string> = {
  excel:
    "Funciones de Excel en español e inglés (unas 200), cuántos datos recibe cada una, paréntesis, comillas, separadores, operadores (==, =>, !=, &&), celdas válidas, fechas escritas como texto y el = inicial. Además explica qué hace cada fórmula y, si solo usa valores escritos, da el resultado. No ve tus hojas.",
  dax: "Funciones DAX (unas 150) y cuántos datos reciben, VAR y RETURN, columnas Tabla[Columna], paréntesis, comillas y operadores. No ve tu modelo de datos.",
  python:
    "Dos puntos, sangría, paréntesis, comillas, print(), elif, == en condiciones, True/False/None y el resto de la sintaxis de Python 3. No ejecuta el código ni revisa que las variables existan.",
  typescript:
    "Sintaxis de TypeScript (llaves, paréntesis, comillas, puntos y comas, palabras clave). No revisa tipos ni ejecuta el código.",
  javascript:
    "Sintaxis de JavaScript (llaves, paréntesis, comillas, palabras clave, = en condiciones). No ejecuta el código.",
  json: "Que sea JSON válido: comillas dobles, comas, dos puntos, true/false/null, sin comentarios ni comas al final, claves repetidas.",
  cpp: "Sintaxis de C++: punto y coma, llaves, paréntesis, comillas, #include, std::, << y >>. No compila ni ejecuta.",
  r: "Paréntesis en if/for/while, == en condiciones, else en la línea correcta, TRUE/FALSE/NULL, comas entre valores, comillas.",
  sql: "Orden de las cláusulas, comas, GROUP BY/ORDER BY, JOIN con ON, IS NULL, agregados en WHERE, INSERT con columnas y valores, UPDATE/DELETE sin WHERE, comillas. No ve tus tablas ni ejecuta la consulta.",
  plsql:
    "Todo lo de SQL, más BEGIN/END, IF … THEN/END IF, LOOP/END LOOP, ELSIF y asignaciones con :=. No compila contra tu base de datos.",
  vbnet:
    "Bloques de VBA (Sub/End Sub, If/End If, For/Next, Do/Loop, With, Select Case), Then, Set para objetos, tipos mal escritos y operadores de otros lenguajes. No ejecuta la macro.",
  java: "Revisión básica: comillas, paréntesis, corchetes y llaves.",
  csharp: "Revisión básica: comillas, paréntesis, corchetes y llaves.",
  css: "Revisión básica: comillas, paréntesis y llaves.",
  bash: "Revisión básica: comillas y paréntesis.",
  xml: "Que cada etiqueta abierta se cierre en orden, y comillas en los atributos.",
};

/** Lenguajes que se revisan en detalle (aparecen en la ayuda). */
export const LENGUAJES_REVISADOS = [
  "excel",
  "dax",
  "python",
  "sql",
  "plsql",
  "typescript",
  "javascript",
  "json",
  "cpp",
  "r",
  "vbnet",
];

const BASICO: Record<string, ConfigLexico> = {
  java: {
    comillas: ['"', "'"],
    escape: "barra",
    lineaComentario: ["//"],
    bloqueComentario: [["/*", "*/"]],
  },
  csharp: {
    comillas: ['"', "'"],
    escape: "barra",
    lineaComentario: ["//"],
    bloqueComentario: [["/*", "*/"]],
  },
  css: {
    comillas: ['"', "'"],
    escape: "barra",
    bloqueComentario: [["/*", "*/"]],
  },
  bash: { comillas: ['"', "'"], escape: "barra", pares: "()" },
};

/**
 * Bash: en un case, cada opción termina en «)» sin «(» (cts) echo …). Se tapa ese «)» con un espacio
 * (mismo largo, así las posiciones no cambian) para que no cuente como paréntesis de más.
 */
export function taparCaseBash(texto: string): string {
  let dentro = 0;
  return texto
    .split("\n")
    .map((linea) => {
      if (/^\s*case\b.*\bin\s*(#.*)?$/.test(linea)) {
        dentro++;
        return linea;
      }
      if (dentro && /^\s*esac\b/.test(linea)) {
        dentro--;
        return linea;
      }
      if (!dentro) return linea;
      return linea.replace(/^(\s*[^\s()#][^()\n]*?)\)/, (_, a: string) => `${a} `);
    })
    .join("\n");
}

function verificarXml(texto: string): Diagnostico[] {
  const d: Diagnostico[] = [];
  const pila: { n: string; a: number; b: number }[] = [];
  const re =
    /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    if (!m[2]) continue;
    const [, cierra, nombre, attrs, sola] = m;
    const a = m.index;
    const b = a + m[0].length;
    // cada atributo con su valor completo (así un «=» dentro de comillas no cuenta como otro atributo)
    for (const at of attrs.matchAll(
      /\s([^\s=/>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g,
    ))
      if (at[2] && !/^["']/.test(at[2])) d.push({
        desde: a,
        hasta: b,
        severidad: "error",
        que: `El valor del atributo ${at[1]} va entre comillas.`,
        porque: "En XML todos los atributos llevan comillas.",
        como: `<${nombre} ${at[1]}="${at[2]}">`,
        hacer: `Escribe ${at[1]}="${at[2]}".`,
      });
    if (sola) continue;
    if (!cierra) pila.push({ n: nombre, a, b });
    else {
      const k = pila.map((x) => x.n).lastIndexOf(nombre);
      if (k < 0)
        d.push({
          desde: a,
          hasta: b,
          severidad: "error",
          que: `Sobra </${nombre}>: no hay ningún <${nombre}> abierto.`,
          porque: "Cada etiqueta de cierre necesita una de apertura antes.",
          como: `<${nombre}>…</${nombre}>`,
          hacer: "Bórrala o abre la etiqueta antes.",
        });
      else {
        for (const x of pila.splice(k + 1))
          d.push({
            desde: x.a,
            hasta: x.b,
            severidad: "error",
            que: `<${x.n}> no se cierra antes de </${nombre}>.`,
            porque:
              "Las etiquetas se cierran en orden inverso al que se abren.",
            como: `<${nombre}><${x.n}>…</${x.n}></${nombre}>`,
            hacer: `Escribe </${x.n}> antes de </${nombre}>.`,
          });
        pila.pop();
      }
    }
  }
  for (const x of pila)
    d.push({
      desde: x.a,
      hasta: x.b,
      severidad: "error",
      que: `<${x.n}> no se cierra.`,
      porque:
        "Cada etiqueta abierta necesita su cierre (o escribirse como <x/>).",
      como: `<${x.n}>…</${x.n}>`,
      hacer: `Escribe </${x.n}> donde termina.`,
    });
  return d;
}

/** Revisa un bloque de código. Nunca lanza errores: si algo falla, devuelve «sin revisar». */
const cache = new Map<string, Verificacion>();
export const LIMITE = 20000;

export function verificarCodigo(lenguaje: string, texto: string): Verificacion {
  const alcance = ALCANCE[lenguaje];
  if (!alcance || !texto.trim())
    return { revisado: !!alcance, alcance: alcance ?? "", diagnosticos: [] };
  const clave = `${lenguaje}\u0000${texto}`;
  const enCache = cache.get(clave);
  if (enCache) {
    cache.delete(clave);
    cache.set(clave, enCache);
    return enCache;
  }
  let diagnosticos: Diagnostico[];
  try {
    if (texto.length > LIMITE) {
      const r = analizarLexico(texto, BASICO.java, "el código");
      diagnosticos = r.diagnosticos;
    } else diagnosticos = revisar(lenguaje, texto);
  } catch (e) {
    console.warn("[verificador] no se pudo revisar", lenguaje, e);
    return { revisado: false, alcance, diagnosticos: [] };
  }
  const largo = texto.length;
  const v: Verificacion = {
    revisado: true,
    alcance:
      texto.length > LIMITE
        ? `Bloque muy largo (más de ${LIMITE.toLocaleString("es-PE")} letras): solo se revisan comillas y paréntesis.`
        : alcance,
    diagnosticos: ordenar(diagnosticos)
      .map((x) => {
        const desde = Math.max(0, Math.min(x.desde, largo - 1));
        return {
          ...x,
          desde,
          hasta: Math.min(Math.max(x.hasta, desde + 1), largo),
        };
      })
      .filter((x) => x.que),
  };
  cache.set(clave, v);
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return v;
}

function revisar(lenguaje: string, texto: string): Diagnostico[] {
  switch (lenguaje) {
    case "excel":
      return verificarExcel(texto);
    case "dax":
      return verificarDax(texto);
    case "python":
      return verificarPython(texto);
    case "typescript":
      return verificarJs(texto, true);
    case "javascript":
      return verificarJs(texto, false);
    case "json":
      return verificarJson(texto);
    case "cpp":
      return verificarCpp(texto);
    case "r":
      return verificarR(texto);
    case "sql":
      return verificarSql(texto, false);
    case "plsql":
      return verificarSql(texto, true);
    case "vbnet":
      return verificarVba(texto);
    case "xml":
      return verificarXml(texto);
    default: {
      const cfg = BASICO[lenguaje];
      return cfg
        ? [
            ...analizarLexico(
              lenguaje === "bash" ? taparCaseBash(texto) : texto,
              cfg,
              "el código",
            ).diagnosticos,
            ...comillasTipograficas(texto, "El código"),
          ]
        : [];
    }
  }
}

export interface Propuesta {
  /** Posición (dentro del bloque) donde empieza lo que se reemplaza. */
  desde: number;
  items: Sugerencia[];
}

/**
 * Sugerencias para autocompletar en la posición pos del bloque. En Excel aparecen al escribir
 * después de =, de un operador, de ( o de un separador (como en Excel: =S…). En los demás
 * lenguajes, desde la segunda letra.
 */
export function sugerir(
  lenguaje: string,
  texto: string,
  pos: number,
): Propuesta | null {
  const antes = texto.slice(0, pos);
  const linea = antes.slice(antes.lastIndexOf("\n") + 1);
  // dentro de un texto entre comillas no se sugiere
  const comillas = lenguaje === "sql" || lenguaje === "plsql" ? "'" : '"';
  if ((linea.split(comillas).length - 1) % 2 === 1) return null;
  if (lenguaje === "excel") {
    const m = linea.match(
      /(^|[=+\-*/^&<>(,;:\s])([A-Za-zÁÉÍÓÚÑáéíóúñ_][\w.ÁÉÍÓÚÑáéíóúñ]*)$/,
    );
    if (
      !m ||
      (!/=/.test(linea.slice(0, linea.length - m[2].length)) &&
        !/^\s*[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(linea))
    )
      return null;
    if (/^\$?[A-Za-z]{1,3}\$?\d+$/.test(m[2])) return null; // es una celda (A1)
    const sep = linea.includes(";") ? ";" : ",";
    const items = sugerirExcel(m[2], sep);
    return items.length
      ? { desde: pos - m[2].length, items: items.slice(0, 60) }
      : null;
  }
  if (lenguaje === "dax") {
    if (/\[[^\]]*$/.test(linea)) return null;
    const m = linea.match(/(^|[=+\-*/^&<>(,;\s|])([A-Za-z_][\w.]*)$/);
    if (
      !m ||
      (m[2].length < 2 &&
        !/[=(,;]\s*$/.test(linea.slice(0, linea.length - m[2].length)))
    )
      return null;
    const items = sugerirDax(m[2]).filter(
      (s) => s.texto.toUpperCase() !== m[2].toUpperCase(),
    );
    return items.length
      ? { desde: pos - m[2].length, items: items.slice(0, 60) }
      : null;
  }
  const lista = PALABRAS[lenguaje];
  if (!lista) return null;
  if (lenguaje === "python" && linea.includes("#")) return null;
  if ((lenguaje === "sql" || lenguaje === "plsql") && linea.includes("--"))
    return null;
  if (
    lenguaje === "vbnet" &&
    (linea.split('"').length - 1) % 2 === 0 &&
    linea.includes("'")
  )
    return null;
  const m = linea.match(/(?:^|[^\w.:#])([A-Za-z_#][\w.:]*)$/);
  if (!m || m[1].length < 2) return null;
  const p = m[1].toLowerCase();
  const vistos = new Set<string>();
  const items: Sugerencia[] = [];
  const add = (s: Sugerencia) => {
    const k = s.texto.toLowerCase();
    if (vistos.has(k) || k === p || !k.startsWith(p)) return;
    vistos.add(k);
    items.push(s);
  };
  const mayus =
    lenguaje === "sql" || lenguaje === "plsql"
      ? m[1] === m[1].toLowerCase()
      : false;
  for (const s of lista)
    add(mayus ? { ...s, texto: s.texto.toLowerCase() } : s);
  // también las palabras que ya escribiste en el bloque (variables, columnas…)
  for (const w of texto.matchAll(/[A-Za-z_][\w]{2,}/g))
    if (w.index! + w[0].length !== pos)
      add({ texto: w[0], descripcion: "Ya está en este bloque" });
  return items.length
    ? { desde: pos - m[1].length, items: items.slice(0, 40) }
    : null;
}

/**
 * Sintaxis de la función en la que está el cursor (como la ayuda amarilla de Excel), con el número
 * del dato que se está escribiendo.
 */
export function pistaFuncion(
  lenguaje: string,
  texto: string,
  pos: number,
): { sintaxis: string; descripcion?: string; arg: number } | null {
  if (lenguaje !== "excel" && lenguaje !== "dax") return null;
  const ini = texto.lastIndexOf("\n", pos - 1) + 1;
  // en Excel la fórmula puede seguir en varias líneas: se mira desde el último = al inicio de línea
  let desde = ini;
  if (lenguaje === "excel") {
    const m = [
      ...texto
        .slice(0, pos)
        .matchAll(/(^|\n)\s*(?:[A-Za-z]{1,3}\d+\s*(?::|→|->)\s*)?=/g),
    ].pop();
    if (m) desde = m.index! + m[1].length;
  }
  let limpio = "";
  let enTexto = false;
  for (const c of texto.slice(desde, pos)) {
    if (c === '"') {
      enTexto = !enTexto;
      limpio += '"';
    } else limpio += enTexto ? " " : c;
  }
  const sep =
    lenguaje === "excel" &&
    texto
      .slice(
        desde,
        texto.indexOf("\n", pos) < 0 ? texto.length : texto.indexOf("\n", pos),
      )
      .includes(";")
      ? ";"
      : ",";
  let prof = 0;
  let arg = 0;
  for (let i = limpio.length - 1; i >= 0; i--) {
    const c = limpio[i];
    if (c === ")" || c === "}" || c === "]") prof++;
    else if ((c === "{" || c === "[") && prof > 0) prof--;
    else if (c === "{" || c === "[") return null;
    else if (c === "(") {
      if (prof > 0) {
        prof--;
        continue;
      }
      const m = limpio
        .slice(0, i)
        .match(/([A-Za-zÁÉÍÓÚÑáéíóúñ_][\w.ÁÉÍÓÚÑáéíóúñ]*)\s*$/);
      if (!m) {
        arg = 0;
        continue;
      }
      if (lenguaje === "excel") {
        const f = funcionExcel(m[1]);
        if (!f) return null;
        const usaEs = sinTildes(m[1].toUpperCase()) === sinTildes(f.es);
        const n = usaEs ? f.es : f.en;
        return {
          sintaxis: `${n}(${sep === ";" ? f.args.replace(/, /g, "; ") : f.args})`,
          descripcion: f.desc,
          arg,
        };
      }
      const f = funcionDax(m[1]);
      return f
        ? { sintaxis: `${f.nombre}(${f.args})`, descripcion: f.desc, arg }
        : null;
    } else if (prof === 0 && (c === sep || (lenguaje === "dax" && c === ";")))
      arg++;
  }
  return null;
}

import type { JSONContent } from "@tiptap/core";
import { Node as PMNode } from "@tiptap/pm/model";
import type { Biblioteca, Contenidos } from "../types";
import { esquemaCV } from "../editor/extensiones";
import { carasDeCuaderno, numeracion, rutaDeCara } from "../store/useStore";
import { calculadora } from "./calc/laboral";
import { calcHojaTexto } from "../editor/nodos/CalcPartes";
import { ES_ROTULO_REPREGUNTA } from "./protocolo";
import { normaTitulos, numerarTitulos } from "./normasTitulos";

export type TipoEntrada =
  | "tema"
  | "titulo"
  | "protocolo"
  | "repregunta"
  | "tabla"
  | "figura"
  | "calculadora"
  | "esquema"
  | "video";

export interface EntradaDoc {
  tipo: TipoEntrada;
  texto: string;
  nivel: number;
  pos: number;
}

export interface EntradaIndice extends EntradaDoc {
  /** Número del título según la norma elegida (IEEE: I., A.; ICONTEC: 1.1). */
  numero?: string;
  caraId: string;
  cuadernoId: string;
  ruta: string;
  etiquetaCara: string;
}

const cache = new WeakMap<object, EntradaDoc[]>();

export function docDesdeJSON(json: JSONContent): PMNode | null {
  try {
    return PMNode.fromJSON(esquemaCV(), json);
  } catch {
    return null;
  }
}

/** Entradas de un documento (títulos, protocolos, repreguntas, tablas, figuras…). */
export function entradasDeDoc(json: JSONContent | undefined): EntradaDoc[] {
  if (!json) return [];
  const c = cache.get(json);
  if (c) return c;
  const doc = docDesdeJSON(json);
  const out: EntradaDoc[] = [];
  if (doc) {
    let nTabla = 0;
    let nFig = 0;
    doc.descendants((n, pos, padre) => {
      const t = n.type.name;
      if (t === "heading") {
        // la segunda mitad de un título partido entre caras no es otra entrada
        if (n.textContent.trim() && !n.attrs.continuacion)
          out.push({
            tipo: "titulo",
            texto: n.textContent.trim(),
            nivel: n.attrs.level ?? 1,
            pos,
          });
        return false;
      }
      if (t === "protocoloTitulo") {
        out.push({
          tipo: "protocolo",
          texto: n.textContent.trim() || "Protocolo sin título",
          nivel: 1,
          pos,
        });
        return false;
      }
      if (t === "protocolo" && n.attrs.continuacion) return true;
      if (t === "protocolo" && n.firstChild?.type.name !== "protocoloTitulo") {
        out.push({
          tipo: "protocolo",
          texto: "Protocolo sin título",
          nivel: 1,
          pos,
        });
        return true;
      }
      if (t === "repregunta" && n.firstChild?.type.name === "paragraph") {
        const texto = n.firstChild.textContent
          .replace(ES_ROTULO_REPREGUNTA, "")
          .trim();
        out.push({
          tipo: "repregunta",
          texto: texto || "Repregunta sin título",
          nivel: 2,
          pos,
        });
        return true;
      }
      if (t === "repreguntaTitulo") {
        out.push({
          tipo: "repregunta",
          texto: n.textContent.trim() || "Repregunta sin título",
          nivel: 2,
          pos,
        });
        return false;
      }
      if (t === "table" && !n.attrs.continuacion) {
        nTabla++;
        const enMatriz =
          padre?.type.name === "protocoloParte" && padre.attrs.parte === "5";
        const primera = n.firstChild?.textContent.trim() ?? "";
        out.push({
          tipo: "tabla",
          texto: enMatriz
            ? `Matriz de Implementación`
            : `Tabla ${nTabla}${primera ? ": " + primera.slice(0, 60) : ""}`,
          nivel: 3,
          pos,
        });
        return false;
      }
      if (t === "figura") {
        nFig++;
        out.push({
          tipo: "figura",
          texto: `Figura ${nFig}${n.attrs.leyenda ? ": " + n.attrs.leyenda : ""}`,
          nivel: 3,
          pos,
        });
        return false;
      }
      if (t === "calculadora") {
        out.push({
          tipo: "calculadora",
          texto: calculadora(n.attrs.tipo).nombre,
          nivel: 3,
          pos,
        });
        return false;
      }
      if (t === "calcHoja") {
        if (!n.attrs.continuacion) {
          const titulo =
            n.firstChild?.type.name === "calcTexto" &&
            n.firstChild.attrs.rol === "titulo"
              ? n.firstChild.textContent.replace(/^🧮\s*/u, "").trim()
              : "";
          out.push({
            tipo: "calculadora",
            texto: titulo || calculadora(n.attrs.tipo).nombre,
            nivel: 3,
            pos,
          });
        }
        return false;
      }
      if (t === "esquema") {
        out.push({ tipo: "esquema", texto: "Esquema", nivel: 3, pos });
        return false;
      }
      if (t === "video") {
        out.push({ tipo: "video", texto: "Video", nivel: 3, pos });
        return false;
      }
      return true;
    });
  }
  cache.set(json, out);
  return out;
}

export type AlcanceIndice = "cuaderno" | "libro" | "tomo" | "global";

export function cuadernosEnAlcance(
  b: Biblioteca,
  cuadernoId: string,
  alcance: AlcanceIndice,
): string[] {
  const c = b.cuadernos[cuadernoId];
  if (!c) return [];
  const l = b.libros[c.libroId];
  const t = l ? b.tomos[l.tomoId] : undefined;
  if (alcance === "cuaderno") return [cuadernoId];
  if (alcance === "libro") return l ? [...l.cuadernoIds] : [cuadernoId];
  if (alcance === "tomo")
    return t
      ? t.libroIds.flatMap((lid) => b.libros[lid]?.cuadernoIds ?? [])
      : [cuadernoId];
  return b.tomoIds.flatMap((tid) =>
    (b.tomos[tid]?.libroIds ?? []).flatMap(
      (lid) => b.libros[lid]?.cuadernoIds ?? [],
    ),
  );
}

/** Índice temático: temas del encabezado de cada cara + títulos y elementos del contenido. */
export function construirIndice(
  b: Biblioteca,
  contenidos: Contenidos,
  cuadernoIds: string[],
): EntradaIndice[] {
  const out: EntradaIndice[] = [];
  for (const cid of cuadernoIds) {
    for (const cara of carasDeCuaderno(b, cid)) {
      const { cuaderno, libro, tomo } = rutaDeCara(b, cara.id);
      const num = numeracion(b, cara.id);
      const ruta = [tomo?.titulo, libro?.titulo, cuaderno?.titulo]
        .filter(Boolean)
        .join(" › ");
      const etiquetaCara = `Hoja ${num.hoja} · ${cara.titulo}`;
      const base = { caraId: cara.id, cuadernoId: cid, ruta, etiquetaCara };
      cara.temas
        .filter((t) => t.trim())
        .forEach((t) =>
          out.push({
            ...base,
            tipo: "tema",
            texto: t.trim(),
            nivel: 0,
            pos: -1,
          }),
        );
      entradasDeDoc(contenidos[cara.id]).forEach((e) =>
        out.push({ ...base, ...e }),
      );
    }
  }
  // numeración de los títulos según la norma (la misma que se ve en la hoja), por cuaderno
  if (normaTitulos(b.meta.normaTitulos).numeracion)
    for (const cid of cuadernoIds) {
      const tit = out.filter(
        (e) => e.cuadernoId === cid && e.tipo === "titulo",
      );
      numerarTitulos(
        tit.map((e) => e.nivel),
        b.meta.normaTitulos,
      ).forEach((n, k) => n && (tit[k].numero = n));
    }
  return out;
}

/** Todos los #tags del texto y de los encabezados, con sus caras. */
export function construirTags(
  b: Biblioteca,
  contenidos: Contenidos,
): Map<string, { caraId: string; texto: string }[]> {
  const mapa = new Map<string, { caraId: string; texto: string }[]>();
  const RE = /(^|[\s(])#([\p{L}\p{N}_-]{2,40})/gu;
  const agregar = (tag: string, caraId: string, texto: string) => {
    const k = tag.toLowerCase();
    const l = mapa.get(k) ?? [];
    l.push({ caraId, texto });
    mapa.set(k, l);
  };
  for (const cara of Object.values(b.caras)) {
    cara.tags.forEach((t) =>
      agregar(t.replace(/^#/, ""), cara.id, `${cara.titulo} (tag de la cara)`),
    );
    const texto = textoPlano(contenidos[cara.id]);
    for (const linea of texto.split("\n")) {
      RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = RE.exec(linea)))
        agregar(m[2], cara.id, linea.trim().slice(0, 120));
    }
  }
  return mapa;
}

export function textoPlano(json: JSONContent | undefined): string {
  if (!json) return "";
  const partes: string[] = [];
  const rec = (n: JSONContent) => {
    if (n.type === "text" && n.text) partes.push(n.text);
    if (n.type === "hardBreak") partes.push("\n");
    if (n.type === "calcHoja") {
      partes.push(calcHojaTexto(n));
      // de la calculadora en partes se lee lo escrito (título, notas); los montos ya van arriba
      n.content?.forEach((h) => h.type === "calcTexto" && rec(h));
      return;
    }
    n.content?.forEach(rec);
    if (
      n.type &&
      /paragraph|heading|Titulo|tableCell|tableHeader|listItem|codeBlock|taskItem|calcTexto/.test(
        n.type,
      )
    )
      partes.push("\n");
    if (n.type === "calculadora")
      partes.push(`[Calculadora: ${calculadora(n.attrs?.tipo).nombre}]\n`);
  };
  rec(json);
  return partes.join("").replace(/\n{3,}/g, "\n\n");
}

import { generateHTML, type JSONContent } from "@tiptap/core";
import TurndownService from "turndown";
import JSZip from "jszip";
import type { Biblioteca, Contenidos, RespaldoJSON } from "../../types";
import { crearExtensiones } from "../../editor/extensiones";
import { carasDeCuaderno, numeracion, rutaDeCara } from "../../store/useStore";
import { dimensionesMm, pilaFuente } from "../paper";
import { svgEsquemaTexto, type Forma } from "../../editor/nodos/Esquema";
import { nombreSeguro } from "../archivos";
import { rutaTrazo } from "../../components/drawing/CapaTinta";
import { MM } from "../paper";
import { cssNorma } from "../normasTitulos";

export const VERSION_FORMATO = 1;

let extensiones: ReturnType<typeof crearExtensiones> | null = null;
const ext = () => (extensiones ??= crearExtensiones());

export function respaldoJSON(
  b: Biblioteca,
  contenidos: Contenidos,
): RespaldoJSON {
  return {
    formato: "cuaderno-vivo-cloud-pro",
    version: VERSION_FORMATO,
    metadata: {
      exportado: new Date().toISOString(),
      creado: new Date(b.meta.creado).toISOString(),
      ultimaModificacion: new Date(b.meta.actualizado).toISOString(),
      autor: b.meta.autor,
      app: "Cuaderno Vivo Cloud Pro",
    },
    biblioteca: b,
    contenidos,
  };
}

/** HTML de una cara (con esquemas como SVG). */
export function htmlDeCara(json: JSONContent | undefined): string {
  if (!json) return "";
  let html = "";
  try {
    html = generateHTML(json, ext());
  } catch (e) {
    return `<p><em>No se pudo convertir esta cara: ${String(e)}</em></p>`;
  }
  // esquemas → SVG
  const div = document.createElement("div");
  div.innerHTML = html;
  div.querySelectorAll("div[data-esquema]").forEach((el) => {
    try {
      const a = JSON.parse(el.getAttribute("data-esquema") || "{}") as {
        formas: Forma[];
        ancho: number;
        alto: number;
      };
      el.innerHTML = svgEsquemaTexto(
        a.formas || [],
        a.ancho || 600,
        a.alto || 300,
      );
    } catch {
      /* nada */
    }
  });
  div
    .querySelectorAll("[data-split],[data-flujo],[data-continuacion]")
    .forEach((el) => {
      el.removeAttribute("data-split");
      el.removeAttribute("data-flujo");
    });
  return div.innerHTML;
}

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const CSS_EXPORTAR = `
:root{--azul:#1d4ed8;--celeste:#eff6ff;--borde:#cbd5e1;--texto:#0f172a}
body{margin:0;font-family:Inter,system-ui,"Segoe UI",Roboto,Arial,sans-serif;color:var(--texto);background:#f1f5f9;line-height:1.5}
.cv-doc{max-width:900px;margin:0 auto;padding:24px 16px}
.cv-doc h1.cv-doc-titulo{font-size:28px;margin:0 0 4px}
.cv-doc .cv-doc-ruta{color:#475569;margin:0 0 16px}
.cv-toc{background:#fff;border:1px solid var(--borde);border-radius:10px;padding:12px 18px;margin-bottom:20px}
.cv-toc ol{margin:6px 0;padding-left:20px}.cv-toc a{color:var(--azul);text-decoration:none}
.cv-hoja-export{background:#fff;border:1px solid var(--borde);border-radius:6px;margin:0 auto 22px;box-shadow:0 2px 10px rgba(15,23,42,.08);position:relative;box-sizing:border-box;overflow-wrap:anywhere}
.cv-hoja-export header{border-bottom:2px solid var(--azul);margin-bottom:10px;padding-bottom:6px}
.cv-hoja-export header h2{margin:0;font-size:18px;color:var(--azul)}
.cv-hoja-export header .temas{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.cv-hoja-export header .temas span{background:var(--celeste);border:1px solid #bfdbfe;border-radius:999px;padding:1px 10px;font-size:13px}
.cv-hoja-export footer{text-align:center;color:#64748b;font-size:12px;margin-top:14px}
.cv-tinta-export{position:absolute;inset:0;pointer-events:none}
p{margin:0 0 .35em}h1,h2,h3,h4{line-height:1.25;margin:.6em 0 .3em}
blockquote{border-left:4px solid #93c5fd;margin:.5em 0;padding:.2em .8em;background:#f8fafc}
table{border-collapse:collapse;margin:.5em 0;max-width:100%}td,th{border:1px solid #94a3b8;padding:4px 8px;vertical-align:top}th{background:#e2e8f0;text-align:left}
pre{background:#0f172a;color:#e2e8f0;padding:10px 12px;border-radius:8px;overflow:auto;font-family:"JetBrains Mono","Fira Code",Consolas,monospace;font-size:13px}
code{background:#e2e8f0;border-radius:4px;padding:0 4px;font-family:"JetBrains Mono","Fira Code",Consolas,monospace}pre code{background:none;padding:0}
.cv-protocolo{border:2px solid var(--azul);border-radius:10px;background:var(--celeste);margin:.6em 0;overflow:hidden}
.cv-protocolo-titulo{background:var(--azul);color:#fff;font-weight:700;padding:6px 12px;font-size:1.05em}
.cv-parte{border-top:1px solid #93c5fd}.cv-parte:first-of-type{border-top:0}
.cv-parte-cab{font-weight:700;color:#1e3a8a;padding:6px 12px 0}.cv-parte-grupo{font-weight:800;color:#1e3a8a;padding:7px 12px 0}.cv-parte-cuerpo{padding:2px 12px 8px}.cv-parte-cuerpo>.cv-subtitulo{padding:4px 0 2px}
.cv-repregunta{border:2px dashed #f59e0b;border-radius:10px;background:#fffbeb;padding:6px 12px;margin:.6em 0}
.cv-repregunta-titulo{font-weight:700;color:#92400e}
.cv-repregunta-titulo::before{content:"❓ Repregunta: "}
.cv-fila-tres{display:grid;grid-template-columns:minmax(0,1fr) var(--fila-centro,50%) minmax(0,1fr);column-gap:14px;align-items:start;margin:.4em 0}.cv-fila-lado,.cv-fila-centro{min-width:0}.cv-fila-lado[data-bloqueado]>*{display:none}.cv-fila-centro>*{margin-top:0;margin-bottom:0;max-width:100%}
.cv-ancho-bloque{width:var(--caja-ancho);max-width:100%;box-sizing:border-box}.cv-ancho-bloque[data-caja-lugar=centro]{margin-left:auto;margin-right:auto}.cv-ancho-bloque[data-caja-lugar=derecha]{margin-left:auto;margin-right:0}
.cv-ancho-bloque[data-caja-costado]{float:left;width:calc(var(--caja-ancho) - 12px);margin-right:12px}.cv-ancho-bloque[data-caja-costado][data-caja-lugar=derecha]{float:right;margin-left:12px;margin-right:0}
.cv-nota{background:linear-gradient(transparent 60%,#fde68a 60%);cursor:help}
.cv-comentario{background:#fef3c7;border-bottom:2px solid #f59e0b}
.cv-hashtag{color:#0369a1;font-weight:600}
figure.cv-figura{margin:.6em 0}figure.cv-figura img{max-width:100%;height:auto}figure.cv-al-centro{text-align:center}figure.cv-al-derecha{text-align:right}
figcaption{font-size:13px;color:#475569;font-style:italic}
.cv-calc-nodo{border:1px solid #a7f3d0;background:#ecfdf5;border-radius:10px;padding:8px 12px;margin:.6em 0}
.cv-calc-nodo-cab{font-weight:700;color:#065f46}.cv-calc-tabla td{border:0;border-bottom:1px solid #d1fae5}.cv-calc-tabla .num{text-align:right;font-variant-numeric:tabular-nums}
.cv-calc-tabla tr.total td{font-weight:700;border-top:2px solid #10b981}.cv-calc-base{font-size:12px;color:#047857}
.cv-calc-hoja{border:2px solid #10b981;border-radius:10px;background:#ecfdf5;margin:.6em 0;color:#064e3b}.cv-calc-hoja[data-continuacion]{border-top-style:dashed}
.cv-calc-cuerpo{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;padding:0 12px 6px}.cv-calc-cuerpo>*{grid-column:1/-1}.cv-calc-cuerpo>.cv-calc-dato{grid-column:auto}.cv-calc-cuerpo>.cv-calc-dato.tipo-area{grid-column:1/-1}.cv-calc-cuerpo>[hidden]{display:none}
.cv-calc-t-titulo{background:#059669;color:#fff;font-weight:700;margin:0 -12px 4px;padding:6px 12px;border-radius:8px 8px 0 0}.cv-calc-t-subtitulo{font-weight:700;color:#065f46;border-bottom:1px solid #6ee7b7;padding:6px 0 2px;margin-bottom:4px}
.cv-calc-t-nota{font-size:.86em;color:#065f46}.cv-calc-t-base{font-size:.8em;color:#047857;padding-top:4px}
.cv-calc-dato{display:flex;flex-direction:column;padding:3px 0;font-size:.86em}.cv-calc-dato-val{font-weight:600}pre.cv-calc-dato-val{white-space:pre-wrap;margin:0;font-size:.9em}
.cv-calc-fila{display:flex;justify-content:space-between;gap:12px;padding:3px 2px;border-bottom:1px solid #a7f3d0;font-size:.92em}.cv-calc-fila .val{font-variant-numeric:tabular-nums;white-space:nowrap}
.cv-calc-fila.dest{font-weight:700}.cv-calc-fila.seccion{background:#d1fae5;font-weight:800;font-size:.78em;text-transform:uppercase;padding:4px 6px;margin-top:6px;border-bottom:0}.cv-calc-fila.total{font-weight:800;border-top:2px solid #10b981;border-bottom:0}
.cv-calc-aviso{font-size:.84em;color:#9a3412;background:#fff7ed;border:1px solid #fdba74;border-radius:6px;padding:4px 8px;margin:4px 0}
.cv-salto-cara{display:none}
ul[data-estilo=guion]{list-style:"– "}ul[data-estilo=flecha]{list-style:"➤ "}ul[data-estilo=check]{list-style:"✓ "}ul[data-estilo=square]{list-style:square}ul[data-estilo=circle]{list-style:circle}
ol[data-estilo=lower-alpha]{list-style:lower-alpha}ol[data-estilo=upper-alpha]{list-style:upper-alpha}ol[data-estilo=lower-roman]{list-style:lower-roman}ol[data-estilo=upper-roman]{list-style:upper-roman}
ol[data-estilo=jerarquico]{counter-reset:cvn;list-style:none;padding-left:1.2em}ol[data-estilo=jerarquico]>li{counter-increment:cvn}ol[data-estilo=jerarquico]>li::before{content:counters(cvn,".") ". ";font-weight:600}
ul[data-type=taskList]{list-style:none;padding-left:.4em}ul[data-type=taskList] li{display:flex;gap:6px}ul[data-type=taskList] li>label{flex:0 0 auto}
.cv-video iframe,.cv-video video{max-width:100%}
a.cv-adjunto{display:inline-block;border:1px solid var(--borde);border-radius:8px;padding:4px 10px;text-decoration:none}
@media print{body{background:#fff}.cv-hoja-export{box-shadow:none;border:0;margin:0;page-break-after:always}.cv-toc{page-break-after:always}}
`;

export interface OpcionesHTML {
  cuadernoIds: string[];
  conTinta?: boolean;
  conIndice?: boolean;
  tamanoReal?: boolean;
}

/** Documento HTML independiente (sirve para Google Sites, correo o imprimir). */
export function htmlDeCuadernos(
  b: Biblioteca,
  contenidos: Contenidos,
  o: OpcionesHTML,
): string {
  const partes: string[] = [];
  const toc: string[] = [];
  let titulo = "Cuaderno Vivo";
  for (const cid of o.cuadernoIds) {
    const c = b.cuadernos[cid];
    if (!c) continue;
    if (o.cuadernoIds.length === 1) titulo = c.titulo;
    const l = b.libros[c.libroId];
    const t = l ? b.tomos[l.tomoId] : undefined;
    partes.push(
      `<h1 class="cv-doc-titulo">${esc(c.titulo)}</h1><p class="cv-doc-ruta">${esc([t?.titulo, l?.titulo].filter(Boolean).join(" › "))}</p>`,
    );
    for (const cara of carasDeCuaderno(b, cid)) {
      const n = numeracion(b, cara.id);
      const ancla = `cara-${cara.id}`;
      toc.push(
        `<li><a href="#${ancla}">${esc(c.titulo)} · Hoja ${n.hoja} · ${esc(cara.titulo)}</a>${cara.temas.length ? ` — ${cara.temas.map(esc).join(", ")}` : ""}</li>`,
      );
      const d = dimensionesMm(cara.props);
      const p = cara.props;
      const estilo = o.tamanoReal
        ? `width:${d.w}mm;min-height:${d.h}mm;padding:${p.margenes.top}mm ${p.margenes.right}mm ${p.margenes.bottom}mm ${p.margenes.left}mm;`
        : `max-width:${Math.round(d.w * MM)}px;padding:24px 32px;`;
      const tinta =
        o.conTinta && cara.tinta.length
          ? `<svg class="cv-tinta-export" viewBox="0 0 ${d.w * MM} ${(cara.altoBloqueadoMm ?? d.h) * MM}" preserveAspectRatio="xMinYMin meet">${cara.tinta
              .map(
                (tr) =>
                  `<path d="${rutaTrazo(tr.puntos)}" stroke="${tr.color}" stroke-width="${tr.grosor}" stroke-opacity="${tr.herramienta === "resaltador" ? 0.35 : 1}" fill="none" stroke-linecap="round"/>`,
              )
              .join("")}</svg>`
          : "";
      partes.push(
        `<section class="cv-hoja-export" id="${ancla}" style="${estilo}background:${p.colorHoja};font-family:${esc(pilaFuente(p.fuenteBase))};font-size:${p.tamanoBasePx}px;line-height:${p.interlineado}">` +
          `<header><h2>${esc(cara.titulo)}</h2>${cara.temas.length ? `<div class="temas">${cara.temas.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : ""}</header>` +
          `<div class="cv-contenido">${htmlDeCara(contenidos[cara.id])}</div>` +
          `<footer>${esc(cara.titulo)} · Hoja ${n.hoja} · Cara ${n.cara}</footer>${tinta}</section>`,
      );
    }
  }
  const indice =
    o.conIndice !== false && toc.length > 1
      ? `<nav class="cv-toc"><strong>Índice</strong><ol>${toc.join("")}</ol></nav>`
      : "";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title><style>${CSS_EXPORTAR}${cssNorma(b.meta.normaTitulos, ".cv-doc", ".cv-contenido")}</style></head><body><div class="cv-doc">${partes.length ? partes[0] : ""}${indice}${partes.slice(1).join("\n")}</div></body></html>`;
}

// ───────────────────────── Markdown ─────────────────────────

function turndown(): TurndownService {
  const td = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "*",
  });
  td.addRule("tabla", {
    filter: "table",
    replacement: (_c, node) => {
      const filas = Array.from(
        (node as HTMLTableElement).querySelectorAll("tr"),
      );
      if (!filas.length) return "";
      const celdas = filas.map((f) =>
        Array.from(f.children).map((c) =>
          (c.textContent ?? "")
            .replace(/\|/g, "\\|")
            .replace(/\s+/g, " ")
            .trim(),
        ),
      );
      const n = Math.max(...celdas.map((c) => c.length));
      const linea = (c: string[]) =>
        `| ${Array.from({ length: n }, (_, i) => c[i] ?? "").join(" | ")} |`;
      return `\n\n${linea(celdas[0])}\n| ${Array(n).fill("---").join(" | ")} |\n${celdas.slice(1).map(linea).join("\n")}\n\n`;
    },
  });
  td.addRule("parteProtocolo", {
    filter: (n) =>
      n.nodeName === "DIV" &&
      ((n as HTMLElement).classList.contains("cv-parte-cab") ||
        (n as HTMLElement).classList.contains("cv-parte-grupo")),
    replacement: (c) => `\n\n**${c.trim()}**\n\n`,
  });
  td.addRule("tituloProtocolo", {
    filter: (n) =>
      n.nodeName === "DIV" &&
      (n as HTMLElement).classList.contains("cv-protocolo-titulo"),
    replacement: (c) => `\n\n### ${c.trim()}\n\n`,
  });
  td.addRule("tituloRepregunta", {
    filter: (n) =>
      n.nodeName === "DIV" &&
      (n as HTMLElement).classList.contains("cv-repregunta-titulo"),
    replacement: (c) => `\n\n**❓ Repregunta: ${c.trim()}**\n\n`,
  });
  td.addRule("figura", {
    filter: "figure",
    replacement: (_c, node) => {
      const img = (node as HTMLElement).querySelector("img");
      const cap =
        (node as HTMLElement).querySelector("figcaption")?.textContent ?? "";
      const src = img?.getAttribute("src") ?? "";
      return `\n\n![${cap || img?.getAttribute("alt") || "imagen"}](${src.startsWith("data:") ? "imagen-incrustada" : src})\n\n`;
    },
  });
  td.addRule("esquema", {
    filter: (n) =>
      n.nodeName === "DIV" && (n as HTMLElement).hasAttribute("data-esquema"),
    replacement: () => "\n\n*[Esquema]*\n\n",
  });
  td.addRule("tarea", {
    filter: (n) =>
      n.nodeName === "LI" &&
      (n as HTMLElement).getAttribute("data-type") === "taskItem",
    replacement: (c, n) =>
      `- [${(n as HTMLElement).getAttribute("data-checked") === "true" ? "x" : " "}] ${c.trim()}\n`,
  });
  // Listas compactas: el editor envuelve cada ítem en <p>; sin esto salían líneas en blanco entre ítems.
  td.addRule("itemCompacto", {
    filter: "li",
    replacement: (contenido, nodo) => {
      const padre = nodo.parentNode as HTMLElement | null;
      let prefijo = "- ";
      if (padre?.nodeName === "OL") {
        const inicio = Number(padre.getAttribute("start") || 1);
        prefijo = `${inicio + Array.prototype.indexOf.call(padre.children, nodo)}. `;
      }
      const c = contenido
        .replace(/^\n+/, "")
        .replace(/\n+$/, "")
        .replace(/\n{2,}/g, "\n")
        .replace(/\n/g, "\n" + " ".repeat(prefijo.length));
      return prefijo + c + (nodo.nextSibling ? "\n" : "");
    },
  });
  return td;
}

export function markdownDeCuadernos(
  b: Biblioteca,
  contenidos: Contenidos,
  cuadernoIds: string[],
): string {
  const td = turndown();
  const out: string[] = [];
  for (const cid of cuadernoIds) {
    const c = b.cuadernos[cid];
    if (!c) continue;
    out.push(`# ${c.titulo}\n`);
    for (const cara of carasDeCuaderno(b, cid)) {
      const n = numeracion(b, cara.id);
      out.push(`\n## Hoja ${n.hoja} · ${cara.titulo}\n`);
      if (cara.temas.length) out.push(`*Temas: ${cara.temas.join(" · ")}*\n`);
      if (cara.tags.length)
        out.push(`Tags: ${cara.tags.map((t) => "#" + t).join(" ")}\n`);
      out.push(td.turndown(htmlDeCara(contenidos[cara.id])));
    }
  }
  return out.join("\n").replace(/\n{4,}/g, "\n\n\n");
}

// ───────────────────────── ZIP, Word ─────────────────────────

export async function zipCompleto(
  b: Biblioteca,
  contenidos: Contenidos,
): Promise<Blob> {
  const zip = new JSZip();
  zip.file(
    "respaldo.json",
    JSON.stringify(respaldoJSON(b, contenidos), null, 2),
  );
  zip.file(
    "LEEME.txt",
    "Cuaderno Vivo Cloud Pro — respaldo completo.\n\nrespaldo.json: se importa desde Archivo › Importar.\nmarkdown/: un archivo por cuaderno.\nhtml/: páginas listas para abrir, imprimir o pegar en Google Sites.\n",
  );
  for (const tid of b.tomoIds) {
    const t = b.tomos[tid];
    for (const lid of t?.libroIds ?? []) {
      const l = b.libros[lid];
      for (const cid of l?.cuadernoIds ?? []) {
        const c = b.cuadernos[cid];
        if (!c) continue;
        const ruta = `${nombreSeguro(t.titulo)}/${nombreSeguro(l.titulo)}/${nombreSeguro(c.titulo)}`;
        zip.file(
          `markdown/${ruta}.md`,
          markdownDeCuadernos(b, contenidos, [cid]),
        );
        zip.file(
          `html/${ruta}.html`,
          htmlDeCuadernos(b, contenidos, {
            cuadernoIds: [cid],
            conTinta: true,
          }),
        );
      }
    }
  }
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

export function wordDeCuadernos(
  b: Biblioteca,
  contenidos: Contenidos,
  cuadernoIds: string[],
): string {
  const html = htmlDeCuadernos(b, contenidos, { cuadernoIds, conIndice: true });
  return html.replace(
    '<html lang="es">',
    '<html lang="es" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">',
  );
}

/** Ruta legible de una cara (para mensajes). */
export function rutaLegible(b: Biblioteca, caraId: string): string {
  const { tomo, libro, cuaderno, cara } = rutaDeCara(b, caraId);
  return [tomo?.titulo, libro?.titulo, cuaderno?.titulo, cara?.titulo]
    .filter(Boolean)
    .join(" › ");
}

/** Biblioteca reducida a unos cuadernos (con su tomo y libro), para exportar solo una parte. */
export function recortarBiblioteca(
  b: Biblioteca,
  contenidos: Contenidos,
  cuadernoIds: string[],
): { biblioteca: Biblioteca; contenidos: Contenidos } {
  const quiero = new Set(cuadernoIds);
  const out: Biblioteca = {
    ...b,
    tomoIds: [],
    tomos: {},
    libros: {},
    cuadernos: {},
    hojas: {},
    caras: {},
  };
  const c: Contenidos = {};
  for (const tid of b.tomoIds) {
    const t = b.tomos[tid];
    if (!t) continue;
    const libroIds = t.libroIds.filter((lid) =>
      b.libros[lid]?.cuadernoIds.some((x) => quiero.has(x)),
    );
    if (!libroIds.length) continue;
    out.tomoIds.push(tid);
    out.tomos[tid] = { ...t, libroIds };
    for (const lid of libroIds) {
      const l = b.libros[lid];
      const cuadIds = l.cuadernoIds.filter(
        (x) => quiero.has(x) && b.cuadernos[x],
      );
      out.libros[lid] = { ...l, cuadernoIds: cuadIds };
      for (const cid of cuadIds) {
        const cu = b.cuadernos[cid];
        out.cuadernos[cid] = cu;
        for (const hid of cu.hojaIds) {
          const h = b.hojas[hid];
          if (!h) continue;
          out.hojas[hid] = h;
          for (const caraId of h.caraIds) {
            if (!b.caras[caraId]) continue;
            out.caras[caraId] = b.caras[caraId];
            if (contenidos[caraId]) c[caraId] = contenidos[caraId];
          }
        }
      }
    }
  }
  return { biblioteca: out, contenidos: c };
}

/** Documento para imprimir o guardar como PDF: cada cara con su tamaño real, márgenes y número. */
export function htmlParaImprimir(
  b: Biblioteca,
  contenidos: Contenidos,
  cuadernoIds: string[],
): string {
  const base = htmlDeCuadernos(b, contenidos, {
    cuadernoIds,
    conTinta: true,
    conIndice: false,
    tamanoReal: true,
  });
  const tamanos = new Map<string, { w: number; h: number }>();
  for (const cid of cuadernoIds)
    for (const cara of carasDeCuaderno(b, cid)) {
      const d = dimensionesMm(cara.props);
      tamanos.set(`p${Math.round(d.w * 10)}x${Math.round(d.h * 10)}`, d);
    }
  const reglas = [...tamanos]
    .map(([k, d]) => `@page ${k}{size:${d.w}mm ${d.h}mm;margin:0}`)
    .join("");
  let html = base;
  for (const cid of cuadernoIds)
    for (const cara of carasDeCuaderno(b, cid)) {
      const d = dimensionesMm(cara.props);
      html = html.replace(
        `id="cara-${cara.id}" style="`,
        `id="cara-${cara.id}" style="page:p${Math.round(d.w * 10)}x${Math.round(d.h * 10)};`,
      );
    }
  const css = `${reglas}@media print{html,body{margin:0;padding:0;background:#fff}.cv-doc{max-width:none;padding:0;margin:0}.cv-doc-titulo,.cv-doc-ruta{display:none}.cv-hoja-export{margin:0;border:0;border-radius:0;box-shadow:none;break-after:page;page-break-after:always}.cv-hoja-export:last-child{break-after:auto}.cv-hoja-export footer{position:absolute;left:0;right:0;bottom:6mm;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
  return html.replace("</style>", `${css}</style>`);
}

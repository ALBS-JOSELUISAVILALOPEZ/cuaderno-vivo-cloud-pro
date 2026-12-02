import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { getStore, useStore } from "../../store/useStore";

/**
 * Verificador de código dentro del editor:
 * - subraya en rojo (error) o ámbar (aviso) lo que está mal escrito y pone ⚠ al final de la línea;
 *   al pasar el mouse explica qué falla, por qué, cómo es y qué hacer;
 * - autocompleta mientras escribes (en Excel, al escribir =S aparecen las funciones con su sintaxis).
 * El revisor se carga aparte (solo cuando hay un bloque de código) para no hacer pesada la página.
 */
type Modulo = typeof import("../../lib/codigo");
let modulo: Modulo | null = null;
let cargando: Promise<Modulo> | null = null;
export function cargarVerificador(): Promise<Modulo> {
  if (modulo) return Promise.resolve(modulo);
  if (!cargando)
    cargando = import("../../lib/codigo").then(
      (m) => (modulo = m),
      (e) => {
        cargando = null;
        throw e;
      },
    );
  return cargando;
}

const revisionActiva = () => getStore().ui.revisarCodigo !== false;

/* ------------------------------------------------------------ explicaciones flotantes */

type Diag = import("../../lib/codigo").Diagnostico;
let siguienteId = 1;
let tip: HTMLDivElement | null = null;
let ocultarTimer = 0;

function escapar(s: string) {
  return s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );
}

function mostrarTip(ancla: HTMLElement, lista: Diag[]) {
  window.clearTimeout(ocultarTimer);
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "cv-cod-tip";
    tip.setAttribute("role", "tooltip");
    tip.addEventListener("mouseenter", () => window.clearTimeout(ocultarTimer));
    tip.addEventListener("mouseleave", () => programarOcultar());
    document.body.appendChild(tip);
  }
  tip.innerHTML =
    lista
      .slice(0, 3)
      .map(
        (d) => `<div class="cv-cod-tip-item ${d.severidad}">
  <div class="cv-cod-tip-tit">${d.severidad === "error" ? "⚠ Error" : "△ Aviso"}</div>
  <dl>
    <dt>Qué falla</dt><dd>${escapar(d.que)}</dd>
    <dt>Por qué</dt><dd>${escapar(d.porque)}</dd>
    <dt>Cómo es</dt><dd><pre>${escapar(d.como)}</pre></dd>
    <dt>Qué hacer</dt><dd>${escapar(d.hacer)}</dd>
  </dl>
</div>`,
      )
      .join("") +
    (lista.length > 3
      ? `<div class="cv-cod-tip-mas">Y ${lista.length - 3} más en esta línea: ábrelos en el botón rojo de arriba del bloque.</div>`
      : "");
  tip.style.display = "block";
  const r = ancla.getBoundingClientRect();
  const w = Math.min(380, window.innerWidth - 16);
  tip.style.width = `${w}px`;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
  tip.style.left = `${left}px`;
  const alto = tip.offsetHeight;
  const abajo = r.bottom + 6;
  tip.style.top = `${abajo + alto > window.innerHeight - 8 && r.top - alto - 6 > 8 ? r.top - alto - 6 : abajo}px`;
}

function programarOcultar() {
  window.clearTimeout(ocultarTimer);
  ocultarTimer = window.setTimeout(() => {
    if (tip) tip.style.display = "none";
  }, 200);
}

export function ocultarExplicacion() {
  window.clearTimeout(ocultarTimer);
  if (tip) tip.style.display = "none";
}

/* ------------------------------------------------------------ subrayados */

const claveDiag = new PluginKey<DecorationSet>("cvVerificador");

function construir(
  doc: PMNode,
  m: Modulo,
  registro: Map<string, Diag[]>,
): DecorationSet {
  const decos: Decoration[] = [];
  registro.clear();
  doc.descendants((node, pos) => {
    if (node.type.name !== "codeBlock") return true;
    const lang = (node.attrs.language as string) || "plaintext";
    const texto = node.textContent;
    const v = m.verificarCodigo(lang, texto);
    if (!v.revisado || !v.diagnosticos.length) return false;
    const base = pos + 1;
    const porLinea = new Map<number, Diag[]>();
    for (const d of v.diagnosticos) {
      const id = `d${siguienteId++}`;
      registro.set(id, [d]);
      decos.push(
        Decoration.inline(base + d.desde, base + d.hasta, {
          class: d.severidad === "error" ? "cv-cod-error" : "cv-cod-aviso",
          "data-cod": id,
        }),
      );
      const finLinea = texto.indexOf("\n", d.desde);
      const fin = finLinea < 0 ? texto.length : finLinea;
      porLinea.set(fin, [...(porLinea.get(fin) ?? []), d]);
    }
    for (const [fin, lista] of porLinea) {
      const id = `m${siguienteId++}`;
      registro.set(id, lista);
      const error = lista.some((d) => d.severidad === "error");
      decos.push(
        Decoration.widget(
          base + fin,
          () => {
            const s = document.createElement("span");
            s.className = `cv-cod-marca ${error ? "error" : "aviso"}`;
            s.contentEditable = "false";
            s.dataset.cod = id;
            s.textContent = error ? "⚠" : "△";
            s.setAttribute("aria-label", lista.map((d) => d.que).join(" "));
            return s;
          },
          {
            side: 1,
            ignoreSelection: true,
            key: `${id}:${fin}:${lista.map((d) => d.que).join("|")}`,
          },
        ),
      );
    }
    return false;
  });
  return DecorationSet.create(doc, decos);
}

function hayCodigo(state: EditorState): boolean {
  let hay = false;
  state.doc.descendants((n) => {
    if (hay) return false;
    if (n.type.name === "codeBlock") hay = true;
    return !hay && !n.isTextblock;
  });
  return hay;
}

function pluginDiagnosticos() {
  // cada editor (cara) tiene su propio registro de explicaciones
  const registro = new Map<string, Diag[]>();
  return new Plugin<DecorationSet>({
    key: claveDiag,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        const nuevo = tr.getMeta(claveDiag) as DecorationSet | undefined;
        if (nuevo) return nuevo;
        return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
      },
    },
    props: {
      decorations: (state) => claveDiag.getState(state),
      handleDOMEvents: {
        mouseover: (_v, e) => {
          const el = (e.target as HTMLElement | null)?.closest?.(
            "[data-cod]",
          ) as HTMLElement | null;
          const lista = el ? registro.get(el.dataset.cod ?? "") : null;
          if (el && lista) mostrarTip(el, lista);
          return false;
        },
        mouseout: (_v, e) => {
          if ((e.target as HTMLElement | null)?.closest?.("[data-cod]"))
            programarOcultar();
          return false;
        },
        mousedown: (_v, e) => {
          const el = (e.target as HTMLElement | null)?.closest?.(
            ".cv-cod-marca",
          ) as HTMLElement | null;
          const lista = el ? registro.get(el.dataset.cod ?? "") : null;
          if (el && lista) {
            // en pantallas táctiles no hay «pasar el mouse»: un toque muestra la explicación
            e.preventDefault();
            mostrarTip(el, lista);
            return true;
          }
          return false;
        },
      },
    },
    view(view: EditorView) {
      let timer = 0;
      let vivo = true;
      let ultimaFirma = "";
      const correr = () => {
        if (!vivo) return;
        const activo = revisionActiva() && hayCodigo(view.state);
        if (!activo) {
          if (claveDiag.getState(view.state) !== DecorationSet.empty)
            view.dispatch(
              view.state.tr
                .setMeta(claveDiag, DecorationSet.empty)
                .setMeta("addToHistory", false),
            );
          ultimaFirma = "";
          return;
        }
        cargarVerificador()
          .then((m) => {
            if (
              !vivo ||
              (view as EditorView & { isDestroyed?: boolean }).isDestroyed
            )
              return;
            const decos = construir(view.state.doc, m, registro);
            const firma = decos
              .find()
              .map(
                (d) =>
                  `${d.from}-${d.to}-${(d.spec as { key?: string }).key ?? ""}`,
              )
              .join(",");
            if (firma === ultimaFirma && firma !== "") return;
            ultimaFirma = firma;
            view.dispatch(
              view.state.tr
                .setMeta(claveDiag, decos)
                .setMeta("addToHistory", false),
            );
          })
          .catch(() => {
            /* sin conexión al cargar el revisor: se intenta al siguiente cambio */
          });
      };
      const programar = (ms: number) => {
        window.clearTimeout(timer);
        timer = window.setTimeout(correr, ms);
      };
      programar(400);
      const quitar = useStore.subscribe((s, p) => {
        if (s.ui.revisarCodigo !== p.ui.revisarCodigo) programar(50);
      });
      return {
        update(v, prev) {
          if (v.state.doc !== prev.doc) programar(700);
        },
        destroy() {
          vivo = false;
          window.clearTimeout(timer);
          quitar();
          ocultarExplicacion();
        },
      };
    },
  });
}

/* ------------------------------------------------------------ autocompletar */

interface Abierto {
  /** Posición absoluta donde empieza la palabra que se completa. */
  desde: number;
  items: import("../../lib/codigo").Sugerencia[];
  indice: number;
}

const SUGERIBLES = new Set([
  "excel",
  "dax",
  "sql",
  "plsql",
  "python",
  "typescript",
  "javascript",
  "r",
  "vbnet",
  "cpp",
]);

function contexto(state: EditorState) {
  const s = state.selection;
  if (!s.empty) return null;
  const $p = s.$from;
  if ($p.parent.type.name !== "codeBlock") return null;
  const lang = ($p.parent.attrs.language as string) || "plaintext";
  return {
    lang,
    texto: $p.parent.textContent,
    off: $p.parentOffset,
    base: $p.start(),
  };
}

function pluginAutocompletar() {
  let abierto: Abierto | null = null;
  let tecleo = false;
  let caja: HTMLDivElement | null = null;
  let vistaActual: EditorView | null = null;

  const cerrar = () => {
    abierto = null;
    if (caja) caja.style.display = "none";
  };
  const aceptar = (view: EditorView, i: number) => {
    if (!abierto) return false;
    const it = abierto.items[i];
    if (!it) return false;
    const { from } = view.state.selection;
    const sig = view.state.doc.textBetween(
      from,
      Math.min(from + 1, view.state.doc.content.size),
      "\n",
      "\n",
    );
    const texto = it.texto + (it.funcion && sig !== "(" ? "(" : "");
    const tr = view.state.tr.insertText(texto, abierto.desde, from);
    cerrar();
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return true;
  };
  const pintar = (
    view: EditorView,
    pista?: { sintaxis: string; descripcion?: string; arg: number } | null,
  ) => {
    if (!caja) {
      caja = document.createElement("div");
      caja.className = "cv-autocompletar";
      caja.setAttribute("role", "listbox");
      caja.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const el = (e.target as HTMLElement).closest(
          "[data-i]",
        ) as HTMLElement | null;
        if (el && vistaActual) aceptar(vistaActual, Number(el.dataset.i));
      });
      document.body.appendChild(caja);
    }
    let html = "";
    if (abierto) {
      html = abierto.items
        .map((it, i) => {
          const sel = i === abierto!.indice;
          // la sintaxis va al lado de cada sugerencia (como en Excel); la elegida muestra además qué hace
          const args =
            !sel && it.sintaxis
              ? it.sintaxis.slice(it.sintaxis.indexOf("("))
              : "";
          return `<div class="cv-ac-item${sel ? " sel" : ""}" data-i="${i}" role="option" aria-selected="${sel}"><span class="cv-ac-nombre">${escapar(it.texto)}</span>${args ? `<span class="cv-ac-args">${escapar(args)}</span>` : ""}${it.alterno ? `<span class="cv-ac-alt">${escapar(it.alterno)}</span>` : ""}${sel && (it.sintaxis || it.descripcion) ? `<div class="cv-ac-det">${it.sintaxis ? `<code>${escapar(it.sintaxis)}</code>` : ""}${it.descripcion ? `<span>${escapar(it.descripcion)}</span>` : ""}</div>` : ""}</div>`;
        })
        .join("");
      html +=
        '<div class="cv-ac-pie">↑↓ elegir · Enter o Tab poner · Esc cerrar</div>';
    } else if (pista) {
      const partes = pista.sintaxis.match(/^([^(]*\()(.*)(\))$/);
      let cuerpo = escapar(pista.sintaxis);
      if (partes) {
        const args = partes[2]
          .match(/[^,;]*[,;]?/g)
          ?.map((a) => a.trim())
          .filter(Boolean) ?? [partes[2]];
        const k = Math.min(pista.arg, args.length - 1);
        cuerpo =
          escapar(partes[1]) +
          args
            .map((a, i) => (i === k ? `<b>${escapar(a)}</b>` : escapar(a)))
            .join(" ") +
          escapar(partes[3]);
      }
      html = `<div class="cv-ac-pista"><code>${cuerpo}</code>${pista.descripcion ? `<span>${escapar(pista.descripcion)}</span>` : ""}</div>`;
    }
    if (!html) return cerrar();
    caja.innerHTML = html;
    caja.classList.toggle("solo-pista", !abierto);
    caja.style.display = "block";
    const pos = abierto ? abierto.desde : view.state.selection.from;
    let c;
    try {
      c = view.coordsAtPos(pos);
    } catch {
      return cerrar();
    }
    const w = Math.min(abierto ? 440 : 420, window.innerWidth - 16);
    caja.style.maxWidth = `${w}px`;
    caja.style.left = `${Math.max(8, Math.min(c.left, window.innerWidth - w - 8))}px`;
    const alto = caja.offsetHeight;
    caja.style.top = `${c.bottom + 4 + alto > window.innerHeight - 8 && c.top - alto - 4 > 8 ? c.top - alto - 4 : c.bottom + 4}px`;
    caja.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  };

  return new Plugin({
    key: new PluginKey("cvAutocompletar"),
    props: {
      handleTextInput: () => {
        tecleo = true;
        return false;
      },
      handleKeyDown: (view, e) => {
        if (e.key === "Backspace") tecleo = true;
        if (!abierto) {
          if (e.key === "Escape" && caja?.style.display === "block") {
            cerrar();
            return true;
          }
          return false;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          const n = abierto.items.length;
          abierto.indice =
            (abierto.indice + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
          pintar(view);
          return true;
        }
        if (e.key === "Enter" || e.key === "Tab")
          return aceptar(view, abierto.indice);
        if (e.key === "Escape") {
          cerrar();
          return true;
        }
        if (e.key === "PageDown" || e.key === "PageUp") {
          const n = abierto.items.length;
          abierto.indice = Math.max(
            0,
            Math.min(n - 1, abierto.indice + (e.key === "PageDown" ? 8 : -8)),
          );
          pintar(view);
          return true;
        }
        return false;
      },
      handleDOMEvents: {
        blur: () => {
          window.setTimeout(cerrar, 120);
          return false;
        },
      },
    },
    view(view) {
      vistaActual = view;
      return {
        update(v, prev) {
          vistaActual = v;
          const fueTecleo = tecleo;
          tecleo = false;
          if (!revisionActiva()) return cerrar();
          const ctx = contexto(v.state);
          if (!ctx || !SUGERIBLES.has(ctx.lang)) return cerrar();
          if (v.state.doc === prev.doc && v.state.selection.eq(prev.selection))
            return;
          if (!modulo) {
            void cargarVerificador().catch(() => {});
            return cerrar();
          }
          if (fueTecleo && v.state.doc !== prev.doc) {
            const p = modulo.sugerir(ctx.lang, ctx.texto, ctx.off);
            if (p && p.items.length) {
              abierto = {
                desde: ctx.base + p.desde,
                items: p.items,
                indice: 0,
              };
              return pintar(v);
            }
          } else if (abierto) {
            // el cursor se movió: si sigue dentro de la palabra, se actualiza; si no, se cierra
            const p = modulo.sugerir(ctx.lang, ctx.texto, ctx.off);
            if (p && ctx.base + p.desde === abierto.desde && p.items.length) {
              abierto = {
                ...abierto,
                items: p.items,
                indice: Math.min(abierto.indice, p.items.length - 1),
              };
              return pintar(v);
            }
          }
          abierto = null;
          // fuera de una palabra: en Excel y DAX se muestra la sintaxis de la función en la que estás
          const pista =
            ctx.lang === "excel" || ctx.lang === "dax"
              ? modulo.pistaFuncion(ctx.lang, ctx.texto, ctx.off)
              : null;
          if (pista && v.hasFocus()) pintar(v, pista);
          else cerrar();
        },
        destroy() {
          cerrar();
          caja?.remove();
          caja = null;
          vistaActual = null;
        },
      };
    },
  });
}

export const VerificadorCodigo = Extension.create({
  name: "verificadorCodigo",
  // antes que las teclas del bloque de código (flechas, Enter, Tab)
  priority: 1000,
  addProseMirrorPlugins() {
    return [pluginDiagnosticos(), pluginAutocompletar()];
  },
});

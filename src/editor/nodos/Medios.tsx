import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from "@tiptap/react";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { common, createLowlight } from "lowlight";
import excel from "highlight.js/lib/languages/excel";
import { Plugin, PluginKey, Selection, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/core";
import { lazy, Suspense, useCallback, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  Trash2,
  ExternalLink,
  Wand2,
} from "lucide-react";
import {
  blobDeDataURL,
  copiarAlPortapapeles,
  descargar,
  tamanoLegible,
} from "../../lib/archivos";
import { EstadoCodigo, PanelCodigo, useVerificacion } from "./CodigoRevision";
import { Flotante } from "../../components/Flotante";

// «Crear fórmula» y las acciones guiadas se cargan solo al abrirlas (no pesan al abrir la app)
const CrearCodigo = lazy(() => import("./CrearCodigo"));
const CON_CREAR = new Set([
  "excel",
  "dax",
  "sql",
  "plsql",
  "python",
  "javascript",
  "typescript",
  "json",
  "xml",
  "css",
  "bash",
  "vbnet",
  "r",
  "java",
  "csharp",
  "cpp",
  "markdown",
]);

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    mediosCV: {
      insertarVideo: (url: string) => ReturnType;
      insertarAdjunto: (o: {
        nombre: string;
        mime: string;
        tamano: number;
        datos: string;
      }) => ReturnType;
    };
  }
}

/** Convierte un enlace de YouTube, Vimeo o un archivo de video en algo que se pueda insertar. */
export function analizarVideo(
  url: string,
): { tipo: "youtube" | "vimeo" | "archivo"; src: string } | null {
  const u = url.trim();
  if (!u) return null;
  const yt = u.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/,
  );
  if (yt)
    return {
      tipo: "youtube",
      src: `https://www.youtube-nocookie.com/embed/${yt[1]}`,
    };
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm)
    return { tipo: "vimeo", src: `https://player.vimeo.com/video/${vm[1]}` };
  if (/^data:video\//.test(u) || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(u))
    return { tipo: "archivo", src: u };
  return null;
}

export const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: "" },
      tipo: { default: "youtube" },
      url: { default: "" },
      ancho: { default: 560 },
    };
  },
  parseHTML: () => [
    {
      tag: "div[data-video]",
      getAttrs: (el) => ({
        src: (el as HTMLElement).getAttribute("data-src"),
        tipo: (el as HTMLElement).getAttribute("data-tipo"),
        url: (el as HTMLElement).getAttribute("data-url") || "",
        ancho: Number((el as HTMLElement).getAttribute("data-ancho")) || 560,
      }),
    },
  ],
  renderHTML({ node, HTMLAttributes }) {
    const a = node.attrs;
    const attrs = mergeAttributes(HTMLAttributes, {
      "data-video": "",
      "data-src": a.src,
      "data-tipo": a.tipo,
      "data-url": a.url,
      "data-ancho": a.ancho,
      class: "cv-video",
    });
    if (a.tipo === "archivo")
      return [
        "div",
        attrs,
        [
          "video",
          {
            src: a.src,
            controls: "true",
            style: `width:${a.ancho}px;max-width:100%`,
          },
        ],
      ];
    return [
      "div",
      attrs,
      [
        "iframe",
        {
          src: a.src,
          width: a.ancho,
          height: Math.round(a.ancho * 0.5625),
          allowfullscreen: "true",
          frameborder: "0",
          style: "max-width:100%",
        },
      ],
    ];
  },
  addCommands() {
    return {
      insertarVideo:
        (url) =>
        ({ commands }) => {
          const v = analizarVideo(url);
          if (!v) return false;
          return commands.insertContent({
            type: this.name,
            attrs: { ...v, url },
          });
        },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaVideo);
  },
});

function VistaVideo({
  node,
  updateAttributes,
  selected,
  deleteNode,
  editor,
}: ReactNodeViewProps) {
  const a = node.attrs as {
    src: string;
    tipo: string;
    url: string;
    ancho: number;
  };
  const iniciar = (e: React.MouseEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = a.ancho;
    const el = (e.currentTarget as HTMLElement).parentElement!;
    const esc = el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;
    let w = w0;
    const mover = (ev: MouseEvent) => {
      w = Math.max(200, Math.min(1400, w0 + (ev.clientX - x0) / esc));
      el.style.width = `${w}px`;
    };
    const soltar = () => {
      window.removeEventListener("mousemove", mover);
      window.removeEventListener("mouseup", soltar);
      updateAttributes({ ancho: Math.round(w) });
    };
    window.addEventListener("mousemove", mover);
    window.addEventListener("mouseup", soltar);
  };
  return (
    <NodeViewWrapper
      className={`cv-video ${selected ? "cv-sel" : ""}`}
      data-drag-handle=""
    >
      <div
        className="cv-video-caja"
        style={{ width: a.ancho }}
        contentEditable={false}
      >
        {a.tipo === "archivo" ? (
          <video src={a.src} controls style={{ width: "100%" }} />
        ) : (
          <div className="cv-video-marco">
            <iframe
              src={a.src}
              title="Video"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
              allowFullScreen
            />
            {!selected && <div className="cv-video-velo" />}
          </div>
        )}
        {selected && editor.isEditable && (
          <>
            <span className="cv-fig-asa der" onMouseDown={iniciar} />
            <div className="cv-fig-barra">
              {a.url && !a.url.startsWith("data:") && (
                <a
                  className="btn-icono"
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir en otra pestaña"
                >
                  <ExternalLink size={14} />
                </a>
              )}
              <span className="cv-fig-medida">{a.ancho} px</span>
              <button title="Eliminar video" onClick={() => deleteNode()}>
                <Trash2 size={14} />
              </button>
            </div>
          </>
        )}
      </div>
    </NodeViewWrapper>
  );
}

/** Archivo adjunto (PDF, Excel, Word…) guardado dentro del cuaderno. */
export const Adjunto = Node.create({
  name: "adjunto",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      nombre: { default: "archivo" },
      mime: { default: "" },
      tamano: { default: 0 },
      datos: { default: "" },
    };
  },
  parseHTML: () => [
    {
      tag: "a[data-adjunto]",
      getAttrs: (el) => ({
        nombre: (el as HTMLElement).getAttribute("download") || "archivo",
        mime: (el as HTMLElement).getAttribute("data-mime") || "",
        tamano: Number((el as HTMLElement).getAttribute("data-tamano")) || 0,
        datos: (el as HTMLElement).getAttribute("href") || "",
      }),
    },
  ],
  renderHTML: ({ node, HTMLAttributes }) => [
    "a",
    mergeAttributes(HTMLAttributes, {
      "data-adjunto": "",
      class: "cv-adjunto",
      href: node.attrs.datos,
      download: node.attrs.nombre,
      "data-mime": node.attrs.mime,
      "data-tamano": node.attrs.tamano,
    }),
    `📎 ${node.attrs.nombre}`,
  ],
  addCommands() {
    return {
      insertarAdjunto:
        (o) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: o }),
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaAdjunto);
  },
});

function VistaAdjunto({
  node,
  selected,
  deleteNode,
  editor,
}: ReactNodeViewProps) {
  const a = node.attrs as {
    nombre: string;
    mime: string;
    tamano: number;
    datos: string;
  };
  const abrir = () => {
    const w = window.open();
    if (w)
      w.document.write(
        `<iframe src="${a.datos}" style="border:0;width:100%;height:100%"></iframe>`,
      );
  };
  return (
    <NodeViewWrapper
      className={`cv-adjunto ${selected ? "cv-sel" : ""}`}
      data-drag-handle=""
    >
      <div className="cv-adjunto-chip" contentEditable={false}>
        <FileText size={18} />
        <div className="cv-adjunto-info">
          <strong>{a.nombre}</strong>
          <small>
            {a.mime || "archivo"} · {tamanoLegible(a.tamano)}
          </small>
        </div>
        <button
          className="btn-icono"
          title="Descargar"
          aria-label={`Descargar ${a.nombre}`}
          onClick={async () =>
            void descargar(a.nombre, await blobDeDataURL(a.datos), a.mime)
          }
        >
          <Download size={15} />
        </button>
        {/^data:(application\/pdf|image\/|text\/)/.test(a.datos) && (
          <button className="btn-icono" title="Abrir" onClick={abrir}>
            <ExternalLink size={15} />
          </button>
        )}
        {editor.isEditable && (
          <button
            className="btn-icono"
            title="Quitar"
            onClick={() => deleteNode()}
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </NodeViewWrapper>
  );
}

// ───────────────────────── Bloque de código con lenguaje y copiar ─────────────────────────

export const lowlight = createLowlight(common);
lowlight.register({ excel });
// DAX se parece a las fórmulas de Excel; PL/SQL (Oracle) se colorea como SQL.
lowlight.registerAlias({ excel: ["dax"], sql: ["plsql"] });

export const LENGUAJES: { valor: string; etiqueta: string }[] = [
  { valor: "plaintext", etiqueta: "Texto" },
  { valor: "sql", etiqueta: "SQL" },
  { valor: "plsql", etiqueta: "PL/SQL (Oracle)" },
  { valor: "javascript", etiqueta: "JavaScript" },
  { valor: "typescript", etiqueta: "TypeScript" },
  { valor: "python", etiqueta: "Python" },
  { valor: "json", etiqueta: "JSON" },
  { valor: "xml", etiqueta: "HTML / XML" },
  { valor: "css", etiqueta: "CSS" },
  { valor: "bash", etiqueta: "Bash" },
  { valor: "vbnet", etiqueta: "VBA / VB" },
  { valor: "r", etiqueta: "R" },
  { valor: "java", etiqueta: "Java" },
  { valor: "csharp", etiqueta: "C#" },
  { valor: "cpp", etiqueta: "C++" },
  { valor: "markdown", etiqueta: "Markdown" },
  { valor: "excel", etiqueta: "Fórmula de Excel" },
  { valor: "dax", etiqueta: "DAX (Power BI)" },
];

/** Sale del bloque de código: pone (o usa) una línea normal antes o después y deja ahí el cursor. */
function salirDelCodigo(editor: Editor, haciaArriba: boolean): boolean {
  const { state, view } = editor;
  const { $from } = state.selection;
  if ($from.parent.type.name !== "codeBlock") return false;
  const pos = haciaArriba ? $from.before() : $from.after();
  const vecino = haciaArriba
    ? state.doc.resolve(pos).nodeBefore
    : state.doc.resolve(pos).nodeAfter;
  const tr = state.tr;
  if (vecino) {
    const sel = Selection.findFrom(tr.doc.resolve(pos), haciaArriba ? -1 : 1);
    if (!sel) return false;
    tr.setSelection(sel);
  } else {
    tr.insert(pos, state.schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, pos + 1));
  }
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** Máximo de espacios que pone la flecha derecha o el clic a la derecha de una línea de código. */
const MAX_COLUMNA = 160;

/** Inicio y texto de la línea de código donde está el desplazamiento `off`. */
function lineaCodigo(texto: string, off: number) {
  const ini = texto.lastIndexOf("\n", off - 1) + 1;
  const finRel = texto.indexOf("\n", off);
  const fin = finRel < 0 ? texto.length : finRel;
  return { ini, fin, linea: texto.slice(ini, fin) };
}

let lienzoCodigo: CanvasRenderingContext2D | null = null;
/** Ancho de un carácter con la letra del bloque de código (es de ancho fijo). */
function anchoCaracter(el: Element): number {
  try {
    const cs = getComputedStyle(el);
    lienzoCodigo =
      lienzoCodigo ?? document.createElement("canvas").getContext("2d");
    if (!lienzoCodigo) return 8;
    lienzoCodigo.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const w = lienzoCodigo.measureText("0").width;
    return Number.isFinite(w) && w > 1 ? w : 8;
  } catch {
    return 8;
  }
}

/**
 * Clic en una línea de código vacía: el cursor queda donde se tocó (se agregan los espacios que faltan),
 * como al escribir en cualquier punto de la hoja. Solo con un clic simple sin
 * arrastrar; arrastrar sigue seleccionando como siempre.
 */
function clicLibreEnCodigo(view: EditorView, event: MouseEvent) {
  if (
    event.button !== 0 ||
    event.detail > 1 ||
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    !view.editable
  )
    return;
  const pre = (event.target as Element | null)?.closest?.("pre.cv-codigo");
  if (!pre || !view.dom.contains(pre)) return;
  const x0 = event.clientX;
  const y0 = event.clientY;
  const soltar = (e: MouseEvent) => {
    window.removeEventListener("mouseup", soltar, true);
    if (Math.abs(e.clientX - x0) > 4 || Math.abs(e.clientY - y0) > 4) return;
    setTimeout(() => {
      if ((view as EditorView & { isDestroyed?: boolean }).isDestroyed) return;
      const { selection, doc } = view.state;
      if (!selection.empty) return;
      const $p = selection.$from;
      if ($p.parent.type.name !== "codeBlock") return;
      const texto = $p.parent.textContent;
      const off = $p.parentOffset;
      if (off < texto.length && texto[off] !== "\n") return;
      let c;
      try {
        c = view.coordsAtPos(selection.from);
      } catch {
        return;
      }
      // solo si el clic fue en la misma línea del cursor (no en el borde de abajo del bloque)
      if (y0 < c.top - 2 || y0 > c.bottom + 2) return;
      const code = pre.querySelector("code") ?? pre;
      const w = anchoCaracter(code);
      const n = Math.round((x0 - c.left) / w);
      if (n < 1) return;
      const { linea } = lineaCodigo(texto, off);
      // solo en líneas vacías (o con solo espacios): a la derecha de un texto el clic va al final, como siempre
      if (linea.trim()) return;
      const cuantos = Math.min(n, Math.max(0, MAX_COLUMNA - linea.length));
      if (cuantos < 1 || view.state.doc !== doc) return;
      view.dispatch(view.state.tr.insertText(" ".repeat(cuantos)));
    }, 0);
  };
  window.addEventListener("mouseup", soltar, true);
}

/**
 * Bloque de código: Enter siempre agrega una línea (sin límite) y Tab sangra 4 espacios.
 * En una línea vacía la flecha derecha corre el cursor un espacio (como en la hoja) y un clic deja el
 * cursor donde se tocó. Se sale con la flecha abajo en la última línea, la flecha
 * derecha al final del código, la flecha arriba o izquierda al inicio, o con un clic fuera.
 */
export const BloqueCodigo = CodeBlockLowlight.extend({
  addNodeView() {
    return ReactNodeViewRenderer(VistaCodigo, {
      // la cabecera y los paneles (revisar, crear fórmula) son de la página, no del texto: un clic
      // ahí no debe mover el cursor del editor ni robarle el foco a las casillas
      stopEvent: ({ event }) => {
        const t = event.target as HTMLElement | null;
        return (
          !!t?.closest?.(".cv-cod-panel, .cv-codigo-cab") &&
          !event.type.startsWith("drag") &&
          event.type !== "drop"
        );
      },
    });
  },
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        key: new PluginKey("clicLibreCodigo"),
        props: {
          handleDOMEvents: {
            mousedown: (view, event) => {
              clicLibreEnCodigo(view, event);
              return false;
            },
          },
        },
      }),
    ];
  },
  addKeyboardShortcuts() {
    const enCodigo = () => {
      const s = this.editor.state.selection;
      return s.empty && s.$from.parent.type.name === "codeBlock"
        ? s.$from
        : null;
    };
    return {
      ...this.parent?.(),
      ArrowDown: () =>
        !!enCodigo() &&
        this.editor.view.endOfTextblock("down") &&
        salirDelCodigo(this.editor, false),
      ArrowUp: () =>
        !!enCodigo() &&
        this.editor.view.endOfTextblock("up") &&
        salirDelCodigo(this.editor, true),
      ArrowRight: () => {
        const $p = enCodigo();
        if (!$p) return false;
        const texto = $p.parent.textContent;
        const off = $p.parentOffset;
        if (off === texto.length || texto[off] === "\n") {
          const { linea } = lineaCodigo(texto, off);
          // línea vacía (o solo espacios): la flecha derecha corre el cursor un espacio, no baja de línea
          if (!linea.trim()) {
            if (linea.length < MAX_COLUMNA)
              this.editor.view.dispatch(
                this.editor.state.tr.insertText(" ").scrollIntoView(),
              );
            return true;
          }
        }
        return off === texto.length && salirDelCodigo(this.editor, false);
      },
      ArrowLeft: () => {
        const $p = enCodigo();
        return (
          !!$p && $p.parentOffset === 0 && salirDelCodigo(this.editor, true)
        );
      },
    };
  },
}).configure({
  lowlight,
  defaultLanguage: "plaintext",
  HTMLAttributes: { class: "cv-codigo" },
  exitOnTripleEnter: false,
  exitOnArrowDown: false,
  exitOnArrowUp: false,
  enableTabIndentation: true,
  tabSize: 4,
});

/** Pone otro bloque de código (con el lenguaje elegido) justo debajo de este. */
function bloqueDebajo(
  editor: Editor,
  getPos: () => number | undefined,
  language: string,
) {
  const p = getPos();
  if (typeof p !== "number") return;
  const n = editor.state.doc.nodeAt(p);
  if (!n) return;
  const at = p + n.nodeSize;
  editor
    .chain()
    .insertContentAt(at, { type: "codeBlock", attrs: { language } })
    .command(({ tr }) => {
      tr.setSelection(TextSelection.create(tr.doc, at + 1));
      return true;
    })
    .scrollIntoView()
    .focus()
    .run();
}

function VistaCodigo({
  node,
  updateAttributes,
  editor,
  getPos,
}: ReactNodeViewProps) {
  const [copiado, setCopiado] = useState(false);
  const [abierto, setAbierto] = useState<"revision" | "crear" | null>(null);
  // «Crear fórmula» queda montado después de abrirlo una vez: al cerrarlo y volver, sigue lo avanzado
  const [crearMontado, setCrearMontado] = useState(false);
  const cab = useRef<HTMLDivElement>(null);
  const ancla = useCallback(
    () =>
      (cab.current?.closest(".cv-codigo-bloque") as HTMLElement | null) ??
      cab.current,
    [],
  );
  const panel = abierto === "revision";
  const setPanel = (f: (x: boolean) => boolean) =>
    setAbierto((a) => (f(a === "revision") ? "revision" : null));
  const lang = (node.attrs.language as string) || "plaintext";
  const texto = node.textContent;
  const v = useVerificacion(lang, texto);
  const gp = getPos as () => number | undefined;
  return (
    <NodeViewWrapper className="cv-codigo-bloque">
      <div className="cv-codigo-cab" contentEditable={false} ref={cab}>
        <select
          value={lang}
          disabled={!editor.isEditable}
          onChange={(e) => updateAttributes({ language: e.target.value })}
          aria-label="Lenguaje del código"
        >
          {LENGUAJES.map((l) => (
            <option key={l.valor} value={l.valor}>
              {l.etiqueta}
            </option>
          ))}
        </select>
        <button
          className="btn-icono"
          title="Copiar código"
          onClick={async () => {
            if (await copiarAlPortapapeles(node.textContent)) {
              setCopiado(true);
              setTimeout(() => setCopiado(false), 1500);
            }
          }}
        >
          {copiado ? <Check size={14} /> : <Copy size={14} />}
          <span>{copiado ? "Copiado" : "Copiar"}</span>
        </button>
        <EstadoCodigo
          v={v}
          abierto={panel}
          onClick={() => setPanel((x) => !x)}
        />
        {CON_CREAR.has(lang) && (
          <button
            className={`btn-icono cv-cod-crear ${abierto === "crear" ? "on" : ""}`}
            onClick={() => {
              setCrearMontado(true);
              setAbierto((a) => (a === "crear" ? null : "crear"));
            }}
            aria-expanded={abierto === "crear"}
            title={
              lang === "excel" || lang === "dax"
                ? "Crear una fórmula paso a paso, con cada dato explicado"
                : "Acciones guiadas: plantillas que llenas y se revisan"
            }
          >
            <Wand2 size={14} />
            <span>
              {lang === "excel" || lang === "dax"
                ? "Crear fórmula"
                : "Acciones"}
            </span>
          </button>
        )}
        {editor.isEditable && (
          <select
            className="cv-cod-mas"
            value=""
            onChange={(e) => {
              if (e.target.value) bloqueDebajo(editor, gp, e.target.value);
            }}
            aria-label="Añadir otro bloque de código debajo"
            title="Añadir otro bloque de código debajo (cada bloque tiene un lenguaje)"
          >
            <option value="">＋ bloque</option>
            {LENGUAJES.map((l) => (
              <option key={l.valor} value={l.valor}>
                {l.etiqueta}
              </option>
            ))}
          </select>
        )}
      </div>
      {/* los paneles flotan sobre la página: no empujan el bloque a otra cara ni se cortan */}
      {panel && v?.revisado && (
        <Flotante ancla={ancla} etiqueta="Revisión del código">
          <PanelCodigo
            v={v}
            lang={lang}
            texto={texto}
            editor={editor}
            getPos={gp}
            onCerrar={() => setAbierto(null)}
          />
        </Flotante>
      )}
      {crearMontado && CON_CREAR.has(lang) && (
        <Flotante
          ancla={ancla}
          visible={abierto === "crear"}
          etiqueta={
            lang === "excel" || lang === "dax" ? "Crear fórmula" : "Acciones guiadas"
          }
        >
          <Suspense fallback={<div className="cv-cod-panel">Cargando…</div>}>
            <CrearCodigo
              key={lang}
              lang={lang}
              texto={texto}
              editor={editor}
              getPos={gp}
              visible={abierto === "crear"}
              onCerrar={() => setAbierto(null)}
            />
          </Suspense>
        </Flotante>
      )}
      <pre className={`cv-codigo hljs language-${lang}`}>
        <NodeViewContent<"code"> as="code" />
      </pre>
    </NodeViewWrapper>
  );
}

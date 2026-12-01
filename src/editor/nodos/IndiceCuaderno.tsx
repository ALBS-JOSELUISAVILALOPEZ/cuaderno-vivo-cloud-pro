import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from "@tiptap/react";
import { ListTree, Trash2 } from "lucide-react";
import { useStore, rutaDeCara } from "../../store/useStore";
import {
  construirIndice,
  cuadernosEnAlcance,
  type AlcanceIndice,
} from "../../lib/indice";
import { caraDeEditor } from "../registro";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    indiceCV: {
      insertarIndice: (alcance?: AlcanceIndice) => ReturnType;
    };
  }
}

/** Índice (tabla de contenidos) del cuaderno insertado en una hoja, con enlaces. */
export const IndiceCuaderno = Node.create({
  name: "indiceCuaderno",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { alcance: { default: "cuaderno" }, tipos: { default: "titulos" } };
  },
  parseHTML: () => [
    {
      tag: "nav[data-indice]",
      getAttrs: (el) => ({
        alcance: (el as HTMLElement).getAttribute("data-indice") || "cuaderno",
      }),
    },
  ],
  renderHTML: ({ node, HTMLAttributes }) => [
    "nav",
    mergeAttributes(HTMLAttributes, {
      "data-indice": node.attrs.alcance,
      class: "cv-indice-nodo",
    }),
    ["strong", {}, "Índice"],
  ],
  addCommands() {
    return {
      insertarIndice:
        (alcance = "cuaderno") =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { alcance } }),
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaIndice);
  },
});

function VistaIndice({
  node,
  editor,
  updateAttributes,
  deleteNode,
  selected,
}: ReactNodeViewProps) {
  const caraId = caraDeEditor(editor);
  const b = useStore((s) => s.biblioteca);
  const contenidos = useStore((s) => s.contenidos);
  const irA = useStore((s) => s.irA);
  const cuadernoId = caraId ? rutaDeCara(b, caraId).cuaderno?.id : undefined;
  const alcance = (node.attrs.alcance as AlcanceIndice) || "cuaderno";
  const tipos = (node.attrs.tipos as string) || "titulos";
  const entradas = cuadernoId
    ? construirIndice(
        b,
        contenidos,
        cuadernosEnAlcance(b, cuadernoId, alcance),
      ).filter((e) =>
        tipos === "todo"
          ? true
          : tipos === "tablas"
            ? e.tipo === "tabla" || e.tipo === "figura"
            : ["tema", "titulo", "protocolo", "repregunta"].includes(e.tipo),
      )
    : [];
  return (
    <NodeViewWrapper className={`cv-indice-nodo ${selected ? "cv-sel" : ""}`}>
      <div contentEditable={false}>
        <div className="cv-indice-nodo-cab">
          <ListTree size={16} />
          <strong>Índice</strong>
          <span className="flex" />
          {editor.isEditable && (
            <>
              <select
                value={alcance}
                onChange={(e) => updateAttributes({ alcance: e.target.value })}
                aria-label="Alcance del índice"
              >
                <option value="cuaderno">Este cuaderno</option>
                <option value="libro">Todo el libro</option>
                <option value="tomo">Todo el tomo</option>
                <option value="global">Toda la biblioteca</option>
              </select>
              <select
                value={tipos}
                onChange={(e) => updateAttributes({ tipos: e.target.value })}
                aria-label="Qué mostrar"
              >
                <option value="titulos">Temas y títulos</option>
                <option value="tablas">Tablas y figuras</option>
                <option value="todo">Todo</option>
              </select>
              <button
                className="btn-icono"
                title="Quitar índice"
                onClick={() => deleteNode()}
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
        {entradas.length === 0 ? (
          <p className="cv-vacio">
            Aún no hay títulos. Usa Título 1–4, temas del encabezado o
            protocolos y aparecerán aquí.
          </p>
        ) : (
          <ol className="cv-indice-lista">
            {entradas.map((e, i) => (
              <li key={i} className={`n${Math.min(4, e.nivel)} t-${e.tipo}`}>
                <a
                  href={`#cara:${e.caraId}`}
                  onClick={(ev) => {
                    ev.preventDefault();
                    irA(e.caraId, e.pos >= 0 ? { pos: e.pos } : {});
                  }}
                >
                  <span>
                    {e.numero && <b className="cv-indice-num">{e.numero}</b>}
                    {e.texto}
                  </span>
                  <small>
                    {alcance === "cuaderno"
                      ? e.etiquetaCara
                      : `${e.ruta} · ${e.etiquetaCara}`}
                  </small>
                </a>
              </li>
            ))}
          </ol>
        )}
      </div>
    </NodeViewWrapper>
  );
}

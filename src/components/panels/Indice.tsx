import { useMemo, useState } from "react";
import {
  ListTree,
  Hash,
  ClipboardList,
  MessageCircleQuestion,
  Table2,
  Image,
  Calculator,
  Shapes,
  Video,
  Heading,
} from "lucide-react";
import { getStore, useStore } from "../../store/useStore";
import { NORMAS_TITULOS, normaTitulos } from "../../lib/normasTitulos";
import {
  construirIndice,
  cuadernosEnAlcance,
  type AlcanceIndice,
  type TipoEntrada,
} from "../../lib/indice";

const ICONO: Record<TipoEntrada, typeof Hash> = {
  tema: Hash,
  titulo: Heading,
  protocolo: ClipboardList,
  repregunta: MessageCircleQuestion,
  tabla: Table2,
  figura: Image,
  calculadora: Calculator,
  esquema: Shapes,
  video: Video,
};

type Filtro = "temas" | "solo-temas" | "todo" | "protocolos" | "tablas";

/** De dónde sale cada entrada (José, 13 dic 2026: veía entradas que no sabía de dónde venían). */
const ORIGEN: Record<string, string> = {
  tema: "Tema que pusiste en el encabezado de la cara («+ tema»)",
  titulo: "Línea con estilo de título (Título 1 a 4), también si vino así al pegar. Para sacarla del índice, ponle estilo Normal (Ctrl+Alt+0)",
  protocolo: "Título de un protocolo",
  repregunta: "Repregunta",
  tabla: "Tabla (se nombra con su primera fila)",
  figura: "Figura o imagen",
  calculadora: "Calculadora",
  esquema: "Esquema",
  video: "Video",
};

/** Índice temático: los temas (subtítulos del encabezado) y títulos, con enlace a su cara. Distinto de la Biblioteca. */
export function PanelIndice() {
  const b = useStore((s) => s.biblioteca);
  const contenidos = useStore((s) => s.contenidos);
  const cuadernoId = useStore((s) => s.ui.cuadernoId);
  const irA = useStore((s) => s.irA);
  const norma = normaTitulos(useStore((s) => s.biblioteca.meta.normaTitulos));
  const [alcance, setAlcance] = useState<AlcanceIndice>("cuaderno");
  const [filtro, setFiltro] = useState<Filtro>("temas");
  const [texto, setTexto] = useState("");

  const entradas = useMemo(() => {
    if (!cuadernoId) return [];
    const todas = construirIndice(
      b,
      contenidos,
      cuadernosEnAlcance(b, cuadernoId, alcance),
    );
    const t = texto.trim().toLowerCase();
    return todas.filter((e) => {
      if (filtro === "temas" && !["tema", "titulo"].includes(e.tipo))
        return false;
      if (filtro === "solo-temas" && e.tipo !== "tema") return false;
      if (
        filtro === "protocolos" &&
        !["protocolo", "repregunta"].includes(e.tipo)
      )
        return false;
      if (
        filtro === "tablas" &&
        !["tabla", "figura", "calculadora", "esquema", "video"].includes(e.tipo)
      )
        return false;
      return !t || e.texto.toLowerCase().includes(t);
    });
  }, [b, contenidos, cuadernoId, alcance, filtro, texto]);

  // agrupar por cuaderno y por cara
  const grupos = useMemo(() => {
    const g: {
      clave: string;
      ruta: string;
      cara: string;
      caraId: string;
      items: typeof entradas;
    }[] = [];
    for (const e of entradas) {
      const ult = g[g.length - 1];
      if (ult && ult.caraId === e.caraId) ult.items.push(e);
      else
        g.push({
          clave: e.caraId + g.length,
          ruta: e.ruta,
          cara: e.etiquetaCara,
          caraId: e.caraId,
          items: [e],
        });
    }
    return g;
  }, [entradas]);

  return (
    <div className="cv-panel">
      <div className="cv-panel-cab">
        <h2>
          <ListTree size={16} /> Índice temático
        </h2>
      </div>
      <div className="cv-panel-filtros">
        <label className="cv-campo-mini">
          <span>Alcance</span>
          <select
            value={alcance}
            onChange={(e) => setAlcance(e.target.value as AlcanceIndice)}
          >
            <option value="cuaderno">Este cuaderno</option>
            <option value="libro">Todo el libro</option>
            <option value="tomo">Todo el tomo</option>
            <option value="global">Toda la biblioteca</option>
          </select>
        </label>
        <label className="cv-campo-mini">
          <span>Mostrar</span>
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as Filtro)}
          >
            <option value="temas">Temas y títulos</option>
            <option value="solo-temas">Solo los temas del encabezado</option>
            <option value="protocolos">Protocolos y repreguntas</option>
            <option value="tablas">Tablas, figuras y calculadoras</option>
            <option value="todo">Todo</option>
          </select>
        </label>
        <label
          className="cv-campo-mini"
          title="La misma norma de la barra de formato: cambia cómo se ven y se numeran los títulos en las caras y aquí."
        >
          <span>Títulos</span>
          <select
            value={norma.id}
            onChange={(e) =>
              getStore().setMeta({ normaTitulos: e.target.value })
            }
          >
            {NORMAS_TITULOS.map((n) => (
              <option key={n.id} value={n.id}>
                {n.nombre}
              </option>
            ))}
          </select>
        </label>
        <input
          className="cv-filtro"
          placeholder="Filtrar el índice…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Filtrar el índice"
        />
      </div>
      {grupos.length === 0 ? (
        <p className="cv-vacio">
          No hay entradas. Agrega temas en el encabezado de la cara (botón «+
          tema»), usa Título 1 a 4, o inserta protocolos: aparecerán aquí con su
          enlace.
        </p>
      ) : (
        <div className="cv-indice">
          {grupos.map((g) => (
            <div key={g.clave} className="cv-indice-grupo">
              <button
                className="cv-indice-cara"
                onClick={() => irA(g.caraId)}
                title={g.ruta}
              >
                {alcance !== "cuaderno" && <small>{g.ruta}</small>}
                <span>{g.cara}</span>
              </button>
              <ul>
                {g.items.map((e, i) => {
                  const I = ICONO[e.tipo];
                  return (
                    <li key={i} className={`n${Math.min(4, e.nivel)}`}>
                      <button
                        onClick={() =>
                          irA(e.caraId, e.pos >= 0 ? { pos: e.pos } : {})
                        }
                        title={`${ORIGEN[e.tipo] ?? ""}${e.tipo === "titulo" ? ` (Título ${e.nivel})` : ""}. Clic: ir ahí`}
                      >
                        <I size={13} />
                        <span>
                          {e.numero && (
                            <b className="cv-indice-num">{e.numero}</b>
                          )}
                          {e.texto}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

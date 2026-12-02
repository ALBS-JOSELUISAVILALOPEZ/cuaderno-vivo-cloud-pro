import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Search,
  X,
} from "lucide-react";
import { verificarCodigo, explicarFormula } from "../../lib/codigo";
import {
  FUNCIONES_DAX,
  FUNCIONES_EXCEL,
  sinTildes,
  type FuncionDax,
  type FuncionExcel,
} from "../../lib/codigo/catalogo";
import {
  ACCIONES,
  MODOS_FIJAR,
  armarAccion,
  armarLlamada,
  armarReferencia,
  ayudaArgumento,
  casillasDe,
  leerArgumentos,
  tieneFunciones,
  type Accion,
  type Fijar,
} from "../../lib/codigo/plantillas";
import { copiarAlPortapapeles } from "../../lib/archivos";
import { getStore } from "../../store/useStore";

/**
 * «Crear fórmula» (Excel y DAX): buscas la función en español o inglés, llenas cada dato con su
 * explicación, armas referencias a otras hojas y ves la fórmula revisada antes de insertarla.
 * En los demás lenguajes: «acciones» guiadas (consultar, recorrer, si… entonces…).
 */

type Fn = { tipo: "excel"; f: FuncionExcel } | { tipo: "dax"; f: FuncionDax };

const normal = (s: string) => sinTildes(s.toUpperCase());

function buscarFunciones(lang: string, q: string): Fn[] {
  const t = normal(q.trim());
  if (lang === "dax") {
    const todas = FUNCIONES_DAX.map((f) => ({ tipo: "dax" as const, f }));
    if (!t) return todas.slice(0, 14);
    const empieza = todas.filter((x) => x.f.nombre.startsWith(t));
    const contiene = todas.filter(
      (x) =>
        !x.f.nombre.startsWith(t) &&
        (x.f.nombre.includes(t) || normal(x.f.desc).includes(t)),
    );
    return [...empieza, ...contiene].slice(0, 30);
  }
  const todas = FUNCIONES_EXCEL.map((f) => ({ tipo: "excel" as const, f }));
  if (!t) return todas.slice(0, 14);
  const n = (x: FuncionExcel) => [x.en, normal(x.es)];
  const empieza = todas.filter((x) => n(x.f).some((k) => k.startsWith(t)));
  const contiene = todas.filter(
    (x) =>
      !n(x.f).some((k) => k.startsWith(t)) &&
      (n(x.f).some((k) => k.includes(t)) || normal(x.f.desc).includes(t)),
  );
  return [...empieza, ...contiene].slice(0, 30);
}

/** Inserta el código en el bloque: donde estaba el cursor al abrir (en su propia línea) o al final. */
function insertarEnBloque(
  editor: Editor,
  getPos: () => number | undefined,
  codigo: string,
  cursor: { from: number; to: number } | null,
): boolean {
  const p = getPos();
  if (typeof p !== "number") return false;
  return editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const n = state.doc.nodeAt(p);
      if (!n || n.type.name !== "codeBlock") return false;
      const ini = p + 1;
      const fin = ini + n.content.size;
      const { from, to } = cursor ?? { from: -1, to: -1 };
      let at = fin;
      let desde = fin;
      if (from >= ini && to <= fin) {
        at = from;
        desde = to;
      }
      const antes = state.doc.textBetween(ini, at, "\n", "\n");
      const despues = state.doc.textBetween(desde, fin, "\n", "\n");
      const pre = antes && !antes.endsWith("\n") ? "\n" : "";
      const pos = despues && !despues.startsWith("\n") ? "\n" : "";
      const texto = pre + codigo + pos;
      tr.insertText(texto, at, desde);
      tr.setSelection(
        TextSelection.create(tr.doc, at + pre.length + codigo.length),
      );
      return true;
    })
    .scrollIntoView()
    .run();
}

/**
 * El panel queda montado aunque se cierre (solo se oculta): al volver a abrirlo sigue lo que estabas
 * armando. Cada vez que se abre recuerda dónde está el cursor del bloque, para insertar ahí.
 */
export default function CrearCodigo({
  lang,
  texto,
  editor,
  getPos,
  onCerrar,
  visible = true,
}: {
  lang: string;
  texto: string;
  editor: Editor;
  getPos: () => number | undefined;
  onCerrar: () => void;
  visible?: boolean;
}) {
  const conFunciones = tieneFunciones(lang);
  const acciones = ACCIONES[lang] ?? [];
  const [modo, setModo] = useState<"funcion" | "accion">(
    conFunciones ? "funcion" : "accion",
  );
  const raiz = useRef<HTMLDivElement>(null);
  // dónde estaba el cursor al abrir: ahí se inserta (si estaba en este bloque)
  const cursorDelBloque = (): Cursor => {
    const p = getPos();
    const n = typeof p === "number" ? editor.state.doc.nodeAt(p) : null;
    const { from, to } = editor.state.selection;
    return n && typeof p === "number" && from > p && to <= p + n.nodeSize - 1
      ? { from, to }
      : null;
  };
  const [cursor, setCursor] = useState<Cursor>(cursorDelBloque);
  useEffect(() => {
    if (visible) setCursor(cursorDelBloque());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") onCerrar();
  };
  return (
    <div
      className="cv-cod-panel cv-crear"
      contentEditable={false}
      ref={raiz}
      onKeyDown={onKey}
    >
      <div className="cv-cod-panel-cab">
        <strong>
          {conFunciones
            ? lang === "dax"
              ? "Crear fórmula DAX"
              : "Crear fórmula de Excel"
            : "Acciones guiadas"}
        </strong>
        <button
          className="btn-icono"
          onClick={onCerrar}
          aria-label="Cerrar"
          title="Cerrar (Esc)"
        >
          <X size={14} />
        </button>
      </div>
      {conFunciones && acciones.length > 0 && (
        <div className="cv-crear-modos" role="tablist">
          <button
            role="tab"
            aria-selected={modo === "funcion"}
            className={modo === "funcion" ? "on" : ""}
            onClick={() => setModo("funcion")}
            title="Eliges UNA función (SI, BUSCARX, CALCULATE…) y la armas casilla por casilla, con la explicación de cada dato."
          >
            Una función
          </button>
          <button
            role="tab"
            aria-selected={modo === "accion"}
            className={modo === "accion" ? "on" : ""}
            onClick={() => setModo("accion")}
            title="Fórmulas completas ya armadas para tareas típicas (años de servicio, buscar por DNI, sumar con condiciones…). Solo cambias los datos."
          >
            Fórmulas para casos comunes ({acciones.length})
          </button>
        </div>
      )}
      {/* los dos quedan montados: cambiar de pestaña no borra lo que llenaste */}
      {conFunciones && (
        <div hidden={modo !== "funcion"}>
          <ConFuncion
            lang={lang}
            texto={texto}
            editor={editor}
            getPos={getPos}
            onCerrar={onCerrar}
            cursor={cursor}
            visible={visible && modo === "funcion"}
          />
        </div>
      )}
      <div hidden={modo !== "accion"}>
        <ConAccion
          lang={lang}
          acciones={acciones}
          editor={editor}
          getPos={getPos}
          onCerrar={onCerrar}
          cursor={cursor}
          conFunciones={conFunciones}
        />
      </div>
    </div>
  );
}

function Revision({ lang, codigo }: { lang: string; codigo: string }) {
  const v = useMemo(() => verificarCodigo(lang, codigo), [lang, codigo]);
  const exp = useMemo(
    () => (lang === "excel" ? explicarFormula(codigo) : null),
    [lang, codigo],
  );
  const errores = v.diagnosticos.filter((d) => d.severidad === "error");
  return (
    <div className="cv-crear-rev">
      {v.revisado &&
        (v.diagnosticos.length ? (
          <ul>
            {v.diagnosticos.slice(0, 4).map((d, i) => (
              <li key={i} className={d.severidad}>
                <AlertTriangle size={12} /> {d.que} <span>{d.hacer}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ok">
            <CheckCircle2 size={13} /> Bien escrita
          </p>
        ))}
      {exp && !errores.length && (
        <div className="cv-crear-exp">
          <p>{exp.explicacion}</p>
          {exp.resultado !== undefined && (
            <p>
              <b>Resultado esperado:</b> {exp.resultado}
            </p>
          )}
          {exp.ejemplo && <p className="ej">{exp.ejemplo}</p>}
        </div>
      )}
    </div>
  );
}

type Cursor = { from: number; to: number } | null;

function Botones({
  codigo,
  editor,
  getPos,
  onCerrar,
  cursor,
}: {
  codigo: string;
  editor: Editor;
  getPos: () => number | undefined;
  onCerrar: () => void;
  cursor: Cursor;
}) {
  return (
    <div className="cv-fila-botones">
      {editor.isEditable && (
        <button
          className="btn primario"
          disabled={!codigo.trim()}
          onClick={() => {
            if (insertarEnBloque(editor, getPos, codigo, cursor)) {
              getStore().avisar("Insertado en el bloque. Ctrl+Z lo deshace.");
              onCerrar();
            } else
              getStore().avisar(
                "No encontré el bloque (¿se borró?). Copia el código y pégalo tú.",
                "error",
              );
          }}
        >
          <Check size={14} /> Insertar en el bloque
        </button>
      )}
      <button
        className="btn"
        disabled={!codigo.trim()}
        onClick={async () =>
          getStore().avisar(
            (await copiarAlPortapapeles(codigo))
              ? "Copiado"
              : "No se pudo copiar",
          )
        }
      >
        <Copy size={14} /> Copiar
      </button>
    </div>
  );
}

function ConFuncion({
  lang,
  texto,
  editor,
  getPos,
  onCerrar,
  cursor,
  visible,
}: {
  lang: string;
  texto: string;
  editor: Editor;
  getPos: () => number | undefined;
  onCerrar: () => void;
  cursor: Cursor;
  visible: boolean;
}) {
  const excel = lang === "excel";
  const [q, setQ] = useState("");
  const [elegida, setElegida] = useState<Fn | null>(null);
  const [valores, setValores] = useState<string[]>([]);
  const [extra, setExtra] = useState(0);
  const [activo, setActivo] = useState(0);
  const [enEspanol, setEnEspanol] = useState(
    () =>
      !/^\s*=\s*[A-Z]+\(/.test(texto) ||
      /[ÁÉÍÓÚÑ]|\b(SI|SUMA|BUSCARV|CONTAR|PROMEDIO|HOY|AÑO)\(/i.test(texto),
  );
  const [sep, setSep] = useState<"," | ";">(() =>
    texto.replace(/"[^"]*"/g, "").includes(";") ? ";" : ",",
  );
  const [conIgual, setConIgual] = useState(true);
  const [ref, setRef] = useState({
    libro: "",
    hoja: "",
    desde: "",
    hasta: "",
    fija: "no" as Fijar,
    tabla: "",
    columna: "",
  });
  const buscador = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!visible) return;
    const r = requestAnimationFrame(() =>
      buscador.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(r);
  }, [visible]);
  const lista = useMemo(() => buscarFunciones(lang, q), [lang, q]);

  const args = useMemo(
    () => (elegida ? leerArgumentos(elegida.f.args) : []),
    [elegida],
  );
  // los datos que se pueden repetir (número1, número2…) suman casillas
  const casillas = useMemo(() => casillasDe(args, extra), [args, extra]);
  const repetible = args.find((a) => a.repetible);
  const max = elegida?.f.max ?? 0;

  const nombre = !elegida
    ? ""
    : elegida.tipo === "dax"
      ? elegida.f.nombre
      : enEspanol
        ? elegida.f.es
        : elegida.f.en;
  const separador = excel ? sep : ",";
  const formula = elegida
    ? `${excel && conIgual ? "=" : ""}${armarLlamada(
        nombre,
        casillas.map((_, i) => valores[i] ?? ""),
        separador,
      )}`
    : "";
  const sintaxis = elegida
    ? `${nombre}(${separador === ";" ? elegida.f.args.replace(/, /g, "; ") : elegida.f.args})`
    : "";

  const elegir = (x: Fn) => {
    setElegida(x);
    setValores([]);
    setExtra(0);
    setActivo(0);
  };
  const poner = (v: string) => {
    const n = [...valores];
    n[activo] = (n[activo] ?? "") + v;
    setValores(n);
  };
  const textoRef = excel
    ? armarReferencia(ref.hoja, ref.desde, ref.hasta, ref.fija, ref.libro)
    : ref.tabla.trim()
      ? `${/^[A-Za-z_]\w*$/.test(ref.tabla.trim()) ? ref.tabla.trim() : `'${ref.tabla.trim().replace(/'/g, "''")}'`}[${ref.columna.trim()}]`
      : `[${ref.columna.trim()}]`;

  if (!elegida)
    return (
      <div className="cv-crear-cuerpo">
        <label className="cv-crear-buscar">
          <Search size={14} />
          <input
            ref={buscador}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              excel
                ? "Busca en español o inglés: SI, IF, BUSCARV, fecha, contar…"
                : "Busca: CALCULATE, SUM, fecha, filtro…"
            }
            aria-label="Buscar función"
            onKeyDown={(e) => e.key === "Enter" && lista[0] && elegir(lista[0])}
          />
        </label>
        <ul className="cv-crear-lista">
          {lista.map((x) => (
            <li key={x.tipo === "excel" ? x.f.en : x.f.nombre}>
              <button onClick={() => elegir(x)}>
                {x.tipo === "excel" ? (
                  <>
                    <code>{x.f.es}</code>
                    {x.f.es !== x.f.en && <code className="alt">{x.f.en}</code>}
                  </>
                ) : (
                  <code>{x.f.nombre}</code>
                )}
                <span>{x.f.desc}</span>
              </button>
            </li>
          ))}
          {!lista.length && (
            <li className="cv-ayuda">
              No encontré esa función. Prueba con otra palabra (en español o
              inglés).
            </li>
          )}
        </ul>
      </div>
    );

  return (
    <div className="cv-crear-cuerpo">
      <div className="cv-crear-fn">
        <button className="btn-mini" onClick={() => setElegida(null)}>
          ← Otra función
        </button>
        <code className="cv-crear-sintaxis">{sintaxis}</code>
        <span>{elegida.f.desc}</span>
        {elegida.tipo === "excel" && elegida.f.es !== elegida.f.en && (
          <span className="cv-crear-nombres">
            Español: <code>{elegida.f.es}</code> · Inglés:{" "}
            <code>{elegida.f.en}</code>
          </span>
        )}
      </div>
      {excel && (
        <div className="cv-crear-opciones">
          <label>
            Nombre en{" "}
            <select
              value={enEspanol ? "es" : "en"}
              onChange={(e) => setEnEspanol(e.target.value === "es")}
            >
              <option value="es">español</option>
              <option value="en">inglés</option>
            </select>
          </label>
          <label title="Perú y México usan coma; España y otros, punto y coma">
            Separador{" "}
            <select
              value={sep}
              onChange={(e) => setSep(e.target.value as "," | ";")}
            >
              <option value=",">, (coma)</option>
              <option value=";">; (punto y coma)</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={conIgual}
              onChange={(e) => setConIgual(e.target.checked)}
            />{" "}
            Empieza con =
          </label>
        </div>
      )}
      {casillas.length === 0 && (
        <p className="cv-ayuda">
          Esta función no lleva datos: se escribe con los paréntesis vacíos.
        </p>
      )}
      <div className="cv-crear-args">
        {casillas.map((a, i) => (
          <label key={i} className={activo === i ? "activo" : ""}>
            <span className="cv-crear-arg-nombre">
              {a.nombre}
              {a.opcional && <em> (opcional)</em>}
            </span>
            <input
              value={valores[i] ?? ""}
              onFocus={() => setActivo(i)}
              onChange={(e) => {
                const n = [...valores];
                n[i] = e.target.value;
                setValores(n);
              }}
              spellCheck={false}
              className="mono"
            />
            <span className="cv-crear-arg-ayuda">
              {ayudaArgumento(a.nombre)}
            </span>
          </label>
        ))}
        {repetible && (max < 0 || casillas.length < max) && (
          <button className="btn-mini" onClick={() => setExtra((x) => x + 1)}>
            + otro dato
          </button>
        )}
      </div>
      <details className="cv-crear-ref">
        <summary>
          {excel
            ? "Armar una referencia (celdas, otra hoja u otro libro)"
            : "Armar una columna (Tabla[Columna])"}
        </summary>
        {excel ? (
          <div className="cv-crear-ref-campos">
            <label>
              Libro{" "}
              <input
                value={ref.libro}
                onChange={(e) => setRef({ ...ref, libro: e.target.value })}
                placeholder="(opcional) Planilla.xlsx"
              />
            </label>
            <label>
              Hoja{" "}
              <input
                value={ref.hoja}
                onChange={(e) => setRef({ ...ref, hoja: e.target.value })}
                placeholder="(opcional) Hoja 1"
              />
            </label>
            <label>
              Desde{" "}
              <input
                value={ref.desde}
                onChange={(e) => setRef({ ...ref, desde: e.target.value })}
                placeholder="A2"
                className="mono"
              />
            </label>
            <label>
              Hasta{" "}
              <input
                value={ref.hasta}
                onChange={(e) => setRef({ ...ref, hasta: e.target.value })}
                placeholder="(opcional) D100"
                className="mono"
              />
            </label>
            <fieldset className="cv-crear-fijar">
              <legend>Fijar con $ (como F4 en Excel)</legend>
              {MODOS_FIJAR.map((m) => (
                <label key={m.valor} title={m.ayuda}>
                  <input
                    type="radio"
                    name="fijar"
                    checked={ref.fija === m.valor}
                    onChange={() => setRef({ ...ref, fija: m.valor })}
                  />{" "}
                  {m.etiqueta} <code>{m.ejemplo}</code>
                </label>
              ))}
              <span className="cv-ayuda">
                {MODOS_FIJAR.find((m) => m.valor === ref.fija)?.ayuda}
              </span>
            </fieldset>
          </div>
        ) : (
          <div className="cv-crear-ref-campos">
            <label>
              Tabla{" "}
              <input
                value={ref.tabla}
                onChange={(e) => setRef({ ...ref, tabla: e.target.value })}
                placeholder="Planilla"
              />
            </label>
            <label>
              Columna{" "}
              <input
                value={ref.columna}
                onChange={(e) => setRef({ ...ref, columna: e.target.value })}
                placeholder="Sueldo"
              />
            </label>
          </div>
        )}
        <div className="cv-crear-ref-res">
          <code>{textoRef || "…"}</code>
          <button
            className="btn-mini"
            disabled={
              !textoRef ||
              (excel ? !ref.desde.trim() : !ref.columna.trim()) ||
              !casillas.length
            }
            onClick={() => poner(textoRef)}
          >
            Poner en «{casillas[activo]?.nombre ?? "…"}»
          </button>
        </div>
        {excel && (
          <p className="cv-ayuda">
            Una hoja con espacios va entre comillas simples: 'Hoja 1'!A1. El $
            fija la columna, la fila o las dos cuando copias la fórmula a otras
            celdas (en Excel se cambia con F4).
          </p>
        )}
      </details>
      <div className="cv-crear-vista">
        <span>Así queda:</span>
        <pre>{formula}</pre>
      </div>
      <Revision lang={lang} codigo={formula} />
      <Botones
        codigo={formula}
        editor={editor}
        getPos={getPos}
        onCerrar={onCerrar}
        cursor={cursor}
      />
    </div>
  );
}

function ConAccion({
  lang,
  acciones,
  editor,
  getPos,
  onCerrar,
  cursor,
  conFunciones,
}: {
  lang: string;
  acciones: Accion[];
  editor: Editor;
  getPos: () => number | undefined;
  onCerrar: () => void;
  cursor: Cursor;
  conFunciones: boolean;
}) {
  const [elegida, setElegida] = useState<Accion | null>(null);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const grupos = useMemo(() => {
    const t = sinTildes(q.trim().toLowerCase());
    const lista = t
      ? acciones.filter((a) =>
          sinTildes(`${a.nombre} ${a.desc} ${a.grupo ?? ""}`.toLowerCase()).includes(t),
        )
      : acciones;
    const m = new Map<string, Accion[]>();
    for (const a of lista) {
      const g = a.grupo ?? "General";
      m.set(g, [...(m.get(g) ?? []), a]);
    }
    return [...m.entries()];
  }, [acciones, q]);
  if (!acciones.length)
    return (
      <p className="cv-ayuda">
        Aún no hay acciones guiadas para este lenguaje.
      </p>
    );
  if (!elegida)
    return (
      <div className="cv-crear-cuerpo">
        <p className="cv-ayuda">
          {conFunciones
            ? "Antes se llamaban «Fórmulas listas»: son fórmulas completas, ya armadas, para tareas típicas (años de servicio, buscar por DNI, sumar con varias condiciones…). A diferencia de «Una función», aquí no armas la fórmula pieza por pieza: eliges el caso, cambias sus datos (celdas, rangos, criterios) y la insertas ya revisada."
            : `${acciones.length} acciones con código completo para tareas típicas de este lenguaje, agrupadas por tema. Eliges una, cambias sus datos (tablas, columnas, variables…) y la insertas ya revisada por el verificador.`}
        </p>
        {acciones.length > 8 && (
          <label className="cv-crear-buscar">
            <Search size={14} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar: unir tablas, fechas, archivo, error…"
              aria-label="Buscar acción"
            />
          </label>
        )}
        {grupos.map(([g, lista]) => (
          <div key={g} className="cv-crear-grupo">
            {grupos.length > 1 && <h5>{g}</h5>}
            <ul className="cv-crear-lista">
              {lista.map((a) => (
                <li key={a.nombre}>
                  <button
                    onClick={() => {
                      setElegida(a);
                      setValores(
                        Object.fromEntries(a.campos.map((c) => [c.id, c.defecto])),
                      );
                    }}
                  >
                    <strong>{a.nombre}</strong>
                    <span>{a.desc}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!grupos.length && (
          <p className="cv-ayuda">No encontré esa acción. Prueba con otra palabra.</p>
        )}
      </div>
    );
  const codigo = armarAccion(elegida, valores);
  return (
    <div className="cv-crear-cuerpo">
      <div className="cv-crear-fn">
        <button className="btn-mini" onClick={() => setElegida(null)}>
          ← Otra acción
        </button>
        <strong>{elegida.nombre}</strong>
        <span>{elegida.desc}</span>
      </div>
      <div className="cv-crear-args">
        {elegida.campos.map((c) => (
          <label key={c.id}>
            <span className="cv-crear-arg-nombre">{c.etiqueta}</span>
            {c.defecto.includes("\n") ? (
              <textarea
                className="mono"
                rows={c.defecto.split("\n").length + 1}
                value={valores[c.id] ?? ""}
                onChange={(e) =>
                  setValores({ ...valores, [c.id]: e.target.value })
                }
                spellCheck={false}
              />
            ) : (
              <input
                className="mono"
                value={valores[c.id] ?? ""}
                onChange={(e) =>
                  setValores({ ...valores, [c.id]: e.target.value })
                }
                spellCheck={false}
              />
            )}
            {c.ayuda && <span className="cv-crear-arg-ayuda">{c.ayuda}</span>}
          </label>
        ))}
      </div>
      <div className="cv-crear-vista">
        <span>Así queda:</span>
        <pre>{codigo}</pre>
      </div>
      <Revision lang={lang} codigo={codigo} />
      <Botones
        codigo={codigo}
        editor={editor}
        getPos={getPos}
        onCerrar={onCerrar}
        cursor={cursor}
      />
    </div>
  );
}

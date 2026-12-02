import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  CornerDownRight,
  ExternalLink,
  Sparkles,
  X,
} from "lucide-react";
import type { Diagnostico, Verificacion } from "../../lib/codigo/tipos";
import type { ExplicacionFormula } from "../../lib/codigo/explicarExcel";
import { cargarVerificador } from "../extensions/verificadorCodigo";
import { useStore, getStore } from "../../store/useStore";
import { copiarAlPortapapeles } from "../../lib/archivos";
import {
  instruccionArreglo,
  leerAjustesIA,
  pedirIA,
  proveedor as datosProveedor,
  puedePedir,
  PROVEEDORES,
  separarArreglo,
  type AjustesIA,
  type ProveedorIA,
} from "../../lib/ia";

const linea = (texto: string, pos: number) =>
  texto.slice(0, pos).split("\n").length;

/** Revisa el bloque (con una pausa para no revisar a cada letra). */
export function useVerificacion(
  lang: string,
  texto: string,
): Verificacion | null {
  const activo = useStore((s) => s.ui.revisarCodigo);
  const [v, setV] = useState<Verificacion | null>(null);
  useEffect(() => {
    if (!activo || lang === "plaintext" || lang === "markdown") {
      setV(null);
      return;
    }
    let vivo = true;
    const t = setTimeout(() => {
      cargarVerificador()
        .then((m) => vivo && setV(m.verificarCodigo(lang, texto)))
        .catch(() => vivo && setV(null));
    }, 650);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [lang, texto, activo]);
  return v;
}

/** Botón de estado en la cabecera del bloque: ✓ verde, ⚠ rojo o △ ámbar. */
export function EstadoCodigo({
  v,
  abierto,
  onClick,
}: {
  v: Verificacion | null;
  abierto: boolean;
  onClick: () => void;
}) {
  if (!v || !v.revisado) return null;
  const errores = v.diagnosticos.filter((d) => d.severidad === "error").length;
  const avisos = v.diagnosticos.length - errores;
  const clase = errores ? "error" : avisos ? "aviso" : "ok";
  const texto = errores
    ? `${errores} error${errores === 1 ? "" : "es"}${avisos ? ` · ${avisos} aviso${avisos === 1 ? "" : "s"}` : ""}`
    : avisos
      ? `${avisos} aviso${avisos === 1 ? "" : "s"}`
      : "Bien escrito";
  return (
    <button
      className={`cv-cod-estado ${clase} ${abierto ? "on" : ""}`}
      onClick={onClick}
      aria-expanded={abierto}
      title={
        errores || avisos
          ? "Ver qué falla y cómo corregirlo"
          : "No encontré errores de escritura. Clic para ver qué se revisa."
      }
    >
      {errores ? (
        <AlertTriangle size={13} />
      ) : avisos ? (
        <AlertTriangle size={13} />
      ) : (
        <CheckCircle2 size={13} />
      )}
      <span>{texto}</span>
    </button>
  );
}

/** «Qué hace cada fórmula»: explicación en palabras, resultado y funciones con sus dos nombres. */
function ExplicaFormulas({ texto }: { texto: string }) {
  const [lista, setLista] = useState<ExplicacionFormula[] | null>(null);
  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      cargarVerificador()
        .then((m) => vivo && setLista(m.explicarExcel(texto)))
        .catch(() => vivo && setLista([]));
    }, 250);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [texto]);
  if (!lista?.length) return null;
  return (
    <div className="cv-cod-explicar">
      <strong>
        Qué hace {lista.length === 1 ? "la fórmula" : "cada fórmula"}
      </strong>
      <ol>
        {lista.map((e, i) => (
          <li key={i}>
            <div className="cv-cod-exp-cab">
              <code>
                {e.formula.length > 120
                  ? `${e.formula.slice(0, 120)}…`
                  : e.formula}
              </code>
              {lista.length > 1 && (
                <span className="cv-cod-lin">línea {e.linea}</span>
              )}
            </div>
            <p>{e.explicacion}</p>
            {e.resultado !== undefined && (
              <p className="cv-cod-exp-res">
                <b>Resultado esperado:</b> {e.resultado}
              </p>
            )}
            {e.ejemplo && <p className="cv-cod-exp-ej">{e.ejemplo}</p>}
            {e.funciones.length > 0 && (
              <ul className="cv-cod-exp-fn">
                {e.funciones.map((f) => (
                  <li key={f.nombre}>
                    <code>{f.sintaxis}</code>
                    {f.alterno && (
                      <span className="cv-cod-exp-alt">
                        en {f.idiomaAlterno}: <code>{f.alterno}</code>
                      </span>
                    )}
                    <span>{f.desc}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <p className="cv-ayuda">
        El resultado se calcula solo con los valores escritos en la fórmula; si
        usa celdas, se explica con un ejemplo. Fechas en día/mes/año.
      </p>
    </div>
  );
}

/** Panel con la lista de problemas, sus explicaciones y el arreglo con IA. */
export function PanelCodigo({
  v,
  lang,
  texto,
  editor,
  getPos,
  onCerrar,
}: {
  v: Verificacion;
  lang: string;
  texto: string;
  editor: Editor;
  getPos: () => number | undefined;
  onCerrar: () => void;
}) {
  const [ajustes, setAjustes] = useState<AjustesIA | null>(null);
  const [prov, setProv] = useState<ProveedorIA>("claude");
  const [estado, setEstado] = useState<"nada" | "pidiendo" | "listo" | "pegar">(
    "nada",
  );
  const [propuesta, setPropuesta] = useState("");
  const [explicacion, setExplicacion] = useState("");
  const [original, setOriginal] = useState("");
  const [error, setError] = useState("");
  const [pegado, setPegado] = useState("");
  const [revProp, setRevProp] = useState<Verificacion | null>(null);
  useEffect(() => {
    void leerAjustesIA().then((a) => {
      setAjustes(a);
      setProv(a.proveedor);
    });
  }, []);
  useEffect(() => {
    if (!propuesta) return setRevProp(null);
    const t = setTimeout(
      () =>
        void cargarVerificador().then((m) =>
          setRevProp(m.verificarCodigo(lang, propuesta)),
        ),
      300,
    );
    return () => clearTimeout(t);
  }, [propuesta, lang]);

  const base = () => {
    const p = getPos();
    return typeof p === "number" ? p + 1 : null;
  };
  const ir = (d: Diagnostico) => {
    const b = base();
    if (b == null) return;
    editor
      .chain()
      .focus()
      .setTextSelection({ from: b + d.desde, to: b + d.hasta })
      .scrollIntoView()
      .run();
  };
  const errores = v.diagnosticos.map((d) => ({
    linea: linea(texto, d.desde),
    que: d.que,
    hacer: d.hacer,
  }));
  const prompt = () => instruccionArreglo(lang, texto, errores);
  const directo = !!ajustes && puedePedir(ajustes, prov);
  const nombreIA = datosProveedor(prov).nombre;

  const pedir = async () => {
    setError("");
    setEstado("pidiendo");
    setOriginal(texto);
    try {
      const r = separarArreglo(
        await pedirIA(prompt(), { proveedor: prov, esfuerzo: "medium" }),
      );
      setPropuesta(r.codigo);
      setExplicacion(r.explicacion);
      setEstado("listo");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEstado("nada");
    }
  };
  const copiarInstruccion = async () => {
    const ok = await copiarAlPortapapeles(prompt());
    setOriginal(texto);
    setEstado("pegar");
    getStore().avisar(
      ok
        ? `Instrucción copiada. Pégala en ${nombreIA} y luego pega aquí la respuesta.`
        : "No se pudo copiar",
      ok ? "info" : "error",
    );
  };
  const usarPegado = () => {
    const r = separarArreglo(pegado);
    if (!r.codigo.trim())
      return setError("Pega primero la respuesta de la IA.");
    setPropuesta(r.codigo);
    setExplicacion(r.explicacion);
    setEstado("listo");
    setError("");
  };
  const reemplazar = () => {
    const p = getPos();
    if (typeof p !== "number")
      return setError(
        "No encontré el bloque (¿se borró?). Copia el código y pégalo tú.",
      );
    const ok = editor
      .chain()
      .focus()
      .command(({ tr, state }) => {
        const n = state.doc.nodeAt(p);
        if (!n || n.type.name !== "codeBlock") return false;
        if (propuesta)
          tr.replaceWith(
            p + 1,
            p + 1 + n.content.size,
            state.schema.text(propuesta),
          );
        else tr.delete(p + 1, p + 1 + n.content.size);
        return true;
      })
      .run();
    if (!ok)
      return setError(
        "No pude reemplazar el bloque. Copia el código y pégalo tú.",
      );
    getStore().avisar(
      "Código reemplazado. Si no te convence, Ctrl+Z lo deshace.",
    );
    setEstado("nada");
    setPropuesta("");
  };

  const errProp =
    revProp?.diagnosticos.filter((d) => d.severidad === "error").length ?? 0;
  return (
    <div className="cv-cod-panel" contentEditable={false}>
      <div className="cv-cod-panel-cab">
        <strong>
          {v.diagnosticos.length
            ? "Qué revisar en este código"
            : "No encontré errores de escritura"}
        </strong>
        <button
          className="btn-icono"
          onClick={onCerrar}
          aria-label="Cerrar"
          title="Cerrar"
        >
          <X size={14} />
        </button>
      </div>
      {lang === "excel" && !v.diagnosticos.length && (
        <ExplicaFormulas texto={texto} />
      )}
      <p className="cv-cod-alcance">
        <b>Qué se revisa:</b> {v.alcance}
      </p>
      {v.diagnosticos.length > 0 && (
        <ol className="cv-cod-lista">
          {v.diagnosticos.map((d, i) => (
            <li key={i} className={d.severidad}>
              <div className="cv-cod-item-cab">
                <span className="cv-cod-sev">
                  {d.severidad === "error" ? "⚠ Error" : "△ Aviso"}
                </span>
                <span className="cv-cod-lin">
                  línea {linea(texto, d.desde)}
                </span>
                <button
                  className="btn-mini"
                  onClick={() => ir(d)}
                  title="Seleccionar en el código"
                >
                  <CornerDownRight size={12} /> Ir
                </button>
              </div>
              <dl>
                <dt>Qué falla</dt>
                <dd>{d.que}</dd>
                <dt>Por qué</dt>
                <dd>{d.porque}</dd>
                <dt>Cómo es</dt>
                <dd>
                  <pre>{d.como}</pre>
                </dd>
                <dt>Qué hacer</dt>
                <dd>{d.hacer}</dd>
              </dl>
            </li>
          ))}
        </ol>
      )}
      {lang === "excel" && v.diagnosticos.length > 0 && (
        <ExplicaFormulas texto={texto} />
      )}
      {v.diagnosticos.length > 0 && (
        <div className="cv-cod-ia">
          <p className="cv-ayuda">
            Corrígelo tú con las pistas de arriba (así se aprende), o pide a la
            IA que lo arregle y revisa lo que cambió antes de aceptarlo.
          </p>
          {estado !== "listo" && (
            <div className="cv-fila-botones">
              <label className="cv-elegir-ia">
                IA:{" "}
                <select
                  value={prov}
                  onChange={(e) => setProv(e.target.value as ProveedorIA)}
                  aria-label="IA que arregla"
                >
                  {PROVEEDORES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </label>
              {directo ? (
                <button
                  className="btn primario"
                  disabled={estado === "pidiendo" || !editor.isEditable}
                  onClick={pedir}
                >
                  <Sparkles size={14} />{" "}
                  {estado === "pidiendo"
                    ? `Pidiendo a ${nombreIA}…`
                    : "Arreglar con IA"}
                </button>
              ) : (
                <>
                  <button className="btn primario" onClick={copiarInstruccion}>
                    <Copy size={14} /> Copiar instrucción
                  </button>
                  <a
                    className="btn"
                    href={datosProveedor(prov).abrir}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={14} /> Abrir {nombreIA}
                  </a>
                </>
              )}
            </div>
          )}
          {estado === "pegar" && (
            <>
              <textarea
                className="cv-area-texto mono"
                rows={6}
                value={pegado}
                onChange={(e) => setPegado(e.target.value)}
                placeholder="Pega aquí la respuesta de la IA"
              />
              <div className="cv-fila-botones">
                <button className="btn" onClick={usarPegado}>
                  Ver la propuesta
                </button>
              </div>
            </>
          )}
          {estado === "listo" && (
            <div className="cv-cod-propuesta">
              <div className="cv-cod-prop-cab">
                <strong>Propuesta (puedes editarla)</strong>
                {revProp && (
                  <span className={`cv-cod-estado ${errProp ? "error" : "ok"}`}>
                    {errProp ? (
                      <AlertTriangle size={13} />
                    ) : (
                      <Check size={13} />
                    )}{" "}
                    {errProp
                      ? `Aún ${errProp} error${errProp === 1 ? "" : "es"}`
                      : "Bien escrita"}
                  </span>
                )}
              </div>
              <textarea
                className="cv-area-texto mono"
                rows={Math.min(
                  16,
                  Math.max(4, propuesta.split("\n").length + 1),
                )}
                value={propuesta}
                onChange={(e) => setPropuesta(e.target.value)}
                spellCheck={false}
              />
              {explicacion && (
                <div className="cv-cod-explica">{explicacion}</div>
              )}
              {original !== texto && (
                <p className="cv-aviso">
                  El bloque cambió mientras esperabas: al reemplazar se pierden
                  esos cambios (Ctrl+Z los recupera).
                </p>
              )}
              <div className="cv-fila-botones">
                {editor.isEditable && (
                  <button className="btn primario" onClick={reemplazar}>
                    <Check size={14} /> Reemplazar el bloque
                  </button>
                )}
                <button
                  className="btn"
                  onClick={async () =>
                    getStore().avisar(
                      (await copiarAlPortapapeles(propuesta))
                        ? "Código copiado"
                        : "No se pudo copiar",
                    )
                  }
                >
                  <Copy size={14} /> Copiar
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    setEstado("nada");
                    setPropuesta("");
                  }}
                >
                  Descartar
                </button>
              </div>
            </div>
          )}
          {error && <p className="cv-aviso">{error}</p>}
        </div>
      )}
    </div>
  );
}

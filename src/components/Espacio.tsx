import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { Resguardo } from "./Resguardo";
import { Plus, FileStack } from "lucide-react";
import { useStore, getStore, carasDeCuaderno } from "../store/useStore";
import { Pagina } from "./Pagina";
import { TiposHoja } from "./TiposHoja";
import { editorDe } from "../editor/registro";
import { buscarEnDoc } from "../editor/extensions/marcas";
import { TextSelection } from "@tiptap/pm/state";
import { cssNorma } from "../lib/normasTitulos";

/** Área de trabajo: todas las hojas y caras del cuaderno con desplazamiento continuo. */
export function Espacio() {
  const cuadernoId = useStore((s) => s.ui.cuadernoId);
  const cuaderno = useStore((s) =>
    s.ui.cuadernoId ? s.biblioteca.cuadernos[s.ui.cuadernoId] : undefined,
  );
  const hojas = useStore((s) => s.biblioteca.hojas);
  const zoom = useStore((s) => s.ui.zoom);
  const vista = useStore((s) => s.ui.vista);
  const irA = useStore((s) => s.ui.irA);
  const comentariosLado = useStore((s) => s.ui.comentariosLado);
  const normaTitulos = useStore((s) => s.biblioteca.meta.normaTitulos);
  const cssTitulos = cssNorma(normaTitulos, ".cv-espacio", ".cv-pm");
  // Si alguna cara tiene comentarios abiertos, se reserva el margen de la franja (las hojas no se desalinean).
  const hayComentarios = useStore(
    (s) =>
      !!s.ui.cuadernoId &&
      carasDeCuaderno(s.biblioteca, s.ui.cuadernoId).some((c) =>
        Object.values(c.comentarios ?? {}).some((h) => !h.resuelto),
      ),
  );
  const caja = useRef<HTMLDivElement>(null);

  // Ir a una cara (y a una posición o texto dentro de ella) sin perder el lugar.
  useEffect(() => {
    if (!irA) return;
    let intentos = 0;
    const intentar = () => {
      const bloque = document.getElementById(`cara-${irA.caraId}`);
      const ed = editorDe(irA.caraId);
      if (!bloque || !ed) {
        if (intentos++ < 20) setTimeout(intentar, 60);
        return;
      }
      if (irA.pos == null && !irA.texto && irA.desde == null)
        bloque.scrollIntoView({ behavior: "smooth", block: "start" });
      try {
        if (irA.desde != null && irA.hasta != null) {
          const max = ed.state.doc.content.size;
          ed.view.dispatch(
            ed.state.tr.setSelection(
              TextSelection.create(
                ed.state.doc,
                Math.min(irA.desde, max),
                Math.min(irA.hasta, max),
              ),
            ),
          );
          ed.view.focus();
          desplazarASeleccion(ed.view.dom, ed);
          return;
        }
        if (irA.texto) {
          const r = buscarEnDoc(ed.state.doc, irA.texto)[0];
          if (r) {
            ed.view.dispatch(
              ed.state.tr.setSelection(
                TextSelection.create(ed.state.doc, r.from, r.to),
              ),
            );
            ed.view.focus();
            desplazarASeleccion(ed.view.dom, ed);
            return;
          }
        }
        if (irA.pos != null) {
          const pos = Math.max(
            0,
            Math.min(irA.pos + 1, ed.state.doc.content.size),
          );
          ed.view.dispatch(
            ed.state.tr.setSelection(
              TextSelection.near(ed.state.doc.resolve(pos)),
            ),
          );
          ed.view.focus();
          desplazarASeleccion(ed.view.dom, ed);
        }
      } catch {
        /* nada */
      }
    };
    intentar();
  }, [irA]);

  // Desplazar arrastrando el fondo (o con el botón central).
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    let arr: { x: number; y: number; sl: number; st: number } | null = null;
    const abajo = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const fondo =
        t === el ||
        t.classList.contains("cv-hojas") ||
        t.classList.contains("cv-hoja-grupo") ||
        t.classList.contains("cv-hoja-fila");
      if (!(e.button === 1 || (e.button === 0 && fondo))) return;
      e.preventDefault();
      arr = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop };
      el.classList.add("arrastrando");
    };
    const mover = (e: MouseEvent) => {
      if (!arr) return;
      el.scrollLeft = arr.sl - (e.clientX - arr.x);
      el.scrollTop = arr.st - (e.clientY - arr.y);
    };
    const arriba = () => {
      arr = null;
      el.classList.remove("arrastrando");
    };
    el.addEventListener("mousedown", abajo);
    window.addEventListener("mousemove", mover);
    window.addEventListener("mouseup", arriba);
    return () => {
      el.removeEventListener("mousedown", abajo);
      window.removeEventListener("mousemove", mover);
      window.removeEventListener("mouseup", arriba);
    };
  }, []);

  // Cuando la barra de arriba cambia de alto (aparece la fila del protocolo o de la tabla), el área
  // de trabajo se corría ~37 px en medio del clic y el cursor caía en la línea de arriba. Se compensa
  // en el mismo cuadro: el texto se queda quieto bajo el mouse.
  const hayCuaderno = !!cuaderno;
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let arriba = el.getBoundingClientRect().top;
    const ro = new ResizeObserver(() => {
      const t = el.getBoundingClientRect().top;
      const d = t - arriba;
      arriba = t;
      if (Math.abs(d) >= 1 && Math.abs(d) < 200) el.scrollTop += d;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [hayCuaderno]);

  // Ctrl + rueda = zoom
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const rueda = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const z = getStore().ui.zoom;
      const nz = Math.max(
        0.3,
        Math.min(3, Math.round((z + (e.deltaY < 0 ? 0.1 : -0.1)) * 10) / 10),
      );
      getStore().setUI({ zoom: nz });
    };
    el.addEventListener("wheel", rueda, { passive: false });
    return () => el.removeEventListener("wheel", rueda);
  }, []);

  if (!cuadernoId || !cuaderno) {
    return (
      <main className="cv-espacio vacio" ref={caja}>
        <div className="cv-bienvenida">
          <h2>No hay un cuaderno abierto</h2>
          <p>
            Crea un tomo, un libro y un cuaderno desde la Biblioteca, o importa
            un respaldo.
          </p>
          <button
            className="btn primario"
            onClick={() =>
              getStore().abrirDialogo("nuevoNodo", { nivel: "tomo" })
            }
          >
            <Plus size={16} /> Crear tomo
          </button>
        </div>
      </main>
    );
  }

  return (
    <main
      className={`cv-espacio vista-${vista}`}
      ref={caja}
      aria-label={`Cuaderno ${cuaderno.titulo}`}
    >
      {cssTitulos && <style>{cssTitulos}</style>}
      <div
        className={`cv-hojas ${hayComentarios && comentariosLado !== "ocultos" ? `com-${comentariosLado}` : ""}`}
      >
        {cuaderno.hojaIds.map((hid, hi) => {
          const h = hojas[hid];
          if (!h) return null;
          return (
            <Fragment key={hid}>
              <section className="cv-hoja-grupo" aria-label={`Hoja ${hi + 1}`}>
                <div className="cv-hoja-etiqueta no-imprimir">
                  Hoja {hi + 1}
                  {h.titulo ? ` · ${h.titulo}` : ""}
                  {h.autoCreada ? " · creada por el paginado" : ""}
                  <TiposHoja hojaId={hid} />
                </div>
                <div className="cv-hoja-fila">
                  {h.caraIds.map((cid) => (
                    <Resguardo key={cid} tipo="cara">
                      <Pagina caraId={cid} zoom={zoom} />
                    </Resguardo>
                  ))}
                </div>
              </section>
            </Fragment>
          );
        })}
        <div className="cv-fin-cuaderno no-imprimir">
          <button
            className="btn"
            onClick={() => getStore().abrirDialogo("nuevaHoja", {})}
          >
            <FileStack size={16} /> Nueva hoja
          </button>
          <button
            className="btn"
            onClick={() => {
              const ult = cuaderno.hojaIds[cuaderno.hojaIds.length - 1];
              if (ult) getStore().abrirDialogo("nuevaCara", { hojaId: ult });
            }}
          >
            <Plus size={16} /> Nueva cara
          </button>
        </div>
      </div>
    </main>
  );
}

function desplazarASeleccion(
  dom: HTMLElement,
  ed: {
    view: { coordsAtPos: (p: number) => { top: number } };
    state: { selection: { head: number } };
  },
) {
  try {
    const c = ed.view.coordsAtPos(ed.state.selection.head);
    const esp = dom.closest(".cv-espacio") as HTMLElement | null;
    if (!esp) return;
    const r = esp.getBoundingClientRect();
    if (c.top < r.top + 60 || c.top > r.bottom - 60)
      esp.scrollTo({
        top: esp.scrollTop + (c.top - r.top) - r.height / 3,
        behavior: "smooth",
      });
  } catch {
    /* nada */
  }
}

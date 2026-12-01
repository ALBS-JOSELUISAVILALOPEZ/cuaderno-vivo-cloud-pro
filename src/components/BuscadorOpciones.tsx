import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { atajoLocal } from "../lib/teclas";
import type { ItemMenu } from "./Menu";

/**
 * «¿Qué quieres hacer?»: busca cualquier opción de los menús (y del formato) por su nombre o por
 * palabras parecidas, y la ejecuta con Enter. Alt+Q lo enfoca (como en Word).
 */

export interface Opcion extends ItemMenu {
  grupo: string;
  /** Otras palabras con las que se puede encontrar (sinónimos, inglés…). */
  claves?: string;
}

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function filtrarOpciones(opciones: Opcion[], q: string): Opcion[] {
  const palabras = norm(q).split(/\s+/).filter(Boolean);
  if (!palabras.length) return [];
  const puntaje = (o: Opcion) => {
    const et = norm(o.etiqueta ?? "");
    const todo = `${et} ${norm(o.grupo)} ${norm(o.titulo ?? "")} ${norm(o.claves ?? "")}`;
    if (!palabras.every((p) => todo.includes(p))) return -1;
    const p0 = palabras[0];
    return et.startsWith(p0)
      ? 3
      : et.split(/\W+/).some((w) => w.startsWith(p0))
        ? 2
        : et.includes(p0)
          ? 1
          : 0;
  };
  return opciones
    .filter((o) => !o.separador && o.etiqueta && o.accion)
    .map((o) => ({ o, p: puntaje(o) }))
    .filter((x) => x.p >= 0)
    .sort((a, b) => b.p - a.p)
    .map((x) => x.o)
    .slice(0, 12);
}

export function BuscadorOpciones({ opciones }: { opciones: Opcion[] }) {
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [i, setI] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const res = useMemo(() => filtrarOpciones(opciones, q), [opciones, q]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyQ") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    const fuera = (e: MouseEvent) =>
      !caja.current?.contains(e.target as Node) && setAbierto(false);
    window.addEventListener("keydown", tecla);
    document.addEventListener("mousedown", fuera);
    return () => {
      window.removeEventListener("keydown", tecla);
      document.removeEventListener("mousedown", fuera);
    };
  }, []);

  const ejecutar = (o: Opcion | undefined) => {
    if (!o || o.deshabilitado) return;
    setAbierto(false);
    setQ("");
    input.current?.blur();
    // se ejecuta después de cerrar, para que el foco vuelva a la hoja si la acción lo pide
    setTimeout(() => o.accion?.(), 0);
  };

  return (
    <div className="cv-buscador-op" ref={caja}>
      <label className="cv-buscador-op-caja">
        <Search size={14} aria-hidden />
        <input
          ref={input}
          value={q}
          placeholder="Buscar opción…"
          title={`Busca cualquier opción de los menús y del formato (${atajoLocal("Alt+Q")})`}
          aria-label="Buscar una opción"
          role="combobox"
          aria-expanded={abierto && !!q.trim()}
          aria-controls="cv-buscador-op-lista"
          aria-autocomplete="list"
          onChange={(e) => {
            setQ(e.target.value);
            setI(0);
            setAbierto(true);
          }}
          onFocus={() => setAbierto(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setI((x) => Math.min(x + 1, res.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setI((x) => Math.max(x - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              ejecutar(res[i]);
            } else if (e.key === "Escape") {
              e.stopPropagation();
              setAbierto(false);
              setQ("");
              input.current?.blur();
            }
          }}
        />
      </label>
      {abierto && q.trim() && (
        <div
          className="cv-buscador-op-lista"
          id="cv-buscador-op-lista"
          role="listbox"
        >
          {!res.length && (
            <p className="cv-ayuda">
              No encontré «{q}». Prueba con otra palabra.
            </p>
          )}
          {res.map((o, k) => (
            <button
              key={`${o.grupo}-${o.etiqueta}`}
              role="option"
              aria-selected={k === i}
              className={k === i ? "sel" : ""}
              disabled={o.deshabilitado}
              title={o.titulo}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setI(k)}
              onClick={() => ejecutar(o)}
            >
              <span className="cv-menu-icono">{o.icono}</span>
              <span className="cv-menu-texto">{o.etiqueta}</span>
              <small>{o.grupo}</small>
              {o.atajo && <kbd>{atajoLocal(o.atajo)}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

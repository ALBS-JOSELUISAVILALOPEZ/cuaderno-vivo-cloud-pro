import { useEffect, useState } from "react";
import { atajoMac, esMac } from "../../lib/teclas";
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Keyboard,
  LogIn,
  LogOut,
  RefreshCw,
  Settings,
} from "lucide-react";
import { Modal, Campo } from "./Modal";
import { getStore, useStore } from "../../store/useStore";
import { ajustesNube, configurar, nube } from "../../lib/supabase";
import { enSerie, usuarioActual, yaSincronizo } from "../../lib/sync";
import { leerClave, motorActual } from "../../lib/storage";
import { estadoImagenes } from "../../lib/imagenesNube";
import {
  fijarAutomatica,
  llevarALaNube,
  marcarAlDia,
  sincronizarAhora,
  traerDeLaNube,
  useNube,
  vigilarSesion,
} from "../../lib/autosync";
import { esVistaPrevia } from "../../lib/entorno";
import {
  clavesDelServidor,
  guardarAjustesIA,
  leerAjustesIA,
  PROVEEDORES,
  type AjustesIA,
  type ProveedorIA,
} from "../../lib/ia";
import { UsoIA } from "../UsoIA";
import { LIMITES_DEFECTO } from "../../lib/usoIA";
import {
  NORMAS_TITULOS,
  NOTA_NORMAS_CITAS,
  normaTitulos,
} from "../../lib/normasTitulos";

type Pestana = "general" | "nube" | "ia";

export function DialogoAjustes({ pestana: pInicial }: { pestana?: Pestana }) {
  const [pestana, setPestana] = useState<Pestana>(pInicial ?? "general");
  return (
    <Modal
      titulo="Ajustes"
      icono={<Settings size={18} />}
      ancho={620}
      pie={
        <button className="btn" onClick={() => getStore().cerrarDialogo()}>
          Cerrar
        </button>
      }
    >
      <div className="cv-pestanas" role="tablist">
        {(
          [
            ["general", "General"],
            ["nube", "Nube (Supabase)"],
            ["ia", "IA (experimental)"],
          ] as [Pestana, string][]
        ).map(([id, t]) => (
          <button
            key={id}
            role="tab"
            aria-selected={pestana === id}
            className={pestana === id ? "on" : ""}
            onClick={() => setPestana(id)}
          >
            {t}
          </button>
        ))}
      </div>
      {pestana === "general" && <General />}
      {pestana === "nube" && <Nube />}
      {pestana === "ia" && <IA />}
    </Modal>
  );
}

function General() {
  const autor = useStore((s) => s.biblioteca.meta.autor);
  const tema = useStore((s) => s.ui.tema);
  const numerarTomos = useStore(
    (s) => s.biblioteca.meta.numerarTomos !== false,
  );
  const norma = normaTitulos(useStore((s) => s.biblioteca.meta.normaTitulos));
  const [a, setA] = useState(autor);
  return (
    <>
      <Campo
        etiqueta="Autor (aparece en comentarios y exportaciones)"
        id="aj-autor"
      >
        <input
          id="aj-autor"
          value={a}
          onChange={(e) => setA(e.target.value)}
          onBlur={() =>
            a.trim() && a !== autor && getStore().setMeta({ autor: a.trim() })
          }
        />
      </Campo>
      <Campo etiqueta="Tema de colores" id="aj-tema">
        <div className="cv-segmentado" id="aj-tema" role="radiogroup">
          <button
            role="radio"
            aria-checked={tema === "oscuro"}
            className={tema === "oscuro" ? "on" : ""}
            onClick={() => getStore().setUI({ tema: "oscuro" })}
          >
            Oscuro azul
          </button>
          <button
            role="radio"
            aria-checked={tema === "claro"}
            className={tema === "claro" ? "on" : ""}
            onClick={() => getStore().setUI({ tema: "claro" })}
          >
            Claro rojo/naranja
          </button>
        </div>
      </Campo>
      <Campo etiqueta="Estilo de los títulos (norma)" id="aj-norma">
        <select
          id="aj-norma"
          value={norma.id}
          onChange={(e) => getStore().setMeta({ normaTitulos: e.target.value })}
        >
          {NORMAS_TITULOS.map((n) => (
            <option key={n.id} value={n.id}>
              {n.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <div className="cv-norma-detalle">
        <ul>
          {norma.niveles.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="cv-ayuda">
          <b>Fuente:</b> {norma.fuente}
          {norma.verifica && (
            <>
              {" "}
              <b>Ojo:</b> {norma.verifica}
            </>
          )}
        </p>
        <p className="cv-ayuda">
          Solo cambia cómo se ven los títulos (y su número); los niveles Título
          1, 2, 3… son los mismos, así que el índice no cambia.{" "}
          {NOTA_NORMAS_CITAS}
        </p>
      </div>
      <label className="cv-check">
        <input
          type="checkbox"
          checked={numerarTomos}
          onChange={(e) =>
            getStore().setMeta({ numerarTomos: e.target.checked })
          }
        />
        <span>
          Numerar los tomos en la Biblioteca («Tomo 1 · nombre»). El número sale
          del orden y cambia solo si mueves un tomo.
        </span>
      </label>
      <p className="cv-ayuda">
        Guardado local:{" "}
        {motorActual() === "indexeddb"
          ? "base de datos del navegador (IndexedDB)"
          : motorActual() === "localstorage"
            ? "almacenamiento local del navegador"
            : "solo en memoria: este navegador no deja guardar, exporta un respaldo JSON antes de cerrar"}
        . Todo se guarda solo mientras escribes y funciona sin internet.
      </p>
    </>
  );
}

function Nube() {
  const actual = ajustesNube();
  const [url, setUrl] = useState(actual?.url ?? "");
  const [clave, setClave] = useState(actual?.clave ?? "");
  const [conectado, setConectado] = useState(!!nube());
  const [usuario, setUsuario] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [estado, setEstado] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [ultima, setUltima] = useState<string | null>(null);
  const [primeraVez, setPrimeraVez] = useState(false);
  const nubeInfo = useNube();
  const conflicto = nubeInfo.estado === "conflicto";

  const refrescar = async () => {
    setConectado(!!nube());
    const u = await usuarioActual().catch(() => null);
    setUsuario(u?.email ?? (u ? u.id : null));
    const est = await leerClave<{ ultimaRemota: string | null }>("sync:estado");
    setUltima(est?.ultimaRemota ?? null);
    setPrimeraVez(!(await yaSincronizo().catch(() => true)));
  };
  useEffect(() => {
    void leerClave<{ url: string; clave: string }>("ajustes:nube").then((g) => {
      if (g && !url) {
        setUrl(g.url);
        setClave(g.clave);
      }
    });
    void refrescar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tarea = async (f: () => Promise<void>) => {
    setOcupado(true);
    setEstado("");
    try {
      await f();
    } catch (e) {
      setEstado(`⚠ ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setOcupado(false);
      void refrescar();
    }
  };
  const conectar = () =>
    tarea(async () => {
      const sb = await configurar(url, clave, true);
      vigilarSesion();
      setEstado(
        sb
          ? "Conectado a Supabase. Ahora inicia sesión."
          : "Datos borrados: la app queda solo en este equipo.",
      );
    });
  const entrar = (modo: "entrar" | "crear" | "enlace") =>
    tarea(async () => {
      const sb = nube();
      if (!sb) throw new Error("Primero guarda la URL y la clave pública.");
      if (modo === "enlace") {
        const { error } = await sb.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: location.href.split("#")[0] },
        });
        if (error) throw error;
        setEstado(
          "Te envié un enlace al correo. Ábrelo en este mismo navegador.",
        );
        return;
      }
      const r =
        modo === "crear"
          ? await sb.auth.signUp({
              email,
              password: pass,
              options: { emailRedirectTo: location.href.split("#")[0] },
            })
          : await sb.auth.signInWithPassword({ email, password: pass });
      if (r.error) throw r.error;
      setEstado(
        modo === "crear" && !r.data.session
          ? "Cuenta creada. Revisa tu correo para confirmarla."
          : "Sesión iniciada.",
      );
    });
  const salir = () => tarea(async () => void (await nube()?.auth.signOut()));

  const hacerSubir = () =>
    tarea(async () => {
      const n = await enSerie(() => llevarALaNube(conflicto));
      marcarAlDia();
      setEstado(
        conflicto
          ? `Listo: la nube quedó igual a este equipo (${n} elementos). Lo que había en la nube quedó en Versiones.`
          : `Subido: ${n} elementos.`,
      );
    });
  const hacerBajar = () =>
    tarea(async () => {
      const n = await enSerie(() => traerDeLaNube());
      marcarAlDia();
      setEstado(
        `Bajado de la nube: ${n} caras. Lo anterior quedó en Versiones.`,
      );
    });
  const sincronizar = () =>
    tarea(async () => {
      const d = await sincronizarAhora(true);
      if (d === "nada") setEstado("Todo al día.");
      if (d === "subir") setEstado("Listo: tus cambios están en la nube.");
      if (d === "bajar")
        setEstado(
          "Listo: se trajeron los cambios de la nube. Lo anterior quedó en Versiones.",
        );
      if (d === "sin-sesion") setEstado("⚠ Inicia sesión para sincronizar.");
      if (d === "conflicto")
        setEstado(
          useNube.getState().mensaje ||
            "Hay cambios aquí y en la nube. Elige cuál conservar (lo otro queda guardado en Versiones).",
        );
    });
  const textoNube: Record<string, string> = {
    "al-dia": nubeInfo.hora
      ? `Todo en la nube (${new Date(nubeInfo.hora).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}).`
      : "Todo en la nube.",
    pendiente: "Hay cambios por subir; se suben solos en unos segundos.",
    subiendo: "Subiendo a la nube…",
    bajando: "Trayendo cambios de la nube…",
    "sin-conexion":
      "Sin internet: lo que escribas se guarda aquí y se sube solo al volver la conexión.",
    error: `⚠ No se pudo sincronizar${nubeInfo.mensaje ? `: ${nubeInfo.mensaje}` : ""}. Se reintenta solo.`,
  };

  return (
    <>
      <p className="cv-ayuda">
        La app funciona completa sin nube. Con Supabase puedes tener la misma
        biblioteca en varios equipos. Necesitas un proyecto Supabase con las
        tablas del repositorio (carpeta supabase/migrations) ya aplicadas.
      </p>
      <Campo etiqueta="URL del proyecto" id="sb-url">
        <input
          id="sb-url"
          value={url}
          placeholder="https://xxxx.supabase.co"
          onChange={(e) => setUrl(e.target.value)}
        />
      </Campo>
      <Campo
        etiqueta="Clave pública (anon / publishable)"
        id="sb-key"
        ayuda="Nunca pegues aquí la clave secreta (service_role)."
      >
        <input
          id="sb-key"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          autoComplete="off"
        />
      </Campo>
      <div className="cv-fila-botones">
        <button className="btn primario" disabled={ocupado} onClick={conectar}>
          <Cloud size={14} /> Guardar y conectar
        </button>
        <span className={`cv-etq ${conectado ? "ok" : ""}`}>
          {conectado ? "Conectado" : "Sin conexión configurada"}
        </span>
      </div>
      {conectado && !usuario && (
        <div className="cv-caja">
          <Campo etiqueta="Correo" id="sb-mail">
            <input
              id="sb-mail"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </Campo>
          <Campo etiqueta="Contraseña" id="sb-pass">
            <input
              id="sb-pass"
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              autoComplete="current-password"
            />
          </Campo>
          <div className="cv-fila-botones">
            <button
              className="btn primario"
              disabled={ocupado || !email || !pass}
              onClick={() => entrar("entrar")}
            >
              <LogIn size={14} /> Entrar
            </button>
            <button
              className="btn"
              disabled={ocupado || !email || pass.length < 6}
              onClick={() => entrar("crear")}
            >
              Crear cuenta
            </button>
            <button
              className="btn"
              disabled={ocupado || !email}
              onClick={() => entrar("enlace")}
            >
              Enviarme un enlace
            </button>
          </div>
        </div>
      )}
      {conectado && usuario && (
        <div className="cv-caja">
          <p>
            Sesión: <strong>{usuario}</strong>{" "}
            <button className="btn btn-sm" onClick={salir} disabled={ocupado}>
              <LogOut size={14} /> Salir
            </button>
          </p>
          <p className="cv-ayuda">
            Última sincronización:{" "}
            {nubeInfo.hora
              ? new Date(nubeInfo.hora).toLocaleString("es-PE")
              : ultima
                ? new Date(ultima).toLocaleString("es-PE")
                : "nunca"}
          </p>
          <label className="cv-check">
            <input
              type="checkbox"
              checked={nubeInfo.automatica}
              onChange={(e) => void fijarAutomatica(e.target.checked)}
            />
            <span>Guardar en la nube automáticamente (recomendado)</span>
          </label>
          <p className="cv-ayuda">
            {nubeInfo.automatica
              ? "Cada cambio se sube solo unos segundos después de escribir. Lo que cambies en otro equipo llega solo al abrir o volver a la app."
              : "Sincronización manual: pulsa Sincronizar al terminar de estudiar."}
          </p>
          {esVistaPrevia() && (
            <p className="cv-aviso">
              Estás en la vista previa (dirección de pruebas). Usa la misma nube
              que la dirección principal: lo que subas aquí llega a tu
              biblioteca real. Por eso aquí no se sincroniza sola; actívalo solo
              si quieres probar la nube.
            </p>
          )}
          {nubeInfo.automatica && textoNube[nubeInfo.estado] && (
            <p
              className={nubeInfo.estado === "error" ? "cv-aviso" : "cv-ayuda"}
            >
              {textoNube[nubeInfo.estado]}
            </p>
          )}
          {estadoImagenes().estado === "en-storage" && (
            <p className="cv-ayuda">
              Imágenes: se guardan aparte, en el almacén de archivos de
              Supabase.
            </p>
          )}
          {estadoImagenes().estado === "dentro-de-la-base" && (
            <p className="cv-aviso">
              Las imágenes se están guardando dentro de la base porque el
              almacén de imágenes no está listo (falta pegar en Supabase el SQL
              de imágenes). Detalle: {estadoImagenes().motivo}
            </p>
          )}
          {conflicto && (
            <p className="cv-aviso">
              {nubeInfo.mensaje ||
                "Hay cambios aquí y en la nube. Elige cuál conservar; lo otro queda guardado en Versiones."}
              {primeraVez
                ? " Es la primera vez en este equipo: normalmente conviene «Conservar lo de la nube»."
                : ""}
            </p>
          )}
          <div className="cv-fila-botones">
            <button
              className="btn primario"
              disabled={ocupado}
              onClick={sincronizar}
            >
              <RefreshCw size={14} /> Sincronizar
            </button>
            <button className="btn" disabled={ocupado} onClick={hacerSubir}>
              <CloudUpload size={14} />{" "}
              {conflicto ? "Conservar lo de este equipo" : "Subir"}
            </button>
            <button className="btn" disabled={ocupado} onClick={hacerBajar}>
              <CloudDownload size={14} />{" "}
              {conflicto ? "Conservar lo de la nube" : "Bajar"}
            </button>
          </div>
        </div>
      )}
      {ocupado && <p className="cv-ayuda">Trabajando…</p>}
      {estado && (
        <p className={estado.startsWith("⚠") ? "cv-aviso" : "cv-ok"}>
          {estado}
        </p>
      )}
    </>
  );
}

function IA() {
  const [a, setA] = useState<AjustesIA | null>(null);
  const [servidor, setServidor] = useState<
    Record<ProveedorIA, boolean> | null | "cargando"
  >("cargando");
  const [cambios, setCambios] = useState(false);
  useEffect(() => {
    void leerAjustesIA().then(setA);
    void clavesDelServidor().then(setServidor);
  }, []);
  if (!a) return <p className="cv-ayuda">Cargando…</p>;
  const cambiar = (n: Partial<AjustesIA>) => {
    setA({ ...a, ...n });
    setCambios(true);
  };
  const guardar = async () => {
    const limpio: AjustesIA = {
      ...a,
      claves: Object.fromEntries(
        Object.entries(a.claves)
          .map(([k, v]) => [k, (v ?? "").trim()])
          .filter(([, v]) => v),
      ),
      modelos: Object.fromEntries(
        Object.entries(a.modelos)
          .map(([k, v]) => [k, (v ?? "").trim()])
          .filter(([, v]) => v),
      ),
    };
    await guardarAjustesIA(limpio);
    setA(limpio);
    setCambios(false);
    getStore().avisar("Ajustes de IA guardados");
  };
  return (
    <>
      <p className="cv-ayuda">
        Elige qué IA usa el asistente y el arreglo de código. Sin clave, la app
        copia la instrucción para que la pegues en la IA y luego pegues la
        respuesta.
      </p>
      <Campo etiqueta="IA por defecto" id="ia-prov">
        <div className="cv-opciones-fila" role="radiogroup" id="ia-prov">
          {PROVEEDORES.map((p) => (
            <label
              key={p.id}
              className={`cv-chip ${a.proveedor === p.id ? "on" : ""}`}
            >
              <input
                type="radio"
                name="ia-prov"
                checked={a.proveedor === p.id}
                onChange={() => cambiar({ proveedor: p.id })}
              />
              {p.nombre} <small>({p.empresa})</small>
            </label>
          ))}
        </div>
      </Campo>
      <Campo etiqueta="¿Dónde están las claves?" id="ia-via">
        <div className="cv-opciones-fila" role="radiogroup" id="ia-via">
          <label className={`cv-chip ${a.via === "servidor" ? "on" : ""}`}>
            <input
              type="radio"
              name="ia-via"
              checked={a.via === "servidor"}
              onChange={() => cambiar({ via: "servidor" })}
            />{" "}
            En el servidor (Vercel) · recomendado
          </label>
          <label className={`cv-chip ${a.via === "navegador" ? "on" : ""}`}>
            <input
              type="radio"
              name="ia-via"
              checked={a.via === "navegador"}
              onChange={() => cambiar({ via: "navegador" })}
            />{" "}
            En este navegador
          </label>
        </div>
      </Campo>
      {a.via === "servidor" ? (
        <div className="cv-caja-suave">
          <p className="cv-ayuda">
            Las claves quedan guardadas en Vercel, nunca en el navegador ni en
            el código. Solo las usa quien entra con su cuenta (Archivo › Nube) y
            está en la lista de correos permitidos.
          </p>
          {servidor === "cargando" ? (
            <p className="cv-ayuda">Revisando el servidor…</p>
          ) : servidor === null ? (
            <p className="cv-aviso">
              Aquí no hay servidor (vista local o archivo abierto con doble
              clic). Funciona en la página publicada en Vercel. Si quieres usar
              la IA aquí, elige «En este navegador».
            </p>
          ) : (
            <ul className="cv-lista-estado">
              {PROVEEDORES.map((p) => (
                <li key={p.id} className={servidor[p.id] ? "ok" : "falta"}>
                  {servidor[p.id] ? "✓" : "✗"} {p.nombre}:{" "}
                  {servidor[p.id]
                    ? "clave guardada en Vercel"
                    : "sin clave en Vercel"}
                </li>
              ))}
            </ul>
          )}
          <details>
            <summary>Cómo guardar las claves en Vercel (una sola vez)</summary>
            <ol className="cv-pasos">
              <li>
                Entra a vercel.com › tu proyecto cuaderno-vivo-cloud-pro ›
                Settings › Environment Variables.
              </li>
              <li>
                Agrega las que vayas a usar (marca Production y Preview):{" "}
                <code>ANTHROPIC_API_KEY</code> (Claude),{" "}
                <code>OPENAI_API_KEY</code> (ChatGPT),{" "}
                <code>GEMINI_API_KEY</code> (Gemini).
              </li>
              <li>
                Agrega <code>IA_CORREOS_PERMITIDOS</code> con tu correo (si son
                varios, sepáralos con comas). Sin esta lista el servidor no
                responde a nadie, para que nadie más gaste tus claves.
              </li>
              <li>
                En Deployments, vuelve a publicar (Redeploy) para que tome las
                variables.
              </li>
            </ol>
            <p className="cv-ayuda">
              Las claves se crean en:{" "}
              {PROVEEDORES.map((p, i) => (
                <span key={p.id}>
                  {i > 0 && " · "}
                  <a href={p.pagina} target="_blank" rel="noreferrer">
                    {p.nombre}
                  </a>
                </span>
              ))}
              . Ponles un límite de gasto en cada cuenta.
            </p>
          </details>
        </div>
      ) : (
        <div className="cv-caja-suave">
          <p className="cv-aviso">
            Las claves se guardan solo en este navegador. Úsalas únicamente en
            tu equipo personal y créalas con un límite de gasto.
          </p>
          {PROVEEDORES.map((p) => (
            <Campo
              key={p.id}
              etiqueta={`Clave de ${p.nombre} (${p.pista})`}
              id={`ia-key-${p.id}`}
            >
              <input
                id={`ia-key-${p.id}`}
                type="password"
                autoComplete="off"
                value={a.claves[p.id] ?? ""}
                onChange={(e) =>
                  cambiar({ claves: { ...a.claves, [p.id]: e.target.value } })
                }
              />
            </Campo>
          ))}
        </div>
      )}
      <Campo
        etiqueta="Consultas a la IA (en este equipo)"
        id="ia-lim-dia"
        ayuda="Cuenta cada pedido a la IA. Te avisa al llegar al 80 % y al pasar el límite, pero puedes seguir. Pon 0 para no avisar."
      >
        <UsoIA limites={a.limites} />
        <div className="cv-fila-campos">
          {(["dia", "semana", "mes"] as const).map((p) => (
            <label key={p} className="cv-lim-uso">
              {p === "dia" ? "Por día" : p === "semana" ? "Por semana" : "Por mes"}
              <input
                id={`ia-lim-${p}`}
                type="number"
                min={0}
                max={100000}
                value={(a.limites ?? LIMITES_DEFECTO)[p]}
                onChange={(e) =>
                  cambiar({
                    limites: {
                      ...(a.limites ?? LIMITES_DEFECTO),
                      [p]: Math.max(0, Math.min(100000, Math.round(Number(e.target.value) || 0))),
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
      </Campo>
      <details>
        <summary>
          Modelos (cámbialos solo si la empresa retira el que viene por defecto)
        </summary>
        {PROVEEDORES.map((p) => (
          <Campo
            key={p.id}
            etiqueta={`Modelo de ${p.nombre}`}
            id={`ia-mod-${p.id}`}
            ayuda={`Por defecto: ${p.modelo}`}
          >
            <input
              id={`ia-mod-${p.id}`}
              value={a.modelos[p.id] ?? ""}
              placeholder={p.modelo}
              onChange={(e) =>
                cambiar({ modelos: { ...a.modelos, [p.id]: e.target.value } })
              }
            />
          </Campo>
        ))}
      </details>
      <div className="cv-fila-botones">
        <button className="btn primario" onClick={guardar} disabled={!cambios}>
          Guardar
        </button>
        {a.via === "navegador" && Object.values(a.claves).some((v) => v) && (
          <button
            className="btn"
            onClick={async () => {
              const limpio = { ...a, claves: {} };
              await guardarAjustesIA(limpio);
              setA(limpio);
              setCambios(false);
              getStore().avisar("Claves borradas de este navegador");
            }}
          >
            Borrar las claves de este navegador
          </button>
        )}
        {!cambios && <span className="cv-etq ok">Guardado</span>}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ Atajos */

export const ATAJOS: [string, string][] = [
  ["Ctrl + B / I / U", "Negrita, cursiva, subrayado"],
  ["Ctrl + Shift + S", "Tachado"],
  ["Ctrl + Shift + H", "Resaltar"],
  ["Ctrl + , / Ctrl + .", "Subíndice / superíndice"],
  [
    "Ctrl + Z",
    "Deshacer (sin límite práctico; fuera del texto deshace lo último que hiciste)",
  ],
  ["Ctrl + Y  ·  Ctrl + Shift + Z", "Rehacer"],
  ["Ctrl + K", "Insertar o editar enlace"],
  ["Ctrl + clic", "Abrir un enlace web"],
  ["Ctrl + Shift + 1…6  ·  Ctrl + Alt + 1…6", "Título 1 a 6"],
  ["Ctrl + Shift + 0  ·  Ctrl + Alt + 0", "Texto normal"],
  ["Ctrl + Shift + 7 / 8 / 9", "Lista numerada / viñetas / tareas"],
  [
    "Tab / Shift + Tab",
    "Bajar o subir nivel de lista (1 → 1.1 → 1.1.1) o sangría",
  ],
  [
    "Ctrl + Shift + L / E / R / J",
    "Alinear izquierda / centro / derecha / justificar",
  ],
  ["Ctrl + E", "Código en línea"],
  ["Ctrl + Alt + C", "Bloque de código"],
  ["Ctrl + Shift + B", "Cita"],
  ["Ctrl + Enter", "Salto a la cara siguiente"],
  [
    "Retroceso al inicio de una cara",
    "Pasa al final de la cara anterior y sigue borrando",
  ],
  ["Flechas en el borde de una cara", "Pasan a la cara anterior o siguiente"],
  [
    "Flecha abajo / arriba en un bloque de código",
    "Sale del bloque (Enter agrega líneas sin límite; Tab sangra)",
  ],
  ["Ctrl + Inicio / Ctrl + Fin", "Ir al inicio o al final de la cara"],
  ["Ctrl + S", "Guardar ahora"],
  ["Ctrl + F", "Buscar en la biblioteca"],
  ["Ctrl + P", "Imprimir / PDF"],
  ["Ctrl + rueda del ratón", "Zoom"],
  [
    "Ctrl + F1",
    "Ocultar o mostrar las barras de arriba (aparecen al llevar el mouse al borde)",
  ],
  [
    "Alt + Q",
    "Buscar una opción de los menús (caja «Buscar opción…» de la barra de arriba)",
  ],
  ["Arrastrar el fondo", "Mover la vista (paneo)"],
  ["Esc", "Cerrar ventana"],
];

export function DialogoAtajos() {
  return (
    <Modal
      titulo="Atajos de teclado"
      icono={<Keyboard size={18} />}
      ancho={760}
      pie={
        <button className="btn" onClick={() => getStore().cerrarDialogo()}>
          Cerrar
        </button>
      }
    >
      <table className="cv-tabla-atajos">
        <thead>
          <tr>
            <th>Windows y Linux</th>
            <th>Mac</th>
            <th>Qué hace</th>
          </tr>
        </thead>
        <tbody>
          {ATAJOS.map(([k, d]) => (
            <tr key={k} className={esMac() ? "mac" : "pc"}>
              <td>
                <kbd>{k}</kbd>
              </td>
              <td>
                <kbd>{atajoMac(k)}</kbd>
              </td>
              <td>{d}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="cv-ayuda">
        En Mac: ⌘ es Cmd, ⌥ es Opción (Alt) y ⇧ es Mayúsculas. Los mismos atajos
        sirven en Windows, Linux y Chromebook con Ctrl. Este equipo:{" "}
        {esMac() ? "Mac" : "Windows / Linux"}.
      </p>
    </Modal>
  );
}

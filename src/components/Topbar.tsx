import { useEffect, useMemo, useRef, useState } from "react";
import { esVistaPrevia } from "../lib/entorno";
import {
  Award,
  BookOpen,
  Calculator,
  LibraryBig,
  ChevronDown,
  Cloud,
  CloudAlert,
  CloudCheck,
  CloudOff,
  CloudUpload,
  Download,
  Eraser,
  FileStack,
  FilePlus2,
  FolderPlus,
  ClipboardCheck,
  GraduationCap,
  Highlighter,
  History,
  Keyboard,
  Mic,
  MicOff,
  Moon,
  PanelLeft,
  Pencil,
  Presentation,
  Printer,
  Redo2,
  Save,
  Search,
  Settings,
  Sparkles,
  Sun,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Eye,
  Globe,
  Columns2,
  Shapes,
  ListTree,
  SquareCode,
  SeparatorHorizontal,
  ListChecks,
  Minus,
  Table2,
  ImagePlus,
  Video,
  Paperclip,
  ClipboardList,
  MessageCircleQuestion,
  StickyNote,
  MessageSquarePlus,
  Link2,
  Settings2,
  Type,
  PanelTopClose,
  PanelTopOpen,
  Plus,
  Library,
  MessageSquare,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  Pilcrow,
  List,
  ListOrdered,
  Quote,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  RemoveFormatting,
  LayoutTemplate,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useStore, getStore } from "../store/useStore";
import { Menu, type ItemMenu } from "./Menu";
import { BuscadorOpciones, type Opcion } from "./BuscadorOpciones";
import { editorDestino } from "./dialogs/util";
import { abrirConversacionConSeleccion } from "./ConversacionPerezosa";
import { CALCULADORAS } from "../lib/calc/laboral";
import { guardarAhora } from "../store/persistencia";
import { useNube } from "../lib/autosync";
import {
  dictar,
  fijarPrefVoz,
  hayDictado,
  hayLectura,
  pararVoz,
  type PrefVoz,
} from "../lib/voz";
import { useEstadoVoz } from "./dialogs/DialogoVoz";
import { leerClave } from "../lib/storage";

const COLORES_TINTA = [
  "#1d4ed8",
  "#dc2626",
  "#16a34a",
  "#0f172a",
  "#f59e0b",
  "#9333ea",
];

function conEditor(
  f: (ed: NonNullable<ReturnType<typeof editorDestino>>) => void,
) {
  const ed = editorDestino();
  if (!ed)
    return getStore().avisar("Haz clic primero dentro de una hoja.", "info");
  f(ed);
}

/** Selector de cuaderno: el nombre nunca se sale de su caja (se recorta con «…»). Filtra por tomo, libro o cuaderno y solo añade (quitar y mover se hace en la Biblioteca). */
function SelectorCuaderno() {
  const b = useStore((s) => s.biblioteca);
  const cuadernoId = useStore((s) => s.ui.cuadernoId);
  const [abierto, setAbierto] = useState(false);
  const [filtro, setFiltro] = useState("");
  const [nivel, setNivel] = useState<"todo" | "tomo" | "libro" | "cuaderno">(
    "todo",
  );
  const caja = useRef<HTMLDivElement>(null);
  const cu = cuadernoId ? b.cuadernos[cuadernoId] : undefined;
  const lib = cu ? b.libros[cu.libroId] : undefined;
  const tomo = lib ? b.tomos[lib.tomoId] : undefined;
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) =>
      !caja.current?.contains(e.target as Node) && setAbierto(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuera);
      window.removeEventListener("keydown", esc);
    };
  }, [abierto]);
  const grupos = useMemo(() => {
    const f = filtro.trim().toLowerCase();
    const coincide = (t: string | undefined, n: typeof nivel) =>
      !!f &&
      (nivel === "todo" || nivel === n) &&
      (t ?? "").toLowerCase().includes(f);
    return b.tomoIds
      .map((tid) => {
        const t = b.tomos[tid];
        if (!t) return null;
        const tomoSi = coincide(t.titulo, "tomo");
        const libros = t.libroIds
          .map((lid) => {
            const l = b.libros[lid];
            if (!l) return null;
            const libroSi = coincide(l.titulo, "libro");
            const todos = l.cuadernoIds
              .map((c) => b.cuadernos[c])
              .filter(Boolean);
            const cuadernos =
              !f || tomoSi || libroSi
                ? todos
                : todos.filter((c) => coincide(c.titulo, "cuaderno"));
            return !f || tomoSi || libroSi || cuadernos.length
              ? { libro: l, cuadernos, marcado: libroSi }
              : null;
          })
          .filter((x): x is NonNullable<typeof x> => !!x);
        return !f || tomoSi || libros.length
          ? { tomo: t, libros, marcado: tomoSi }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
  }, [b, filtro, nivel]);
  const nuevo = (n: "tomo" | "libro" | "cuaderno", padreId?: string) => {
    setAbierto(false);
    getStore().abrirDialogo("nuevoNodo", { nivel: n, padreId });
  };
  const total = grupos.reduce(
    (a, g) => a + g.libros.reduce((x, l) => x + l.cuadernos.length, 0),
    0,
  );
  return (
    <div className="cv-selector" ref={caja}>
      <button
        className="cv-selector-boton"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        title={
          cu
            ? `${tomo?.titulo} › ${lib?.titulo} › ${cu.titulo}`
            : "Elegir cuaderno"
        }
      >
        <BookOpen size={15} />
        <span className="cv-selector-texto">
          {cu ? (
            <>
              <small>
                {tomo?.titulo} › {lib?.titulo}
              </small>
              <strong>{cu.titulo}</strong>
            </>
          ) : (
            <strong>Elegir cuaderno</strong>
          )}
        </span>
        <ChevronDown size={14} />
      </button>
      {abierto && (
        <div
          className="cv-selector-lista"
          role="listbox"
          aria-label="Cuadernos"
        >
          <input
            className="cv-filtro"
            autoFocus
            placeholder={
              nivel === "todo"
                ? "Filtrar tomos, libros y cuadernos…"
                : `Filtrar ${nivel === "tomo" ? "tomos" : nivel === "libro" ? "libros" : "cuadernos"}…`
            }
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            aria-label="Filtrar"
          />
          <div
            className="cv-selector-niveles"
            role="group"
            aria-label="Filtrar por"
          >
            {(["todo", "tomo", "libro", "cuaderno"] as const).map((n) => (
              <button
                key={n}
                type="button"
                className={nivel === n ? "on" : ""}
                aria-pressed={nivel === n}
                onClick={() => setNivel(n)}
              >
                {n === "todo"
                  ? "Todo"
                  : n === "tomo"
                    ? "Tomos"
                    : n === "libro"
                      ? "Libros"
                      : "Cuadernos"}
              </button>
            ))}
          </div>
          <div className="cv-selector-scroll">
            {!grupos.length && (
              <p className="cv-ayuda">Nada coincide con «{filtro}».</p>
            )}
            {grupos.map((g) => (
              <div key={g.tomo.id} className="cv-selector-tomo">
                <div
                  className={`cv-selector-tomo-t ${g.marcado ? "marcado" : ""}`}
                >
                  <span>{g.tomo.titulo}</span>
                  <button
                    type="button"
                    className="cv-selector-mas"
                    title={`Nuevo libro en «${g.tomo.titulo}»`}
                    aria-label={`Nuevo libro en ${g.tomo.titulo}`}
                    onClick={() => nuevo("libro", g.tomo.id)}
                  >
                    <Plus size={12} />
                  </button>
                </div>
                {g.libros.map((l) => (
                  <div key={l.libro.id}>
                    <div
                      className={`cv-selector-libro-t ${l.marcado ? "marcado" : ""}`}
                    >
                      <span>{l.libro.titulo}</span>
                      <button
                        type="button"
                        className="cv-selector-mas"
                        title={`Nuevo cuaderno en «${l.libro.titulo}»`}
                        aria-label={`Nuevo cuaderno en ${l.libro.titulo}`}
                        onClick={() => nuevo("cuaderno", l.libro.id)}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                    {!l.cuadernos.length && (
                      <div className="cv-selector-vacio">
                        Sin cuadernos todavía
                      </div>
                    )}
                    {l.cuadernos.map((c) => (
                      <button
                        key={c.id}
                        role="option"
                        aria-selected={c.id === cuadernoId}
                        className={c.id === cuadernoId ? "on" : ""}
                        onClick={() => {
                          getStore().abrirCuaderno(c.id);
                          setAbierto(false);
                        }}
                      >
                        <span>{c.titulo}</span>
                        <small>
                          {c.tipo === "estructurado"
                            ? "Estructurado"
                            : "Exploratorio"}
                        </small>
                      </button>
                    ))}
                  </div>
                ))}
                {!g.libros.length && (
                  <div className="cv-selector-vacio">Sin libros todavía</div>
                )}
              </div>
            ))}
          </div>
          {filtro.trim() && (
            <p className="cv-ayuda cv-selector-cuenta">{total} cuadernos</p>
          )}
          <div className="cv-selector-nuevos">
            <button className="btn btn-sm" onClick={() => nuevo("tomo")}>
              <Library size={14} /> Nuevo tomo
            </button>
            <button
              className="btn btn-sm"
              disabled={!b.tomoIds.length}
              onClick={() => nuevo("libro", tomo?.id)}
            >
              <BookOpen size={14} /> Nuevo libro
            </button>
            <button
              className="btn btn-sm"
              disabled={!Object.keys(b.libros).length}
              onClick={() => nuevo("cuaderno", cu?.libroId)}
            >
              <FolderPlus size={14} /> Nuevo cuaderno
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const horaCorta = (t: number) =>
  new Date(t).toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
  });

function EstadoGuardado() {
  const g = useStore((s) => s.ui.guardado);
  const texto =
    g.estado === "guardando"
      ? "Guardando…"
      : g.estado === "pendiente"
        ? "Cambios sin guardar…"
        : g.estado === "error"
          ? "Error al guardar"
          : `Guardado ${horaCorta(g.hora)}`;
  return (
    <button
      className={`cv-estado-guardado ${g.estado}`}
      title={`${texto}. ${g.mensaje ?? "Se guarda solo en este navegador. Clic para guardar ahora (Ctrl+S)."}`}
      onClick={() =>
        void guardarAhora().then(() => getStore().avisar("Guardado"))
      }
    >
      <Save size={14} /> <span>{texto}</span>
    </button>
  );
}

function EstadoNube() {
  const n = useNube();
  if (n.estado === "apagada") return null;
  const hora = n.hora ? horaCorta(n.hora) : "";
  const [icono, texto, titulo] =
    n.estado === "sin-sesion"
      ? [
          <CloudOff size={14} />,
          "Nube: entrar",
          "No has entrado a tu cuenta en este navegador: lo que escribas solo queda aquí. Entra una vez y después se guarda solo.",
        ]
      : n.estado === "manual"
        ? [
            <Cloud size={14} />,
            hora ? `Nube manual ${hora}` : "Nube manual",
            "La sincronización automática está apagada: pulsa Sincronizar al terminar.",
          ]
        : n.estado === "al-dia"
          ? [
              <CloudCheck size={14} />,
              `Nube ${hora}`,
              "Todo está guardado en la nube.",
            ]
          : n.estado === "pendiente" || n.estado === "subiendo"
            ? [
                <CloudUpload size={14} />,
                n.estado === "subiendo" ? "Subiendo…" : "Nube: por subir",
                "Los cambios se suben solos en unos segundos.",
              ]
            : n.estado === "bajando"
              ? [
                  <Cloud size={14} />,
                  "Trayendo…",
                  "Trayendo cambios hechos en otro equipo.",
                ]
              : n.estado === "conflicto"
                ? [
                    <CloudAlert size={14} />,
                    "Nube: elige",
                    n.mensaje
                      ? `${n.mensaje} Clic para elegir.`
                      : "Hay cambios aquí y en la nube. Clic para elegir cuál conservar.",
                  ]
                : n.estado === "sin-conexion"
                  ? [
                      <CloudOff size={14} />,
                      "Sin internet",
                      "Lo que escribas se guarda aquí y se sube solo al volver la conexión.",
                    ]
                  : [
                      <CloudAlert size={14} />,
                      "Nube: error",
                      n.mensaje
                        ? `No se pudo sincronizar: ${n.mensaje}. Se reintenta solo.`
                        : "No se pudo sincronizar. Se reintenta solo.",
                    ];
  return (
    <button
      className={`cv-estado-guardado nube ${n.estado}`}
      title={`${texto}. ${titulo} Clic para ver la nube.`}
      onClick={() => getStore().abrirDialogo("ajustes", { pestana: "nube" })}
    >
      {icono} <span>{texto}</span>
    </button>
  );
}

function BarraTinta() {
  const tinta = useStore((s) => s.ui.tinta);
  const caraId = useStore((s) => s.ui.caraActivaId);
  const set = (p: Partial<typeof tinta>) =>
    getStore().setUI({ tinta: { ...tinta, ...p } });
  return (
    <div className="cv-barra-tinta" role="toolbar" aria-label="Dibujo">
      <button
        className={`btn-herr ${tinta.herramienta === "lapiz" ? "on" : ""}`}
        title="Lápiz"
        aria-label="Lápiz"
        onClick={() => set({ herramienta: "lapiz" })}
      >
        <Pencil size={16} />
      </button>
      <button
        className={`btn-herr ${tinta.herramienta === "resaltador" ? "on" : ""}`}
        title="Resaltador"
        aria-label="Resaltador"
        onClick={() => set({ herramienta: "resaltador" })}
      >
        <Highlighter size={16} />
      </button>
      <button
        className={`btn-herr ${tinta.herramienta === "borrador" ? "on" : ""}`}
        title="Borrador (borra trazos)"
        aria-label="Borrador"
        onClick={() => set({ herramienta: "borrador" })}
      >
        <Eraser size={16} />
      </button>
      {COLORES_TINTA.map((c) => (
        <button
          key={c}
          className={`cv-color ${tinta.color === c ? "on" : ""}`}
          style={{ background: c }}
          aria-label={`Color ${c}`}
          onClick={() => set({ color: c })}
        />
      ))}
      <select
        value={tinta.grosor}
        onChange={(e) => set({ grosor: Number(e.target.value) })}
        aria-label="Grosor"
      >
        {[1, 2, 3, 5, 8].map((g) => (
          <option key={g} value={g}>
            {g} px
          </option>
        ))}
      </select>
      <button
        className="btn btn-sm"
        disabled={!caraId}
        onClick={() => caraId && getStore().borrarTrazos(caraId)}
      >
        Borrar dibujo de la cara
      </button>
      <button
        className="btn btn-sm primario"
        onClick={() => set({ activa: false })}
      >
        Terminar dibujo
      </button>
    </div>
  );
}

/** Otras palabras con las que se encuentra cada opción en el buscador (sinónimos, inglés, lo que uno escribiría). */
const CLAVES: Record<string, string> = {
  "Conversar con la IA": "chat preguntar tutor conversación explicar entrevista feynman claude chatgpt gemini internet",
  "Plantilla de apuntes (Cornell, SQ3R…)": "cornell sq3r feynman kanban eisenhower ishikawa 5w1h zettelkasten bullet journal gtd mapa conceptual tabla esquema resumen tarjetas plantillas metodo apuntes notas",
  "Cuestionario con IA": "examen prueba test simulacro quiz evaluación preguntas nota entrevista práctica dominio historial",
  "Mis niveles": "nivel niveles basico intermedio avanzado experto dominio prueba diagnostico constancia certificado evidencias ficha competencias habilidades entrevista excel power bi sql",
  Negrita: "bold grueso resaltar",
  Cursiva: "italic italica inclinada",
  Subrayado: "underline subrayar",
  Tachado: "strike tachar",
  "Título 1": "encabezado heading titulo h1",
  "Título 2": "encabezado heading subtitulo h2",
  "Título 3": "encabezado heading h3",
  "Lista con viñetas": "bullets puntos",
  "Lista numerada": "numeros numeracion 1 2 3",
  "Quitar formato": "limpiar borrar formato clear",
  Tabla: "table cuadro filas columnas",
  Imagen: "foto picture png jpg",
  Video: "youtube vimeo",
  "Archivo adjunto": "pdf documento subir",
  Enlace: "link url vinculo hipervinculo",
  "Protocolo de 6 partes": "estudio plantilla partes",
  Comentario: "nota observacion",
  "Esquema / diagrama": "mapa flujo diagrama dibujo",
  "Índice dentro de la hoja": "tabla de contenido indice toc",
  "Importar…": "abrir cargar subir word html json zip",
  "Exportar…": "descargar guardar como word pdf html zip json",
  "Imprimir / PDF": "print pdf",
  "Guardar ahora": "save",
  "Versiones…": "historial restaurar copia",
  "Nube (Supabase)…": "sincronizar sync nube supabase cuenta entrar",
  "Calculadoras laborales":
    "cts gratificacion vacaciones planilla boleta liquidacion quinta horas extra",
  "Repaso con tarjetas": "flashcards estudiar memorizar",
  "Asistente IA (experimental)":
    "ia claude chatgpt gemini inteligencia artificial",
  "Buscar y reemplazar": "find replace encontrar",
  Ajustes: "configuracion preferencias opciones",
  "Propiedades de la cara": "margenes tamano papel a4 carta orientacion",
  "Modo lectura (sin editar)": "leer solo lectura",
  Presentación: "diapositivas pantalla completa",
  "Atajos de teclado": "teclas shortcuts",
  "Revisar el código mientras escribo": "verificador errores autocompletar",
  "Estilo de los títulos (APA, IEEE…)…":
    "norma normas apa apa7 chicago turabian mla ieee icontec ntc iso 2145 vancouver harvard numeracion encabezados",
  "Tema claro (rojo/naranja)": "tema modo oscuro claro color apariencia",
  "Tema oscuro (azul)": "tema modo oscuro claro color apariencia noche",
  "Bloque de código":
    "code excel sql python formula dax programar crear formula",
};

/** Las más usadas van directo en el menú Insertar; el resto, en el diálogo de calculadoras. */
const MENU_CALC = [
  "cts",
  "gratificacion",
  "vacaciones",
  "horasExtra",
  "tareo",
  "planilla",
];
export function Topbar() {
  const ui = useStore(
    useShallow((s) => ({
      tema: s.ui.tema,
      zoom: s.ui.zoom,
      vista: s.ui.vista,
      lectura: s.ui.lectura,
      sidebar: s.ui.sidebarAbierto,
      tinta: s.ui.tinta.activa,
    })),
  );
  const barraMovil = useStore((s) => s.ui.barraMovil);
  const barrasOcultas = useStore((s) => s.ui.barrasOcultas);
  const comentariosLado = useStore((s) => s.ui.comentariosLado);
  const revisarCodigo = useStore((s) => s.ui.revisarCodigo);
  const historial = useStore((s) => s.historial.length);
  const rehacer = useStore((s) => s.rehacerPila.length);
  const [dictando, setDictando] = useState(false);
  const leyendo = useEstadoVoz() !== "parado";
  useEffect(() => {
    void leerClave<PrefVoz>("ajustes:voz")
      .then((p) => p && fijarPrefVoz(p))
      .catch(() => undefined);
  }, []);
  const parar = useRef<(() => void) | null>(null);
  const st = getStore;
  const abrir = (tipo: string, datos?: Record<string, unknown>) =>
    st().abrirDialogo(tipo, datos);
  const zoom = (z: number) =>
    st().setUI({ zoom: Math.max(0.3, Math.min(3, Math.round(z * 10) / 10)) });

  const alternarDictado = () => {
    if (dictando) {
      parar.current?.();
      setDictando(false);
      return;
    }
    if (!editorDestino())
      return st().avisar(
        "Haz clic primero dentro de una hoja donde dictar.",
        "info",
      );
    const p = dictar(
      (t) =>
        editorDestino()
          ?.chain()
          .focus()
          .insertContent(t + " ")
          .run(),
      (err) => {
        setDictando(false);
        if (err) st().avisar(err, "error");
      },
    );
    if (!p)
      return st().avisar(
        "Este navegador no tiene dictado por voz (prueba con Chrome o Edge).",
        "error",
      );
    parar.current = p;
    setDictando(true);
    st().avisar(
      "Dictando… habla y el texto aparece donde está el cursor.",
      "info",
    );
  };
  const alternarLectura = () => {
    if (leyendo) return pararVoz();
    abrir("voz");
  };

  const archivo: ItemMenu[] = [
    {
      etiqueta: "Nuevo tomo",
      icono: <FolderPlus size={15} />,
      accion: () => abrir("nuevoNodo", { nivel: "tomo" }),
    },
    {
      etiqueta: "Nuevo libro",
      icono: <FolderPlus size={15} />,
      accion: () => abrir("nuevoNodo", { nivel: "libro" }),
    },
    {
      etiqueta: "Nuevo cuaderno",
      icono: <FolderPlus size={15} />,
      accion: () => abrir("nuevoNodo", { nivel: "cuaderno" }),
    },
    {
      etiqueta: "Nueva hoja",
      icono: <FileStack size={15} />,
      accion: () => abrir("nuevaHoja", {}),
    },
    {
      etiqueta: "Nueva cara",
      icono: <FilePlus2 size={15} />,
      accion: () =>
        abrir("nuevaCara", {
          despuesDeCaraId: st().ui.caraActivaId ?? undefined,
          hojaId: st().ui.caraActivaId
            ? st().biblioteca.caras[st().ui.caraActivaId!]?.hojaId
            : undefined,
        }),
    },
    {
      etiqueta: "Plantilla de la Biblioteca…",
      icono: <LibraryBig size={15} />,
      accion: () => abrir("plantilla"),
    },
    { separador: true },
    {
      etiqueta: "Importar…",
      icono: <Upload size={15} />,
      accion: () => abrir("importar"),
    },
    {
      etiqueta: "Exportar…",
      icono: <Download size={15} />,
      accion: () => abrir("exportar"),
    },
    {
      etiqueta: "Imprimir / PDF",
      icono: <Printer size={15} />,
      atajo: "Ctrl+P",
      accion: () => abrir("exportar", { formato: "pdf" }),
    },
    {
      etiqueta: "Google Sites",
      icono: <Globe size={15} />,
      accion: () => abrir("exportar", { formato: "sites" }),
    },
    { separador: true },
    {
      etiqueta: "Guardar ahora",
      icono: <Save size={15} />,
      atajo: "Ctrl+S",
      accion: () => void guardarAhora().then(() => st().avisar("Guardado")),
    },
    {
      etiqueta: "Versiones…",
      icono: <History size={15} />,
      accion: () => st().setUI({ panel: "versiones", sidebarAbierto: true }),
    },
    {
      etiqueta: "Nube (Supabase)…",
      icono: <Cloud size={15} />,
      accion: () => abrir("ajustes", { pestana: "nube" }),
    },
  ];
  const insertar: ItemMenu[] = [
    {
      etiqueta: "Tabla",
      icono: <Table2 size={15} />,
      accion: () => abrir("tabla"),
    },
    {
      etiqueta: "Imagen",
      icono: <ImagePlus size={15} />,
      accion: () => abrir("imagen"),
    },
    {
      etiqueta: "Video",
      icono: <Video size={15} />,
      accion: () => abrir("video"),
    },
    {
      etiqueta: "Archivo adjunto",
      icono: <Paperclip size={15} />,
      accion: () => abrir("adjunto"),
    },
    {
      etiqueta: "Enlace",
      icono: <Link2 size={15} />,
      atajo: "Ctrl+K",
      accion: () => abrir("enlace"),
    },
    { separador: true, etiqueta: "Estudio" },
    {
      etiqueta: "Protocolo de 6 partes",
      icono: <ClipboardList size={15} />,
      accion: () => abrir("protocolo"),
    },
    {
      etiqueta: "Repregunta",
      icono: <MessageCircleQuestion size={15} />,
      accion: () => abrir("repregunta"),
    },
    {
      etiqueta: "Plantilla de apuntes (Cornell, SQ3R…)",
      icono: <LayoutTemplate size={15} />,
      accion: () => abrir("plantillasApuntes"),
    },
    {
      etiqueta: "Nota al margen",
      icono: <StickyNote size={15} />,
      accion: () => abrir("nota"),
    },
    {
      etiqueta: "Comentario",
      icono: <MessageSquarePlus size={15} />,
      accion: () => abrir("comentario"),
    },
    {
      etiqueta: "Esquema / diagrama",
      icono: <Shapes size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().insertarEsquema().run()),
    },
    {
      etiqueta: "Índice dentro de la hoja",
      icono: <ListTree size={15} />,
      accion: () => abrir("indiceHoja"),
    },
    { separador: true, etiqueta: "Calculadora en la hoja" },
    ...CALCULADORAS.filter((c) => MENU_CALC.includes(c.id)).map((c) => ({
      etiqueta: c.corto,
      icono: <Calculator size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().insertarCalculadora(c.id).run()),
    })),
    {
      etiqueta: `Todas las calculadoras (${CALCULADORAS.length})…`,
      icono: <Calculator size={15} />,
      accion: () => abrir("calculadoras"),
    },
    { separador: true },
    {
      etiqueta: "Bloque de código",
      icono: <SquareCode size={15} />,
      atajo: "Ctrl+Alt+C",
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleCodeBlock().run()),
    },
    {
      etiqueta: "Lista de tareas",
      icono: <ListChecks size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleTaskList().run()),
    },
    {
      etiqueta: "Línea horizontal",
      icono: <Minus size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().setHorizontalRule().run()),
    },
    {
      etiqueta: "Salto a la cara siguiente",
      icono: <SeparatorHorizontal size={15} />,
      atajo: "Ctrl+Enter",
      accion: () =>
        conEditor((ed) => ed.chain().focus().insertarSaltoCara().run()),
    },
  ];
  const herramientas: ItemMenu[] = [
    {
      etiqueta: "Calculadoras laborales",
      icono: <Calculator size={15} />,
      accion: () => abrir("calculadoras"),
    },
    {
      etiqueta: "Repaso con tarjetas",
      icono: <GraduationCap size={15} />,
      accion: () => abrir("repaso"),
    },
    {
      etiqueta: "Conversar con la IA",
      icono: <MessageSquare size={15} />,
      titulo: "Preguntas libres o sobre lo seleccionado, con modos de tutor, en un panel aparte o escribiendo en la cara",
      accion: () => abrirConversacionConSeleccion(),
    },
    {
      etiqueta: "Cuestionario con IA",
      icono: <ClipboardCheck size={15} />,
      titulo: "Examen o simulacro de una cara, hoja, cuaderno, libro, tomo o toda la biblioteca, con nota",
      accion: () => abrir("cuestionario"),
    },
    {
      etiqueta: "Mis niveles",
      icono: <Award size={15} />,
      titulo: "Fichas por herramienta y bloque, prueba de nivel y constancia de autoevaluación con evidencias",
      accion: () => abrir("misNiveles"),
    },
    {
      etiqueta: "Asistente IA (experimental)",
      icono: <Sparkles size={15} />,
      accion: () => abrir("ia"),
    },
    { separador: true },
    {
      etiqueta: ui.tinta ? "Terminar dibujo" : "Dibujar a mano",
      icono: <Pencil size={15} />,
      activo: ui.tinta,
      accion: () =>
        st().setUI({
          tinta: { ...st().ui.tinta, activa: !st().ui.tinta.activa },
        }),
    },
    {
      etiqueta: dictando ? "Parar dictado" : "Dictar por voz",
      icono: dictando ? <MicOff size={15} /> : <Mic size={15} />,
      deshabilitado: !hayDictado(),
      titulo: hayDictado() ? undefined : "Disponible en Chrome y Edge",
      accion: alternarDictado,
    },
    {
      etiqueta: leyendo ? "Parar lectura" : "Leer en voz alta…",
      icono: leyendo ? <VolumeX size={15} /> : <Volume2 size={15} />,
      deshabilitado: !hayLectura(),
      accion: alternarLectura,
    },
    { separador: true },
    {
      etiqueta: "Buscar y reemplazar",
      icono: <Search size={15} />,
      atajo: "Ctrl+F",
      accion: () => st().setUI({ panel: "buscar", sidebarAbierto: true }),
    },
    {
      etiqueta: "Propiedades de la cara",
      icono: <Settings2 size={15} />,
      accion: () => abrir("propiedades"),
    },
    {
      etiqueta: "Ajustes",
      icono: <Settings size={15} />,
      accion: () => abrir("ajustes"),
    },
  ];
  const ver: ItemMenu[] = [
    {
      etiqueta: "Panel lateral",
      icono: <PanelLeft size={15} />,
      activo: ui.sidebar,
      accion: () => st().setUI({ sidebarAbierto: !st().ui.sidebarAbierto }),
    },
    {
      etiqueta: "Comentarios al margen derecho",
      icono: <MessageSquare size={15} />,
      activo: comentariosLado === "derecha",
      accion: () => st().setUI({ comentariosLado: "derecha" }),
    },
    {
      etiqueta: "Comentarios al margen izquierdo",
      icono: <MessageSquare size={15} />,
      activo: comentariosLado === "izquierda",
      accion: () => st().setUI({ comentariosLado: "izquierda" }),
    },
    {
      etiqueta: "Comentarios solo en el panel",
      icono: <MessageSquare size={15} />,
      activo: comentariosLado === "ocultos",
      titulo:
        "Los comentarios se ven en el panel lateral (pestaña Comentarios), con la opción de mostrar los resueltos",
      accion: () =>
        st().setUI({
          comentariosLado: "ocultos",
          panel: "comentarios",
          sidebarAbierto: true,
        }),
    },
    {
      etiqueta: "Estilo de los títulos (APA, IEEE…)…",
      icono: <Heading1 size={15} />,
      titulo:
        "Cómo se ven los títulos según la norma: APA 7, Chicago, MLA, IEEE, ICONTEC o numeración decimal",
      accion: () => abrir("ajustes", { pestana: "general" }),
    },
    {
      etiqueta: "Revisar el código mientras escribo",
      icono: <SquareCode size={15} />,
      activo: revisarCodigo,
      titulo:
        "Subraya los errores en los bloques de código, explica cómo corregirlos y autocompleta (en Excel: =S…)",
      accion: () => st().setUI({ revisarCodigo: !st().ui.revisarCodigo }),
    },
    {
      etiqueta: "Ocultar las barras de arriba",
      icono: <PanelTopClose size={15} />,
      activo: barrasOcultas,
      atajo: "Ctrl+F1",
      titulo: "Aparecen al llevar el mouse al borde de arriba",
      accion: () => st().setUI({ barrasOcultas: !st().ui.barrasOcultas }),
    },
    {
      etiqueta: "Vista continua",
      icono: <FileStack size={15} />,
      activo: ui.vista === "continua",
      accion: () => st().setUI({ vista: "continua" }),
    },
    {
      etiqueta: "Vista doble (Cara A y B lado a lado)",
      icono: <Columns2 size={15} />,
      activo: ui.vista === "doble",
      accion: () => st().setUI({ vista: "doble" }),
    },
    {
      etiqueta: "Modo lectura (sin editar)",
      icono: <Eye size={15} />,
      activo: ui.lectura,
      accion: () => st().setUI({ lectura: !st().ui.lectura }),
    },
    {
      etiqueta: "Presentación",
      icono: <Presentation size={15} />,
      accion: () => st().setUI({ presentacion: true }),
    },
    { separador: true },
    {
      etiqueta: "Acercar",
      icono: <ZoomIn size={15} />,
      accion: () => zoom(st().ui.zoom + 0.1),
    },
    {
      etiqueta: "Alejar",
      icono: <ZoomOut size={15} />,
      accion: () => zoom(st().ui.zoom - 0.1),
    },
    { etiqueta: "Tamaño real (100 %)", accion: () => zoom(1) },
    { separador: true },
    {
      etiqueta:
        ui.tema === "oscuro"
          ? "Tema claro (rojo/naranja)"
          : "Tema oscuro (azul)",
      icono: ui.tema === "oscuro" ? <Sun size={15} /> : <Moon size={15} />,
      accion: () =>
        st().setUI({ tema: st().ui.tema === "oscuro" ? "claro" : "oscuro" }),
    },
  ];
  const ayuda: ItemMenu[] = [
    {
      etiqueta: "Atajos de teclado",
      icono: <Keyboard size={15} />,
      accion: () => abrir("atajos"),
    },
    {
      etiqueta: "Guía rápida",
      icono: <BookOpen size={15} />,
      accion: () => abrir("guia"),
    },
  ];

  // para el buscador de opciones: lo de los menús, el formato del texto y los botones de la barra
  const formato: ItemMenu[] = [
    {
      etiqueta: "Negrita",
      icono: <Bold size={15} />,
      atajo: "Ctrl+B",
      accion: () => conEditor((ed) => ed.chain().focus().toggleBold().run()),
    },
    {
      etiqueta: "Cursiva",
      icono: <Italic size={15} />,
      atajo: "Ctrl+I",
      accion: () => conEditor((ed) => ed.chain().focus().toggleItalic().run()),
    },
    {
      etiqueta: "Subrayado",
      icono: <Underline size={15} />,
      atajo: "Ctrl+U",
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleUnderline().run()),
    },
    {
      etiqueta: "Tachado",
      icono: <Strikethrough size={15} />,
      accion: () => conEditor((ed) => ed.chain().focus().toggleStrike().run()),
    },
    {
      etiqueta: "Superíndice (x²)",
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleSuperscript().run()),
    },
    {
      etiqueta: "Subíndice (x₂)",
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleSubscript().run()),
    },
    {
      etiqueta: "Título 1",
      icono: <Heading1 size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleHeading({ level: 1 }).run()),
    },
    {
      etiqueta: "Título 2",
      icono: <Heading2 size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleHeading({ level: 2 }).run()),
    },
    {
      etiqueta: "Título 3",
      icono: <Heading3 size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleHeading({ level: 3 }).run()),
    },
    {
      etiqueta: "Texto normal (párrafo)",
      icono: <Pilcrow size={15} />,
      atajo: "Ctrl+Alt+0",
      accion: () => conEditor((ed) => ed.chain().focus().setParagraph().run()),
    },
    {
      etiqueta: "Lista con viñetas",
      icono: <List size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleBulletList().run()),
    },
    {
      etiqueta: "Lista numerada",
      icono: <ListOrdered size={15} />,
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleOrderedList().run()),
    },
    {
      etiqueta: "Cita",
      icono: <Quote size={15} />,
      atajo: "Ctrl+Shift+B",
      accion: () =>
        conEditor((ed) => ed.chain().focus().toggleBlockquote().run()),
    },
    {
      etiqueta: "Código en línea",
      icono: <SquareCode size={15} />,
      atajo: "Ctrl+E",
      accion: () => conEditor((ed) => ed.chain().focus().toggleCode().run()),
    },
    {
      etiqueta: "Alinear a la izquierda",
      icono: <AlignLeft size={15} />,
      atajo: "Ctrl+Shift+L",
      accion: () =>
        conEditor((ed) => ed.chain().focus().setTextAlign("left").run()),
    },
    {
      etiqueta: "Centrar",
      icono: <AlignCenter size={15} />,
      atajo: "Ctrl+Shift+E",
      accion: () =>
        conEditor((ed) => ed.chain().focus().setTextAlign("center").run()),
    },
    {
      etiqueta: "Alinear a la derecha",
      icono: <AlignRight size={15} />,
      atajo: "Ctrl+Shift+R",
      accion: () =>
        conEditor((ed) => ed.chain().focus().setTextAlign("right").run()),
    },
    {
      etiqueta: "Justificar",
      icono: <AlignJustify size={15} />,
      atajo: "Ctrl+Shift+J",
      accion: () =>
        conEditor((ed) => ed.chain().focus().setTextAlign("justify").run()),
    },
    {
      etiqueta: "Quitar formato",
      icono: <RemoveFormatting size={15} />,
      accion: () => conEditor((ed) => ed.chain().focus().unsetAllMarks().run()),
    },
    {
      etiqueta: "Deshacer en el texto",
      icono: <Undo2 size={15} />,
      atajo: "Ctrl+Z",
      accion: () => conEditor((ed) => ed.chain().focus().undo().run()),
    },
    {
      etiqueta: "Rehacer en el texto",
      icono: <Redo2 size={15} />,
      atajo: "Ctrl+Y",
      accion: () => conEditor((ed) => ed.chain().focus().redo().run()),
    },
    {
      etiqueta: "Deshacer cambio de la biblioteca",
      icono: <Undo2 size={15} />,
      deshabilitado: !historial,
      accion: () => st().deshacerEstructura(),
    },
    {
      etiqueta: "Rehacer cambio de la biblioteca",
      icono: <Redo2 size={15} />,
      deshabilitado: !rehacer,
      accion: () => st().rehacerEstructura(),
    },
  ];
  const opciones: Opcion[] = (
    [
      ...archivo.map((o) => ({ ...o, grupo: "Archivo" })),
      ...insertar.map((o) => ({ ...o, grupo: "Insertar" })),
      ...CALCULADORAS.filter((c) => !MENU_CALC.includes(c.id)).map((c) => ({
        etiqueta: `Calculadora: ${c.corto}`,
        icono: <Calculator size={15} />,
        grupo: "Insertar",
        claves: c.nombre,
        accion: () =>
          conEditor((ed) => ed.chain().focus().insertarCalculadora(c.id).run()),
      })),
      ...herramientas.map((o) => ({ ...o, grupo: "Herramientas" })),
      ...ver.map((o) => ({ ...o, grupo: "Ver" })),
      ...ayuda.map((o) => ({ ...o, grupo: "Ayuda" })),
      ...formato.map((o) => ({ ...o, grupo: "Formato" })),
    ] as Opcion[]
  ).map((o) => ({
    ...o,
    claves: [o.claves, CLAVES[o.etiqueta ?? ""]].filter(Boolean).join(" "),
  }));

  return (
    <>
      <header className="cv-topbar no-imprimir">
        <button
          className="btn-icono"
          title="Mostrar u ocultar el panel lateral"
          aria-label="Panel lateral"
          onClick={() =>
            st().setUI({ sidebarAbierto: !st().ui.sidebarAbierto })
          }
        >
          <PanelLeft size={18} />
        </button>
        <div className="cv-logo" aria-label="Cuaderno Vivo">
          <span className="cv-logo-marca">CV</span>
          <span className="cv-logo-texto">Cuaderno Vivo</span>
          {esVistaPrevia() && (
            <span
              className="cv-pruebas"
              title="Vista previa para probar cambios. La nube no se sincroniza sola aquí, para que tus pruebas no lleguen a tu biblioteca real."
            >
              Pruebas
            </span>
          )}
        </div>
        <SelectorCuaderno />
        <nav className="cv-menus" aria-label="Menú principal">
          <Menu fijo etiqueta="Archivo" items={archivo} />
          <Menu fijo etiqueta="Insertar" items={insertar} />
          <Menu fijo etiqueta="Herramientas" items={herramientas} />
          <Menu fijo etiqueta="Ver" items={ver} />
          <Menu fijo etiqueta="Ayuda" items={ayuda} />
        </nav>
        <BuscadorOpciones opciones={opciones} />
        <span className="flex" />
        <button
          className="btn-icono"
          title="Deshacer cambio de la biblioteca"
          aria-label="Deshacer cambio de la biblioteca"
          disabled={!historial}
          onClick={() => st().deshacerEstructura()}
        >
          <Undo2 size={17} />
        </button>
        <button
          className="btn-icono"
          title="Rehacer cambio de la biblioteca"
          aria-label="Rehacer cambio de la biblioteca"
          disabled={!rehacer}
          onClick={() => st().rehacerEstructura()}
        >
          <Redo2 size={17} />
        </button>
        <div className="cv-zoom" role="group" aria-label="Zoom">
          <button
            className="btn-icono"
            aria-label="Alejar"
            onClick={() => zoom(ui.zoom - 0.1)}
          >
            <ZoomOut size={16} />
          </button>
          <button
            className="cv-zoom-valor"
            title="Volver al 100 %"
            onClick={() => zoom(1)}
          >
            {Math.round(ui.zoom * 100)} %
          </button>
          <button
            className="btn-icono"
            aria-label="Acercar"
            onClick={() => zoom(ui.zoom + 0.1)}
          >
            <ZoomIn size={16} />
          </button>
        </div>
        <button
          className={`btn-icono solo-movil ${barraMovil ? "on" : ""}`}
          title="Mostrar u ocultar la barra de formato"
          aria-label="Barra de formato"
          aria-pressed={barraMovil}
          onClick={() => st().setUI({ barraMovil: !st().ui.barraMovil })}
        >
          <Type size={17} />
        </button>
        <button
          className={`btn-icono ${ui.tinta ? "on" : ""}`}
          title="Dibujar a mano"
          aria-label="Dibujar a mano"
          aria-pressed={ui.tinta}
          onClick={() =>
            st().setUI({
              tinta: { ...st().ui.tinta, activa: !st().ui.tinta.activa },
            })
          }
        >
          <Pencil size={17} />
        </button>
        <button
          className={`btn-icono ${dictando ? "on grabando" : ""}`}
          title={dictando ? "Parar dictado" : "Dictar por voz"}
          aria-label="Dictar por voz"
          aria-pressed={dictando}
          disabled={!hayDictado()}
          onClick={alternarDictado}
        >
          {dictando ? <MicOff size={17} /> : <Mic size={17} />}
        </button>
        <button
          className="btn-icono"
          title="Calculadoras laborales"
          aria-label="Calculadoras laborales"
          onClick={() => abrir("calculadoras")}
        >
          <Calculator size={17} />
        </button>
        <button
          className="btn-icono"
          title={
            ui.tema === "oscuro"
              ? "Cambiar a tema claro"
              : "Cambiar a tema oscuro"
          }
          aria-label="Cambiar tema"
          onClick={() =>
            st().setUI({ tema: ui.tema === "oscuro" ? "claro" : "oscuro" })
          }
        >
          {ui.tema === "oscuro" ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <button
          className={`btn-icono ${barrasOcultas ? "on" : ""}`}
          title={
            barrasOcultas
              ? "Dejar las barras fijas (Ctrl+F1)"
              : "Ocultar las barras de arriba; aparecen al llevar el mouse al borde (Ctrl+F1)"
          }
          aria-label="Ocultar las barras de arriba"
          aria-pressed={barrasOcultas}
          onClick={() => st().setUI({ barrasOcultas: !st().ui.barrasOcultas })}
        >
          {barrasOcultas ? (
            <PanelTopOpen size={17} />
          ) : (
            <PanelTopClose size={17} />
          )}
        </button>
        <EstadoGuardado />
        <EstadoNube />
      </header>
      {ui.tinta && <BarraTinta />}
    </>
  );
}

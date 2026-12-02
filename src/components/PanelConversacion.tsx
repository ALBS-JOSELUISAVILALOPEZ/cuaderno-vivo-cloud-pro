import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { ArrowDownToLine, Check, Copy, GraduationCap, Maximize2, MessageSquare, Minimize2, Pencil, Plus, Quote, RotateCcw, Send, Trash2, Volume2, X } from 'lucide-react'
import {
  borrarConversacion,
  cambiarConversacion,
  cargarConversaciones,
  cerrarConversacion,
  conversacionActual,
  conversaciones,
  elegirConversacion,
  instruccionConversacion,
  MODOS_TUTOR,
  MUCHAS_CONVERSACIONES,
  MUCHOS_MENSAJES,
  nuevaConversacion,
  panelAbierto,
  sanearHtml,
  suscribirConversacion,
  tomarCita,
  versionConversacion,
  type Citado,
  type ContextoConv,
  type Mensaje,
  type ModoTutor,
} from '../lib/conversacion'
import { leerAjustesIA, pedirIA, proveedor as datosProveedor, PROVEEDORES, type AjustesIA, type ProveedorIA } from '../lib/ia'
import { materialDeCaras } from '../lib/cuestionario'
import { cuadernosEnAlcance } from '../lib/indice'
import { guardarPropias, leerPropias } from '../lib/repaso'
import { htmlAJSON, markdownAHTML, textoAHTML } from '../lib/import/importar'
import { copiarAlPortapapeles } from '../lib/archivos'
import { leerTexto } from '../lib/voz'
import { horaCorta } from '../lib/calc/historial'
import { uid } from '../lib/ids'
import { carasDeCuaderno, getStore, numeracion } from '../store/useStore'
import { editorDestino, textoSeleccionado } from './dialogs/util'
import { BotonDictar } from './BotonDictar'
import { UsoIA } from './UsoIA'
import { VERSION_DEFECTO } from '../lib/protocolo'

const useConversacion = () => useSyncExternalStore(suscribirConversacion, versionConversacion, versionConversacion)

const CONTEXTOS: { id: ContextoConv; nombre: string }[] = [
  { id: 'ninguno', nombre: 'Sin apuntes (pregunta libre)' },
  { id: 'cara', nombre: 'Esta cara' },
  { id: 'hoja', nombre: 'Esta hoja' },
  { id: 'cuaderno', nombre: 'Este cuaderno' },
  { id: 'libro', nombre: 'Todo el libro' },
  { id: 'tomo', nombre: 'Todo el tomo' },
  { id: 'global', nombre: 'Toda la biblioteca' },
]

/** Texto sin marcas de Markdown (para leer en voz alta y para las tarjetas). */
export const sinMarkdown = (t: string) =>
  t
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*\n?/g, ''))
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1')
    .trim()

/** HTML de cada respuesta, calculado una sola vez (las conversaciones largas no se vuelven lentas). */
const cacheHtml = new WeakMap<Mensaje, string>()
function htmlDe(m: Mensaje): string {
  let h = cacheHtml.get(m)
  if (h === undefined) {
    h = sanearHtml(markdownAHTML(m.texto))
    cacheHtml.set(m, h)
  }
  return h
}

/** Caras que entran como apuntes según el contexto elegido. */
function carasDelContexto(ctx: ContextoConv): string[] {
  const s = getStore()
  const b = s.biblioteca
  const caraId = s.ui.caraActivaId
  const c = caraId ? b.caras[caraId] : undefined
  if (ctx === 'ninguno' || ctx === 'seleccion') return []
  if (ctx === 'cara') return c ? [c.id] : []
  if (ctx === 'hoja') return c ? (b.hojas[c.hojaId]?.caraIds ?? []) : []
  const base = s.ui.cuadernoId ?? (c ? b.hojas[c.hojaId]?.cuadernoId : undefined)
  if (ctx === 'global') return b.tomoIds.flatMap((t) => b.tomos[t]?.libroIds.flatMap((l) => b.libros[l]?.cuadernoIds ?? []) ?? []).flatMap((cid) => carasDeCuaderno(b, cid).map((x) => x.id))
  if (!base) return []
  return cuadernosEnAlcance(b, base, ctx).flatMap((cid) => carasDeCuaderno(b, cid).map((x) => x.id))
}

/** Lleva mensajes a la hoja donde está el cursor, como texto normal (editable). */
function pasarALaCara(ms: Mensaje[], conFoco = true): boolean {
  const ed = editorDestino()
  if (!ed) {
    getStore().avisar('Haz clic primero dentro de una hoja (donde quieras que vaya).', 'info')
    return false
  }
  const html = ms
    .map((m) => {
      const quien = m.rol === 'yo' ? '🧑 Yo' : `🤖 ${m.ia ?? 'IA'}`
      const cita = m.citado ? `<blockquote>${textoAHTML(m.citado.texto.slice(0, 2000))}</blockquote>` : ''
      return `<p><strong>${quien} (${horaCorta(m.hora)}):</strong></p>${cita}${m.rol === 'yo' ? textoAHTML(m.texto) : markdownAHTML(m.texto)}`
    })
    .join('')
  const json = htmlAJSON(sanearHtml(html))
  const ch = conFoco ? ed.chain().focus() : ed.chain()
  const ok = ch.insertContent(json.content ?? []).run()
  if (!ok) getStore().avisar('No se pudo escribir en ese lugar de la hoja. Pon el cursor en una línea vacía y vuelve a intentar.', 'error')
  return ok
}

/** El panel (se carga aparte, solo cuando lo abres). */
export function PanelConversacion() {
  useConversacion()
  const abierto = panelAbierto()
  if (!abierto) return null
  return <Panel />
}

function Panel() {
  useConversacion()
  const conv = conversacionActual()
  const lista = conversaciones()
  const [modo, setModo] = useState<ModoTutor>(conv?.modo ?? 'libre')
  const [contexto, setContexto] = useState<ContextoConv>('ninguno')
  const [ajustes, setAjustes] = useState<AjustesIA | null>(null)
  const [prov, setProv] = useState<ProveedorIA>('claude')
  const [internet, setInternet] = useState(false)
  const [enCara, setEnCara] = useState(false)
  const [ancho, setAncho] = useState(false)
  // las opciones se pliegan al conversar, para dejar más espacio a los mensajes
  const [opciones, setOpciones] = useState(true)
  const [texto, setTexto] = useState('')
  const [citado, setCitado] = useState<Citado | null>(null)
  const [pidiendo, setPidiendo] = useState(false)
  const [error, setError] = useState('')
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null)
  const [borrado, setBorrado] = useState<{ convId: string; m: Mensaje; i: number } | null>(null)
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)
  const lista$ = useRef<HTMLDivElement>(null)
  const entrada = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    void cargarConversaciones()
    void leerAjustesIA().then((a) => {
      setAjustes(a)
      setProv(a.proveedor)
    })
  }, [])
  // lo que estaba seleccionado al abrir se cita
  useEffect(() => {
    const c = tomarCita()
    if (c) setCitado(c)
    setTimeout(() => entrada.current?.focus(), 30)
  }, [])
  useEffect(() => {
    if (conv) setModo(conv.modo)
    // solo al cambiar de conversación
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv?.id])
  // el panel empieza justo debajo de las barras (que crecen con la barra de tablas o al angostar la ventana)
  const [arriba, setArriba] = useState(110)
  useEffect(() => {
    const barras = document.querySelector<HTMLElement>('.cv-barras')
    if (!barras) return
    const medir = () => {
      const b = barras.classList.contains('ocultas') ? 8 : barras.getBoundingClientRect().bottom
      setArriba(Math.max(8, Math.min(Math.round(b) + 8, window.innerHeight - 220)))
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(barras)
    const mo = new MutationObserver(medir)
    mo.observe(barras, { attributes: true, attributeFilter: ['class'] })
    window.addEventListener('resize', medir)
    return () => {
      ro.disconnect()
      mo.disconnect()
      window.removeEventListener('resize', medir)
    }
  }, [])
  const nMensajes = conv?.mensajes.length ?? 0
  useEffect(() => {
    lista$.current?.scrollTo({ top: lista$.current.scrollHeight, behavior: 'smooth' })
  }, [nMensajes, pidiendo])

  const nombreIA = datosProveedor(prov).nombre
  const info = MODOS_TUTOR.find((m) => m.id === modo) ?? MODOS_TUTOR[0]

  const citarSeleccion = () => {
    const ed = editorDestino()
    const t = textoSeleccionado(ed).trim()
    const caraId = getStore().ui.caraActivaId
    if (!t || !caraId) return getStore().avisar('Selecciona primero un texto en la hoja.', 'info')
    setCitado({ texto: t.slice(0, 8000), caraId })
  }

  const pedir = async (convId: string, mensajes: Mensaje[]) => {
    setPidiendo(true)
    setError('')
    try {
      const ids = carasDelContexto(contexto)
      const material = ids.length ? materialDeCaras(getStore().biblioteca, getStore().contenidos, ids, { limite: 30_000 }).texto : ''
      const prompt = instruccionConversacion({ modo, mensajes, material, versionProtocolo: VERSION_DEFECTO, internet: internet && prov === 'claude' })
      const r = await pedirIA(prompt, { proveedor: prov, esfuerzo: modo === 'protocolo' ? 'medium' : 'low', internet: internet && prov === 'claude' })
      const m: Mensaje = { id: uid('msg'), rol: 'ia', texto: r, hora: Date.now(), ia: nombreIA }
      cambiarConversacion(convId, (c) => ({ ...c, mensajes: [...c.mensajes, m] }))
      if (enCara) {
        const ultimoYo = [...mensajes].reverse().find((x) => x.rol === 'yo')
        pasarALaCara(ultimoYo ? [ultimoYo, m] : [m], false)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setPidiendo(false)
      // por si cambiaste los límites en Ajustes con el panel abierto
      void leerAjustesIA().then(setAjustes)
    }
  }

  const enviar = () => {
    const t = texto.trim()
    if ((!t && !citado) || pidiendo) return
    const c = conv ?? nuevaConversacion(modo, uid('conv'))
    const m: Mensaje = { id: uid('msg'), rol: 'yo', texto: t || 'Explícame este texto.', hora: Date.now(), ...(citado ? { citado } : {}) }
    const mensajes = [...c.mensajes, m]
    cambiarConversacion(c.id, (x) => ({ ...x, modo, mensajes: [...x.mensajes, m] }))
    setTexto('')
    setOpciones(false)
    setCitado(null)
    void pedir(c.id, mensajes)
  }
  const reintentar = () => conv && !pidiendo && void pedir(conv.id, conv.mensajes)

  const hacerTarjeta = async (i: number) => {
    if (!conv) return
    const m = conv.mensajes[i]
    const previo = [...conv.mensajes.slice(0, i)].reverse().find((x) => x.rol === 'yo')
    const frente = (previo?.texto || previo?.citado?.texto || 'Pregunta').slice(0, 600)
    const propias = await leerPropias()
    if (propias.some((p) => p.frente === frente && p.dorso === sinMarkdown(m.texto).slice(0, 3000))) return getStore().avisar('Esa tarjeta ya está en Repaso.', 'info')
    await guardarPropias([...propias, { id: uid('tarj'), origen: 'propia', frente, dorso: sinMarkdown(m.texto).slice(0, 3000), caraId: previo?.citado?.caraId ?? getStore().ui.caraActivaId ?? undefined }])
    getStore().avisar('Tarjeta agregada a Repaso.')
  }
  const borrarMensaje = (i: number) => {
    if (!conv) return
    setBorrado({ convId: conv.id, m: conv.mensajes[i], i })
    cambiarConversacion(conv.id, (c) => ({ ...c, mensajes: c.mensajes.filter((_, k) => k !== i) }))
  }
  const deshacerBorrado = () => {
    if (!borrado) return
    cambiarConversacion(borrado.convId, (c) => {
      const ms = [...c.mensajes]
      ms.splice(Math.min(borrado.i, ms.length), 0, borrado.m)
      return { ...c, mensajes: ms }
    })
    setBorrado(null)
  }
  const irACara = (cita: Citado) => {
    if (!getStore().biblioteca.caras[cita.caraId]) return getStore().avisar('Esa cara ya no existe.', 'info')
    getStore().irA(cita.caraId, { texto: cita.texto.slice(0, 60) })
  }
  const etiquetaCara = (id: string) => {
    const b = getStore().biblioteca
    const c = b.caras[id]
    if (!c) return 'una cara borrada'
    return `Hoja ${numeracion(b, id).hoja} · ${c.titulo}`
  }


  return (
    <aside className={`cv-conv no-imprimir ${ancho ? 'ancho' : ''}`} aria-label="Conversación con la IA" style={{ '--cv-conv-arriba': `${arriba}px` } as CSSProperties}>
      <header className="cv-conv-cab">
        <MessageSquare size={16} />
        <strong>Conversar con la IA</strong>
        <span className="cv-espaciador" />
        <button className="btn-icono" title={ancho ? 'Más angosto' : 'Más ancho'} aria-label={ancho ? 'Más angosto' : 'Más ancho'} onClick={() => setAncho(!ancho)}>
          {ancho ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
        <button className="btn-icono" title="Cerrar (la conversación queda guardada)" aria-label="Cerrar" onClick={cerrarConversacion}>
          <X size={16} />
        </button>
      </header>
      <div className="cv-conv-barra">
        <select aria-label="Conversación" value={conv?.id ?? ''} onChange={(e) => (e.target.value ? elegirConversacion(e.target.value) : nuevaConversacion(modo, uid('conv')))}>
          {!conv && <option value="">Conversación nueva</option>}
          {lista.map((c) => (
            <option key={c.id} value={c.id}>
              {c.titulo} · {new Date(c.creada).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}
            </option>
          ))}
        </select>
        <button className="btn" title="Empezar otra conversación (esta queda guardada)" onClick={() => nuevaConversacion(modo, uid('conv'))}>
          <Plus size={14} /> Nueva
        </button>
        {conv && conv.mensajes.length > 0 &&
          (confirmarBorrar ? (
            <span className="cv-conv-confirmar">
              ¿Borrar esta conversación?{' '}
              <button
                className="btn peligro"
                onClick={() => {
                  borrarConversacion(conv.id)
                  setConfirmarBorrar(false)
                }}
              >
                Sí
              </button>
              <button className="btn" onClick={() => setConfirmarBorrar(false)}>
                No
              </button>
            </span>
          ) : (
            <button className="btn-icono" title="Borrar esta conversación (lo que pasaste a la cara no se borra)" aria-label="Borrar esta conversación" onClick={() => setConfirmarBorrar(true)}>
              <Trash2 size={14} />
            </button>
          ))}
      </div>
      {!opciones && (
        <div className="cv-conv-resumen">
          <span>
            {info.nombre} · {CONTEXTOS.find((c) => c.id === contexto)?.nombre} · {nombreIA}
            {internet && prov === 'claude' ? ' · internet' : ''}
            {enCara ? ' · también en la cara' : ''}
          </span>
          <button className="btn-link" onClick={() => setOpciones(true)}>
            Cambiar
          </button>
        </div>
      )}
      <div className="cv-conv-opciones" hidden={!opciones}>
        <label>
          Modo
          <select value={modo} onChange={(e) => setModo(e.target.value as ModoTutor)}>
            {MODOS_TUTOR.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </label>
        <label>
          Apuntes
          <select value={contexto} onChange={(e) => setContexto(e.target.value as ContextoConv)}>
            {CONTEXTOS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
        <label>
          IA
          <select value={prov} onChange={(e) => setProv(e.target.value as ProveedorIA)}>
            {PROVEEDORES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="cv-check" title={prov === 'claude' ? 'Claude busca en internet y pone las fuentes al final' : 'Por ahora solo con Claude'}>
          <input type="checkbox" checked={internet && prov === 'claude'} disabled={prov !== 'claude'} onChange={(e) => setInternet(e.target.checked)} /> Buscar en internet
        </label>
        <label className="cv-check" title="Cada pregunta y respuesta se escribe también donde está el cursor en la hoja (texto normal, editable)">
          <input type="checkbox" checked={enCara} onChange={(e) => setEnCara(e.target.checked)} /> Escribir también en la cara
        </label>
        {nMensajes > 0 && (
          <button className="btn-link" onClick={() => setOpciones(false)}>
            Ocultar opciones
          </button>
        )}
      </div>
      {(lista.length > MUCHAS_CONVERSACIONES || nMensajes > MUCHOS_MENSAJES) && (
        <p className="cv-aviso cv-conv-orden">
          {nMensajes > MUCHOS_MENSAJES
            ? 'Esta conversación ya es muy larga: la IA solo lee lo más reciente. Empieza una nueva (esta queda guardada) o pasa a la cara lo que quieras conservar.'
            : `Tienes ${lista.length} conversaciones guardadas en este equipo. Pasa a la cara las que quieras conservar y borra las que ya no uses.`}
        </p>
      )}
      <p className="cv-ayuda cv-conv-modo">
        {opciones && info.detalle} <UsoIA limites={ajustes?.limites} corto />
      </p>
      <div className="cv-conv-mensajes" ref={lista$} aria-live="polite">
        {!nMensajes && !pidiendo && (
          <div className="cv-conv-vacio">
            <p>Pregunta lo que quieras. Puedes citar un texto de tu hoja (selecciónalo y pulsa «Citar selección»), usar tus apuntes como base, o pedir que busque en internet.</p>
            <p className="cv-ayuda">Todo queda guardado en este equipo; con «Pasar a la cara» lo llevas a tus hojas, donde puedes darle formato, borrar o agregar.</p>
          </div>
        )}
        {conv?.mensajes.map((m, i) => (
          <div key={m.id} className={`cv-conv-msg ${m.rol}`}>
            <div className="cv-conv-quien">
              {m.rol === 'yo' ? 'Tú' : (m.ia ?? 'IA')} · {horaCorta(m.hora)}
            </div>
            {m.citado && (
              <blockquote className="cv-conv-citado">
                {m.citado.texto.length > 400 ? m.citado.texto.slice(0, 400) + '…' : m.citado.texto}
                <button className="btn-link" onClick={() => irACara(m.citado!)}>
                  Ir a {etiquetaCara(m.citado.caraId)}
                </button>
              </blockquote>
            )}
            {editando?.id === m.id ? (
              <div className="cv-conv-editar">
                <textarea className="cv-area-texto" rows={6} value={editando.texto} onChange={(e) => setEditando({ id: m.id, texto: e.target.value })} aria-label="Editar mensaje" />
                <div className="cv-fila-botones">
                  <button className="btn" onClick={() => setEditando(null)}>
                    Cancelar
                  </button>
                  <button
                    className="btn primario"
                    onClick={() => {
                      cambiarConversacion(conv.id, (c) => ({ ...c, mensajes: c.mensajes.map((x) => (x.id === m.id ? { ...x, texto: editando.texto } : x)) }))
                      setEditando(null)
                    }}
                  >
                    <Check size={14} /> Guardar
                  </button>
                </div>
              </div>
            ) : m.rol === 'ia' ? (
              <div className="cv-conv-texto cv-md" dangerouslySetInnerHTML={{ __html: htmlDe(m) }} />
            ) : (
              <div className="cv-conv-texto">{m.texto}</div>
            )}
            {editando?.id !== m.id && (
              <div className="cv-conv-acciones">
                <button className="btn-icono" title="Leer en voz alta" aria-label="Leer en voz alta" onClick={() => leerTexto(sinMarkdown(m.texto), 0, { mostrar: true })}>
                  <Volume2 size={14} />
                </button>
                {m.rol === 'ia' && (
                  <button className="btn-icono" title="Hacer tarjeta de repaso (tu pregunta al frente, esta respuesta detrás)" aria-label="Hacer tarjeta de repaso" onClick={() => void hacerTarjeta(i)}>
                    <GraduationCap size={14} />
                  </button>
                )}
                <button className="btn-icono" title="Pasar a la cara (donde está el cursor)" aria-label="Pasar a la cara" onClick={() => pasarALaCara([m])}>
                  <ArrowDownToLine size={14} />
                </button>
                <button className="btn-icono" title="Copiar" aria-label="Copiar" onClick={async () => getStore().avisar((await copiarAlPortapapeles(m.texto)) ? 'Copiado' : 'No se pudo copiar')}>
                  <Copy size={14} />
                </button>
                <button className="btn-icono" title="Editar" aria-label="Editar" onClick={() => setEditando({ id: m.id, texto: m.texto })}>
                  <Pencil size={14} />
                </button>
                <button className="btn-icono" title="Borrar este mensaje" aria-label="Borrar este mensaje" onClick={() => borrarMensaje(i)}>
                  <Trash2 size={14} />
                </button>
              </div>
            )}
          </div>
        ))}
        {pidiendo && <div className="cv-conv-escribiendo">{nombreIA} está escribiendo{internet && prov === 'claude' ? ' (buscando en internet)' : ''}…</div>}
        {error && (
          <div className="cv-aviso">
            {error}{' '}
            <button className="btn" onClick={reintentar}>
              <RotateCcw size={13} /> Reintentar
            </button>
          </div>
        )}
      </div>
      {borrado && (
        <div className="cv-conv-deshacer">
          Mensaje borrado.{' '}
          <button className="btn-link" onClick={deshacerBorrado}>
            Deshacer
          </button>
          <button className="btn-icono" aria-label="Cerrar aviso" onClick={() => setBorrado(null)}>
            <X size={12} />
          </button>
        </div>
      )}
      {conv && nMensajes > 0 && (
        <div className="cv-conv-todo">
          <button className="btn-link" onClick={() => pasarALaCara(conv.mensajes)}>
            Pasar toda la conversación a la cara
          </button>
        </div>
      )}
      {citado && (
        <div className="cv-conv-cita">
          <Quote size={13} />
          <span>«{citado.texto.length > 160 ? citado.texto.slice(0, 160) + '…' : citado.texto}»</span>
          <button className="btn-link" onClick={() => irACara(citado)}>
            {etiquetaCara(citado.caraId)}
          </button>
          <button className="btn-icono" aria-label="Quitar la cita" title="Quitar la cita" onClick={() => setCitado(null)}>
            <X size={12} />
          </button>
        </div>
      )}
      <footer className="cv-conv-pie">
        <textarea
          ref={entrada}
          className="cv-area-texto"
          rows={3}
          value={texto}
          maxLength={20000}
          placeholder={nMensajes ? 'Responde o pregunta otra cosa… (Enter envía, Shift+Enter nueva línea)' : info.pista}
          aria-label="Tu mensaje"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              enviar()
            }
          }}
        />
        <div className="cv-fila-botones">
          <BotonDictar alTexto={(x) => setTexto((t) => (t ? t.replace(/\s*$/, ' ') : '') + x)} />
          <button className="btn" onClick={citarSeleccion} title="Citar lo que tienes seleccionado en la hoja">
            <Quote size={14} /> Citar selección
          </button>
          <span className="cv-espaciador" />
          <button className="btn primario" onClick={enviar} disabled={pidiendo || (!texto.trim() && !citado)}>
            <Send size={14} /> Enviar
          </button>
        </div>
      </footer>
    </aside>
  )
}

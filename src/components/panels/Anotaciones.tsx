import { useMemo, useState } from 'react'
import { StickyNote, MessageSquare, Tags, Check, Trash2, Reply, RotateCcw, X, Plus } from 'lucide-react'
import { useStore, getStore, carasDeCuaderno, numeracion } from '../../store/useStore'
import { construirTags } from '../../lib/indice'
import { editorDe } from '../../editor/registro'
import { ahora, formatoFecha, uid } from '../../lib/ids'
import type { HiloComentario } from '../../types'

function etiquetaCara(caraId: string) {
  const b = getStore().biblioteca
  const n = numeracion(b, caraId)
  return `Hoja ${n.hoja} · ${b.caras[caraId]?.titulo ?? ''}`
}

function textoAnclado(caraId: string, attr: 'data-nota' | 'data-hilo', id: string): string {
  const ed = editorDe(caraId)
  const el = ed?.view.dom.querySelector(`[${attr}="${id}"]`)
  return el?.textContent ?? ''
}

/** Notas al margen del cuaderno abierto (o de todos). */
export function PanelNotas() {
  const b = useStore((s) => s.biblioteca)
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const [todos, setTodos] = useState(false)
  const caras = todos ? Object.values(b.caras) : cuadernoId ? carasDeCuaderno(b, cuadernoId) : []
  const notas = caras.flatMap((c) => Object.values(c.notas).map((n) => ({ ...n, caraId: c.id })))
  return (
    <div className="cv-panel">
      <div className="cv-panel-cab">
        <h3>
          <StickyNote size={16} /> Notas al margen
        </h3>
      </div>
      <div className="cv-panel-filtros">
        <label className="cv-check">
          <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />
          <span>Ver las de toda la biblioteca</span>
        </label>
        <p className="cv-ayuda-panel">Selecciona un texto y usa el botón de nota de la barra. Al pasar el mouse por el texto se ve la nota.</p>
      </div>
      {notas.length === 0 && <p className="cv-vacio">Aún no hay notas.</p>}
      <ul className="cv-lista-tarjetas">
        {notas
          .sort((a, b2) => b2.creado - a.creado)
          .map((n) => (
            <li key={n.id} className="cv-tarjeta" style={{ borderLeftColor: n.color }}>
              <button className="cv-tarjeta-ir" onClick={() => getStore().irA(n.caraId)}>
                <small>{etiquetaCara(n.caraId)}</small>
                <em>«{textoAnclado(n.caraId, 'data-nota', n.id) || '…'}»</em>
              </button>
              <textarea
                defaultValue={n.texto}
                aria-label="Texto de la nota"
                onBlur={(e) => e.target.value !== n.texto && getStore().guardarNota(n.caraId, { id: n.id, texto: e.target.value, color: n.color, creado: n.creado })}
              />
              <div className="cv-tarjeta-pie">
                <small>{formatoFecha(n.creado)}</small>
                <button
                  className="btn-icono peligro"
                  title="Borrar nota"
                  onClick={() => {
                    editorDe(n.caraId)?.commands.quitarNotaMarginal(n.id)
                    getStore().borrarNota(n.caraId, n.id)
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
      </ul>
    </div>
  )
}

/** Comentarios anclados al texto, con respuestas y estado resuelto. */
export function PanelComentarios() {
  const b = useStore((s) => s.biblioteca)
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const [verResueltos, setVerResueltos] = useState(false)
  const caras = cuadernoId ? carasDeCuaderno(b, cuadernoId) : []
  const hilos = caras.flatMap((c) => Object.values(c.comentarios).map((h) => ({ ...h, caraId: c.id }))).filter((h) => verResueltos || !h.resuelto)
  return (
    <div className="cv-panel">
      <div className="cv-panel-cab">
        <h3>
          <MessageSquare size={16} /> Comentarios
        </h3>
      </div>
      <div className="cv-panel-filtros">
        <label className="cv-check">
          <input type="checkbox" checked={verResueltos} onChange={(e) => setVerResueltos(e.target.checked)} />
          <span>Mostrar resueltos</span>
        </label>
      </div>
      {hilos.length === 0 && <p className="cv-vacio">No hay comentarios abiertos. Selecciona un texto y usa el botón de comentario.</p>}
      <ul className="cv-lista-tarjetas">
        {hilos.map((h) => (
          <Hilo key={h.id} hilo={h} caraId={h.caraId} />
        ))}
      </ul>
    </div>
  )
}

export function Hilo({ hilo, caraId, compacto = false }: { hilo: HiloComentario; caraId: string; compacto?: boolean }) {
  const [resp, setResp] = useState('')
  const autor = useStore((s) => s.biblioteca.meta.autor)
  const guardar = (h: HiloComentario) => getStore().guardarHilo(caraId, h)
  return (
    <li className={`cv-tarjeta hilo ${hilo.resuelto ? 'resuelto' : ''}`} data-hilo-tarjeta={hilo.id}>
      <button className="cv-tarjeta-ir" onClick={() => getStore().irA(caraId, { texto: hilo.citado.slice(0, 60) })}>
        {!compacto && <small>{etiquetaCara(caraId)}</small>}
        <em>«{hilo.citado}»</em>
      </button>
      {hilo.mensajes.map((m) => (
        <div key={m.id} className="cv-msg">
          <strong>{m.autor}</strong> <small>{formatoFecha(m.fecha)}</small>
          <p>{m.texto}</p>
        </div>
      ))}
      <div className="cv-fila-botones">
        <input
          className="cv-filtro"
          placeholder="Responder…"
          value={resp}
          aria-label="Respuesta"
          onChange={(e) => setResp(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && resp.trim()) {
              guardar({ ...hilo, mensajes: [...hilo.mensajes, { id: uid('m'), autor, texto: resp.trim(), fecha: ahora() }] })
              setResp('')
            }
          }}
        />
        <button
          className="btn-icono"
          title="Responder"
          disabled={!resp.trim()}
          onClick={() => {
            guardar({ ...hilo, mensajes: [...hilo.mensajes, { id: uid('m'), autor, texto: resp.trim(), fecha: ahora() }] })
            setResp('')
          }}
        >
          <Reply size={14} />
        </button>
        <button className="btn-icono" title={hilo.resuelto ? 'Reabrir' : 'Marcar como resuelto'} onClick={() => guardar({ ...hilo, resuelto: !hilo.resuelto })}>
          {hilo.resuelto ? <RotateCcw size={14} /> : <Check size={14} />}
        </button>
        <button
          className="btn-icono peligro"
          title="Borrar comentario"
          onClick={() => {
            editorDe(caraId)?.commands.quitarComentario(hilo.id)
            getStore().borrarHilo(caraId, hilo.id)
          }}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  )
}

/** #tags del texto y tags propios de cada cara. */
export function PanelTags() {
  const b = useStore((s) => s.biblioteca)
  const contenidos = useStore((s) => s.contenidos)
  const caraActiva = useStore((s) => (s.ui.caraActivaId ? s.biblioteca.caras[s.ui.caraActivaId] : undefined))
  const [sel, setSel] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState('')
  const mapa = useMemo(() => construirTags(b, contenidos), [b, contenidos])
  const lista = [...mapa.entries()].sort((a, c) => c[1].length - a[1].length)
  const agregarTag = () => {
    const t = nuevo.trim().replace(/^#/, '').replace(/\s+/g, '_')
    if (!t || !caraActiva) return
    if (!caraActiva.tags.includes(t)) getStore().actualizarCara(caraActiva.id, { tags: [...caraActiva.tags, t] })
    setNuevo('')
  }
  return (
    <div className="cv-panel">
      <div className="cv-panel-cab">
        <h3>
          <Tags size={16} /> Tags
        </h3>
      </div>
      {caraActiva && (
        <div className="cv-panel-filtros">
          <span className="cv-etq">Tags de «{caraActiva.titulo}»</span>
          <div className="cv-chips">
            {caraActiva.tags.map((t) => (
              <span key={t} className="cv-chip">
                #{t}
                <button title="Quitar" onClick={() => getStore().actualizarCara(caraActiva.id, { tags: caraActiva.tags.filter((x) => x !== t) })}>
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
          <div className="cv-fila-botones">
            <input className="cv-filtro" placeholder="Nuevo tag (ej. CTS2026)" value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && agregarTag()} aria-label="Nuevo tag" />
            <button className="btn-icono" title="Agregar tag" onClick={agregarTag}>
              <Plus size={14} />
            </button>
          </div>
          <p className="cv-ayuda-panel">También puedes escribir #palabra en cualquier parte del texto.</p>
        </div>
      )}
      <div className="cv-nube">
        {lista.length === 0 && <p className="cv-vacio">Aún no hay tags.</p>}
        {lista.map(([t, usos]) => (
          <button key={t} className={`cv-chip ${sel === t ? 'on' : ''}`} onClick={() => setSel(sel === t ? null : t)}>
            #{t} <small>{usos.length}</small>
          </button>
        ))}
      </div>
      {sel && (
        <ul className="cv-resultados">
          {(mapa.get(sel) ?? []).map((u, i) => (
            <li key={i}>
              <button onClick={() => getStore().irA(u.caraId, { texto: `#${sel}` })}>
                <small>{etiquetaCara(u.caraId)}</small>
                <span>{u.texto}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

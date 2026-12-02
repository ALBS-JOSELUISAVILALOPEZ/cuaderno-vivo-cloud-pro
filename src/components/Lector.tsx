import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { FileText, Languages, Mic, Pause, Play, Square, X } from 'lucide-react'
import {
  acentosDe,
  cambiarEnVivo,
  cargarTexto,
  cumpleEleccion,
  detectarIdioma,
  dictar,
  esMultilingue,
  fragmentoEn,
  generoDeVoz,
  hayDictado,
  idiomaDeVoz,
  irA,
  lecturaActual,
  leerTexto,
  mejorVozPara,
  mostrarLector,
  NOMBRES_IDIOMA,
  pararVoz,
  pausarVoz,
  prefVoz,
  reanudarVoz,
  REGIONES,
  retomarGuardada,
  suscribirVoz,
  vocesDisponibles,
  type PrefVoz,
} from '../lib/voz'
import { IDIOMAS, pedirAccion } from '../lib/ia'
import { escribirClave } from '../lib/storage'
import { getStore } from '../store/useStore'
import { editorDestino } from './dialogs/util'

const useLectura = () => useSyncExternalStore(suscribirVoz, lecturaActual, lecturaActual)

const CLAVE_POS = 'cv:lector-pos'
const guardarPref = () => void escribirClave('ajustes:voz', prefVoz()).catch(() => undefined)

function useVoces() {
  const [voces, setVoces] = useState(() => vocesDisponibles())
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const f = () => setVoces(vocesDisponibles())
    speechSynthesis.addEventListener('voiceschanged', f)
    return () => speechSynthesis.removeEventListener('voiceschanged', f)
  }, [])
  return voces
}

const etiquetaVoz = (v: SpeechSynthesisVoice) => {
  const g = generoDeVoz(v)
  return `${v.name.replace(/^Microsoft /, '').replace(/ Online \(Natural\)/, ' (Natural)')} · ${v.lang}${g ? ` · ${g}` : ''}`
}

/** Opciones de voz agrupadas: multilingües primero, luego por idioma (español e inglés arriba). */
function OpcionesVoces({ voces, genero }: { voces: SpeechSynthesisVoice[]; genero: 'todas' | 'mujer' | 'hombre' }) {
  const filtradas = voces.filter((v) => genero === 'todas' || generoDeVoz(v) === genero)
  const multi = filtradas.filter(esMultilingue)
  const porIdioma = new Map<string, SpeechSynthesisVoice[]>()
  for (const v of filtradas) {
    if (esMultilingue(v)) continue
    const k = idiomaDeVoz(v)
    porIdioma.set(k, [...(porIdioma.get(k) ?? []), v])
  }
  const orden = [...porIdioma.keys()].sort((a, z) => (a === 'es' ? -2 : a === 'en' ? -1 : 0) - (z === 'es' ? -2 : z === 'en' ? -1 : 0) || a.localeCompare(z))
  return (
    <>
      {multi.length > 0 && (
        <optgroup label="Multilingües (leen varios idiomas)">
          {multi.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {etiquetaVoz(v)}
            </option>
          ))}
        </optgroup>
      )}
      {orden.map((k) => (
        <optgroup key={k} label={NOMBRES_IDIOMA[k] ?? k}>
          {porIdioma.get(k)!.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {etiquetaVoz(v)}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )
}

/** Posición en el texto bajo el puntero (aunque sea dentro de una palabra). */
function posicionEnTexto(x: number, y: number): number | null {
  const d = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?: (x: number, y: number) => Range | null
  }
  let nodo: Node | null = null
  let off = 0
  const c = d.caretPositionFromPoint?.(x, y)
  if (c) {
    nodo = c.offsetNode
    off = c.offset
  } else {
    const r = d.caretRangeFromPoint?.(x, y)
    if (r) {
      nodo = r.startContainer
      off = r.startOffset
    }
  }
  if (!nodo) return null
  const el = (nodo.nodeType === 3 ? nodo.parentElement : (nodo as HTMLElement))?.closest<HTMLElement>('[data-ini]')
  if (!el) return null
  return Number(el.dataset.ini) + (nodo.nodeType === 3 ? off : 0)
}

/**
 * Control flotante de la lectura en voz alta: se mueve por toda la pantalla y cambia velocidad,
 * volumen, tono y voz mientras lee. Con «Texto» muestra todo lo que va a leer (la palabra que suena
 * resaltada): un clic en cualquier parte, aunque sea dentro de una palabra, sigue leyendo desde ahí.
 * También lee un texto tuyo (pegado o dictado) y, con la IA, lo traduce, lo resume o lo ordena en las
 * 6 partes antes de leerlo.
 */
export function Lector() {
  const lec = useLectura()
  const voces = useVoces()
  const [abierto, setAbierto] = useState(false)
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState('')
  const [genero, setGenero] = useState<'todas' | 'mujer' | 'hombre'>('todas')
  const [destino, setDestino] = useState('en')
  const [trabajando, setTrabajando] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [original, setOriginal] = useState<{ texto: string; que: string } | null>(null)
  const [dictando, setDictando] = useState(false)
  const pararDictado = useRef<(() => void) | null>(null)
  const caja = useRef<HTMLDivElement>(null)
  const textoRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CLAVE_POS) || 'null')
      return v && Number.isFinite(v.left) && Number.isFinite(v.top) ? v : null
    } catch {
      return null
    }
  })
  const p = prefVoz()

  // al abrir la app, la última lectura queda lista en la palabra donde se quedó
  useEffect(() => {
    if (!lecturaActual().texto) retomarGuardada()
  }, [])

  // abrir para pegar o escribir un texto propio
  useEffect(() => {
    const f = () => {
      mostrarLector(true)
      setAbierto(true)
      setEditando(true)
      setBorrador(lecturaActual().texto)
    }
    window.addEventListener('cv-lector-editar', f)
    return () => window.removeEventListener('cv-lector-editar', f)
  }, [])

  // dentro de la pantalla
  useLayoutEffect(() => {
    if (!lec.visible) return
    const ajustar = () => {
      const el = caja.current
      if (!el) return
      const w = el.offsetWidth
      const h = el.offsetHeight
      setPos((q) => {
        const left = Math.max(8, Math.min(q?.left ?? window.innerWidth - w - 16, window.innerWidth - w - 8))
        // que entre entero en la pantalla (al abrir el texto crece hacia abajo: sube lo necesario)
        const top = Math.max(8, Math.min(q?.top ?? window.innerHeight - h - 16, window.innerHeight - h - 8))
        return q && q.left === left && q.top === top ? q : { left, top }
      })
    }
    ajustar()
    window.addEventListener('resize', ajustar)
    const ro = typeof ResizeObserver !== 'undefined' && caja.current ? new ResizeObserver(ajustar) : null
    if (ro && caja.current) ro.observe(caja.current)
    return () => {
      window.removeEventListener('resize', ajustar)
      ro?.disconnect()
    }
  }, [lec.visible, abierto, editando])

  const parrafos = useMemo(() => {
    const out: { ini: number; texto: string }[] = []
    let ini = 0
    for (const linea of lec.texto.split('\n')) {
      out.push({ ini, texto: linea })
      ini += linea.length + 1
    }
    return out
  }, [lec.texto])

  // resaltar la palabra que suena y mantenerla a la vista
  useEffect(() => {
    const cont = textoRef.current
    const css = (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS
    const H = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight
    if (!cont || !abierto || editando) return
    const hl = css?.highlights
    const marcar = () => {
      if (lec.estado === 'parado' && lec.pos >= lec.texto.length) {
        hl?.delete('cv-lectura')
        return
      }
      const els = cont.querySelectorAll<HTMLElement>('[data-ini]')
      let el: HTMLElement | null = null
      for (const e of Array.from(els)) {
        if (Number(e.dataset.ini) <= lec.pos) el = e
        else break
      }
      const nodo = el?.firstChild
      if (!el || !nodo || nodo.nodeType !== 3) return
      const ini = Number(el.dataset.ini)
      const largo = (nodo as Text).length
      const r = document.createRange()
      r.setStart(nodo, Math.min(largo, lec.pos - ini))
      r.setEnd(nodo, Math.min(largo, Math.max(lec.pos, lec.finPalabra) - ini))
      if (hl && H) hl.set('cv-lectura', new H(r))
      const b = r.getBoundingClientRect()
      const c = cont.getBoundingClientRect()
      if (lec.estado === 'leyendo' && (b.top < c.top || b.bottom > c.bottom)) cont.scrollTop += b.top - c.top - c.height / 3
    }
    marcar()
    return () => {
      hl?.delete('cv-lectura')
    }
  }, [lec.pos, lec.finPalabra, lec.estado, lec.texto, abierto, editando])

  if (!lec.visible) return null

  const moverDesde = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement
    if (e.button !== 0 || t.closest('button, input, select, textarea, label, a, .cv-lector-texto')) return
    const el = caja.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const dx = e.clientX - r.left
    const dy = e.clientY - r.top
    e.preventDefault()
    const mover = (ev: PointerEvent) => {
      const left = Math.max(8, Math.min(ev.clientX - dx, window.innerWidth - r.width - 8))
      const top = Math.max(8, Math.min(ev.clientY - dy, window.innerHeight - 60))
      setPos({ left, top })
    }
    const soltar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      setPos((q) => {
        try {
          localStorage.setItem(CLAVE_POS, JSON.stringify(q))
        } catch {
          /* sin almacenamiento */
        }
        return q
      })
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  }

  const cambiar = (patch: Partial<PrefVoz>) => {
    cambiarEnVivo(patch)
    guardarPref()
  }
  const reproducir = () => {
    if (lec.estado === 'leyendo') return pausarVoz()
    if (lec.estado === 'pausado') return reanudarVoz()
    if (!lec.texto.trim()) {
      setAbierto(true)
      setEditando(true)
      return
    }
    leerTexto(lec.texto, lec.pos >= lec.texto.length ? 0 : lec.pos, { idioma: lec.idioma })
  }
  const cerrar = () => {
    pararVoz()
    pararDictado.current?.()
    mostrarLector(false)
  }
  const clicEnTexto = (e: React.MouseEvent) => {
    if (window.getSelection()?.toString()) return // seleccionando para copiar
    const q = posicionEnTexto(e.clientX, e.clientY)
    if (q == null) return
    if (lec.estado === 'leyendo') irA(q)
    else leerTexto(lec.texto, q, { idioma: lec.idioma })
  }
  const leerBorrador = () => {
    if (!borrador.trim()) return
    pararDictado.current?.()
    setOriginal(null)
    setEditando(false)
    leerTexto(borrador, 0)
  }
  const conIA = async (que: 'traducir' | 'resumir' | 'protocolo') => {
    const base = original?.texto ?? lec.texto
    if (!base.trim()) return
    setError('')
    const nombre = que === 'traducir' ? `Traduciendo al ${(IDIOMAS.find((i) => i.id === destino)?.nombre ?? '').toLowerCase()}…` : que === 'resumir' ? 'Resumiendo…' : 'Ordenando en las 6 partes…'
    setTrabajando(nombre)
    pararVoz()
    try {
      const r = (await pedirAccion(que, base, { idioma: destino })).trim()
      if (!r) throw new Error('La IA no devolvió texto.')
      setOriginal({ texto: base, que: que === 'traducir' ? `Traducción (${IDIOMAS.find((i) => i.id === destino)?.nombre ?? destino})` : que === 'resumir' ? 'Resumen' : 'En las 6 partes' })
      setAbierto(true)
      leerTexto(r, 0, { idioma: que === 'traducir' ? destino.slice(0, 2) : detectarIdioma(r) })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setTrabajando(null)
    }
  }
  const volverAlOriginal = () => {
    if (!original) return
    const t = original.texto
    setOriginal(null)
    cargarTexto(t)
  }
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) return getStore().avisar('Haz clic primero dentro de una hoja para elegir dónde insertar.', 'info')
    const lineas = lec.texto.split('\n')
    ed.chain()
      .focus()
      .insertContent(lineas.map((l) => ({ type: 'paragraph', ...(l ? { content: [{ type: 'text', text: l }] } : {}) })))
      .run()
    getStore().avisar('Texto insertado en la hoja')
  }
  const alternarDictado = () => {
    if (dictando) {
      pararDictado.current?.()
      setDictando(false)
      return
    }
    const parar = dictar(
      (t) => setBorrador((b) => (b && !/\s$/.test(b) ? `${b} ` : b) + t),
      (err) => {
        setDictando(false)
        if (err) setError(err)
      },
    )
    if (!parar) return setError('Este navegador no tiene dictado por voz (prueba con Chrome o Edge).')
    pararDictado.current = parar
    setDictando(true)
  }

  const avance = lec.texto.length ? Math.round((Math.min(lec.pos, lec.texto.length) / lec.texto.length) * 100) : 0
  const aMedias = lec.estado !== 'leyendo' && lec.pos > 0 && lec.pos < lec.texto.trim().length
  /** Idiomas con su propia elección de acento y voz: español, inglés y el de la traducción. */
  const idiomasVoz = [...new Set(['es', 'en', destino.slice(0, 2)])]
  const elegirAcento = (id: string, patch: { acento?: string; genero?: string }) => {
    const acento = { ...(p.acento ?? {}) }
    const generoPorIdioma = { ...(p.generoPorIdioma ?? {}) }
    if (patch.acento !== undefined) {
      if (patch.acento) acento[id] = patch.acento
      else delete acento[id]
    }
    if (patch.genero !== undefined) {
      if (patch.genero === 'mujer' || patch.genero === 'hombre') generoPorIdioma[id] = patch.genero
      else delete generoPorIdioma[id]
    }
    // al elegir acento o tipo de voz, deja de mandar la voz exacta de ese idioma
    const vozPorIdioma = { ...(p.vozPorIdioma ?? {}) }
    delete vozPorIdioma[id]
    cambiar({ acento, generoPorIdioma, vozPorIdioma })
  }
  const idiomaTexto = NOMBRES_IDIOMA[lec.idioma] ?? lec.idioma
  const vozAuto = mejorVozPara(lec.idioma)

  return (
    <div
      ref={caja}
      className={`cv-lector${abierto ? ' abierto' : ''}`}
      style={pos ? { left: pos.left, top: pos.top } : { right: 16, bottom: 16 }}
      role="region"
      aria-label="Lectura en voz alta"
      onPointerDown={moverDesde}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="cv-lector-barra" title="Arrastra desde aquí para moverlo">
        <span className="cv-lector-asa" aria-hidden="true">
          ⠿
        </span>
        <button type="button" className="btn-icono on" onClick={reproducir} title={lec.estado === 'leyendo' ? 'Pausar' : lec.estado === 'pausado' ? 'Seguir' : 'Leer'} aria-label={lec.estado === 'leyendo' ? 'Pausar' : 'Leer'}>
          {lec.estado === 'leyendo' ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button type="button" className="btn-icono" onClick={pararVoz} disabled={lec.estado === 'parado'} title="Parar" aria-label="Parar">
          <Square size={14} />
        </button>
        <label className="cv-lector-ctl" title="Velocidad">
          <span>Vel.</span>
          <input type="range" min={0.5} max={2.5} step={0.1} value={p.velocidad} onChange={(e) => cambiar({ velocidad: Number(e.target.value) })} aria-label="Velocidad" />
          <output>{p.velocidad.toFixed(1)}×</output>
        </label>
        <label className="cv-lector-ctl" title="Volumen">
          <span>Vol.</span>
          <input type="range" min={0} max={1} step={0.05} value={p.volumen} onChange={(e) => cambiar({ volumen: Number(e.target.value) })} aria-label="Volumen" />
          <output>{Math.round(p.volumen * 100)}</output>
        </label>
        <label className="cv-lector-ctl" title="Tono">
          <span>Tono</span>
          <input type="range" min={0.5} max={1.5} step={0.1} value={p.tono} onChange={(e) => cambiar({ tono: Number(e.target.value) })} aria-label="Tono" />
          <output>{p.tono.toFixed(1)}</output>
        </label>
        <select className="cv-lector-voz" value={p.voz} onChange={(e) => cambiar({ voz: e.target.value })} aria-label="Voz" title={lec.voz ? `Leyendo con: ${lec.voz}` : 'Voz'}>
          <option value="">Automática según el idioma{vozAuto ? ` (${idiomaTexto}: ${vozAuto.name.replace(/^Microsoft /, '').replace(/ Online \(Natural\).*/, '')})` : ''}</option>
          <OpcionesVoces voces={voces} genero={genero} />
        </select>
        <button type="button" className={`btn-icono${abierto ? ' on' : ''}`} onClick={() => setAbierto(!abierto)} aria-expanded={abierto} title="Ver todo el texto (clic en cualquier parte para seguir desde ahí), pegar un texto, traducir o resumir">
          <FileText size={16} />
        </button>
        <button type="button" className="btn-icono" onClick={cerrar} title="Cerrar (para la lectura)" aria-label="Cerrar">
          <X size={16} />
        </button>
      </div>
      <div className="cv-lector-avance" aria-hidden="true">
        <span style={{ width: `${avance}%` }} />
      </div>
      {aMedias && (
        <div className="cv-lector-quedo">
          <span>
            Te quedaste en <q>{fragmentoEn(lec.texto, lec.pos)}</q> ({avance} %)
          </span>
          <button type="button" className="btn btn-sm primario" onClick={reproducir} title="Seguir leyendo desde esa palabra">
            <Play size={12} /> Seguir
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setAbierto(true)} title="Ver el texto con la palabra marcada">
            Ver dónde
          </button>
        </div>
      )}

      {abierto && (
        <div className="cv-lector-panel">
          <div className="cv-lector-herr">
            <button type="button" className={`btn btn-sm${editando ? ' on' : ''}`} onClick={() => (editando ? setEditando(false) : (setBorrador(lec.texto), setEditando(true)))}>
              ✎ {editando ? 'Ver el texto' : 'Pegar o escribir texto'}
            </button>
            <span className="cv-espaciador" />
            <label className="cv-lector-ctl" title="Idioma al que se traduce">
              <Languages size={14} />
              <select value={destino} onChange={(e) => setDestino(e.target.value)} aria-label="Traducir a">
                {IDIOMAS.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nombre}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn btn-sm" disabled={!!trabajando || !lec.texto.trim()} onClick={() => void conIA('traducir')} title="La IA traduce el texto y se lee con una voz de ese idioma">
              Traducir y leer
            </button>
            <button type="button" className="btn btn-sm" disabled={!!trabajando || !lec.texto.trim()} onClick={() => void conIA('resumir')} title="La IA lo resume en viñetas y lo lee">
              Resumir
            </button>
            <button type="button" className="btn btn-sm" disabled={!!trabajando || !lec.texto.trim()} onClick={() => void conIA('protocolo')} title="La IA lo ordena en las 6 partes del protocolo (sin inventar) y lo lee">
              6 partes
            </button>
            <button type="button" className="btn btn-sm" disabled={!lec.texto.trim()} onClick={insertar} title="Insertar este texto donde está el cursor">
              Insertar en la hoja
            </button>
          </div>
          {trabajando && <p className="cv-lector-aviso">{trabajando}</p>}
          {error && (
            <p className="cv-lector-aviso error" role="alert">
              {error}
            </p>
          )}
          {original && !editando && (
            <p className="cv-lector-aviso">
              Mostrando: {original.que}.{' '}
              <button type="button" className="btn btn-sm" onClick={volverAlOriginal}>
                Volver al texto original
              </button>
            </p>
          )}

          {editando ? (
            <div className="cv-lector-editar">
              <textarea value={borrador} onChange={(e) => setBorrador(e.target.value)} placeholder="Pega o escribe aquí el texto que quieres escuchar…" rows={8} autoFocus />
              <div className="cv-lector-herr">
                {hayDictado() && (
                  <button type="button" className={`btn btn-sm${dictando ? ' on' : ''}`} onClick={alternarDictado} title="Dictar con el micrófono">
                    <Mic size={14} /> {dictando ? 'Parar dictado' : 'Dictar'}
                  </button>
                )}
                <span className="cv-espaciador" />
                <button type="button" className="btn btn-sm" onClick={() => setEditando(false)}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-sm primario" disabled={!borrador.trim()} onClick={leerBorrador}>
                  <Play size={14} /> Leer este texto
                </button>
              </div>
            </div>
          ) : (
            <div ref={textoRef} className="cv-lector-texto" onClick={clicEnTexto} lang={lec.idioma} title="Clic en cualquier parte para seguir leyendo desde ahí">
              {lec.texto.trim() ? (
                parrafos.map((q) => (
                  <p key={q.ini} data-ini={q.ini}>
                    {q.texto || ' '}
                  </p>
                ))
              ) : (
                <p className="cv-vacio">No hay texto. Pulsa «Pegar o escribir texto».</p>
              )}
            </div>
          )}

          <details className="cv-lector-voces">
            <summary>Voces</summary>
            <div className="cv-lector-herr">
              <label className="cv-lector-ctl">
                <span>Mostrar</span>
                <select value={genero} onChange={(e) => setGenero(e.target.value as typeof genero)}>
                  <option value="todas">Todas las voces</option>
                  <option value="mujer">De mujer</option>
                  <option value="hombre">De hombre</option>
                </select>
              </label>
            </div>
            {idiomasVoz.map((id) => {
              const nombre = (NOMBRES_IDIOMA[id] ?? id).toLowerCase()
              const acentos = acentosDe(id, voces)
              const usada = mejorVozPara(id)
              const ok = cumpleEleccion(id, usada)
              return (
                <fieldset key={id} className="cv-lector-idioma">
                  <legend>{NOMBRES_IDIOMA[id] ?? id}</legend>
                  <div className="cv-lector-herr">
                    <label className="cv-lector-ctl">
                      <span>Acento</span>
                      <select value={p.acento?.[id] ?? ''} onChange={(e) => elegirAcento(id, { acento: e.target.value })} aria-label={`Acento del ${nombre}`}>
                        <option value="">{id === 'en' ? 'Automático (EE. UU.)' : 'Automático'}</option>
                        {acentos.map((a) => (
                          <option key={a.lang} value={a.lang}>
                            {a.nombre} ({a.lang})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="cv-lector-ctl">
                      <span>Voz de</span>
                      <select value={p.generoPorIdioma?.[id] ?? ''} onChange={(e) => elegirAcento(id, { genero: e.target.value })} aria-label={`Voz de mujer u hombre para el ${nombre}`}>
                        <option value="">Mujer u hombre</option>
                        <option value="mujer">Mujer</option>
                        <option value="hombre">Hombre</option>
                      </select>
                    </label>
                  </div>
                  <label className="cv-lector-ctl cv-lector-por-idioma">
                    <span>O una voz exacta</span>
                    <select value={p.vozPorIdioma?.[id] ?? ''} onChange={(e) => cambiar({ vozPorIdioma: { ...(p.vozPorIdioma ?? {}), [id]: e.target.value } })} aria-label={`Voz exacta para el ${nombre}`}>
                      <option value="">Según el acento y la voz de arriba</option>
                      {voces
                        .filter((v) => (idiomaDeVoz(v) === id || esMultilingue(v)) && (genero === 'todas' || generoDeVoz(v) === genero))
                        .map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {etiquetaVoz(v)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <small className={ok.acento && ok.genero ? 'cv-ayuda' : 'cv-ayuda cv-lector-falta'}>
                    {usada ? `Se usa: ${etiquetaVoz(usada)}.` : `Este navegador no tiene voces en ${nombre}.`}
                    {!ok.acento && ` No hay voz con acento de ${REGIONES[p.acento![id]] ?? p.acento![id]} aquí.`}
                    {!ok.genero && ` No hay voz de ${p.generoPorIdioma![id]} con ese acento aquí.`}
                  </small>
                </fieldset>
              )
            })}
            <p className="cv-ayuda">
              Con la voz «Automática», cada texto se lee con la voz de su idioma y el acento que elegiste (por ejemplo, el inglés traducido se lee con acento de Estados Unidos). Las voces vienen del navegador: Edge trae voces «Natural» de mujer en inglés (Ava, Emma, Jenny, Aria) y voces multilingües (Ava, Emma, Andrew y Brian
              Multilingual) que leen español, inglés y más con el mismo acento. En Chrome está «Google US English» (mujer).
            </p>
          </details>
        </div>
      )}
    </div>
  )
}

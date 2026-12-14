import { useMemo, useState } from 'react'
import { ClipboardList, ImagePlus, Link2, MessageCircleQuestion, MessageSquarePlus, Paperclip, StickyNote, Table2, Video as IconoVideo } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { anchoUtilPx, caraDestino, editorDestino, textoSeleccionado } from './util'
import { getStore, useStore, carasDeCuaderno, numeracion } from '../../store/useStore'
import { contenidoDesdeCampos, defVersion, filasRecordadas, parsearProtocolo, recordarFilas, rotuloParte, VERSION_DEFECTO, type ContenidoProtocolo, type VersionProtocolo } from '../../lib/protocolo'
import { cargarImagen, comprimirImagen, leerComoDataURL, tamanoLegible } from '../../lib/archivos'
import { analizarVideo } from '../../editor/nodos/Medios'
import { ahora, uid } from '../../lib/ids'
import { editorDe } from '../../editor/registro'

const COLORES_NOTA = ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899']

function sinEditor() {
  getStore().avisar('Haz clic primero dentro de una hoja para elegir dónde insertar.', 'info')
  getStore().cerrarDialogo()
}

function Pie({ onAceptar, texto = 'Insertar', deshabilitado }: { onAceptar: () => void; texto?: string; deshabilitado?: boolean }) {
  return (
    <>
      <button className="btn" onClick={() => getStore().cerrarDialogo()}>
        Cancelar
      </button>
      <button className="btn primario" disabled={deshabilitado} onClick={onAceptar}>
        {texto}
      </button>
    </>
  )
}

/* ------------------------------------------------------------------ Tabla */

export function DialogoTabla() {
  const [filas, setFilas] = useState(1)
  const [columnas, setColumnas] = useState(1)
  const [cabecera, setCabecera] = useState(true)
  const [ancho, setAncho] = useState<'completo' | 'tres' | 'mitad'>('completo')
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) return sinEditor()
    const util = anchoUtilPx(caraDestino())
    const anchoPx = Math.round(ancho === 'completo' ? util : ancho === 'tres' ? util * 0.75 : util * 0.5)
    ed.chain().focus().insertarTabla({ filas: Math.max(1, Math.min(60, filas)), columnas: Math.max(1, Math.min(20, columnas)), cabecera, anchoPx }).run()
    getStore().cerrarDialogo()
  }
  return (
    <Modal titulo="Insertar tabla" icono={<Table2 size={18} />} ancho={420} pie={<Pie onAceptar={insertar} />}>
      <div className="cv-fila-campos">
        <Campo etiqueta="Filas" id="t-filas">
          <input id="t-filas" type="number" min={1} max={60} value={filas} onChange={(e) => setFilas(Number(e.target.value) || 1)} />
        </Campo>
        <Campo etiqueta="Columnas" id="t-cols">
          <input id="t-cols" type="number" min={1} max={20} value={columnas} onChange={(e) => setColumnas(Number(e.target.value) || 1)} />
        </Campo>
      </div>
      <Campo etiqueta="Ancho" id="t-ancho">
        <select id="t-ancho" value={ancho} onChange={(e) => setAncho(e.target.value as typeof ancho)}>
          <option value="completo">Todo el ancho de la hoja</option>
          <option value="tres">Tres cuartos</option>
          <option value="mitad">Mitad</option>
        </select>
      </Campo>
      <label className="cv-check">
        <input type="checkbox" checked={cabecera} onChange={(e) => setCabecera(e.target.checked)} />
        <span>Primera fila como encabezado (se repite si la tabla pasa a otra cara)</span>
      </label>
      <p className="cv-ayuda">Después puedes arrastrar el borde de cada columna o fila. Al ensanchar una columna las demás no se encogen.</p>
    </Modal>
  )
}

/* ----------------------------------------------------------------- Imagen */

export function DialogoImagen() {
  const [pestana, setPestana] = useState<'archivo' | 'url'>('archivo')
  const [src, setSrc] = useState('')
  const [url, setUrl] = useState('')
  const [alt, setAlt] = useState('')
  const [dim, setDim] = useState<{ w: number; h: number } | null>(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const elegir = async (f: File | undefined) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return setError('El archivo no es una imagen.')
    setCargando(true)
    setError('')
    try {
      const r = f.type === 'image/svg+xml' || f.type === 'image/gif' ? { src: await leerComoDataURL(f), ...(await medir(await leerComoDataURL(f))) } : await comprimirImagen(f)
      setSrc(r.src)
      setDim({ w: r.ancho, h: r.alto })
      if (!alt) setAlt(f.name.replace(/\.[^.]+$/, ''))
    } catch {
      setError('No se pudo leer la imagen.')
    } finally {
      setCargando(false)
    }
  }
  const medir = async (s: string) => {
    const img = await cargarImagen(s)
    return { ancho: img.naturalWidth || 600, alto: img.naturalHeight || 400 }
  }
  const probarUrl = async () => {
    if (!url.trim()) return
    setCargando(true)
    setError('')
    try {
      const m = await medir(url.trim())
      setSrc(url.trim())
      setDim({ w: m.ancho, h: m.alto })
    } catch {
      setSrc(url.trim())
      setDim(null)
      setError('No pude previsualizarla (puede que el sitio no lo permita). Se insertará igual.')
    } finally {
      setCargando(false)
    }
  }
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) return sinEditor()
    const util = anchoUtilPx(caraDestino())
    const ancho = Math.min(util, dim?.w ?? util)
    ed.chain().focus().insertarFigura({ src, alt, ancho, natW: dim?.w, natH: dim?.h }).run()
    getStore().cerrarDialogo()
  }
  return (
    <Modal titulo="Insertar imagen" icono={<ImagePlus size={18} />} pie={<Pie onAceptar={insertar} deshabilitado={!src || cargando} />}>
      <div className="cv-pestanas" role="tablist">
        <button role="tab" aria-selected={pestana === 'archivo'} className={pestana === 'archivo' ? 'on' : ''} onClick={() => setPestana('archivo')}>
          Desde tu equipo
        </button>
        <button role="tab" aria-selected={pestana === 'url'} className={pestana === 'url' ? 'on' : ''} onClick={() => setPestana('url')}>
          Desde una dirección web
        </button>
      </div>
      {pestana === 'archivo' ? (
        <label
          className="cv-soltar"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void elegir(e.dataTransfer.files[0])
          }}
        >
          <input type="file" accept="image/*" onChange={(e) => void elegir(e.target.files?.[0])} />
          <span>Arrastra una imagen aquí o haz clic para elegirla. También puedes pegarla con Ctrl+V directamente en la hoja.</span>
        </label>
      ) : (
        <div className="cv-fila-botones">
          <input className="cv-filtro" placeholder="https://…/imagen.png" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && probarUrl()} aria-label="Dirección de la imagen" />
          <button className="btn" onClick={probarUrl}>
            Ver
          </button>
        </div>
      )}
      {cargando && <p className="cv-ayuda">Cargando…</p>}
      {error && <p className="cv-aviso">{error}</p>}
      {src && (
        <div className="cv-vista-previa">
          <img src={src} alt={alt} />
          {dim && (
            <small>
              {dim.w} × {dim.h} px
            </small>
          )}
        </div>
      )}
      <Campo etiqueta="Texto alternativo (describe la imagen)" id="img-alt">
        <input id="img-alt" value={alt} onChange={(e) => setAlt(e.target.value)} />
      </Campo>
      <p className="cv-ayuda">Ya en la hoja: arrastra las esquinas para cambiar el tamaño, recorta, alinea, agrega leyenda y anotaciones numeradas.</p>
    </Modal>
  )
}

/* ------------------------------------------------------------------ Video */

export function DialogoVideo() {
  const [url, setUrl] = useState('')
  const [archivo, setArchivo] = useState<{ datos: string; nombre: string; tamano: number } | null>(null)
  const info = analizarVideo(archivo?.datos ?? url)
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) return sinEditor()
    ed.chain().focus().insertarVideo(archivo?.datos ?? url.trim()).run()
    getStore().cerrarDialogo()
  }
  return (
    <Modal titulo="Insertar video" icono={<IconoVideo size={18} />} pie={<Pie onAceptar={insertar} deshabilitado={!info} />}>
      <Campo etiqueta="Enlace de YouTube, Vimeo o archivo .mp4/.webm" id="v-url">
        <input id="v-url" placeholder="https://www.youtube.com/watch?v=…" value={url} onChange={(e) => { setUrl(e.target.value); setArchivo(null) }} />
      </Campo>
      <p className="cv-ayuda">O sube un video corto de tu equipo (hasta 40 MB; se guarda dentro del cuaderno):</p>
      <input
        type="file"
        accept="video/mp4,video/webm,video/ogg"
        aria-label="Archivo de video"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          if (f.size > 40 * 1024 * 1024) return getStore().avisar('El video pesa más de 40 MB. Súbelo a YouTube y pega el enlace.', 'error')
          setArchivo({ datos: await leerComoDataURL(f), nombre: f.name, tamano: f.size })
        }}
      />
      {archivo && (
        <p className="cv-ayuda">
          {archivo.nombre} · {tamanoLegible(archivo.tamano)}
        </p>
      )}
      {(url || archivo) && !info && <p className="cv-aviso">No reconozco ese enlace como video.</p>}
      {info && info.tipo !== 'archivo' && (
        <div className="cv-vista-previa video">
          <iframe src={info.src} title="Vista previa del video" allowFullScreen />
        </div>
      )}
    </Modal>
  )
}

/* ---------------------------------------------------------------- Adjunto */

export function DialogoAdjunto() {
  const [f, setF] = useState<{ nombre: string; mime: string; tamano: number; datos: string } | null>(null)
  const insertar = () => {
    const ed = editorDestino()
    if (!ed || !f) return sinEditor()
    ed.chain().focus().insertarAdjunto(f).run()
    getStore().cerrarDialogo()
  }
  return (
    <Modal titulo="Adjuntar archivo" icono={<Paperclip size={18} />} ancho={460} pie={<Pie onAceptar={insertar} deshabilitado={!f} />}>
      <label className="cv-soltar">
        <input
          type="file"
          onChange={async (e) => {
            const a = e.target.files?.[0]
            if (!a) return
            if (a.size > 20 * 1024 * 1024) return getStore().avisar('El archivo pesa más de 20 MB.', 'error')
            setF({ nombre: a.name, mime: a.type || 'application/octet-stream', tamano: a.size, datos: await leerComoDataURL(a) })
          }}
        />
        <span>{f ? `${f.nombre} · ${tamanoLegible(f.tamano)}` : 'Elige un PDF, Excel, Word o cualquier archivo (hasta 20 MB).'}</span>
      </label>
      <p className="cv-ayuda">Queda como una ficha en la hoja: clic para abrir o descargar.</p>
    </Modal>
  )
}

/* -------------------------------------------------------------- Protocolo */

export function DialogoProtocolo() {
  // una sola versión desde el 2 dic 2026: la original, con la implementación larga
  const version: VersionProtocolo = VERSION_DEFECTO
  const def = defVersion(version)
  const [titulo, setTitulo] = useState('')
  // null = sin tocar: se incluye el punto 6 solo si el texto pegado lo trae
  const [con6, setCon6] = useState<boolean | null>(null)
  const [nPreg, setNPreg] = useState(1)
  const [pegar, setPegar] = useState(false)
  // «campos»: una casilla por parte (lo más seguro); «junto»: todo en un texto que se reparte solo
  const [modoPegar, setModoPegar] = useState<'campos' | 'junto'>('campos')
  const [texto, setTexto] = useState('')
  const [campos, setCampos] = useState<Record<string, string>>({})
  // filas de la parte 5: se recuerdan entre protocolos; cada protocolo puede usar otras
  const todasFilas = def.filas.map((f) => f.etiqueta)
  const [filas, setFilas] = useState<string[]>(() => filasRecordadas() ?? todasFilas)
  const [verFilas, setVerFilas] = useState(false)
  const [filaNueva, setFilaNueva] = useState('')
  const [propias, setPropias] = useState<string[]>(() => filas.filter((f) => !todasFilas.includes(f)))
  const alternarFila = (f: string) => setFilas((xs) => (xs.includes(f) ? xs.filter((x) => x !== f) : [...xs, f]))
  const agregarFila = () => {
    const t = filaNueva.trim()
    if (!t) return
    const etiqueta = /^5\.\d+/.test(t) ? t : `5.${todasFilas.length + propias.length + 1} ${t}`
    if (!filas.includes(etiqueta)) setFilas((xs) => [...xs, etiqueta])
    if (!propias.includes(etiqueta)) setPropias((xs) => [...xs, etiqueta])
    setFilaNueva('')
  }
  const hayCampos = Object.values(campos).some((v) => v.trim())
  const analizado = useMemo<ContenidoProtocolo | null>(() => {
    if (!pegar) return null
    if (modoPegar === 'junto') return texto.trim() ? parsearProtocolo(texto, version) : null
    return hayCampos ? contenidoDesdeCampos(titulo, campos, version) : null
  }, [pegar, modoPegar, texto, campos, hayCampos, titulo, version])
  const trae6 = (analizado?.partes['6']?.length ?? 0) > 0
  const incluir6 = con6 ?? trae6
  const lista = incluir6 ? [...def.partes, def.pregunta] : def.partes
  const detectadas = analizado
    ? lista.filter((p) => (analizado.partes[p.num]?.length ?? 0) > 0 || (p.num === '5' && Object.keys(analizado.matriz ?? {}).length > 0))
    : []
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) return sinEditor()
    const base: ContenidoProtocolo = analizado ? { ...analizado, titulo: titulo.trim() || analizado.titulo } : { titulo: titulo.trim(), partes: {}, matriz: {} }
    const partes = { ...base.partes }
    if (!incluir6) delete partes['6']
    const c: ContenidoProtocolo = { ...base, partes, version, preguntas: incluir6 ? Math.max(1, Math.min(20, nPreg || 1)) : 0, filas }
    recordarFilas(filas.length === todasFilas.length && filas.every((f) => todasFilas.includes(f)) ? null : filas)
    ed.chain().focus().insertarProtocolo(c, anchoUtilPx(caraDestino())).run()
    getStore().cerrarDialogo()
  }
  return (
    <Modal titulo="Protocolo de 6 partes" icono={<ClipboardList size={18} />} ancho={pegar && modoPegar === 'campos' ? 720 : 640} pie={<Pie onAceptar={insertar} />}>
      <Campo etiqueta="Nombre del tema" id="p-titulo" ayuda="Es lo único obligatorio. Las partes quedan vacías para que tú las escribas.">
        <input id="p-titulo" value={titulo} placeholder="Ej. Compensación por Tiempo de Servicios" onChange={(e) => setTitulo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !pegar && insertar()} />
      </Campo>
      <ol className="cv-lista-partes">
        {lista.map((p) => (
          <li key={p.num} className={detectadas.some((d) => d.num === p.num) ? 'detectada' : ''}>
            {p.grupo && <span className="cv-lista-grupo">{p.grupo}</span>}
            {rotuloParte(p)}
          </li>
        ))}
      </ol>
      <label className="cv-check">
        <input type="checkbox" checked={incluir6} onChange={(e) => setCon6(e.target.checked)} />
        <span>Agregar el punto 6: preguntas de cierre y mis respuestas</span>
      </label>
      {incluir6 && !trae6 && (
        <div className="cv-fila-campos">
          <Campo etiqueta="¿Cuántas preguntas?" id="p-npreg" ayuda="Empieza en 1; súbelo o bájalo según las preguntas que te hizo la IA. Después puedes agregar o quitar desde la barra del protocolo.">
            <input id="p-npreg" type="number" min={1} max={20} value={nPreg} onChange={(e) => setNPreg(Number(e.target.value))} />
          </Campo>
        </div>
      )}
      <div className="cv-filas-impl-cab">
        <button type="button" className="btn btn-sm" aria-expanded={verFilas} onClick={() => setVerFilas((v) => !v)}>
          Filas de implementación: {filas.length} de {todasFilas.length + propias.length}
        </button>
        <span className="cv-ayuda">Solo las que usarás en este tema. Lo que pegues en una fila desmarcada también entra.</span>
      </div>
      {verFilas && (
        <fieldset className="cv-filas-impl">
          <legend>Filas de la parte 5 (Implementación)</legend>
          <div className="cv-filas-impl-acciones">
            <button type="button" className="btn btn-sm" onClick={() => setFilas([...todasFilas, ...propias])}>
              Todas
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setFilas([])}>
              Ninguna
            </button>
          </div>
          <div className="cv-filas-impl-lista">
            {[...todasFilas, ...propias].map((f) => (
              <label key={f} className="cv-check">
                <input type="checkbox" checked={filas.includes(f)} onChange={() => alternarFila(f)} />
                <span>{f}</span>
              </label>
            ))}
          </div>
          <div className="cv-fila-campos">
            <input
              aria-label="Nueva fila de implementación"
              placeholder="Agregar otra fila (ej. Looker Studio)"
              value={filaNueva}
              onChange={(e) => setFilaNueva(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  agregarFila()
                }
              }}
            />
            <button type="button" className="btn btn-sm" onClick={agregarFila} disabled={!filaNueva.trim()}>
              Agregar
            </button>
          </div>
        </fieldset>
      )}
      <label className="cv-check">
        <input type="checkbox" checked={pegar} onChange={(e) => setPegar(e.target.checked)} />
        <span>Pegar un contenido ya listo y repartirlo en las partes</span>
      </label>
      {pegar && (
        <>
          <div className="cv-segmentos" role="radiogroup" aria-label="Cómo pegar">
            <button type="button" role="radio" aria-checked={modoPegar === 'campos'} className={`btn btn-sm${modoPegar === 'campos' ? ' on' : ''}`} onClick={() => setModoPegar('campos')}>
              Una casilla por parte
            </button>
            <button type="button" role="radio" aria-checked={modoPegar === 'junto'} className={`btn btn-sm${modoPegar === 'junto' ? ' on' : ''}`} onClick={() => setModoPegar('junto')}>
              Todo junto (se reparte solo)
            </button>
          </div>
          {modoPegar === 'campos' ? (
            <div className="cv-campos-partes">
              {[...def.partes, def.pregunta].map((p) => (
                <label key={p.num} className="cv-campo-parte">
                  <span>
                    {p.grupo && <small className="cv-lista-grupo">{p.grupo} · </small>}
                    {rotuloParte(p)}
                    {p.num === '6' && !incluir6 && <small> (se agrega si pegas algo aquí o marcas la casilla de arriba)</small>}
                  </span>
                  <textarea
                    rows={p.num === '5' ? 5 : 3}
                    value={campos[p.num] ?? ''}
                    onChange={(e) => setCampos((c) => ({ ...c, [p.num]: e.target.value }))}
                    placeholder={p.num === '5' ? 'Excel: …\nSQL: …\nPower BI: … (cada fila en su línea, con su nombre y dos puntos)' : 'Pega aquí solo esta parte (si viene con su rótulo, se quita).'}
                    aria-label={`Contenido de la parte ${p.num}`}
                  />
                </label>
              ))}
              <p className="cv-ayuda">Lo que dejes vacío queda en blanco para que lo escribas en la hoja. El texto va tal cual, sin cambiar palabras.</p>
            </div>
          ) : (
            <>
              <textarea className="cv-area-texto" rows={9} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={'1.1 Explicación sencilla…\n1.2 La cereza del pastel…\n2 Explicación técnica…\n…\n5 Matriz de Implementación\nExcel: …\nSQL: …'} aria-label="Contenido a repartir" />
              {analizado && (
                <p className="cv-ayuda">
                  Partes reconocidas: {detectadas.length ? detectadas.map((d) => d.num).join(', ') : 'ninguna todavía (usa los números 1.1, 1.2, 2… solos en su línea o con el nombre de cada parte)'}.
                  {trae6 && !incluir6 ? ' El texto trae el punto 6; marca la casilla si quieres incluirlo.' : ''} Si algo cae en la parte equivocada, usa «Una casilla por parte».
                </p>
              )}
            </>
          )}
        </>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------- Repregunta */

export function DialogoRepregunta() {
  const [titulo, setTitulo] = useState('')
  const [tipo, setTipo] = useState<'libre' | 'protocolo'>('libre')
  const version: VersionProtocolo = VERSION_DEFECTO
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) return sinEditor()
    ed.chain().focus().insertarRepregunta(titulo.trim(), tipo, anchoUtilPx(caraDestino()), version).run()
    getStore().cerrarDialogo()
  }
  return (
    <Modal titulo="Repregunta" icono={<MessageCircleQuestion size={18} />} ancho={560} pie={<Pie onAceptar={insertar} />}>
      <Campo etiqueta="Título (opcional)" id="r-titulo" ayuda="Puedes dejarlo vacío y escribirlo luego en la hoja.">
        <input id="r-titulo" value={titulo} placeholder="Ej. ¿Y si el trabajador renuncia antes de mayo?" onChange={(e) => setTitulo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && insertar()} />
      </Campo>
      <fieldset className="cv-opciones">
        <legend>Formato</legend>
        <label className="cv-check">
          <input type="radio" name="rtipo" checked={tipo === 'libre'} onChange={() => setTipo('libre')} />
          <span>
            <strong>Libre</strong> — un recuadro para responder a tu manera, sin estructura
          </span>
        </label>
        <label className="cv-check">
          <input type="radio" name="rtipo" checked={tipo === 'protocolo'} onChange={() => setTipo('protocolo')} />
          <span>
            <strong>Con la estructura del protocolo</strong> — la respuesta sigue la versión que elijas
          </span>
        </label>
      </fieldset>
    </Modal>
  )
}

/* ----------------------------------------------------------------- Enlace */

export function DialogoEnlace() {
  const ed = editorDestino()
  const actual = (ed?.getAttributes('link').href as string | undefined) ?? ''
  const b = useStore((s) => s.biblioteca)
  const cuadernoUI = useStore((s) => s.ui.cuadernoId)
  const [pestana, setPestana] = useState<'web' | 'interno'>(actual.startsWith('#cara:') ? 'interno' : 'web')
  const [url, setUrl] = useState(actual.startsWith('#cara:') ? '' : actual)
  const [destino, setDestino] = useState(actual.startsWith('#cara:') ? actual.slice(6) : '')
  const [filtro, setFiltro] = useState('')
  const [texto, setTexto] = useState('')
  const haySeleccion = !!ed && !ed.state.selection.empty
  const enLink = !!actual

  const opciones = useMemo(() => {
    const out: { id: string; etiqueta: string; grupo: string }[] = []
    // Todas las caras de la biblioteca (cualquier tomo, libro y cuaderno); primero las del cuaderno abierto.
    const enOrden = b.tomoIds.flatMap((t) => (b.tomos[t]?.libroIds ?? []).flatMap((l) => b.libros[l]?.cuadernoIds ?? []))
    const ordenCuadernos = [cuadernoUI, ...enOrden.filter((c) => c !== cuadernoUI)].filter(Boolean) as string[]
    for (const cid of ordenCuadernos) {
      const cu = b.cuadernos[cid]
      if (!cu) continue
      const lib = b.libros[cu.libroId]
      const tomo = lib ? b.tomos[lib.tomoId] : undefined
      const grupo = cid === cuadernoUI ? `${cu.titulo} (este cuaderno)` : `${tomo?.titulo ?? ''} › ${lib?.titulo ?? ''} › ${cu.titulo}`
      for (const cara of carasDeCuaderno(b, cid)) {
        const n = numeracion(b, cara.id)
        const temas = cara.temas.filter(Boolean).join(' · ')
        out.push({ id: cara.id, grupo, etiqueta: `Hoja ${n.hoja} · ${cara.titulo}${temas ? ` — ${temas}` : ''}` })
      }
    }
    const f = filtro.trim().toLowerCase()
    return f ? out.filter((o) => `${o.grupo} ${o.etiqueta}`.toLowerCase().includes(f)) : out
  }, [b, cuadernoUI, filtro])

  const aplicar = () => {
    if (!ed) return sinEditor()
    let href = pestana === 'interno' ? (destino ? `#cara:${destino}` : '') : url.trim()
    if (!href) return
    if (pestana === 'web' && !/^(https?:|mailto:|tel:|#)/i.test(href)) href = `https://${href}`
    const ch = ed.chain().focus()
    if (haySeleccion || enLink) ch.extendMarkRange('link').setLink({ href }).run()
    else {
      const t = texto.trim() || (pestana === 'interno' ? opciones.find((o) => o.id === destino)?.etiqueta ?? 'Ir a la cara' : href)
      ch.insertContent({ type: 'text', text: t, marks: [{ type: 'link', attrs: { href } }] }).run()
    }
    getStore().cerrarDialogo()
  }
  const quitar = () => {
    ed?.chain().focus().extendMarkRange('link').unsetLink().run()
    getStore().cerrarDialogo()
  }
  return (
    <Modal
      titulo={enLink ? 'Editar enlace' : 'Insertar enlace'}
      icono={<Link2 size={18} />}
      pie={
        <>
          {enLink && (
            <button className="btn peligro" onClick={quitar}>
              Quitar enlace
            </button>
          )}
          <span className="cv-espaciador" />
          <Pie onAceptar={aplicar} texto="Aplicar" deshabilitado={pestana === 'interno' ? !destino : !url.trim()} />
        </>
      }
    >
      <div className="cv-pestanas" role="tablist">
        <button role="tab" aria-selected={pestana === 'web'} className={pestana === 'web' ? 'on' : ''} onClick={() => setPestana('web')}>
          Página web
        </button>
        <button role="tab" aria-selected={pestana === 'interno'} className={pestana === 'interno' ? 'on' : ''} onClick={() => setPestana('interno')}>
          Otra cara (de cualquier tomo)
        </button>
      </div>
      {pestana === 'web' ? (
        <Campo etiqueta="Dirección" id="l-url" ayuda="Para abrir un enlace web dentro de la hoja usa Ctrl+clic.">
          <input id="l-url" value={url} placeholder="https://www.gob.pe/…" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && aplicar()} />
        </Campo>
      ) : (
        <>
          <input className="cv-filtro" placeholder="Filtrar por cuaderno, hoja o tema…" value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar caras" />
          <select className="cv-lista-select" size={8} value={destino} onChange={(e) => setDestino(e.target.value)} aria-label="Cara de destino">
            {opciones.slice(0, 400).map((o) => (
              <option key={o.id} value={o.id}>
                {o.grupo} › {o.etiqueta}
              </option>
            ))}
          </select>
          <p className="cv-ayuda">
            {opciones.length > 400 ? `Se ven 400 de ${opciones.length} caras: escribe arriba para encontrar la que buscas. ` : ''}
            El enlace apunta a la cara misma: sigue funcionando aunque muevas la cara, la hoja, el cuaderno, el libro o el tomo, o los renombres.
          </p>
        </>
      )}
      {!haySeleccion && !enLink && (
        <Campo etiqueta="Texto que se mostrará" id="l-texto">
          <input id="l-texto" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Si lo dejas vacío se usa la dirección" />
        </Campo>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------ Nota margen */

/** Cambia el color del texto marcado con una nota que ya existe. */
function recolorearNota(caraId: string, notaId: string, color: string) {
  const ed = editorDe(caraId)
  if (!ed || ed.isDestroyed) return
  const tipo = ed.schema.marks.notaMarginal
  const tr = ed.state.tr
  ed.state.doc.descendants((n, pos) => {
    const m = n.isText ? n.marks.find((x) => x.type === tipo && x.attrs.id === notaId) : undefined
    if (m) tr.removeMark(pos, pos + n.nodeSize, m).addMark(pos, pos + n.nodeSize, tipo.create({ ...m.attrs, color }))
  })
  if (tr.docChanged) ed.view.dispatch(tr)
}

export function DialogoNota({ id: idEditar, caraId: caraEditar }: { id?: string; caraId?: string }) {
  const caraId = caraEditar ?? caraDestino()
  const existente = useStore((s) => (idEditar && caraId ? s.biblioteca.caras[caraId]?.notas[idEditar] : undefined))
  const [texto, setTexto] = useState(existente?.texto ?? '')
  const [color, setColor] = useState(existente?.color ?? COLORES_NOTA[0])
  const ed = editorDestino()
  const citado = idEditar ? '' : textoSeleccionado(ed)
  const guardar = () => {
    if (!caraId) return sinEditor()
    const st = getStore()
    if (existente) {
      st.guardarNota(caraId, { ...existente, texto: texto.trim(), color })
      if (color !== existente.color) recolorearNota(caraId, existente.id, color)
      st.cerrarDialogo()
      return
    }
    if (!ed || !citado) return
    const id = uid('nota')
    ed.chain().focus().setNotaMarginal(id, color).run()
    st.guardarNota(caraId, { id, texto: texto.trim(), color, creado: ahora() })
    st.cerrarDialogo()
    st.avisar('Nota guardada. Pasa el ratón sobre el texto marcado para verla.')
  }
  return (
    <Modal titulo={existente ? 'Editar nota al margen' : 'Nota al margen'} icono={<StickyNote size={18} />} ancho={460} pie={<Pie onAceptar={guardar} texto="Guardar" deshabilitado={!texto.trim() || (!existente && !citado)} />}>
      {!existente && (citado ? <blockquote className="cv-citado">{citado.slice(0, 240)}</blockquote> : <p className="cv-aviso">Primero selecciona en la hoja el texto al que quieres ponerle la nota.</p>)}
      <Campo etiqueta="Nota" id="n-texto">
        <textarea id="n-texto" className="cv-area-texto" rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </Campo>
      <div className="cv-colores" role="radiogroup" aria-label="Color">
        {COLORES_NOTA.map((c) => (
          <button key={c} role="radio" aria-checked={c === color} aria-label={c} className={`cv-color ${c === color ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
        ))}
        <label className="cv-color-otro" title="Otro color: HEX, RGB, HSL o cuentagotas">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Otro color (HEX, RGB, HSL o cuentagotas)" />
          <span>Otro…</span>
        </label>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------- Comentario */

export function DialogoComentario() {
  const ed = editorDestino()
  const caraId = caraDestino()
  const autor = useStore((s) => s.biblioteca.meta.autor)
  const [texto, setTexto] = useState('')
  const citado = textoSeleccionado(ed)
  const guardar = () => {
    if (!ed || !caraId || !citado) return
    const st = getStore()
    const hiloId = uid('hilo')
    ed.chain().focus().setComentario(hiloId).run()
    st.guardarHilo(caraId, { id: hiloId, citado: citado.slice(0, 300), mensajes: [{ id: uid('m'), autor, texto: texto.trim(), fecha: ahora() }], resuelto: false })
    st.cerrarDialogo()
    st.setUI({ panel: 'comentarios', sidebarAbierto: true })
  }
  return (
    <Modal titulo="Comentario anclado" icono={<MessageSquarePlus size={18} />} ancho={460} pie={<Pie onAceptar={guardar} texto="Comentar" deshabilitado={!texto.trim() || !citado} />}>
      {citado ? <blockquote className="cv-citado">{citado.slice(0, 240)}</blockquote> : <p className="cv-aviso">Primero selecciona en la hoja el texto que quieres comentar.</p>}
      <Campo etiqueta="Comentario" id="c-texto">
        <textarea id="c-texto" className="cv-area-texto" rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </Campo>
    </Modal>
  )
}

/* ------------------------------------------------ Índice dentro de la hoja */

export function DialogoIndiceHoja() {
  const [alcance, setAlcance] = useState<'cuaderno' | 'libro' | 'tomo' | 'global'>('cuaderno')
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) return sinEditor()
    ed.chain().focus().insertarIndice(alcance).run()
    getStore().cerrarDialogo()
  }
  return (
    <Modal titulo="Insertar índice en la hoja" ancho={420} pie={<Pie onAceptar={insertar} />}>
      <Campo etiqueta="Qué abarca" id="ih-alc">
        <select id="ih-alc" value={alcance} onChange={(e) => setAlcance(e.target.value as typeof alcance)}>
          <option value="cuaderno">Este cuaderno</option>
          <option value="libro">Todo el libro</option>
          <option value="tomo">Todo el tomo</option>
          <option value="global">Toda la biblioteca</option>
        </select>
      </Campo>
      <p className="cv-ayuda">El índice se actualiza solo y cada entrada lleva a su cara con un clic.</p>
    </Modal>
  )
}

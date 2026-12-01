import { useEffect, useMemo, useState } from 'react'
import { BrainCircuit, Check, Copy, ExternalLink, GraduationCap, Plus, RotateCcw, Sparkles, X } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { anchoUtilPx, caraDestino, editorDestino, textoSeleccionado } from './util'
import { carasDeCuaderno, getStore, numeracion, useStore } from '../../store/useStore'
import { cuadernosEnAlcance, textoPlano, type AlcanceIndice } from '../../lib/indice'
import { calificar, guardarEstados, guardarPropias, leerEstados, leerPropias, ordenar, tarjetasDeCuadernos, type EstadoTarjeta, type Tarjeta } from '../../lib/repaso'
import { ACCIONES_IA, IDIOMAS, instruccion, leerAjustesIA, parsearPreguntas, pedirAccion, proveedor as datosProveedor, puedePedir, PROVEEDORES, type AccionIA, type AjustesIA, type ProveedorIA } from '../../lib/ia'
import { defVersion, parsearProtocolo } from '../../lib/protocolo'
import { htmlAJSON, markdownAHTML } from '../../lib/import/importar'
import { copiarAlPortapapeles } from '../../lib/archivos'
import { uid } from '../../lib/ids'

/* ----------------------------------------------------------------- Repaso */

export function DialogoRepaso() {
  const b = useStore((s) => s.biblioteca)
  const contenidos = useStore((s) => s.contenidos)
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const [alcance, setAlcance] = useState<AlcanceIndice>('cuaderno')
  const [propias, setPropias] = useState<Tarjeta[]>([])
  const [estados, setEstados] = useState<Record<string, EstadoTarjeta>>({})
  const [i, setI] = useState(0)
  const [ver, setVer] = useState(false)
  const [nueva, setNueva] = useState<{ frente: string; dorso: string } | null>(null)
  const [cargado, setCargado] = useState(false)

  useEffect(() => {
    void Promise.all([leerPropias(), leerEstados()]).then(([p, e]) => {
      setPropias(p)
      setEstados(e)
      setCargado(true)
    })
  }, [])

  const mazo = useMemo(() => {
    const ids = cuadernoId ? cuadernosEnAlcance(b, cuadernoId, alcance) : []
    const deContenido = tarjetasDeCuadernos(b, contenidos, ids)
    const enAlcance = propias.filter((t) => !t.caraId || ids.some((cid) => b.cuadernos[cid]?.hojaIds.includes(b.caras[t.caraId!]?.hojaId ?? '')) || alcance === 'global')
    return ordenar([...deContenido, ...enAlcance], estados)
    // el orden se fija al abrir o cambiar de alcance (no en cada respuesta)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, contenidos, cuadernoId, alcance, propias, cargado])

  const ahora = Date.now()
  const pendientes = mazo.filter((t) => !estados[t.id] || estados[t.id].proxima <= ahora).length
  const t = mazo[i]

  const responder = (sabia: boolean) => {
    if (!t) return
    const e = { ...estados, [t.id]: calificar(estados[t.id], sabia) }
    setEstados(e)
    void guardarEstados(e)
    setVer(false)
    setI((x) => x + 1)
  }
  const agregar = () => {
    if (!nueva?.frente.trim()) return
    const p = [...propias, { id: uid('tarj'), origen: 'propia' as const, frente: nueva.frente.trim(), dorso: nueva.dorso.trim(), caraId: getStore().ui.caraActivaId ?? undefined }]
    setPropias(p)
    void guardarPropias(p)
    setNueva(null)
  }

  return (
    <Modal
      titulo="Repaso con tarjetas"
      icono={<GraduationCap size={18} />}
      ancho={640}
      pie={
        <>
          <button className="btn" onClick={() => setNueva({ frente: '', dorso: '' })}>
            <Plus size={14} /> Tarjeta propia
          </button>
          <span className="cv-espaciador" />
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cerrar
          </button>
        </>
      }
    >
      <div className="cv-fila-campos">
        <Campo etiqueta="Estudiar" id="rp-alc">
          <select
            id="rp-alc"
            value={alcance}
            onChange={(e) => {
              setAlcance(e.target.value as AlcanceIndice)
              setI(0)
              setVer(false)
            }}
          >
            <option value="cuaderno">Este cuaderno</option>
            <option value="libro">Todo el libro</option>
            <option value="tomo">Todo el tomo</option>
            <option value="global">Toda la biblioteca</option>
          </select>
        </Campo>
        <p className="cv-ayuda cv-repaso-cuenta">
          {mazo.length} tarjetas · {pendientes} para hoy
        </p>
      </div>
      {nueva && (
        <div className="cv-tarjeta-nueva">
          <Campo etiqueta="Pregunta (frente)" id="rp-f">
            <textarea id="rp-f" className="cv-area-texto" rows={2} value={nueva.frente} onChange={(e) => setNueva({ ...nueva, frente: e.target.value })} />
          </Campo>
          <Campo etiqueta="Respuesta (dorso)" id="rp-d">
            <textarea id="rp-d" className="cv-area-texto" rows={3} value={nueva.dorso} onChange={(e) => setNueva({ ...nueva, dorso: e.target.value })} />
          </Campo>
          <div className="cv-fila-botones">
            <button className="btn" onClick={() => setNueva(null)}>
              Cancelar
            </button>
            <button className="btn primario" onClick={agregar} disabled={!nueva.frente.trim()}>
              Guardar tarjeta
            </button>
          </div>
        </div>
      )}
      {!mazo.length && cargado && <p className="cv-vacio">Aún no hay tarjetas. Se crean solas con tus protocolos de 6 partes, repreguntas y títulos con texto debajo. También puedes agregar las tuyas.</p>}
      {mazo.length > 0 && !t && (
        <div className="cv-repaso-fin">
          <p>¡Terminaste esta ronda!</p>
          <button className="btn primario" onClick={() => setI(0)}>
            <RotateCcw size={14} /> Repasar de nuevo
          </button>
        </div>
      )}
      {t && (
        <div className={`cv-flashcard ${ver ? 'volteada' : ''}`}>
          <div className="cv-flash-meta">
            <span>
              {i + 1} / {mazo.length}
            </span>
            <span>{{ protocolo: 'Protocolo', repregunta: 'Repregunta', titulo: 'Título', propia: 'Propia' }[t.origen]}</span>
            <span>Caja {estados[t.id]?.caja ?? 1}</span>
          </div>
          <div className="cv-flash-frente">{t.frente}</div>
          {ver ? (
            <>
              <div className="cv-flash-dorso">{t.dorso}</div>
              <div className="cv-fila-botones centro">
                <button className="btn peligro" onClick={() => responder(false)}>
                  <X size={14} /> No la sabía
                </button>
                <button className="btn primario" onClick={() => responder(true)}>
                  <Check size={14} /> La sabía
                </button>
              </div>
            </>
          ) : (
            <div className="cv-fila-botones centro">
              <button className="btn primario" onClick={() => setVer(true)} autoFocus>
                Mostrar respuesta
              </button>
            </div>
          )}
          {t.caraId && (
            <button
              className="btn-link"
              onClick={() => {
                getStore().cerrarDialogo()
                getStore().irA(t.caraId!, { texto: t.frente.split('\n')[0].slice(0, 60) })
              }}
            >
              Ir a la cara
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------ Asistente IA */

export function DialogoIA({ accion: accionInicial }: { accion?: AccionIA }) {
  const ed = editorDestino()
  const seleccion = textoSeleccionado(ed)
  const caraId = caraDestino()
  const b = useStore((s) => s.biblioteca)
  const contenidos = useStore((s) => s.contenidos)
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const caras = useMemo(() => (cuadernoId ? carasDeCuaderno(b, cuadernoId) : []), [b, cuadernoId])
  const iActiva = Math.max(0, caras.findIndex((c) => c.id === caraId))
  const [fuente, setFuente] = useState<'seleccion' | 'cara' | 'hoja' | 'rango'>(seleccion ? 'seleccion' : 'cara')
  const [desde, setDesde] = useState(iActiva)
  const [hasta, setHasta] = useState(Math.min(Math.max(0, caras.length - 1), iActiva + 1))
  const [accion, setAccion] = useState<AccionIA>(accionInicial ?? 'protocolo')
  const [idioma, setIdioma] = useState('en')
  const [ajustes, setAjustes] = useState<AjustesIA | null>(null)
  const [prov, setProv] = useState<ProveedorIA>('claude')
  const [respuesta, setRespuesta] = useState('')
  const [pidiendo, setPidiendo] = useState(false)
  const [error, setError] = useState('')
  const deCaras = (ids: string[]) => ids.map((id) => textoPlano(contenidos[id])).filter((t) => t.trim()).join('\n\n')
  const textoCara = caraId ? textoPlano(contenidos[caraId]) : ''
  const hojaActiva = caraId ? b.hojas[b.caras[caraId]?.hojaId ?? ''] : undefined
  const textoHoja = hojaActiva ? deCaras(hojaActiva.caraIds) : ''
  const [ia, iz] = desde <= hasta ? [desde, hasta] : [hasta, desde]
  const textoRango = fuente === 'rango' ? deCaras(caras.slice(ia, iz + 1).map((c) => c.id)) : ''
  const texto = (fuente === 'seleccion' ? seleccion : fuente === 'hoja' ? textoHoja : fuente === 'rango' ? textoRango : textoCara).trim()
  const etiquetaCara = (i: number) => {
    const c = caras[i]
    return c ? `Hoja ${numeracion(b, c.id).hoja} · ${c.titulo}` : ''
  }

  useEffect(() => {
    void leerAjustesIA().then((a) => {
      setAjustes(a)
      setProv(a.proveedor)
    })
  }, [])
  const directo = !!ajustes && puedePedir(ajustes, prov)
  const nombreIA = datosProveedor(prov).nombre

  const copiar = async () => {
    const ok = await copiarAlPortapapeles(instruccion(accion, texto, { idioma }))
    getStore().avisar(ok ? `Instrucción copiada. Pégala en ${nombreIA} y luego pega aquí la respuesta.` : 'No se pudo copiar', ok ? 'info' : 'error')
  }
  const pedir = async () => {
    setPidiendo(true)
    setError('')
    try {
      setRespuesta(await pedirAccion(accion, texto, { idioma, proveedor: prov }))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setPidiendo(false)
    }
  }
  const insertar = (reemplazar: boolean) => {
    const e2 = editorDestino()
    if (!e2) return getStore().avisar('Haz clic primero dentro de una hoja.', 'info')
    const ch = e2.chain().focus()
    if (accion === 'protocolo') {
      const c = parsearProtocolo(respuesta, defVersion(getStore().biblioteca.meta.versionProtocolo).id)
      ;(reemplazar ? ch.deleteSelection() : ch).insertarProtocolo(c, anchoUtilPx(caraId)).run()
    } else {
      const json = htmlAJSON(markdownAHTML(respuesta))
      ;(reemplazar ? ch.deleteSelection() : ch).insertContent(json.content ?? []).run()
    }
    getStore().cerrarDialogo()
  }
  const comoTarjetas = async () => {
    const pares = parsearPreguntas(respuesta)
    if (!pares.length) return setError('No encontré pares "P: … / R: …" en la respuesta.')
    const actuales = await leerPropias()
    await guardarPropias([...actuales, ...pares.map((p) => ({ id: uid('tarj'), origen: 'propia' as const, frente: p.p, dorso: p.r, caraId: caraId ?? undefined }))])
    getStore().avisar(`${pares.length} tarjetas agregadas a Repaso`)
  }

  return (
    <Modal titulo="Asistente IA (experimental)" icono={<BrainCircuit size={18} />} ancho={720} pie={<button className="btn" onClick={() => getStore().cerrarDialogo()}>Cerrar</button>}>
      <div className="cv-fila-campos">
        <Campo etiqueta="¿Qué hago?" id="ia-acc">
          <select id="ia-acc" value={accion} onChange={(e) => setAccion(e.target.value as AccionIA)}>
            {ACCIONES_IA.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Sobre" id="ia-fuente">
          <select id="ia-fuente" value={fuente} onChange={(e) => setFuente(e.target.value as typeof fuente)}>
            <option value="seleccion" disabled={!seleccion}>
              El texto seleccionado{seleccion ? ` (${seleccion.length} letras)` : ' (no hay selección)'}
            </option>
            <option value="cara">Toda la cara activa ({textoCara.length} letras)</option>
            <option value="hoja">Esta hoja, sus dos caras ({textoHoja.length} letras)</option>
            <option value="rango" disabled={caras.length < 2}>
              Varias caras u hojas seguidas…
            </option>
          </select>
        </Campo>
        {accion === 'traducir' && (
          <Campo etiqueta="Idioma" id="ia-idioma">
            <select id="ia-idioma" value={idioma} onChange={(e) => setIdioma(e.target.value)}>
              {IDIOMAS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </select>
          </Campo>
        )}
      </div>
      {fuente === 'rango' && (
        <div className="cv-fila-campos">
          <Campo etiqueta="Desde" id="ia-desde">
            <select id="ia-desde" value={desde} onChange={(e) => setDesde(Number(e.target.value))}>
              {caras.map((c, i) => (
                <option key={c.id} value={i}>
                  {etiquetaCara(i)}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Hasta" id="ia-hasta">
            <select id="ia-hasta" value={hasta} onChange={(e) => setHasta(Number(e.target.value))}>
              {caras.map((c, i) => (
                <option key={c.id} value={i}>
                  {etiquetaCara(i)}
                </option>
              ))}
            </select>
          </Campo>
          <p className="cv-ayuda">{iz - ia + 1} caras · {texto.length} letras</p>
        </div>
      )}
      <p className="cv-ayuda">{ACCIONES_IA.find((a) => a.id === accion)?.detalle}</p>
      {!texto && <p className="cv-aviso">No hay texto para trabajar. Selecciona algo en la hoja o escribe en la cara.</p>}
      <div className="cv-fila-botones">
        <label className="cv-elegir-ia">
          IA:{' '}
          <select value={prov} onChange={(e) => setProv(e.target.value as ProveedorIA)} aria-label="IA que responde">
            {PROVEEDORES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        {directo ? (
          <button className="btn primario" disabled={!texto || pidiendo} onClick={pedir}>
            <Sparkles size={14} /> {pidiendo ? `Pidiendo a ${nombreIA}…` : `Pedir a ${nombreIA}`}
          </button>
        ) : (
          <>
            <button className="btn primario" disabled={!texto} onClick={copiar}>
              <Copy size={14} /> 1. Copiar instrucción
            </button>
            <a className="btn" href={datosProveedor(prov).abrir} target="_blank" rel="noreferrer">
              <ExternalLink size={14} /> 2. Abrir {nombreIA}
            </a>
          </>
        )}
        {directo && (
          <button className="btn" disabled={!texto} onClick={copiar} title="Para pegarla tú mismo en la IA">
            <Copy size={14} /> Copiar instrucción
          </button>
        )}
      </div>
      {!directo && <p className="cv-ayuda">3. Pega abajo la respuesta. (Si guardas las claves en Ajustes › IA, la app pide la respuesta sola.)</p>}
      {error && <p className="cv-aviso">{error}</p>}
      <Campo etiqueta="Respuesta" id="ia-resp">
        <textarea id="ia-resp" className="cv-area-texto" rows={10} value={respuesta} onChange={(e) => setRespuesta(e.target.value)} placeholder="Aquí aparece (o pegas) la respuesta. Puedes corregirla antes de insertarla." />
      </Campo>
      <div className="cv-fila-botones">
        <button className="btn primario" disabled={!respuesta.trim()} onClick={() => insertar(false)}>
          {accion === 'protocolo' ? 'Insertar como protocolo' : 'Insertar en la hoja'}
        </button>
        <button className="btn" disabled={!respuesta.trim() || !seleccion} onClick={() => insertar(true)}>
          Reemplazar la selección
        </button>
        {accion === 'preguntas' && (
          <button className="btn" disabled={!respuesta.trim()} onClick={comoTarjetas}>
            <GraduationCap size={14} /> Guardar como tarjetas
          </button>
        )}
        <button className="btn" disabled={!respuesta.trim()} onClick={async () => getStore().avisar((await copiarAlPortapapeles(respuesta)) ? 'Copiado' : 'No se pudo copiar')}>
          <Copy size={14} /> Copiar
        </button>
      </div>
    </Modal>
  )
}

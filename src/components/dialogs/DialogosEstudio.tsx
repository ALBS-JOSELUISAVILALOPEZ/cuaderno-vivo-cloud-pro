import { useEffect, useMemo, useState } from 'react'
import { BrainCircuit, CalendarCheck, Check, ClipboardCheck, Copy, ExternalLink, GraduationCap, Plus, RotateCcw, Sparkles, X } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { anchoUtilPx, caraDestino, editorDestino, textoSeleccionado } from './util'
import { carasDeCuaderno, getStore, numeracion, useStore } from '../../store/useStore'
import { cuadernosEnAlcance, textoPlano, type AlcanceIndice } from '../../lib/indice'
import { anotarEnDia, calificar, calificarConPuntaje, guardarDia, guardarEstados, guardarPropias, instruccionRepaso, leerDia, leerEstados, leerPropias, ordenar, parsearRepaso, tarjetasDeCuadernos, type EstadoTarjeta, type RepasoDelDia, type RevisionIA, type Tarjeta } from '../../lib/repaso'
import { ACCIONES_IA, IDIOMAS, instruccion, leerAjustesIA, parsearPreguntas, pedirAccion, pedirIA, proveedor as datosProveedor, puedePedir, PROVEEDORES, type AccionIA, type AjustesIA, type ProveedorIA } from '../../lib/ia'
import { defVersion, parsearProtocolo } from '../../lib/protocolo'
import { htmlAJSON, markdownAHTML } from '../../lib/import/importar'
import { copiarAlPortapapeles } from '../../lib/archivos'
import { uid } from '../../lib/ids'
import { BotonDictar } from '../BotonDictar'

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
  const [mia, setMia] = useState('')
  const [revision, setRevision] = useState<RevisionIA | null>(null)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [errorIA, setErrorIA] = useState('')
  const [directo, setDirecto] = useState(false)
  const [dia, setDia] = useState<RepasoDelDia | null>(null)
  const [verDia, setVerDia] = useState(false)

  useEffect(() => {
    void Promise.all([leerPropias(), leerEstados(), leerAjustesIA(), leerDia()]).then(([p, e, a, d]) => {
      setPropias(p)
      setEstados(e)
      setDirecto(puedePedir(a, a.proveedor))
      setDia(d)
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

  const siguiente = (nuevoEstado: EstadoTarjeta, puntaje: number) => {
    if (!t) return
    const e = { ...estados, [t.id]: nuevoEstado }
    setEstados(e)
    void guardarEstados(e)
    if (dia) {
      const d = anotarEnDia(dia, { id: t.id, frente: t.frente, puntaje, hora: Date.now(), caraId: t.caraId })
      setDia(d)
      void guardarDia(d)
    }
    setVer(false)
    setMia('')
    setRevision(null)
    setErrorIA('')
    setI((x) => x + 1)
  }
  const responder = (sabia: boolean) => t && siguiente(calificar(estados[t.id], sabia), sabia ? 1 : 0)
  const corregir = async () => {
    if (!t || !mia.trim()) return
    setCorrigiendo(true)
    setErrorIA('')
    try {
      const r = parsearRepaso(await pedirIA(instruccionRepaso(t.frente, t.dorso, mia), { esfuerzo: 'low' }))
      if (!r) throw new Error('La IA respondió en otro formato. Vuelve a intentarlo o califícate tú.')
      setRevision(r)
      setVer(true)
    } catch (e) {
      setErrorIA(e instanceof Error ? e.message : String(e))
    } finally {
      setCorrigiendo(false)
    }
  }
  const agregar = () => {
    if (!nueva?.frente.trim()) return
    const p = [...propias, { id: uid('tarj'), origen: 'propia' as const, frente: nueva.frente.trim(), dorso: nueva.dorso.trim(), caraId: getStore().ui.caraActivaId ?? undefined }]
    setPropias(p)
    void guardarPropias(p)
    setNueva(null)
  }
  const hoy = dia?.items ?? []
  const bienHoy = hoy.filter((x) => x.puntaje >= 1).length
  const flojasHoy = hoy.filter((x) => x.puntaje < 1)
  const caja = t ? (estados[t.id]?.caja ?? 1) : 1

  return (
    <Modal
      titulo="Repaso con tarjetas"
      icono={<GraduationCap size={18} />}
      ancho={680}
      pie={
        <>
          <button className="btn" onClick={() => setNueva({ frente: '', dorso: '' })}>
            <Plus size={14} /> Tarjeta propia
          </button>
          <button className="btn" onClick={() => setVerDia(!verDia)} aria-expanded={verDia}>
            <CalendarCheck size={14} /> Resumen de hoy ({hoy.length})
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
              setMia('')
              setRevision(null)
            }}
          >
            <option value="cuaderno">Este cuaderno</option>
            <option value="libro">Todo el libro</option>
            <option value="tomo">Todo el tomo</option>
            <option value="global">Toda la biblioteca</option>
          </select>
        </Campo>
        <p className="cv-ayuda cv-repaso-cuenta">
          {mazo.length} tarjetas · {pendientes} para hoy{hoy.length ? ` · hoy repasaste ${hoy.length} (${bienHoy} bien)` : ''}
        </p>
      </div>
      {verDia && <ResumenDelDia dia={dia} flojas={flojasHoy} bien={bienHoy} />}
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
          <ResumenDelDia dia={dia} flojas={flojasHoy} bien={bienHoy} />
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
            <span>Caja {caja}</span>
          </div>
          <div className="cv-flash-frente">{t.frente}</div>
          {!ver && (
            <div className="cv-repaso-mia">
              <label htmlFor="rp-mia">Respóndela con tus palabras (escribe o dicta) y la IA te corrige</label>
              <textarea id="rp-mia" className="cv-area-texto" rows={3} value={mia} maxLength={4000} onChange={(e) => setMia(e.target.value)} placeholder="Tu respuesta" />
              <div className="cv-fila-botones">
                <BotonDictar alTexto={(x) => setMia((m) => (m ? m.replace(/\s*$/, ' ') : '') + x)} />
                <span className="cv-espaciador" />
                {directo && (
                  <button className={`btn ${mia.trim() ? 'primario' : ''}`} disabled={!mia.trim() || corrigiendo} onClick={() => void corregir()}>
                    <Sparkles size={14} /> {corrigiendo ? 'Corrigiendo…' : 'Corregir con IA'}
                  </button>
                )}
                <button className={`btn ${mia.trim() && directo ? '' : 'primario'}`} onClick={() => setVer(true)} autoFocus={!directo}>
                  Mostrar respuesta
                </button>
              </div>
              {!directo && <p className="cv-ayuda">Para que la IA corrija tu respuesta, entra a tu cuenta (Archivo › Nube) o guarda una clave en Ajustes › IA.</p>}
              {errorIA && <p className="cv-aviso">{errorIA}</p>}
            </div>
          )}
          {ver && (
            <>
              {revision && (
                <div className={`cv-repaso-ia ${revision.puntaje >= 1 ? 'bien' : revision.puntaje > 0 ? 'medio' : 'mal'}`} role="status">
                  <strong>{revision.puntaje >= 1 ? '✓ Correcta' : revision.puntaje > 0 ? '½ Incompleta' : '✗ Incorrecta'}</strong>
                  {revision.comentario && <p>{revision.comentario}</p>}
                  {revision.explicacion && (
                    <p>
                      <b>Te lo explico de nuevo:</b> {revision.explicacion}
                    </p>
                  )}
                  {mia.trim() && (
                    <p className="cv-ayuda">
                      <b>Tu respuesta:</b> {mia.trim()}
                    </p>
                  )}
                </div>
              )}
              <div className="cv-flash-dorso">{revision && <b>En tu cuaderno: </b>}{t.dorso}</div>
              {revision ? (
                <div className="cv-fila-botones centro">
                  <button className="btn primario" autoFocus onClick={() => siguiente(calificarConPuntaje(estados[t.id], revision.puntaje), revision.puntaje)}>
                    <Check size={14} /> {revision.puntaje >= 1 ? `Siguiente (sube a la caja ${Math.min(6, caja + 1)})` : 'Siguiente (vuelve mañana)'}
                  </button>
                  <span className="cv-ayuda">¿No estás de acuerdo?</span>
                  <button className="btn" onClick={() => responder(true)}>
                    La sabía
                  </button>
                  <button className="btn" onClick={() => siguiente(calificarConPuntaje(estados[t.id], 0), 0)}>
                    No la sabía
                  </button>
                </div>
              ) : (
                <div className="cv-fila-botones centro">
                  <button className="btn peligro" onClick={() => responder(false)}>
                    <X size={14} /> No la sabía
                  </button>
                  <button className="btn primario" onClick={() => responder(true)}>
                    <Check size={14} /> La sabía
                  </button>
                </div>
              )}
            </>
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

/** Lo repasado hoy: cuántas, cuáles salieron bien y qué temas reforzar. */
function ResumenDelDia({ dia, flojas, bien }: { dia: RepasoDelDia | null; flojas: RepasoDelDia['items']; bien: number }) {
  const b = useStore((s) => s.biblioteca)
  if (!dia) return null
  const temas = new Map<string, number>()
  for (const x of dia.items) {
    const c = x.caraId ? b.caras[x.caraId] : undefined
    const cu = c ? b.cuadernos[b.hojas[c.hojaId]?.cuadernoId ?? ''] : undefined
    const nombre = cu?.titulo ?? 'Tarjetas propias'
    temas.set(nombre, (temas.get(nombre) ?? 0) + 1)
  }
  return (
    <div className="cv-repaso-dia">
      <h3>Hoy</h3>
      {!dia.items.length ? (
        <p className="cv-ayuda">Todavía no repasaste tarjetas hoy.</p>
      ) : (
        <>
          <p>
            Repasaste <b>{dia.items.length}</b> tarjetas: <b>{bien}</b> bien y <b>{flojas.length}</b> para reforzar (vuelven mañana).
          </p>
          <p className="cv-ayuda">Temas: {[...temas.entries()].map(([n, k]) => `${n} (${k})`).join(' · ')}</p>
          {flojas.length > 0 && (
            <ul>
              {flojas.slice(0, 15).map((x) => (
                <li key={x.id}>
                  {x.puntaje > 0 ? '½' : '✗'} {x.frente.split('\n').slice(-1)[0].slice(0, 120)}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <button
        className="btn"
        onClick={() => {
          getStore().cerrarDialogo()
          getStore().abrirDialogo('cuestionario', { alcance: 'hoy' })
        }}
      >
        <ClipboardCheck size={14} /> Cuestionario de lo que edité hoy
      </button>
    </div>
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

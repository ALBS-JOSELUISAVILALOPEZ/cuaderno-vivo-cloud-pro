import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { textoSeleccionCaras } from '../../editor/seleccionCaras'
import { Pause, Play, Square, Volume2 } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { editorDestino } from './util'
import { carasDeCuaderno, getStore, numeracion, useStore } from '../../store/useStore'
import { textoPlano } from '../../lib/indice'
import { escribirClave } from '../../lib/storage'
import { cambiarEnVivo, esMultilingue, estadoVoz, fragmentoEn, generoDeVoz, idiomaDeVoz, lecturaActual, lecturaGuardada, leerEnVoz, leerTexto, pararVoz, pausarVoz, prefVoz, reanudarVoz, suscribirVoz, vocesDisponibles, type PrefVoz } from '../../lib/voz'

export const useEstadoVoz = () => useSyncExternalStore(suscribirVoz, estadoVoz, estadoVoz)

type Que = 'seleccion' | 'cara' | 'hoja' | 'rango' | 'cuaderno' | 'propio'

/** Leer en voz alta: voz (mujer u hombre), velocidad, volumen, tono y qué leer (hasta varias caras u hojas). */
export function DialogoVoz() {
  const b = useStore((s) => s.biblioteca)
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const caraActiva = useStore((s) => s.ui.caraActivaId)
  const estado = useEstadoVoz()
  const [voces, setVoces] = useState(() => vocesDisponibles())
  const [p, setP] = useState<PrefVoz>(() => prefVoz())
  const [genero, setGenero] = useState<'todas' | 'mujer' | 'hombre'>('todas')
  const [idioma, setIdioma] = useState<'es' | 'en' | 'multi' | 'todas'>('todas')
  const ed = editorDestino()
  // lo seleccionado, aunque cruce varias caras
  const seleccion = textoSeleccionCaras() || (ed && !ed.state.selection.empty ? ed.state.doc.textBetween(ed.state.selection.from, ed.state.selection.to, '\n') : '')
  const [que, setQue] = useState<Que>(seleccion ? 'seleccion' : 'cara')
  const caras = useMemo(() => (cuadernoId ? carasDeCuaderno(b, cuadernoId) : []), [b, cuadernoId])
  const iActiva = Math.max(0, caras.findIndex((c) => c.id === caraActiva))
  const [desde, setDesde] = useState(iActiva)
  const [hasta, setHasta] = useState(Math.min(caras.length - 1, iActiva + 1))

  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const f = () => setVoces(vocesDisponibles())
    speechSynthesis.addEventListener('voiceschanged', f)
    return () => speechSynthesis.removeEventListener('voiceschanged', f)
  }, [])

  const lista = voces
    .filter((v) => idioma === 'todas' || (idioma === 'multi' ? esMultilingue(v) : idiomaDeVoz(v) === idioma || esMultilingue(v)))
    .filter((v) => genero === 'todas' || generoDeVoz(v) === genero)
    .sort((a, c) => Number(c.lang === 'es-PE') - Number(a.lang === 'es-PE') || Number(c.lang.startsWith('es')) - Number(a.lang.startsWith('es')) || a.lang.localeCompare(c.lang) || a.name.localeCompare(c.name))
  const etiquetaCara = (i: number) => {
    const c = caras[i]
    if (!c) return ''
    const n = numeracion(b, c.id)
    return `Hoja ${n.hoja} · ${c.titulo}`
  }

  const texto = (): string => {
    const st = getStore()
    const de = (ids: string[]) => ids.map((id) => textoPlano(st.contenidos[id])).filter((t) => t.trim()).join('\n\n')
    if (que === 'seleccion') return seleccion
    if (que === 'cara') return caras[iActiva] ? de([caras[iActiva].id]) : ''
    if (que === 'hoja') {
      const hoja = caras[iActiva] ? b.hojas[caras[iActiva].hojaId] : undefined
      return hoja ? de(hoja.caraIds) : ''
    }
    if (que === 'rango') {
      const [a, z] = desde <= hasta ? [desde, hasta] : [hasta, desde]
      return de(caras.slice(a, z + 1).map((c) => c.id))
    }
    return de(caras.map((c) => c.id))
  }

  const cambiar = (patch: Partial<PrefVoz>) => {
    const n = { ...p, ...patch }
    setP(n)
    // si ya está leyendo, el cambio se oye desde la palabra en que iba
    cambiarEnVivo(n)
    void escribirClave('ajustes:voz', n).catch(() => undefined)
  }
  const leer = () => {
    if (que === 'propio') {
      getStore().cerrarDialogo()
      window.dispatchEvent(new CustomEvent('cv-lector-editar'))
      return
    }
    if (!leerTexto(texto(), 0, { mostrar: true })) return getStore().avisar('No hay texto para leer en lo que elegiste.', 'info')
    // la lectura sigue en el control flotante (velocidad, volumen, tono y voz al vuelo; todo el texto, clic para saltar)
    getStore().cerrarDialogo()
  }
  const probar = () => leerEnVoz('Hola, así sueno leyendo tu cuaderno.', undefined, p)
  // la lectura que quedó a medias (en esta sesión o la última vez que abriste la app)
  const aMedias = useMemo(() => {
    const l = lecturaActual()
    if (l.texto && l.pos > 0 && l.pos < l.texto.trim().length) return { texto: l.texto, pos: l.pos, idioma: l.idioma }
    return lecturaGuardada()
  }, [])
  const seguir = () => {
    if (!aMedias) return
    leerTexto(aMedias.texto, aMedias.pos, { idioma: aMedias.idioma, mostrar: true })
    getStore().cerrarDialogo()
  }

  return (
    <Modal
      titulo="Leer en voz alta"
      icono={<Volume2 size={18} />}
      ancho={560}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cerrar
          </button>
          {estado !== 'parado' && (
            <button className="btn" onClick={pararVoz}>
              <Square size={14} /> Parar
            </button>
          )}
          {estado === 'leyendo' && (
            <button className="btn" onClick={pausarVoz}>
              <Pause size={14} /> Pausar
            </button>
          )}
          {estado === 'parado' && aMedias && (
            <button className="btn" onClick={seguir} title={`Sigue desde «${fragmentoEn(aMedias.texto, aMedias.pos, 50)}»`}>
              <Play size={14} /> Seguir donde me quedé ({Math.round((aMedias.pos / aMedias.texto.length) * 100)} %)
            </button>
          )}
          {estado === 'pausado' ? (
            <button className="btn primario" onClick={reanudarVoz}>
              <Play size={14} /> Seguir
            </button>
          ) : (
            <button className="btn primario" onClick={leer}>
              <Play size={14} /> {estado === 'leyendo' ? 'Leer desde el inicio' : 'Leer'}
            </button>
          )}
        </>
      }
    >
      <fieldset className="cv-opciones">
        <legend>Qué leer</legend>
        {seleccion && (
          <label className="cv-check">
            <input type="radio" name="v-que" checked={que === 'seleccion'} onChange={() => setQue('seleccion')} />
            <span>Lo seleccionado</span>
          </label>
        )}
        <label className="cv-check">
          <input type="radio" name="v-que" checked={que === 'cara'} onChange={() => setQue('cara')} />
          <span>Esta cara</span>
        </label>
        <label className="cv-check">
          <input type="radio" name="v-que" checked={que === 'hoja'} onChange={() => setQue('hoja')} />
          <span>Esta hoja (sus dos caras)</span>
        </label>
        <label className="cv-check">
          <input type="radio" name="v-que" checked={que === 'rango'} onChange={() => setQue('rango')} />
          <span>Varias caras u hojas seguidas</span>
        </label>
        {que === 'rango' && (
          <div className="cv-fila-campos">
            <Campo etiqueta="Desde" id="v-desde">
              <select id="v-desde" value={desde} onChange={(e) => setDesde(Number(e.target.value))}>
                {caras.map((c, i) => (
                  <option key={c.id} value={i}>
                    {etiquetaCara(i)}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Hasta" id="v-hasta">
              <select id="v-hasta" value={hasta} onChange={(e) => setHasta(Number(e.target.value))}>
                {caras.map((c, i) => (
                  <option key={c.id} value={i}>
                    {etiquetaCara(i)}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
        )}
        <label className="cv-check">
          <input type="radio" name="v-que" checked={que === 'cuaderno'} onChange={() => setQue('cuaderno')} />
          <span>Todo el cuaderno</span>
        </label>
        <label className="cv-check">
          <input type="radio" name="v-que" checked={que === 'propio'} onChange={() => setQue('propio')} />
          <span>Un texto mío (pegarlo, escribirlo o dictarlo)</span>
        </label>
      </fieldset>

      <div className="cv-fila-campos">
        <Campo etiqueta="Voz" id="v-genero">
          <select id="v-genero" value={genero} onChange={(e) => setGenero(e.target.value as typeof genero)}>
            <option value="todas">Todas</option>
            <option value="mujer">De mujer</option>
            <option value="hombre">De hombre</option>
          </select>
        </Campo>
        <Campo etiqueta="Idioma de la voz" id="v-idioma">
          <select id="v-idioma" value={idioma} onChange={(e) => setIdioma(e.target.value as typeof idioma)}>
            <option value="todas">Todos los idiomas</option>
            <option value="es">Español</option>
            <option value="en">Inglés</option>
            <option value="multi">Multilingües</option>
          </select>
        </Campo>
      </div>
      <Campo etiqueta="Voz elegida" id="v-voz" ayuda={lista.length ? 'Las voces dependen del navegador y del sistema. En Edge hay voces «Online (Natural)» de muy buena calidad.' : 'No hay voces con ese filtro en este navegador.'}>
        <select id="v-voz" value={p.voz} onChange={(e) => cambiar({ voz: e.target.value })}>
          <option value="">Automática (la del idioma de cada texto)</option>
          {lista.map((v) => {
            const g = generoDeVoz(v)
            return (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} · {v.lang}
                {g ? ` · ${g}` : ''}
              </option>
            )
          })}
        </select>
      </Campo>
      <div className="cv-fila-campos">
        <Campo etiqueta={`Velocidad: ${p.velocidad.toFixed(1)}×`} id="v-vel">
          <input id="v-vel" type="range" min={0.5} max={2} step={0.1} value={p.velocidad} onChange={(e) => cambiar({ velocidad: Number(e.target.value) })} />
        </Campo>
        <Campo etiqueta={`Volumen: ${Math.round(p.volumen * 100)} %`} id="v-vol">
          <input id="v-vol" type="range" min={0} max={1} step={0.05} value={p.volumen} onChange={(e) => cambiar({ volumen: Number(e.target.value) })} />
        </Campo>
        <Campo etiqueta={`Tono: ${p.tono.toFixed(1)}`} id="v-tono">
          <input id="v-tono" type="range" min={0.5} max={1.5} step={0.1} value={p.tono} onChange={(e) => cambiar({ tono: Number(e.target.value) })} />
        </Campo>
      </div>
      <button className="btn" onClick={probar}>
        <Volume2 size={14} /> Probar la voz
      </button>
      <p className="cv-ayuda">Al pulsar «Leer» aparece un control flotante que puedes mover a cualquier parte: ahí cambias velocidad, volumen, tono y voz mientras lee, ves todo el texto (un clic en cualquier parte sigue leyendo desde ahí), pegas un texto tuyo, y lo traduces o resumes con la IA.</p>
    </Modal>
  )
}

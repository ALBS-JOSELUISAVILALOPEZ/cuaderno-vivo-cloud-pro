import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Copy, Flag, RotateCcw, Timer } from 'lucide-react'
import { getStore } from '../../store/useStore'
import { escribirClave, leerClave } from '../../lib/storage'
import { copiarAlPortapapeles } from '../../lib/archivos'
import { uid } from '../../lib/ids'
import { BANCO, bancoDe, type BancoHerramienta } from '../../lib/nivelesBanco'
import { bancoDePrueba, CONFIANZAS, elegirPreguntas, ENERGIAS, evaluarPrueba, evidenciaDePrueba, fichaDesdePlantilla, fichasValidas, juntarVistas, MOTIVACIONES, MOTIVOS_ANTES, MOTIVOS_CAMBIO, NIVELES, ordenMezclado, POR_NIVEL, preguntasPorIntento, vistasEnFichas } from '../../lib/niveles'
import type { Confianza, DetallePrueba, ReglasNiveles, RespuestaPrueba } from '../../types'

const CLAVE = 'niveles:prueba'
/** Veces que salió cada pregunta en este equipo, por banco (también las pruebas que no se guardaron). */
const CLAVE_VISTAS = 'niveles:vistas'
type Vistas = Record<string, Record<number, number>>
const NIV_CORTO = ['', 'Básico', 'Intermedio', 'Avanzado']

/** Prueba que se está respondiendo; se guarda en este equipo para no perderla si se cierra la ventana. */
interface EnCurso {
  id: string
  banco: string
  /** Preguntas del banco que salieron en este intento, en orden (sin esto: las primeras, como antes del 2 dic 2026). */
  sel?: number[]
  actual: number
  resp: Record<number, { o: number; c?: Confianza; cambios?: { de: number; a: number; motivo: string }[] }>
  /** Preguntas ya dejadas atrás al menos una vez: si se cambia su respuesta, se pregunta por qué. */
  vistas: number[]
  /** Segundos en cada pregunta. */
  seg: Record<number, number>
  disposicion?: DetallePrueba['disposicion']
  entregada?: boolean
  guardadaEn?: string
}

/** Texto con `código` entre comillas invertidas. */
export function ConCodigo({ t }: { t: string }) {
  return (
    <>
      {t.split('`').map((p, i) =>
        i % 2 ? (
          <code key={i} className="cv-niv-code">
            {p}
          </code>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

export const reloj = (s: number) => {
  const t = Math.max(0, Math.round(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

const respuestasDe = (c: EnCurso): RespuestaPrueba[] =>
  Object.entries(c.resp).map(([i, r]) => ({ i: Number(i), o: r.o, ...(r.c && r.o !== -1 ? { c: r.c } : {}), seg: Math.round(c.seg[Number(i)] ?? 0), ...(r.cambios?.length ? { cambios: r.cambios } : {}) }))

export function PruebaNivel({ reglas, bancoInicial, alGuardar }: { reglas: ReglasNiveles; bancoInicial?: string; alGuardar: (fichaId: string) => void }) {
  const [curso, setCurso] = useState<EnCurso | null>(null)
  const [guardado, setGuardado] = useState<EnCurso | null>(null)
  const [elegido, setElegido] = useState(bancoInicial && bancoDe(bancoInicial) ? bancoInicial : BANCO[0].id)
  const [energia, setEnergia] = useState(0)
  const [motivo, setMotivo] = useState('')
  const [pendiente, setPendiente] = useState<{ de: number; a: number; antes?: string } | null>(null)
  const [vistas, setVistas] = useState<Vistas>({})
  const [, setTic] = useState(0)
  const desde = useRef(Date.now())

  // ¿Quedó una prueba sin entregar?
  useEffect(() => {
    let vivo = true
    void leerClave<EnCurso>(CLAVE).then((g) => {
      if (vivo && g && !g.guardadaEn && bancoDe(g.banco)) setGuardado(g)
    })
    void leerClave<Vistas>(CLAVE_VISTAS).then((v) => {
      if (vivo && v && typeof v === 'object') setVistas(v)
    })
    return () => {
      vivo = false
    }
  }, [])

  const bancoTodo = curso ? bancoDe(curso.banco) : undefined
  const banco = useMemo(() => (bancoTodo ? bancoDePrueba(bancoTodo, curso?.sel) : undefined), [bancoTodo, curso?.sel])

  // El reloj de la pregunta corre solo mientras se responde.
  const respondiendo = !!curso && !curso.entregada
  useEffect(() => {
    if (!respondiendo) return
    const t = setInterval(() => setTic((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [respondiendo])

  /** Suma al reloj de la pregunta actual el tiempo desde que se mostró. */
  const conTiempo = (c: EnCurso): EnCurso => {
    if (c.entregada) return c
    const ahora = Date.now()
    const extra = (ahora - desde.current) / 1000
    desde.current = ahora
    return { ...c, seg: { ...c.seg, [c.actual]: (c.seg[c.actual] ?? 0) + extra } }
  }

  const poner = (c: EnCurso | null) => {
    setCurso(c)
    void escribirClave(CLAVE, c && !c.guardadaEn ? c : null)
  }

  // Al cerrar la ventana se guarda el tiempo de la pregunta en curso.
  const cursoRef = useRef(curso)
  cursoRef.current = curso
  useEffect(
    () => () => {
      const c = cursoRef.current
      if (c && !c.entregada) void escribirClave(CLAVE, { ...c, seg: { ...c.seg, [c.actual]: (c.seg[c.actual] ?? 0) + (Date.now() - desde.current) / 1000 } })
    },
    [],
  )

  const empezar = () => {
    const b = bancoDe(elegido)
    if (!b) return
    // primero las preguntas que menos viste (en este equipo o en las pruebas guardadas en tus fichas)
    const sel = elegirPreguntas(b, juntarVistas(vistas[b.id], vistasEnFichas(fichasValidas(getStore().biblioteca.meta.misNiveles), b)))
    desde.current = Date.now()
    setPendiente(null)
    poner({ id: uid('pr'), banco: elegido, sel, actual: 0, resp: {}, vistas: [], seg: {}, disposicion: energia || motivo ? { ...(energia ? { energia } : {}), ...(motivo ? { motivo } : {}) } : undefined })
  }

  const seguir = (g: EnCurso) => {
    desde.current = Date.now()
    setGuardado(null)
    setPendiente(null)
    setCurso(g)
  }

  if (!curso || !banco) {
    return (
      <div className="cv-niv-prueba-inicio">
        {guardado && (
          <div className="cv-cuest-guardado">
            <span>
              {guardado.entregada ? (
                <>
                  Tienes resultados sin guardar de <strong>{bancoDe(guardado.banco)?.nombre}</strong>.
                </>
              ) : (
                <>
                  Tienes una prueba sin entregar: <strong>{bancoDe(guardado.banco)?.nombre}</strong> ({Object.keys(guardado.resp).length} de {bancoDePrueba(bancoDe(guardado.banco)!, guardado.sel).preguntas.length} respondidas).
                </>
              )}
            </span>
            <button className="btn primario" onClick={() => seguir(guardado)}>
              {guardado.entregada ? 'Ver resultados' : 'Seguir'}
            </button>
            <button
              className="btn"
              onClick={() => {
                setGuardado(null)
                void escribirClave(CLAVE, null)
              }}
            >
              Descartarla
            </button>
          </div>
        )}
        <p className="cv-ayuda">
          Responde sin buscar. Después de cada respuesta dices si la sabías, si fue por descarte o si adivinaste: un acierto por descarte vale {String(reglas.pesoDescarte).replace('.', ',')} y uno adivinado, 0. Puedes volver a una pregunta y cambiar la respuesta; te preguntará por qué. Cada pregunta lleva su cronómetro. Los resultados se ven al entregar. Cada intento saca hasta {POR_NIVEL} preguntas por nivel, primero las que menos has visto, y mezcla las opciones de nuevo.
        </p>
        <div className="cv-niv-bancos" role="radiogroup" aria-label="Herramienta">
          {BANCO.map((b) => (
            <button key={b.id} role="radio" aria-checked={elegido === b.id} className={`cv-niv-banco${elegido === b.id ? ' on' : ''}`} onClick={() => setElegido(b.id)}>
              <strong>{b.nombre}</strong>
              <span>
                {preguntasPorIntento(b)} preguntas por intento, de {b.preguntas.length} · hasta {NIVELES[b.max]}
                {b.max < 3 ? ' (conceptos)' : ''}
              </span>
            </button>
          ))}
        </div>
        <fieldset className="cv-opciones cv-niv-disposicion">
          <legend>¿Cómo llegas hoy? (opcional)</legend>
          <div className="cv-fila-botones" role="radiogroup" aria-label="Energía">
            {ENERGIAS.slice(1).map((e, i) => (
              <button key={e} role="radio" aria-checked={energia === i + 1} className={`btn btn-sm${energia === i + 1 ? ' primario' : ''}`} onClick={() => setEnergia(energia === i + 1 ? 0 : i + 1)}>
                {e}
              </button>
            ))}
          </div>
          <select value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Por qué lo estudias">
            <option value="">¿Por qué lo estudias? (opcional)</option>
            {MOTIVACIONES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <small className="cv-ayuda">No cambia la nota. Sirve para leer el resultado: si llegaste muy cansado, conviene repetirla otro día antes de sacar conclusiones.</small>
        </fieldset>
        <div className="cv-fila-botones">
          <button className="btn primario" onClick={empezar}>
            Empezar la prueba de {bancoDe(elegido)?.nombre}
          </button>
        </div>
      </div>
    )
  }

  if (curso.entregada) return <ResultadoPrueba curso={curso} banco={banco} reglas={reglas} poner={poner} alGuardar={alGuardar} />

  const i = curso.actual
  const p = banco.preguntas[i]
  const r = curso.resp[i]
  // con preguntas elegidas, las opciones se mezclan distinto en cada intento
  const orden = ordenMezclado(curso.sel ? `${curso.id}-${i}` : `${banco.id}-${i}`, p.o.length)
  const listo = (x: EnCurso['resp'][number] | undefined) => !!x && (x.o === -1 || !!x.c)
  const puedeSeguir = listo(r) && !pendiente
  const todas = banco.preguntas.every((_, k) => listo(curso.resp[k]))
  const segAhora = (curso.seg[i] ?? 0) + (Date.now() - desde.current) / 1000

  const elegir = (o: number) => {
    const previa = curso.resp[i]
    if (previa?.o === o) return
    const vista = curso.vistas.includes(i)
    if (vista && previa) {
      // cambio de una respuesta ya dejada: se pregunta por qué (si vuelve a la original, no hay cambio)
      const origen = pendiente ? pendiente.de : previa.o
      setPendiente(o === origen ? null : { de: origen, a: o })
    }
    poner({ ...curso, resp: { ...curso.resp, [i]: { ...previa, o, c: undefined } } })
  }

  const confirmarCambio = (m: string) => {
    if (!pendiente) return
    const previa = curso.resp[i]
    poner({ ...curso, resp: { ...curso.resp, [i]: { ...previa, cambios: [...(previa.cambios ?? []), { de: pendiente.de, a: pendiente.a, motivo: m }] } } })
    setPendiente(null)
  }

  const ir = (k: number) => {
    if (k === i || k < 0 || k >= banco.preguntas.length) return
    const c = conTiempo(curso)
    poner({ ...c, actual: k, vistas: c.vistas.includes(i) || !c.resp[i] ? c.vistas : [...c.vistas, i] })
  }

  const entregar = () => {
    const c = conTiempo(curso)
    poner({ ...c, vistas: c.vistas.includes(i) ? c.vistas : [...c.vistas, i], entregada: true })
    // anotar en este equipo qué preguntas salieron, para que el próximo intento traiga otras
    const delBanco = { ...(vistas[banco.id] ?? {}) }
    for (const k of banco.sel ?? []) delBanco[k] = (delBanco[k] ?? 0) + 1
    const nuevas = { ...vistas, [banco.id]: delBanco }
    setVistas(nuevas)
    void escribirClave(CLAVE_VISTAS, nuevas)
  }

  return (
    <div className="cv-niv-prueba">
      <div className="cv-niv-prueba-cab">
        <span>
          <strong>{banco.nombre}</strong> · pregunta {i + 1} de {banco.preguntas.length} · {NIV_CORTO[p.n]}
        </span>
        <span className="cv-cuest-reloj" title="Tiempo en esta pregunta">
          <Timer size={14} /> {reloj(segAhora)}
        </span>
      </div>
      <div className="cv-niv-puntos" aria-label="Preguntas">
        {banco.preguntas.map((q, k) => (
          <button
            key={k}
            className={`cv-niv-punto${k === i ? ' actual' : ''}${listo(curso.resp[k]) ? ' hecha' : ''}`}
            onClick={() => puedeSeguir && ir(k)}
            disabled={!puedeSeguir && k !== i}
            title={`Pregunta ${k + 1} · ${NIV_CORTO[q.n]}${listo(curso.resp[k]) ? ' · respondida' : ''}`}
            aria-label={`Pregunta ${k + 1}`}
            aria-current={k === i}
          >
            {k + 1}
          </button>
        ))}
      </div>
      <p className="cv-niv-enunciado">
        <ConCodigo t={p.q} />
      </p>
      <div className="cv-niv-opciones" role="radiogroup" aria-label="Opciones">
        {orden.map((oi, pos) => (
          <button key={oi} role="radio" aria-checked={r?.o === oi} className={`cv-niv-opcion${r?.o === oi ? ' on' : ''}`} onClick={() => elegir(oi)}>
            <span className="letra">{'ABCD'[pos]}</span>
            <span>
              <ConCodigo t={p.o[oi]} />
            </span>
          </button>
        ))}
        <button role="radio" aria-checked={r?.o === -1} className={`cv-niv-opcion nose${r?.o === -1 ? ' on' : ''}`} onClick={() => elegir(-1)}>
          <span className="letra">?</span>
          <span>No lo sé</span>
        </button>
      </div>

      {pendiente && !pendiente.antes && (
        <div className="cv-niv-cambio" role="group" aria-label="Por qué habías marcado la anterior">
          <strong>Cambiaste tu respuesta. Antes de seguir: la que habías marcado, ¿por qué la marcaste?</strong>
          <div className="cv-fila-botones">
            {MOTIVOS_ANTES.map((m) => (
              <button key={m} className="btn btn-sm" onClick={() => setPendiente({ ...pendiente, antes: m })}>
                {m}
              </button>
            ))}
          </div>
        </div>
      )}
      {pendiente?.antes && (
        <div className="cv-niv-cambio" role="group" aria-label="Por qué cambias">
          <strong>¿Y por qué la cambias ahora?</strong> <small className="cv-ayuda">(Antes: {pendiente.antes.toLowerCase()}.)</small>
          <div className="cv-fila-botones">
            {MOTIVOS_CAMBIO.map((m) => (
              <button key={m} className="btn btn-sm" onClick={() => confirmarCambio(`Antes: ${pendiente.antes}. Ahora: ${m}`)}>
                {m}
              </button>
            ))}
            <button className="btn btn-sm" onClick={() => setPendiente({ ...pendiente, antes: undefined })}>
              Volver
            </button>
          </div>
        </div>
      )}

      {r && r.o !== -1 && !pendiente && (
        <div className="cv-niv-confianza" role="radiogroup" aria-label="Cómo la elegiste">
          <strong>¿Cómo la elegiste?</strong>
          {CONFIANZAS.map((c) => (
            <button key={c.id} role="radio" aria-checked={r.c === c.id} className={`btn btn-sm${r.c === c.id ? ' primario' : ''}`} title={c.ayuda} onClick={() => poner({ ...curso, resp: { ...curso.resp, [i]: { ...r, c: c.id } } })}>
              {c.nombre}
            </button>
          ))}
        </div>
      )}

      <div className="cv-fila-botones cv-niv-nav">
        <button className="btn" onClick={() => ir(i - 1)} disabled={i === 0 || !puedeSeguir}>
          <ArrowLeft size={14} /> Anterior
        </button>
        {i < banco.preguntas.length - 1 && (
          <button className="btn primario" onClick={() => ir(i + 1)} disabled={!puedeSeguir}>
            Siguiente <ArrowRight size={14} />
          </button>
        )}
        <span style={{ flex: 1 }} />
        <button className="btn primario" onClick={entregar} disabled={!todas || !!pendiente} title={todas ? 'Ver resultados' : 'Responde todas las preguntas («No lo sé» también vale)'}>
          <Flag size={14} /> Entregar
        </button>
      </div>
      {!puedeSeguir && !pendiente && <p className="cv-ayuda">{r ? 'Elige cómo la elegiste para seguir.' : 'Elige una opción o «No lo sé».'}</p>}
    </div>
  )
}

function ResultadoPrueba({ curso, banco, reglas, poner, alGuardar }: { curso: EnCurso; banco: BancoHerramienta; reglas: ReglasNiveles; poner: (c: EnCurso | null) => void; alGuardar: (fichaId: string) => void }) {
  const respuestas = useMemo(() => respuestasDe(curso), [curso])
  const res = useMemo(() => evaluarPrueba(banco, respuestas, reglas), [banco, respuestas, reglas])
  const frase = banco.frases[Math.min(res.nivelGeneral, banco.max)]

  const guardar = () => {
    const st = getStore()
    const lista = fichasValidas(st.biblioteca.meta.misNiveles)
    let ficha = lista.find((f) => f.plantilla === banco.id)
    let nueva = false
    if (!ficha) {
      ficha = fichaDesdePlantilla(banco.id) ?? undefined
      nueva = true
    }
    if (!ficha) return
    const ev = evidenciaDePrueba(banco, respuestas, reglas, curso.disposicion)
    const actualizada = { ...ficha, evidencias: [ev, ...ficha.evidencias], actualizado: Date.now() }
    st.setMeta({ misNiveles: nueva ? [...lista, actualizada] : lista.map((f) => (f.id === actualizada.id ? actualizada : f)) })
    st.avisar(nueva ? `Guardada en una ficha nueva: ${actualizada.nombre}` : `Guardada en tu ficha ${actualizada.nombre}`)
    poner({ ...curso, guardadaEn: actualizada.id })
    alGuardar(actualizada.id)
  }

  return (
    <div className="cv-niv-resultado">
      <div className="cv-niv-lectura">
        <div>
          <span className="cv-ayuda">Lectura de la prueba de {banco.nombre}</span>
          <strong>{NIVELES[res.nivelGeneral] === 'Sin nivel aún' ? 'Por debajo de Básico' : NIVELES[res.nivelGeneral]}</strong>
          <span className="cv-ayuda">
            {res.porcentaje} % de puntaje · {reloj(res.segundos)} en total
          </span>
        </div>
        <table className="cv-niv-tabla mini">
          <thead>
            <tr>
              <th>Nivel</th>
              <th>Puntos</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: banco.max }, (_, k) => k + 1).map((n) => {
              const [pt, tot] = res.porNivel[n] ?? [0, 0]
              const ok = tot > 0 && pt / tot >= reglas.umbral / 100 - 1e-9
              return (
                <tr key={n}>
                  <td>{NIVELES[n]}</td>
                  <td>
                    {String(pt).replace('.', ',')} de {tot} ({tot ? Math.round((pt / tot) * 100) : 0} %)
                  </td>
                  <td className={ok ? 'cv-niv-ok' : 'cv-niv-no'}>{ok ? 'Aprobado' : `Falta ${reglas.umbral} %`}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className="cv-niv-frase">
        <span className="cv-ayuda">Qué puedes decir</span>«{frase}»
        <button className="btn-icono" title="Copiar la frase" aria-label="Copiar la frase" onClick={() => void copiarAlPortapapeles(frase).then(() => getStore().avisar('Frase copiada'))}>
          <Copy size={14} />
        </button>
      </p>

      <ul className="cv-niv-cifras">
        <li>
          Lo sabía: {res.conteo.sabia[0]} ({res.conteo.sabia[1]} bien)
        </li>
        <li>
          Por descarte: {res.conteo.descarte[0]} ({res.conteo.descarte[1]} bien)
        </li>
        <li>
          Adiviné: {res.conteo.adivine[0]} ({res.conteo.adivine[1]} bien)
        </li>
        <li>No lo sé: {res.conteo.nose[0]}</li>
        <li>
          Cambios: {res.cambios.total}
          {res.cambios.total ? ` (${res.cambios.mejoraron} mejoraron, ${res.cambios.empeoraron} empeoraron)` : ''}
        </li>
        {curso.disposicion && (
          <li>
            Llegaste: {[curso.disposicion.energia ? ENERGIAS[curso.disposicion.energia].toLowerCase() : '', curso.disposicion.motivo?.toLowerCase()].filter(Boolean).join(', ')}
          </li>
        )}
      </ul>
      {res.segurasErradas.length > 0 && (
        <p className="cv-aviso">
          Diste por sabidas {res.segurasErradas.length === 1 ? 'una respuesta que salió mal' : `${res.segurasErradas.length} respuestas que salieron mal`}: {res.segurasErradas.map((k) => banco.preguntas[k].k).join(', ')}. Son las primeras que conviene repasar, porque ahí creías saber.
        </p>
      )}
      {res.repasar.length > 0 && <p className="cv-ayuda">Repasa: {res.repasar.join(', ')}.</p>}

      <div className="cv-fila-botones">
        {curso.guardadaEn ? (
          <span className="cv-niv-ok">
            <Check size={14} /> Guardada en tus fichas
          </span>
        ) : (
          <button className="btn primario" onClick={guardar}>
            Guardar en mi ficha de {banco.nombre}
          </button>
        )}
        <button className="btn" onClick={() => poner(null)}>
          <RotateCcw size={14} /> {curso.guardadaEn ? 'Hacer otra prueba' : 'Descartar y volver'}
        </button>
      </div>

      <h4>Respuestas</h4>
      <RevisionRespuestas banco={banco} respuestas={respuestas} />
    </div>
  )
}

/** Cada pregunta con tu respuesta, la correcta, la explicación, el tiempo, la confianza y los cambios. */
export function RevisionRespuestas({ banco, respuestas }: { banco: BancoHerramienta; respuestas: RespuestaPrueba[] }) {
  const deI = new Map(respuestas.map((r) => [r.i, r]))
  const op = (q: (typeof banco.preguntas)[number], o: number) => (o === -1 ? 'No lo sé' : (q.o[o] ?? '—'))
  return (
    <ol className="cv-niv-revision">
      {banco.preguntas.map((q, i) => {
        const r = deI.get(i)
        const bien = r?.o === 0
        return (
          <li key={i} className={bien ? (r?.c === 'sabia' || !r?.c ? 'bien' : 'medio') : 'mal'}>
            <div className="cv-niv-rev-cab">
              <span>
                {NIV_CORTO[q.n]} · {q.k}
              </span>
              <span>
                {reloj(r?.seg ?? 0)}
                {r?.c ? ` · ${CONFIANZAS.find((c) => c.id === r.c)?.nombre}` : ''}
              </span>
            </div>
            <p>
              <ConCodigo t={q.q} />
            </p>
            <p>
              Tu respuesta: <ConCodigo t={r ? op(q, r.o) : 'Sin responder'} />
              {!bien && (
                <>
                  <br />
                  Correcta: <ConCodigo t={q.o[0]} />
                </>
              )}
            </p>
            {r?.cambios?.map((c, k) => (
              <p key={k} className="cv-ayuda">
                Cambiaste de «<ConCodigo t={op(q, c.de)} />» a «<ConCodigo t={op(q, c.a)} />»: {c.motivo.toLowerCase()}.
              </p>
            ))}
            <p className="cv-ayuda">
              <ConCodigo t={q.e} />
            </p>
          </li>
        )
      })}
    </ol>
  )
}

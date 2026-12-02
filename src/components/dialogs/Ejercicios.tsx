import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, BookOpen, Check, ChevronRight, Database, GripVertical, Lightbulb, Pause, Play, Plus, RotateCcw, Save, Send, Sparkles, Timer, X } from 'lucide-react'
import { getStore, useStore } from '../../store/useStore'
import { uid } from '../../lib/ids'
import { pedirIA } from '../../lib/ia'
import { fichaDesdePlantilla, fichasValidas, NIVELES, ordenMezclado } from '../../lib/niveles'
import { plantilla } from '../../lib/nivelesBanco'
import { avanceFicha, ejercicio, ejerciciosDe, ESTADOS_EJERCICIO, FICHAS_EJERCICIOS, progresosValidos, type Comprobacion, type Ejercicio, type ProgresoEjercicio, type ResultadoComprobacion, type TablaDatos } from '../../lib/ejercicios'
import { comprobarArmado, comprobarFormula, comprobarOpcion, comprobarOrden, comprobarSQL, correrSQL, instruccionCaso, instruccionSeguimiento, leerVeredicto, type TablaResultado } from '../../lib/ejercicios/comprobar'
import { TABLAS_SQL } from '../../lib/ejercicios/datosSql'
import { explicarRespuesta, modeloDe, teoriaDe } from '../../lib/ejercicios/explicar'
import { alAbrir, MINUTOS_BORRADOR, semillaNueva, tieneDatosNuevos, variante } from '../../lib/ejercicios/variantes'
import type { TablaSQL } from '../../lib/ejercicios/datosSql'
import { ConCodigo, reloj } from './PruebaNivel'

/* ───────────── Guardar el avance ───────────── */

const progresos = () => progresosValidos(getStore().biblioteca.meta.progresoEjercicios)
function guardarProgreso(id: string, fn: (p: ProgresoEjercicio) => ProgresoEjercicio) {
  const t = Date.now()
  const lista = progresos()
  const previo = lista.find((p) => p.id === id) ?? { id, estado: 'nuevo' as const, intentos: 0, seg: 0, inicio: t, fecha: t }
  const nuevo = { ...fn(previo), fecha: t }
  getStore().setMeta({ progresoEjercicios: [...lista.filter((p) => p.id !== id), nuevo] })
}

/* ───────────── Respuesta de cada tipo ───────────── */

/** Lo que el estudiante lleva escrito o elegido. */
interface Respuesta {
  t: string
  o: number[]
  /** Ordenar en la variante difícil: `o` son las opciones elegidas (pasos y distractores) en su orden. */
  d?: boolean
}
const totalOpciones = (c: Extract<Comprobacion, { tipo: 'orden' }>) => c.pasos.length + (c.distractores?.length ?? 0)
const vacia = (c: Comprobacion, semilla: string): Respuesta => {
  if (c.tipo === 'orden') {
    let o = ordenMezclado(semilla, c.pasos.length)
    if (o.every((x, i) => x === i)) o = [...o.slice(1), o[0]]
    return { t: '', o }
  }
  return { t: '', o: [] }
}
const leerBorrador = (b: string | undefined, c: Comprobacion, semilla: string): Respuesta => {
  try {
    const x = JSON.parse(b ?? '') as Partial<Respuesta>
    const base = vacia(c, semilla)
    const o = Array.isArray(x.o) ? x.o.filter((n) => Number.isInteger(n)) : base.o
    if (c.tipo === 'orden' && x.d === true && c.distractores?.length) return { t: '', o: [...new Set(o)].filter((n) => n >= 0 && n < totalOpciones(c)), d: true }
    return { t: typeof x.t === 'string' ? x.t : '', o: c.tipo === 'orden' && o.length !== c.pasos.length ? base.o : o }
  } catch {
    return vacia(c, semilla)
  }
}

async function comprobar(c: Comprobacion, r: Respuesta, tablas?: TablaSQL[]): Promise<ResultadoComprobacion> {
  if (c.tipo === 'sql') return comprobarSQL(r.t, c, tablas)
  if (c.tipo === 'formula') return comprobarFormula(r.t, c)
  if (c.tipo === 'opcion') return comprobarOpcion(r.o, c)
  if (c.tipo === 'orden') return r.d ? comprobarArmado(r.o, c) : comprobarOrden(r.o, c)
  return { ok: false, mensaje: 'Esta respuesta la corrige la IA.' }
}

/* ───────────── Pestaña «Ejercicios» ───────────── */

export function PestanaEjercicios({ fichaInicial }: { fichaInicial?: string }) {
  const crudo = useStore((s) => s.biblioteca.meta.progresoEjercicios)
  const prog = useMemo(() => progresosValidos(crudo), [crudo])
  const [ficha, setFicha] = useState(fichaInicial && FICHAS_EJERCICIOS.some((f) => f.id === fichaInicial) ? fichaInicial : 'sql')
  const [abierto, setAbierto] = useState<string | null>(null)
  const de = new Map(prog.map((p) => [p.id, p]))
  const e = abierto ? ejercicio(abierto) : undefined

  if (e) {
    const lista = ejerciciosDe(e.ficha)
    const sig = lista[lista.findIndex((x) => x.id === e.id) + 1]
    return <VentanaEjercicio key={e.id} e={e} progreso={de.get(e.id)} volver={() => setAbierto(null)} siguiente={sig ? () => setAbierto(sig.id) : undefined} />
  }

  const lista = ejerciciosDe(ficha)
  const niveles = [...new Set(lista.map((x) => x.nivel))].sort()
  const p = plantilla(ficha)
  return (
    <div className="cv-niv-fichas">
      <aside className="cv-niv-lista">
        <ul>
          {FICHAS_EJERCICIOS.map((f) => {
            const a = avanceFicha(f.id, prog)
            return (
              <li key={f.id}>
                <button className={f.id === ficha ? 'on' : ''} onClick={() => setFicha(f.id)}>
                  <strong>{f.nombre}</strong>
                  <span>
                    {a.solo} de {a.total} resueltos solo
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="cv-ayuda">Los ejercicios son un reto que sube de nivel. Para practicar sobre lo que estudiaste hoy (una cara, una hoja, un cuaderno…), usa el Cuestionario con IA.</p>
      </aside>
      <section className="cv-niv-detalle">
        <p className="cv-ayuda">
          Cada ejercicio se abre en su propia ventana. Puedes <strong>comprobar</strong> cuantas veces quieras, <strong>pausar</strong> y seguir otro día, <strong>guardarlo</strong> aceptando que está mal, o <strong>enviarlo</strong>: si al enviar está mal, te guío paso a paso y al final te explico qué hizo cada parte.
        </p>
        {niveles.map((n) => (
          <div key={n} className="cv-ej-nivel">
            <h4>
              <span className={`cv-niv-badge n${n}`}>{NIVELES[n]}</span>
            </h4>
            <ul className="cv-ej-lista">
              {lista
                .filter((x) => x.nivel === n)
                .map((x) => {
                  const st = de.get(x.id)?.estado ?? 'nuevo'
                  const bloque = p?.bloques.find((b) => b.clave === x.bloque)?.nombre
                  return (
                    <li key={x.id}>
                      <button onClick={() => setAbierto(x.id)}>
                        <span className="cv-ej-titulo">
                          <strong>{x.titulo}</strong>
                          {bloque && <small>{bloque}</small>}
                        </span>
                        <span className={`cv-ej-estado ${st}`} title={ESTADOS_EJERCICIO[st].ayuda}>
                          {ESTADOS_EJERCICIO[st].nombre}
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    </li>
                  )
                })}
            </ul>
          </div>
        ))}
        {p?.certificacion && (
          <div className="cv-ej-nivel">
            <h4>
              <span className="cv-niv-badge n5">Profesional (certificación)</span>
            </h4>
            <p className="cv-ayuda">Meta: {p.certificacion} Se acredita subiendo el certificado como evidencia.</p>
          </div>
        )}
      </section>
    </div>
  )
}

/* ───────────── Piezas de la ventana ───────────── */

const letraCol = (n: number) => {
  let s = ''
  for (let x = n + 1; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}
const colDe = (celda: string) => [...(/^[A-Z]+/.exec(celda)?.[0] ?? 'A')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1
const filaDe = (celda: string) => Number(/\d+$/.exec(celda)?.[0] ?? 1)

/** Tabla con letras de columna y números de fila (como en Excel) o con encabezados normales. */
function Datos({ t }: { t: TablaDatos }) {
  const c0 = t.desde ? colDe(t.desde) : -1
  const f0 = t.desde ? filaDe(t.desde) : 0
  return (
    <figure className="cv-ej-datos">
      <figcaption>{t.titulo}</figcaption>
      <div className="cv-ej-scroll">
        <table className="cv-ej-hoja">
          {t.desde && (
            <thead>
              <tr>
                <th />
                {t.columnas.map((_, i) => (
                  <th key={i}>{letraCol(c0 + i)}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            <tr className="cab">
              {t.desde && <th>{f0}</th>}
              {t.columnas.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
            {t.filas.map((f, i) => (
              <tr key={i}>
                {t.desde && <th>{f0 + i + 1}</th>}
                {f.map((v, j) => (
                  <td key={j} className={typeof v === 'number' ? 'num' : ''}>
                    {v === null ? <em>NULL</em> : String(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

function TablasSQL({ tablas = TABLAS_SQL }: { tablas?: TablaSQL[] }) {
  return (
    <details className="cv-ej-sqltablas">
      <summary>
        <Database size={14} /> Tablas de práctica: {tablas.map((t) => t.nombre).join(', ')}
      </summary>
      {tablas.map((t) => (
        <Datos key={t.nombre} t={{ titulo: `${t.nombre}: ${t.descripcion}`, columnas: t.columnas.map((c) => c.nombre), filas: t.filas }} />
      ))}
    </details>
  )
}

function Resultado({ r, titulo }: { r: TablaResultado; titulo: string }) {
  return <Datos t={{ titulo: `${titulo} (${r.filas.length} ${r.filas.length === 1 ? 'fila' : 'filas'})`, columnas: r.columnas, filas: r.filas.map((f) => f.map((v) => (v === null || v === undefined ? null : typeof v === 'number' ? Math.round(v * 100) / 100 : String(v)))) }} />
}

/** El campo para responder, según el tipo de comprobación. */
function Responder({ c, r, poner, semilla, alEnter }: { c: Comprobacion; r: Respuesta; poner: (r: Respuesta) => void; semilla: string; alEnter?: () => void }) {
  if (c.tipo === 'sql')
    return (
      <textarea
        className="cv-ej-codigo"
        rows={6}
        spellCheck={false}
        value={r.t}
        placeholder="SELECT … FROM …"
        aria-label="Tu consulta"
        onChange={(e) => poner({ ...r, t: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            alEnter?.()
          }
        }}
      />
    )
  if (c.tipo === 'formula')
    return (
      <input
        className="cv-ej-codigo"
        spellCheck={false}
        value={r.t}
        placeholder={c.lenguaje === 'excel' ? '=…' : c.lenguaje === 'dax' ? 'Nombre = …' : 'Filter(…)'}
        aria-label="Tu fórmula"
        onChange={(e) => poner({ ...r, t: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            alEnter?.()
          }
        }}
      />
    )
  if (c.tipo === 'ia') return <textarea rows={7} value={r.t} placeholder="Escribe tu respuesta con tus palabras. Explica el porqué y cita la norma si la sabes." aria-label="Tu respuesta" onChange={(e) => poner({ ...r, t: e.target.value })} />
  if (c.tipo === 'opcion') {
    const varias = c.correctas.length > 1
    const orden = ordenMezclado(semilla, c.opciones.length)
    return (
      <div className="cv-niv-opciones" role={varias ? 'group' : 'radiogroup'} aria-label="Opciones">
        {varias && <small className="cv-ayuda">Marca todas las que correspondan.</small>}
        {orden.map((i, pos) => {
          const on = r.o.includes(i)
          return (
            <button key={i} role={varias ? 'checkbox' : 'radio'} aria-checked={on} className={`cv-niv-opcion${on ? ' on' : ''}`} onClick={() => poner({ ...r, o: varias ? (on ? r.o.filter((x) => x !== i) : [...r.o, i]) : [i] })}>
              <span className="letra">{'ABCDEFG'[pos]}</span>
              <span>
                <ConCodigo t={c.opciones[i]} />
              </span>
            </button>
          )
        })}
      </div>
    )
  }
  // ordenar (con la variante difícil si hay distractores)
  const total = totalOpciones(c)
  const texto = (i: number) => (i < c.pasos.length ? c.pasos[i] : (c.distractores?.[i - c.pasos.length]?.t ?? ''))
  const mover = (de: number, a: number) => {
    const o = r.o.filter((_, k) => k !== de)
    o.splice(a, 0, r.o[de])
    poner({ ...r, o })
  }
  const elegidas = new Set(r.o)
  return (
    <div className="cv-ej-ordenar">
      {total > c.pasos.length && (
        <div className="cv-ej-modo" role="group" aria-label="Variante">
          <button className={r.d ? '' : 'on'} aria-pressed={!r.d} onClick={() => r.d && poner(vacia(c, semilla))}>
            Ordenar los {c.pasos.length} pasos
          </button>
          <button className={r.d ? 'on' : ''} aria-pressed={!!r.d} onClick={() => !r.d && poner({ t: '', o: [], d: true })} title={`Entre ${total} opciones, elige las que van y ponlas en orden`}>
            Difícil: {total} opciones
          </button>
        </div>
      )}
      {r.d ? (
        <>
          <small className="cv-ayuda">
            Hay {total} opciones y solo {c.pasos.length} van. Elige las que van (clic) y ordénalas arrastrando. Llevas {r.o.length}.
          </small>
          <ul className="cv-ej-banco" aria-label="Opciones para elegir">
            {ordenMezclado(`${semilla}-armar`, total)
              .filter((i) => !elegidas.has(i))
              .map((i) => (
                <li key={i}>
                  <button onClick={() => poner({ ...r, o: [...r.o, i] })} title="Agregar a tus pasos">
                    <Plus size={13} /> {texto(i)}
                  </button>
                </li>
              ))}
          </ul>
          {r.o.length > 0 ? <ListaArrastrable items={r.o} texto={texto} mover={mover} quitar={(pos) => poner({ ...r, o: r.o.filter((_, k) => k !== pos) })} /> : <p className="cv-ayuda">Tus pasos aparecerán aquí, en orden.</p>}
        </>
      ) : (
        <ListaArrastrable items={r.o} texto={texto} mover={mover} />
      )}
    </div>
  )
}

/**
 * Lista que se ordena arrastrando (José, 2 dic 2026), con el ratón desde cualquier parte de la fila o con
 * el dedo o el lápiz desde la agarradera. Las flechas siguen para el teclado.
 */
function ListaArrastrable({ items, texto, mover, quitar }: { items: number[]; texto: (i: number) => string; mover: (de: number, a: number) => void; quitar?: (pos: number) => void }) {
  const ref = useRef<HTMLOListElement>(null)
  const [arrastre, setArrastre] = useState<{ de: number; a: number } | null>(null)
  const empezar = (e: React.PointerEvent, pos: number) => {
    const t = e.target as HTMLElement
    if (e.button !== 0 || t.closest('button')) return
    if (e.pointerType !== 'mouse' && !t.closest('.cv-ej-agarre')) return
    const filas = [...(ref.current?.children ?? [])] as HTMLElement[]
    const centros = filas.map((f) => {
      const b = f.getBoundingClientRect()
      return b.top + b.height / 2
    })
    const y0 = e.clientY
    let a = pos
    let movido = false
    e.preventDefault()
    const mov = (ev: PointerEvent) => {
      if (!movido && Math.abs(ev.clientY - y0) < 4) return
      movido = true
      a = centros.filter((c, k) => k !== pos && c < ev.clientY).length
      setArrastre({ de: pos, a })
    }
    const fin = () => {
      window.removeEventListener('pointermove', mov)
      window.removeEventListener('pointerup', fin)
      window.removeEventListener('pointercancel', fin)
      setArrastre(null)
      if (movido && a !== pos) mover(pos, a)
    }
    window.addEventListener('pointermove', mov)
    window.addEventListener('pointerup', fin)
    window.addEventListener('pointercancel', fin)
  }
  // mientras se arrastra, la fila ya se ve en su nuevo lugar
  const vista = items.map((i, pos) => ({ i, pos }))
  if (arrastre) {
    const [x] = vista.splice(arrastre.de, 1)
    vista.splice(arrastre.a, 0, x)
  }
  return (
    <ol ref={ref} className="cv-ej-orden" aria-label="Pasos en orden">
      {vista.map(({ i, pos }, k) => (
        <li key={i} className={arrastre?.de === pos ? 'arrastrando' : ''} onPointerDown={(e) => empezar(e, pos)}>
          <span className="cv-ej-agarre" title="Arrastra para mover" aria-hidden>
            <GripVertical size={14} />
          </span>
          <span className="cv-ej-orden-texto">{texto(i)}</span>
          <button className="btn-icono" onClick={() => mover(pos, pos - 1)} disabled={k === 0 || !!arrastre} aria-label="Subir" title="Subir">
            <ArrowUp size={14} />
          </button>
          <button className="btn-icono" onClick={() => mover(pos, pos + 1)} disabled={k === items.length - 1 || !!arrastre} aria-label="Bajar" title="Bajar">
            <ArrowDown size={14} />
          </button>
          {quitar && (
            <button className="btn-icono" onClick={() => quitar(pos)} aria-label="Quitar" title="Quitar de tus pasos">
              <X size={14} />
            </button>
          )}
        </li>
      ))}
    </ol>
  )
}

/** Cómo es la respuesta correcta (para el final o para «muéstrame este paso»). */
function Solucion({ c }: { c: Comprobacion }) {
  if (c.tipo === 'sql') return <pre className="cv-ej-sol">{c.modelo}</pre>
  if (c.tipo === 'formula') return <pre className="cv-ej-sol">{c.aceptadas.find((a) => !a.startsWith('re:')) ?? ''}</pre>
  if (c.tipo === 'ia') return <p className="cv-ej-sol texto">{c.modelo}</p>
  if (c.tipo === 'orden')
    return (
      <>
        <ol className="cv-ej-sol">
          {c.pasos.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
        {!!c.distractores?.length && (
          <details className="cv-ej-sol porque">
            <summary>Los que no van (variante difícil) y por qué</summary>
            <ul>
              {c.distractores.map((x) => (
                <li key={x.t}>
                  <X size={13} /> {x.t}
                  <small> {x.porque.charAt(0).toUpperCase() + x.porque.slice(1)}</small>
                </li>
              ))}
            </ul>
          </details>
        )}
      </>
    )
  return (
    <ul className="cv-ej-sol porque">
      {c.opciones.map((o, i) => (
        <li key={o} className={c.correctas.includes(i) ? 'bien' : ''}>
          {c.correctas.includes(i) ? <Check size={14} /> : <X size={14} />} <ConCodigo t={o} />
          {c.porque?.[i] ? <small> {c.porque[i]}</small> : null}
        </li>
      ))}
    </ul>
  )
}

function Aviso({ r }: { r: ResultadoComprobacion }) {
  return (
    <div className={`cv-ej-aviso ${r.ok ? 'bien' : 'mal'}`} role="alert">
      {r.ok ? <Check size={16} /> : <X size={16} />}
      <div>
        <strong>{r.ok ? 'Correcto' : 'Está mal'}</strong> {r.mensaje.replace(/^¡Bien! /, '').replace(/^Todavía no\.?\s*/, '')}
        {r.nota && <small className="cv-ayuda"> {r.nota}</small>}
      </div>
    </div>
  )
}

/* ───────────── La ventana de un ejercicio ───────────── */

type Fase = 'resolver' | 'guia' | 'fin'

/** Clave para mezclar las opciones (cambia con la variante). */
const claveDe = (e: Ejercicio) => (e.semilla ? `${e.id}:${e.semilla}` : e.id)

function VentanaEjercicio({ e: original, progreso: guardado, volver, siguiente }: { e: Ejercicio; progreso?: ProgresoEjercicio; volver: () => void; siguiente?: () => void }) {
  const [apertura] = useState(() => alAbrir(original, guardado))
  const progreso = apertura.progreso
  const [semilla, setSemilla] = useState(apertura.semilla)
  const e = useMemo(() => variante(original, semilla), [original, semilla])
  useEffect(() => {
    // la variante nueva y el borrador descartado quedan guardados desde que se abre
    if (apertura.nueva) guardarProgreso(original.id, (p) => ({ ...p, semilla: apertura.semilla, borrador: undefined, paso: undefined }))
  }, [apertura, original.id])
  const terminado = progreso?.estado === 'solo' || progreso?.estado === 'guiado'
  const [fase, setFase] = useState<Fase>(terminado && !apertura.nueva ? 'fin' : progreso?.paso !== undefined && progreso.estado === 'pausa' ? 'guia' : 'resolver')
  const [resp, setResp] = useState<Respuesta>(() => leerBorrador(progreso?.borrador, e.check, claveDe(e)))
  const [res, setRes] = useState<ResultadoComprobacion | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [ejecutado, setEjecutado] = useState<(TablaResultado & { nota?: string }) | { error: string } | null>(null)
  const [revisionIA, setRevisionIA] = useState<{ texto: string; ok: boolean } | null>(null)
  const [paso, setPaso] = useState(progreso?.paso ?? 0)
  const [charla, setCharla] = useState(progreso?.charla ?? [])
  const [, setTic] = useState(0)
  const desde = useRef(Date.now())
  const base = useRef(progreso?.seg ?? 0)
  const esIA = e.check.tipo === 'ia'

  useEffect(() => {
    if (fase === 'fin') return
    const t = setInterval(() => setTic((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [fase])
  const segundos = () => base.current + (fase === 'fin' ? 0 : (Date.now() - desde.current) / 1000)

  // Al cerrar la ventana a medias, el avance queda guardado como pausa.
  const vivo = useRef({ resp, paso, fase, charla })
  vivo.current = { resp, paso, fase, charla }
  useEffect(
    () => () => {
      const v = vivo.current
      if (v.fase === 'fin') return
      const seg = base.current + (Date.now() - desde.current) / 1000
      guardarProgreso(e.id, (p) => ({ ...p, estado: p.estado === 'solo' || p.estado === 'guiado' ? p.estado : p.estado === 'mal' && v.fase === 'resolver' ? 'mal' : 'pausa', borrador: JSON.stringify(v.resp), ...(v.fase === 'guia' ? { paso: v.paso } : {}), seg: Math.round(seg), ...(v.charla.length ? { charla: v.charla } : {}) }))
    },
    [e.id],
  )

  /** Al terminar con guía, queda como tu respuesta lo que escribiste en el último paso (para explicarlo palabra por palabra). */
  const terminar = (estado: 'solo' | 'guiado', textoFinal?: string) => {
    const seg = Math.round(segundos())
    base.current = seg
    const r = textoFinal && esEscrito(e.check) ? { ...resp, t: textoFinal } : resp
    if (r !== resp) setResp(r)
    // lo mejor que lograste no baja: si ya lo habías resuelto solo, sigue contando así
    guardarProgreso(e.id, (p) => ({ ...p, estado: p.estado === 'solo' ? 'solo' : estado, borrador: JSON.stringify(r), paso: undefined, seg, ...(charla.length ? { charla } : {}) }))
    setFase('fin')
  }

  const probar = async () => {
    setOcupado(true)
    setRevisionIA(null)
    try {
      if (esIA) {
        if (!resp.t.trim()) {
          setRes({ ok: false, mensaje: 'Escribe tu respuesta primero.' })
          return
        }
        const { veredicto, resto } = leerVeredicto(await pedirIA(instruccionCaso(e, resp.t, false), { esfuerzo: 'low' }))
        setRes({ ok: veredicto === 'CORRECTO', mensaje: resto || 'La IA no dio detalle.' })
      } else setRes(await comprobar(e.check, resp, e.tablas))
      guardarProgreso(e.id, (p) => ({ ...p, intentos: p.intentos + 1, estado: p.estado === 'nuevo' ? 'pausa' : p.estado, borrador: JSON.stringify(resp) }))
    } catch (err) {
      setRes({ ok: false, mensaje: err instanceof Error ? err.message : String(err) })
    } finally {
      setOcupado(false)
    }
  }

  const enviar = async (forzado?: string) => {
    setConfirmar(false)
    setOcupado(true)
    try {
      if (esIA) {
        const texto = forzado ?? resp.t
        if (!texto.trim()) {
          setRes({ ok: false, mensaje: 'Escribe tu respuesta primero.' })
          return
        }
        const { veredicto, resto } = leerVeredicto(await pedirIA(instruccionCaso(e, texto, true), { esfuerzo: 'medium' }))
        const nueva = [
          { de: 'yo' as const, texto },
          { de: 'ia' as const, texto: resto },
        ]
        setCharla(nueva)
        if (veredicto === 'CORRECTO') {
          setRes({ ok: true, mensaje: resto })
          guardarProgreso(e.id, (p) => ({ ...p, intentos: p.intentos + 1, estado: 'solo', charla: nueva, seg: Math.round(segundos()) }))
          setFase('fin')
        } else {
          guardarProgreso(e.id, (p) => ({ ...p, intentos: p.intentos + 1, estado: 'pausa', charla: nueva }))
          setRes(null)
          setFase('guia')
        }
        return
      }
      const r = await comprobar(e.check, resp, e.tablas)
      setRes(r)
      guardarProgreso(e.id, (p) => ({ ...p, intentos: p.intentos + 1 }))
      if (r.ok) terminar('solo')
      else {
        setPaso(0)
        setFase('guia')
      }
    } catch (err) {
      setRes({ ok: false, mensaje: err instanceof Error ? err.message : String(err) })
    } finally {
      setOcupado(false)
    }
  }

  const pausar = () => volver()

  const guardarMal = () => {
    guardarProgreso(e.id, (p) => ({ ...p, estado: p.estado === 'solo' || p.estado === 'guiado' ? p.estado : 'mal', borrador: JSON.stringify(resp), seg: Math.round(segundos()) }))
    vivo.current.fase = 'fin'
    volver()
  }

  const ejecutar = async () => {
    try {
      setEjecutado(await correrSQL(resp.t, e.tablas))
    } catch (err) {
      setEjecutado({ error: err instanceof Error ? err.message : String(err) })
    }
  }

  const pedirRevision = async () => {
    setOcupado(true)
    try {
      const modelo = e.check.tipo === 'sql' ? e.check.modelo : e.check.tipo === 'formula' ? e.check.aceptadas.filter((a) => !a.startsWith('re:')).join('  ó  ') : ''
      const lenguaje = e.check.tipo === 'sql' ? 'SQL Server (T-SQL)' : e.check.tipo === 'formula' ? { excel: 'Excel', dax: 'DAX de Power BI', powerfx: 'Power Fx' }[e.check.lenguaje] : ''
      const prompt = `Revisa si la respuesta de un estudiante resuelve bien este ejercicio de ${lenguaje}.\nEnunciado: ${e.enunciado}\nDatos: ${JSON.stringify(e.datos ?? (e.check.tipo === 'sql' ? (e.tablas ?? TABLAS_SQL).map((t) => ({ tabla: t.nombre, columnas: t.columnas.map((c) => c.nombre), filas: t.filas })) : ''))}\nSolución modelo (hay otras válidas): ${modelo}\nRespuesta del estudiante: ${resp.t}\n\nEmpieza con «VEREDICTO: CORRECTO» si da el mismo resultado en ${lenguaje} real (aunque se escriba distinto), o «VEREDICTO: INCORRECTO». Luego explica en 2 a 5 líneas, en español sencillo. No inventes funciones.`
      const { veredicto, resto } = leerVeredicto(await pedirIA(prompt, { esfuerzo: 'low' }))
      setRevisionIA({ texto: resto, ok: veredicto === 'CORRECTO' })
    } catch (err) {
      setRevisionIA({ texto: err instanceof Error ? err.message : String(err), ok: false })
    } finally {
      setOcupado(false)
    }
  }

  /** Otro ejercicio del mismo subtema (otra semilla), desde cero. Lo resuelto y los intentos se conservan. */
  const otroEjercicio = () => {
    const s = semillaNueva()
    setSemilla(s)
    setResp(vacia(e.check, `${e.id}:${s}`))
    setRes(null)
    setEjecutado(null)
    setRevisionIA(null)
    setConfirmar(false)
    setCharla([])
    setPaso(0)
    base.current = 0
    desde.current = Date.now()
    guardarProgreso(e.id, (x) => ({ ...x, semilla: s, estado: x.estado === 'nuevo' ? 'pausa' : x.estado, borrador: undefined, paso: undefined, charla: undefined }))
    setFase('resolver')
  }

  const evidencia = () => {
    let fichas = fichasValidas(getStore().biblioteca.meta.misNiveles)
    let f = fichas.find((x) => x.plantilla === e.ficha)
    if (!f) {
      // si aún no tiene la ficha de esta herramienta, se crea con su temario
      const nueva = fichaDesdePlantilla(e.ficha)
      if (!nueva) return
      fichas = [...fichas, nueva]
      f = nueva
    }
    const b = f.bloques.find((x) => x.clave === e.bloque)
    const ev = { id: uid('ev'), tipo: 'caso' as const, fecha: Date.now(), nivel: Math.min(5, Math.max(1, e.nivel)), aprobada: true, detalle: `Ejercicio «${e.titulo}» resuelto sin guía en Mis niveles.`, ...(b ? { bloqueId: b.id } : {}) }
    const fid = f.id
    getStore().setMeta({ misNiveles: fichas.map((x) => (x.id === fid ? { ...x, evidencias: [...x.evidencias, ev], actualizado: Date.now() } : x)) })
    getStore().avisar(`Guardado como evidencia (caso sin guía, ${NIVELES[ev.nivel]}) en la ficha ${f.nombre}.`)
  }

  const p = plantilla(e.ficha)
  const bloque = p?.bloques.find((b) => b.clave === e.bloque)?.nombre

  return (
    <div className="cv-ej-ventana">
      <div className="cv-ej-cab">
        <button className="btn btn-sm" onClick={pausar} title="Vuelve a la lista; tu avance queda guardado">
          <ArrowLeft size={14} /> Lista
        </button>
        <div className="cv-ej-cab-titulo">
          <strong>{e.titulo}</strong>
          <span>
            <span className={`cv-niv-badge n${e.nivel}`}>{NIVELES[e.nivel]}</span> {p?.nombre}
            {bloque ? ` › ${bloque}` : ''}
            {semilla > 0 && tieneDatosNuevos(original) && (
              <span className="cv-ej-variante" title={`Mismo tema, otros datos. Si sales y vuelves antes de ${MINUTOS_BORRADOR} minutos, sigues con este; después te toca otro.`}>
                · Ejercicio nuevo: otros datos
              </span>
            )}
          </span>
        </div>
        <span className="cv-cuest-reloj" title="Tiempo en este ejercicio">
          <Timer size={14} /> {reloj(segundos())}
        </span>
      </div>

      <div className={`cv-ej-cuerpo${fase !== 'resolver' ? ' con-lado' : ''}`}>
        <div className="cv-ej-trabajo">
          <details className="cv-ej-intro" open={fase === 'resolver'}>
            <summary>
              <BookOpen size={14} /> Un poco de teoría
            </summary>
            <p>
              <ConCodigo t={e.intro} />
            </p>
            <Teoria e={e} />
          </details>
          <p className="cv-niv-enunciado">
            <ConCodigo t={e.enunciado} />
          </p>
          {e.caso && <p className="cv-ayuda">En el trabajo: {e.caso}</p>}
          {e.check.tipo === 'sql' && <TablasSQL tablas={e.tablas} />}
          {e.datos && (
            <details className="cv-ej-sqltablas" open={e.ficha === 'excel'}>
              <summary>
                <Database size={14} /> Datos del ejercicio
              </summary>
              {e.datos.map((t) => (
                <Datos key={t.titulo} t={t} />
              ))}
            </details>
          )}

          {fase === 'resolver' && (
            <>
              <Responder c={e.check} r={resp} poner={setResp} semilla={claveDe(e)} alEnter={() => void probar()} />
              {e.check.tipo === 'formula' && <small className="cv-ayuda">Puedes usar «;» o «,» y escribir las funciones en español o en inglés.</small>}
              {e.check.tipo === 'sql' && <small className="cv-ayuda">Ctrl + Enter comprueba. «Ejecutar» solo muestra lo que devuelve tu consulta.</small>}
              <div className="cv-fila-botones cv-ej-botones">
                {e.check.tipo === 'sql' && (
                  <button className="btn" onClick={() => void ejecutar()} disabled={ocupado}>
                    <Play size={14} /> Ejecutar
                  </button>
                )}
                <button className="btn" onClick={() => void probar()} disabled={ocupado}>
                  <Check size={14} /> {esIA ? 'Comprobar con la IA' : 'Comprobar'}
                </button>
                <button className="btn" onClick={pausar} disabled={ocupado} title="Guarda lo que llevas y vuelve a la lista">
                  <Pause size={14} /> Pausar
                </button>
                {res && !res.ok && (
                  <button className="btn" onClick={guardarMal} disabled={ocupado} title="Lo guardas aceptando que está mal; puedes reintentarlo después">
                    <Save size={14} /> Guardar así (acepto que está mal)
                  </button>
                )}
                <button className="btn primario" onClick={() => setConfirmar(true)} disabled={ocupado}>
                  <Send size={14} /> Enviar
                </button>
                <button className="btn" onClick={() => (esIA ? void enviar(resp.t.trim() || 'No lo sé. Explícamelo desde cero.') : (setPaso(0), setFase('guia')))} disabled={ocupado} title="Empieza directamente con la guía paso a paso">
                  <Lightbulb size={14} /> No sé: guíame
                </button>
              </div>
              {confirmar && (
                <div className="cv-ej-confirmar" role="alertdialog" aria-label="Confirmar envío">
                  <strong>¿Enviar tu respuesta?</strong> Si está bien, cuenta como resuelto solo. Si está mal, {esIA ? 'la IA te explica y te hace preguntas hasta que lo domines' : 'te guío paso a paso'}.
                  <div className="cv-fila-botones">
                    <button className="btn primario" onClick={() => void enviar()}>
                      Sí, enviar
                    </button>
                    <button className="btn" onClick={() => setConfirmar(false)}>
                      Sigo intentando
                    </button>
                  </div>
                </div>
              )}
              {ocupado && <p className="cv-ayuda">{esIA ? 'La IA está leyendo tu respuesta…' : 'Revisando…'}</p>}
              {res && <Aviso r={res} />}
              {res && !res.ok && (e.check.tipo === 'sql' || e.check.tipo === 'formula') && (
                <button className="btn btn-sm" onClick={() => void pedirRevision()} disabled={ocupado} title="Si crees que tu respuesta también es válida">
                  <Sparkles size={14} /> Que la IA revise mi respuesta
                </button>
              )}
              {revisionIA && (
                <div className={`cv-ej-aviso ${revisionIA.ok ? 'bien' : 'mal'}`}>
                  <Sparkles size={16} />
                  <div>
                    <strong>{revisionIA.ok ? 'La IA dice que tu respuesta también vale' : 'Revisión de la IA'}</strong> <span className="cv-pre">{revisionIA.texto}</span>
                    {revisionIA.ok && (
                      <div className="cv-fila-botones">
                        <button className="btn btn-sm primario" onClick={() => terminar('solo')}>
                          Contarlo como resuelto solo
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {res?.tuyo && <Resultado r={res.tuyo} titulo="Tu resultado" />}
              {res && !res.ok && res.esperado && <Resultado r={res.esperado} titulo="Resultado esperado" />}
              {ejecutado && !res && ('error' in ejecutado ? <Aviso r={{ ok: false, mensaje: ejecutado.error }} /> : <Resultado r={ejecutado} titulo="Lo que devuelve tu consulta" />)}
            </>
          )}

          {fase === 'guia' && !esIA && <Guia e={e} paso={paso} setPaso={setPaso} alTerminar={(t) => terminar('guiado', t)} />}
          {fase === 'guia' && esIA && <CharlaCaso e={e} charla={charla} setCharla={setCharla} alTerminar={() => terminar('guiado')} />}

          {fase === 'fin' && (
            <div className="cv-ej-fin">
              <div className={`cv-ej-aviso ${progreso?.estado === 'guiado' ? 'guia' : 'bien'}`}>
                <Check size={16} />
                <div>
                  <strong>{progreso?.estado === 'guiado' ? 'Terminado con guía.' : '¡Resuelto solo!'}</strong> {progreso?.estado === 'guiado' ? 'Vuelve a intentarlo sin guía otro día: así se fija.' : 'Cuenta como un caso sin guía.'}
                </div>
              </div>
              <div className="cv-fila-botones">
                {siguiente && (
                  <button className="btn primario" onClick={siguiente}>
                    Siguiente ejercicio <ChevronRight size={14} />
                  </button>
                )}
                {progreso?.estado === 'solo' && (
                  <button className="btn" onClick={evidencia} title="Lo agrega a tu ficha como «Caso sin guía» de este nivel">
                    <Save size={14} /> Guardarlo como evidencia
                  </button>
                )}
                <button className="btn" onClick={otroEjercicio} title={tieneDatosNuevos(original) ? 'Otro ejercicio del mismo tema, con otros datos. Lo que ya resolviste sigue contando.' : 'Otra vez, con las opciones en otro orden. Lo que ya resolviste sigue contando.'}>
                  <RotateCcw size={14} /> {tieneDatosNuevos(original) ? 'Otro con otros datos' : 'Intentarlo de nuevo'}
                </button>
                <button className="btn" onClick={volver}>
                  Volver a la lista
                </button>
              </div>
              {esIA && charla.length > 0 && <CharlaCaso e={e} charla={charla} setCharla={setCharla} soloLeer />}
            </div>
          )}
        </div>

        {fase !== 'resolver' && (
          <aside className="cv-ej-lado">
            <h4>
              <Lightbulb size={14} /> {fase === 'fin' ? 'Qué hiciste y para qué' : 'Explicación'}
            </h4>
            {fase === 'fin' ? (
              <>
                <p className="cv-pre">{e.explicacion}</p>
                <h5>Una respuesta correcta</h5>
                <Solucion c={e.check} />
                <PalabraPorPalabra e={e} texto={resp.t} />
              </>
            ) : esIA ? (
              <p className="cv-ayuda">La IA corrige con la pauta del ejercicio y te pregunta hasta que lo domines. Puedes preguntarle lo que quieras y terminar cuando quieras.</p>
            ) : (
              <>
                <p className="cv-ayuda">{e.pasos.length ? `Te guío en ${e.pasos.length} pasos. Cada paso lo escribes tú; al resolverlo, aquí queda para qué sirvió.` : 'Mira por qué cada opción está bien o mal.'}</p>
                {e.pasos.slice(0, paso).map((s, i) => (
                  <p key={i} className="cv-ej-explica">
                    <strong>Paso {i + 1}.</strong> {s.explica}
                  </p>
                ))}
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}

/* ───────────── Teoría y explicación palabra por palabra ───────────── */

/**
 * Las funciones o cláusulas que hacen falta, presentadas antes de empezar (José, 2 dic 2026): para qué
 * sirve cada una, cómo se escribe, qué va en cada lugar y un ejemplo con otros datos. No da la respuesta.
 */
function Teoria({ e }: { e: Ejercicio }) {
  const lista = useMemo(() => teoriaDe(e), [e])
  if (!lista.length) return null
  return (
    <div className="cv-ej-teoria">
      <strong>{lista.length === 1 ? 'Lo que vas a usar' : `Lo que vas a usar (${lista.length})`}</strong>
      {lista.map((x) => (
        <details key={x.lenguaje + x.nombre} className="cv-ej-teoria-item">
          <summary>
            <code>{x.nombre}</code>
            {x.ingles && x.ingles !== x.nombre ? <small> ({x.ingles})</small> : null} <span>{x.paraQue.charAt(0).toUpperCase() + x.paraQue.slice(1)}.</span>
          </summary>
          <div>
            <span className="cv-ej-teoria-et">Cómo se escribe</span> <code>{x.sintaxis}</code>
          </div>
          {x.args && x.args.length > 0 && (
            <ul>
              {x.args.map((a) => (
                <li key={a.nombre}>
                  <code>{a.nombre}</code>
                  {a.opcional ? <small> (opcional)</small> : null}: {a.que}
                </li>
              ))}
            </ul>
          )}
          <div>
            <span className="cv-ej-teoria-et">Ejemplo con otros datos</span> <code>{x.ejemplo}</code>
          </div>
          {x.ojo && (
            <div className="cv-ej-teoria-ojo">
              <span className="cv-ej-teoria-et">Ojo</span> {x.ojo}
            </div>
          )}
        </details>
      ))}
    </div>
  )
}

/** Tu respuesta explicada trozo por trozo: «pusiste X porque…». Si no escribiste nada, la respuesta modelo. */
function PalabraPorPalabra({ e, texto }: { e: Ejercicio; texto: string }) {
  const propio = texto.trim()
  const usado = esEscrito(e.check) ? propio || modeloDe(e.check) : ''
  const lineas = useMemo(() => (usado ? explicarRespuesta(e.check, usado, e.datos, e.tablas) : []), [e, usado])
  if (!lineas.length) return null
  return (
    <div className="cv-ej-palabras">
      <h5>{propio ? 'Tu respuesta, palabra por palabra' : 'La respuesta, palabra por palabra'}</h5>
      <pre className="cv-ej-sol">{usado}</pre>
      <ul>
        {lineas.map((l, i) => (
          <li key={i} style={{ marginLeft: l.nivel * 14 }}>
            Pusiste <code>{l.parte}</code> porque {l.porque}
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ───────────── Guía paso a paso ───────────── */

/** Se escribe (fórmula o consulta), no se elige. */
const esEscrito = (c: Comprobacion | undefined) => !!c && (c.tipo === 'formula' || c.tipo === 'sql')

/**
 * Lo que trae escrito un paso al empezar (José, 2 dic 2026: «cada paso trae lo del paso anterior»): lo
 * que escribiste en el último paso escrito que resolviste o, si se retomó desde una pausa, su forma modelo.
 * Así cada paso sigue desde el anterior y no se vuelve a escribir todo.
 */
function traeDelAnterior(e: Ejercicio, paso: number, tuyas: Map<number, string>): string {
  if (!esEscrito(e.pasos[paso]?.check)) return ''
  for (let k = paso - 1; k >= 0; k--) {
    const c = e.pasos[k].check
    if (!esEscrito(c)) continue
    // del mismo lenguaje (una fórmula no sigue desde una consulta)
    if (c.tipo !== e.pasos[paso].check.tipo) return ''
    return tuyas.get(k) ?? modeloDe(c)
  }
  return ''
}

function Guia({ e, paso, setPaso, alTerminar }: { e: Ejercicio; paso: number; setPaso: (n: number) => void; alTerminar: (textoFinal?: string) => void }) {
  const tuyas = useRef(new Map<number, string>())
  const conTexto = (k: number): Respuesta => {
    const base = vacia(e.pasos[k]?.check ?? e.check, `${claveDe(e)}-${k}`)
    const t = traeDelAnterior(e, k, tuyas.current)
    return t ? { ...base, t } : base
  }
  const [resp, setResp] = useState<Respuesta>(() => conTexto(paso))
  const [traido, setTraido] = useState(() => !!traeDelAnterior(e, paso, tuyas.current))
  const [res, setRes] = useState<ResultadoComprobacion | null>(null)
  const [pista, setPista] = useState(false)
  const [visto, setVisto] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    setResp(conTexto(paso))
    setTraido(!!traeDelAnterior(e, paso, tuyas.current))
    setRes(null)
    setPista(false)
    setVisto(false)
    // conTexto lee una referencia: no hace falta en las dependencias
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso, e])

  // Sin pasos (elegir u ordenar): se muestra la respuesta con el porqué de cada opción.
  if (!e.pasos.length)
    return (
      <div className="cv-ej-guia">
        <p>
          <strong>Te explico.</strong> Esta es la respuesta correcta y el porqué de cada opción:
        </p>
        <Solucion c={e.check} />
        <div className="cv-fila-botones">
          <button className="btn primario" onClick={() => alTerminar()}>
            Entendido
          </button>
        </div>
      </div>
    )

  const s = e.pasos[paso]
  const ultimo = paso === e.pasos.length - 1
  const probar = async () => {
    setOcupado(true)
    try {
      const r = await comprobar(s.check, resp, e.tablas)
      if (r.ok && esEscrito(s.check)) tuyas.current.set(paso, resp.t)
      setRes(r)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="cv-ej-guia">
      <ol className="cv-ej-pasos">
        {e.pasos.map((x, i) => (
          <li key={i} className={i < paso ? 'hecho' : i === paso ? 'actual' : ''}>
            {i < paso ? <Check size={13} /> : <span>{i + 1}</span>} {x.que}
          </li>
        ))}
      </ol>
      <p className="cv-niv-enunciado">
        <strong>Paso {paso + 1} de {e.pasos.length}.</strong> <ConCodigo t={s.que} />
      </p>
      {traido && <p className="cv-ayuda cv-ej-traido">Te dejé escrito lo del paso anterior: sigue desde ahí.</p>}
      <Responder c={s.check} r={resp} poner={setResp} semilla={`${claveDe(e)}-${paso}`} alEnter={() => void probar()} />
      <div className="cv-fila-botones">
        <button className="btn primario" onClick={() => void probar()} disabled={ocupado}>
          <Check size={14} /> Comprobar este paso
        </button>
        {s.pista && !pista && (
          <button className="btn" onClick={() => setPista(true)}>
            <Lightbulb size={14} /> Pista
          </button>
        )}
        {!visto && (
          <button className="btn" onClick={() => setVisto(true)}>
            Muéstrame cómo se hace
          </button>
        )}
      </div>
      {pista && s.pista && (
        <p className="cv-ej-pista">
          <Lightbulb size={14} /> <ConCodigo t={s.pista} />
        </p>
      )}
      {visto && (
        <div className="cv-ej-pista">
          Así se hace (escríbelo tú para seguir): <Solucion c={s.check} />
        </div>
      )}
      {res && <Aviso r={res} />}
      {res?.ok && (
        <div className="cv-ej-explica bien">
          <strong>Para qué sirve:</strong> {s.explica}
          <div className="cv-fila-botones">
            <button className="btn primario" onClick={() => (ultimo ? alTerminar(tuyas.current.get(paso)) : setPaso(paso + 1))}>
              {ultimo ? 'Terminar y ver la explicación completa' : 'Siguiente paso'} <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
      {res?.tuyo && <Resultado r={res.tuyo} titulo="Tu resultado" />}
      {res && !res.ok && res.esperado && <Resultado r={res.esperado} titulo="Resultado esperado en este paso" />}
    </div>
  )
}

/* ───────────── Conversación de un caso con la IA ───────────── */

function CharlaCaso({ e, charla, setCharla, alTerminar, soloLeer }: { e: Ejercicio; charla: { de: 'yo' | 'ia'; texto: string }[]; setCharla: (c: { de: 'yo' | 'ia'; texto: string }[]) => void; alTerminar?: () => void; soloLeer?: boolean }) {
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [entendido, setEntendido] = useState(false)

  const mandar = async () => {
    if (!texto.trim()) return
    const nueva = [...charla, { de: 'yo' as const, texto: texto.trim() }]
    setCharla(nueva)
    setTexto('')
    setOcupado(true)
    setError('')
    try {
      const { veredicto, resto } = leerVeredicto(await pedirIA(instruccionSeguimiento(e, nueva), { esfuerzo: 'medium' }))
      if (veredicto === 'ENTENDIDO') setEntendido(true)
      const con = [...nueva, { de: 'ia' as const, texto: resto }]
      setCharla(con)
      guardarProgreso(e.id, (p) => ({ ...p, charla: con }))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="cv-ej-charla">
      {!charla.length && !soloLeer && (
        <div className="cv-ej-aviso mal">
          <Sparkles size={16} />
          <div>
            Este caso lo corrige la IA (necesitas haber entrado a tu cuenta en Archivo › Nube). Si no puedes usarla ahora, mira la respuesta modelo al costado y termina.
            <div className="cv-fila-botones">
              <button className="btn btn-sm" onClick={alTerminar}>
                Ver la respuesta modelo y terminar
              </button>
            </div>
          </div>
        </div>
      )}
      {charla.map((m, i) => (
        <div key={i} className={`cv-ej-msj ${m.de}`}>
          <strong>{m.de === 'yo' ? 'Tú' : 'Tutor'}</strong>
          <p className="cv-pre">{m.texto}</p>
        </div>
      ))}
      {!soloLeer && charla.length > 0 && (
        <>
          {entendido && <p className="cv-ej-explica bien">Ya demostraste que lo dominas. Puedes seguir preguntando o terminar.</p>}
          <textarea rows={4} value={texto} onChange={(x) => setTexto(x.target.value)} placeholder="Responde la pregunta del tutor o pregúntale lo que quieras…" aria-label="Tu mensaje" />
          <div className="cv-fila-botones">
            <button className="btn primario" onClick={() => void mandar()} disabled={ocupado || !texto.trim()}>
              <Send size={14} /> Enviar
            </button>
            <button className="btn" onClick={alTerminar} disabled={ocupado}>
              Terminar
            </button>
          </div>
          {ocupado && <p className="cv-ayuda">El tutor está escribiendo…</p>}
          {error && <Aviso r={{ ok: false, mensaje: error }} />}
        </>
      )}
    </div>
  )
}

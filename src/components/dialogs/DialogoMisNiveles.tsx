import { useEffect, useMemo, useState } from 'react'
import { Award, BookMarked, ChevronDown, ChevronRight, ClipboardCheck, Download, Dumbbell, ExternalLink, Link2, ListChecks, Plus, Printer, Scale, Trash2 } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { caraDestino } from './util'
import { getStore, rutaDeCara, useStore } from '../../store/useStore'
import { uid } from '../../lib/ids'
import { descargar } from '../../lib/archivos'
import { imprimirHTML } from '../../lib/export/imprimir'
import { BANCO, bancoDe, plantilla, PLANTILLAS } from '../../lib/nivelesBanco'
import {
  bancoDePrueba,
  constanciaHTML,
  DESCRIPCION_NIVEL,
  ENERGIAS,
  ESTADOS_TEORIA,
  estadoBloque,
  fechaCorta,
  fichaDesdePlantilla,
  fichaEnBlanco,
  fichasValidas,
  NIVELES,
  POR_NIVEL,
  REGLAS_FABRICA,
  reglasDe,
  resumenFicha,
  teoriaPorRevisar,
  textoProtocolo,
  TIPOS_EVIDENCIA,
} from '../../lib/niveles'
import { PruebaNivel, reloj, RevisionRespuestas } from './PruebaNivel'
import { PestanaEjercicios } from './Ejercicios'
import { avanceFicha, ejerciciosDe, progresosValidos } from '../../lib/ejercicios'
import type { BloqueNivel, EvidenciaNivel, FichaNivel, ReglasNiveles, TipoEvidencia, TipoFicha } from '../../types'

type Pestana = 'fichas' | 'ejercicios' | 'prueba' | 'constancia' | 'reglas'

const lista = () => fichasValidas(getStore().biblioteca.meta.misNiveles)
const guardarLista = (l: FichaNivel[]) => getStore().setMeta({ misNiveles: l })
/** Cambia una ficha (siempre sobre lo último guardado, nunca sobre una copia vieja). */
const cambiarFicha = (id: string, fn: (f: FichaNivel) => FichaNivel) => guardarLista(lista().map((f) => (f.id === id ? { ...fn(f), actualizado: Date.now() } : f)))
const cambiarBloque = (fid: string, bid: string, fn: (b: BloqueNivel) => BloqueNivel) => cambiarFicha(fid, (f) => ({ ...f, bloques: f.bloques.map((b) => (b.id === bid ? fn(b) : b)) }))

const aFechaInput = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** «2026-12-02» → mediodía local de ese día (así no cambia de día por la zona horaria). */
const deFechaInput = (s: string) => {
  const [a, m, d] = s.split('-').map(Number)
  return a && m && d ? new Date(a, m - 1, d, 12).getTime() : NaN
}

const tituloCara = (id?: string) => {
  if (!id) return ''
  const b = getStore().biblioteca
  if (!b.caras[id]) return ''
  const r = rutaDeCara(b, id)
  return [r.cuaderno?.titulo, r.hoja?.titulo, b.caras[id].titulo].filter(Boolean).join(' › ')
}

/** Botón que pide un segundo clic para borrar (nada se borra con un clic perdido). */
function BotonBorrar({ etiqueta, alBorrar, texto }: { etiqueta: string; alBorrar: () => void; texto?: string }) {
  const [seguro, setSeguro] = useState(false)
  useEffect(() => {
    if (!seguro) return
    const t = setTimeout(() => setSeguro(false), 4000)
    return () => clearTimeout(t)
  }, [seguro])
  return seguro ? (
    <button className="btn btn-sm peligro" onClick={alBorrar}>
      ¿Seguro? Sí, eliminar
    </button>
  ) : (
    <button className={texto ? 'btn btn-sm' : 'btn-icono'} title={etiqueta} aria-label={etiqueta} onClick={() => setSeguro(true)}>
      <Trash2 size={14} />
      {texto}
    </button>
  )
}

export function DialogoMisNiveles({ pestana: inicial }: { pestana?: Pestana }) {
  const crudo = useStore((s) => s.biblioteca.meta.misNiveles)
  const fichas = useMemo(() => fichasValidas(crudo), [crudo])
  const reglasCrudas = useStore((s) => s.biblioteca.meta.reglasNiveles)
  const reglas = useMemo(() => reglasDe(reglasCrudas), [reglasCrudas])
  const [pestana, setPestana] = useState<Pestana>(inicial ?? 'fichas')
  const [sel, setSel] = useState<string | null>(null)
  const [bancoPrueba, setBancoPrueba] = useState<string | undefined>()
  const [fichaEj, setFichaEj] = useState<string | undefined>()
  const actual = fichas.find((f) => f.id === sel) ?? fichas[0]

  return (
    <Modal titulo="Mis niveles" icono={<Award size={18} />} ancho={980} pie={<button className="btn" onClick={() => getStore().cerrarDialogo()}>Cerrar</button>}>
      <div className="cv-pestanas" role="tablist">
        {(
          [
            ['fichas', `Mis fichas (${fichas.length})`, <ListChecks size={14} key="f" />],
            ['ejercicios', 'Ejercicios', <Dumbbell size={14} key="e" />],
            ['prueba', 'Prueba de nivel', <ClipboardCheck size={14} key="p" />],
            ['constancia', 'Constancia', <Award size={14} key="c" />],
            ['reglas', 'Reglas y fuentes', <Scale size={14} key="r" />],
          ] as const
        ).map(([id, nombre, ic]) => (
          <button key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? 'on' : ''} onClick={() => setPestana(id)}>
            {ic} {nombre}
          </button>
        ))}
      </div>

      {pestana === 'fichas' && (
        <div className="cv-niv-fichas">
          <ListaFichas fichas={fichas} reglas={reglas} actual={actual?.id} elegir={setSel} />
          {actual ? (
            <DetalleFicha
              key={actual.id}
              ficha={actual}
              reglas={reglas}
              hacerPrueba={(b) => {
                setBancoPrueba(b)
                setPestana('prueba')
              }}
              practicar={(f) => {
                setFichaEj(f)
                setPestana('ejercicios')
              }}
            />
          ) : (
            <div className="cv-vacio">Agrega tu primera ficha: elige una herramienta (Excel, Power BI, SQL…) o un tema de teoría.</div>
          )}
        </div>
      )}

      {pestana === 'ejercicios' && <PestanaEjercicios key={fichaEj ?? 'ej'} fichaInicial={fichaEj ?? actual?.plantilla} />}

      {pestana === 'prueba' && (
        <PruebaNivel
          key={bancoPrueba ?? 'prueba'}
          reglas={reglas}
          bancoInicial={bancoPrueba}
          alGuardar={(id) => {
            setSel(id)
          }}
        />
      )}

      {pestana === 'constancia' && <Constancia fichas={fichas} reglas={reglas} />}

      {pestana === 'reglas' && <Reglas reglas={reglas} />}
    </Modal>
  )
}

/* ───────────── Lista de fichas ───────────── */

function ListaFichas({ fichas, reglas, actual, elegir }: { fichas: FichaNivel[]; reglas: ReglasNiveles; actual?: string; elegir: (id: string) => void }) {
  const [agregando, setAgregando] = useState(fichas.length === 0)
  const [tipo, setTipo] = useState<TipoFicha>('herramienta')
  const [nombre, setNombre] = useState('')
  const usadas = new Set(fichas.map((f) => f.plantilla).filter(Boolean))

  const agregar = (f: FichaNivel | null) => {
    if (!f) return
    guardarLista([...lista(), f])
    elegir(f.id)
    setAgregando(false)
    setNombre('')
  }

  return (
    <aside className="cv-niv-lista">
      <ul>
        {fichas.map((f) => (
          <li key={f.id}>
            <button className={f.id === actual ? 'on' : ''} onClick={() => elegir(f.id)}>
              <strong>{f.nombre}</strong>
              <span>{resumenFicha(f, reglas)}</span>
            </button>
          </li>
        ))}
      </ul>
      {!agregando ? (
        <button className="btn btn-sm" onClick={() => setAgregando(true)}>
          <Plus size={14} /> Agregar ficha
        </button>
      ) : (
        <div className="cv-niv-agregar">
          <span className="cv-ayuda">Desde un temario</span>
          {PLANTILLAS.map((p) => (
            <button key={p.id} className="btn btn-sm" onClick={() => agregar(fichaDesdePlantilla(p.id))} title={p.referencia}>
              {p.nombre}
              {usadas.has(p.id) ? ' (otra)' : ''}
            </button>
          ))}
          <span className="cv-ayuda">En blanco</span>
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoFicha)} aria-label="Tipo de ficha">
            <option value="herramienta">Herramienta (por niveles)</option>
            <option value="teoria">Teoría (conocimientos concretos)</option>
          </select>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre (p. ej., Oracle HCM)" aria-label="Nombre de la ficha" onKeyDown={(e) => e.key === 'Enter' && agregar(fichaEnBlanco(tipo, nombre))} />
          <div className="cv-fila-botones">
            <button className="btn btn-sm primario" onClick={() => agregar(fichaEnBlanco(tipo, nombre))}>
              Crear
            </button>
            {fichas.length > 0 && (
              <button className="btn btn-sm" onClick={() => setAgregando(false)}>
                Cancelar
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}

/* ───────────── Detalle de una ficha ───────────── */

function DetalleFicha({ ficha, reglas, hacerPrueba, practicar }: { ficha: FichaNivel; reglas: ReglasNiveles; hacerPrueba: (banco: string) => void; practicar: (ficha: string) => void }) {
  const [nombre, setNombre] = useState(ficha.nombre)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [nuevaEv, setNuevaEv] = useState<string | null>(null)
  const ref = plantilla(ficha.plantilla)
  const banco = bancoDe(ficha.plantilla)

  return (
    <section className="cv-niv-detalle">
      <div className="cv-niv-detalle-cab">
        <input
          className="cv-niv-nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={() => nombre.trim() && nombre !== ficha.nombre && cambiarFicha(ficha.id, (f) => ({ ...f, nombre: nombre.trim() }))}
          aria-label="Nombre de la ficha"
        />
        {ficha.plantilla && ejerciciosDe(ficha.plantilla).length > 0 && (
          <button className="btn btn-sm primario" onClick={() => practicar(ficha.plantilla as string)}>
            <Dumbbell size={14} /> Ejercicios ({ejerciciosDe(ficha.plantilla).length})
          </button>
        )}
        {banco && (
          <button className="btn btn-sm" onClick={() => hacerPrueba(banco.id)}>
            <ClipboardCheck size={14} /> Hacer la prueba
          </button>
        )}
        <BotonBorrar etiqueta="Eliminar la ficha" texto=" Eliminar ficha" alBorrar={() => guardarLista(lista().filter((f) => f.id !== ficha.id))} />
      </div>
      <p className="cv-ayuda">
        {ficha.tipo === 'teoria' ? 'Teoría: se registran conocimientos concretos, no niveles.' : 'Herramienta: cada bloque tiene su propio nivel.'}
        {ref ? ` Temario: ${ref.referencia}` : ''}
      </p>

      {ficha.tipo === 'herramienta' ? (
        <BloquesHerramienta ficha={ficha} reglas={reglas} abierto={abierto} setAbierto={setAbierto} agregarEvidencia={(bid) => setNuevaEv(bid)} practicar={() => ficha.plantilla && practicar(ficha.plantilla)} />
      ) : (
        <BloquesTeoria ficha={ficha} reglas={reglas} />
      )}

      <h4 className="cv-niv-subtitulo">
        Evidencias ({ficha.evidencias.length})
        {nuevaEv === null && (
          <button className="btn btn-sm" onClick={() => setNuevaEv('')}>
            <Plus size={14} /> Agregar evidencia
          </button>
        )}
      </h4>
      {nuevaEv !== null && <FormEvidencia key={nuevaEv} ficha={ficha} reglas={reglas} bloqueInicial={nuevaEv} cerrar={() => setNuevaEv(null)} />}
      <ListaEvidencias ficha={ficha} reglas={reglas} />
    </section>
  )
}

function BloquesHerramienta({ ficha, reglas, abierto, setAbierto, agregarEvidencia, practicar }: { ficha: FichaNivel; reglas: ReglasNiveles; abierto: string | null; setAbierto: (id: string | null) => void; agregarEvidencia: (bloqueId: string) => void; practicar: () => void }) {
  const progCrudo = useStore((s) => s.biblioteca.meta.progresoEjercicios)
  const avance = useMemo(() => (ficha.plantilla ? avanceFicha(ficha.plantilla, progresosValidos(progCrudo)) : null), [ficha.plantilla, progCrudo])
  const ref = plantilla(ficha.plantilla)
  const nivelDe = (b: BloqueNivel) => ref?.bloques.find((x) => x.clave === b.clave)?.nivel ?? 0
  const ejDe = (b: BloqueNivel) => (ficha.plantilla && b.clave ? ejerciciosDe(ficha.plantilla).filter((e) => e.bloque === b.clave).length : 0)
  const bandas = [1, 2, 3, 4, 5, 0].map((n) => ({ n, bloques: ficha.bloques.filter((b) => nivelDe(b) === n) })).filter((x) => x.bloques.length || (x.n && avance?.porNivel[x.n]))
  return (
    <>
      <table className="cv-niv-tabla bloques">
        <thead>
          <tr>
            <th style={{ width: '34%' }}>Bloque</th>
            <th style={{ width: '14%' }}>Nivel</th>
            <th style={{ width: '13%' }}>Meta</th>
            <th>Para el siguiente te falta</th>
          </tr>
        </thead>
        <tbody>
          {bandas.map(({ n, bloques }) => [
            <tr key={`banda-${n}`} className="cv-niv-banda">
              <td colSpan={4}>
                {n ? <span className={`cv-niv-badge n${n}`}>{NIVELES[n]}</span> : <strong>Otros bloques</strong>}
                {n ? <span className="cv-ayuda"> {DESCRIPCION_NIVEL[n]}</span> : null}
                {n && avance?.porNivel[n] ? (
                  <button className="btn btn-sm" onClick={practicar} title="Abre los ejercicios de esta herramienta">
                    <Dumbbell size={13} /> {avance.porNivel[n].total} ejercicios · {avance.porNivel[n].solo} resueltos solo
                  </button>
                ) : null}
              </td>
            </tr>,
            ...bloques.map((b) => {
            const st = estadoBloque(ficha, b, reglas)
            const abiertoAqui = abierto === b.id
            const enlazadas = ficha.evidencias.filter((e) => e.bloqueId === b.id).length
            return (
              <tr key={b.id} className={abiertoAqui ? 'abierto' : ''}>
                <td>
                  <button className="cv-niv-bloque" onClick={() => setAbierto(abiertoAqui ? null : b.id)} aria-expanded={abiertoAqui}>
                    {abiertoAqui ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    {b.nombre}
                  </button>
                  {abiertoAqui && (
                    <div className="cv-niv-bloque-edit">
                      <input defaultValue={b.nombre} aria-label="Nombre del bloque" onBlur={(e) => e.target.value.trim() && e.target.value !== b.nombre && cambiarBloque(ficha.id, b.id, (x) => ({ ...x, nombre: e.target.value.trim() }))} />
                      <textarea defaultValue={b.temas ?? ''} rows={2} placeholder="Qué entra en este bloque" aria-label="Temas del bloque" onBlur={(e) => e.target.value !== (b.temas ?? '') && cambiarBloque(ficha.id, b.id, (x) => ({ ...x, temas: e.target.value }))} />
                      <div className="cv-fila-botones">
                        <button className="btn btn-sm" onClick={() => agregarEvidencia(b.id)}>
                          <Plus size={14} /> Evidencia para este bloque
                        </button>
                        {enlazadas ? (
                          <span className="cv-ayuda">Tiene {enlazadas} evidencias; para quitar el bloque, bórralas o pásalas a otro.</span>
                        ) : (
                          <BotonBorrar etiqueta="Quitar el bloque" texto=" Quitar bloque" alBorrar={() => cambiarFicha(ficha.id, (f) => ({ ...f, bloques: f.bloques.filter((x) => x.id !== b.id) }))} />
                        )}
                      </div>
                    </div>
                  )}
                  {!abiertoAqui && b.temas && <small className="cv-ayuda cv-niv-temas">{b.temas}</small>}
                  {!abiertoAqui && ejDe(b) > 0 && <small className="cv-ayuda cv-niv-temas">{ejDe(b)} {ejDe(b) === 1 ? 'ejercicio' : 'ejercicios'} para practicar</small>}
                </td>
                <td>
                  <span className={`cv-niv-badge n${st.nivel}`}>{NIVELES[st.nivel]}</span>
                  {st.porRevisar && <span className="cv-niv-revisar">Por revisar</span>}
                </td>
                <td>
                  <select value={b.meta ?? 0} onChange={(e) => cambiarBloque(ficha.id, b.id, (x) => ({ ...x, meta: Number(e.target.value) || undefined }))} aria-label={`Meta de ${b.nombre}`}>
                    <option value={0}>Sin meta</option>
                    {NIVELES.slice(1).map((n, i) => (
                      <option key={n} value={i + 1}>
                        {n}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="cv-niv-faltan">
                  {st.siguiente ? (
                    <>
                      <strong>{NIVELES[st.siguiente.nivel]}:</strong> {st.siguiente.faltan.join('; ')}.
                    </>
                  ) : (
                    'Nada: llegaste a Dominio.'
                  )}
                </td>
              </tr>
            )
          }),
          ])}
          {ref?.certificacion && (
            <tr className="cv-niv-banda">
              <td colSpan={4}>
                <span className="cv-niv-badge n5">Profesional (certificación)</span>
                <span className="cv-ayuda"> Rindes como alguien con la certificación oficial. Meta: {ref.certificacion} Se acredita subiendo el certificado como evidencia.</span>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="cv-fila-botones">
        <button className="btn btn-sm" onClick={() => cambiarFicha(ficha.id, (f) => ({ ...f, bloques: [...f.bloques, { id: uid('bl'), nombre: `Bloque ${f.bloques.length + 1}` }] }))}>
          <Plus size={14} /> Agregar bloque
        </button>
        <details className="cv-niv-que">
          <summary>¿Qué pide cada nivel?</summary>
          <ol>
            {DESCRIPCION_NIVEL.slice(1).map((d, i) => (
              <li key={i}>
                <strong>{NIVELES[i + 1]}:</strong> {d}
              </li>
            ))}
          </ol>
          <p className="cv-ayuda">{textoProtocolo(reglas)}</p>
        </details>
      </div>
    </>
  )
}

function BloquesTeoria({ ficha, reglas }: { ficha: FichaNivel; reglas: ReglasNiveles }) {
  const caraActiva = useStore((s) => s.ui.caraActivaId)
  return (
    <>
      <p className="cv-aviso">
        La ley cambia. Lo que sabes de un tema vale según la norma vigente cuando la revisaste. Por eso cada bloque guarda la fuente y la fecha en que la revisaste; pasados {Math.round(reglas.diasVigencia / 30)} meses aparece «Revisa si cambió». En la constancia sale «conocimientos concretos de…», no un nivel.
      </p>
      {ficha.bloques.map((b) => {
        const rev = teoriaPorRevisar(b, reglas)
        return (
          <fieldset key={b.id} className="cv-opciones cv-niv-teoria">
            <legend>
              <input defaultValue={b.nombre} aria-label="Nombre del bloque" onBlur={(e) => e.target.value.trim() && e.target.value !== b.nombre && cambiarBloque(ficha.id, b.id, (x) => ({ ...x, nombre: e.target.value.trim() }))} />
            </legend>
            <div className="cv-fila-campos">
              <Campo etiqueta="Fuente (norma, artículo, libro)">
                <input defaultValue={b.fuente ?? ''} placeholder="p. ej., D. S. 001-97-TR, art. 2" onBlur={(e) => e.target.value !== (b.fuente ?? '') && cambiarBloque(ficha.id, b.id, (x) => ({ ...x, fuente: e.target.value }))} />
              </Campo>
              <Campo etiqueta="Revisada el">
                <div className="cv-fila-botones">
                  <input type="date" value={b.revisadoEl ? aFechaInput(b.revisadoEl) : ''} onChange={(e) => cambiarBloque(ficha.id, b.id, (x) => ({ ...x, revisadoEl: Number.isFinite(deFechaInput(e.target.value)) ? deFechaInput(e.target.value) : undefined }))} />
                  <button className="btn btn-sm" onClick={() => cambiarBloque(ficha.id, b.id, (x) => ({ ...x, revisadoEl: Date.now() }))}>
                    Hoy
                  </button>
                </div>
              </Campo>
            </div>
            {rev !== 'al-dia' && <p className="cv-niv-revisar">{rev === 'sin-fecha' ? 'Anota cuándo revisaste la fuente.' : 'Revisa si la norma cambió.'}</p>}
            <ul className="cv-niv-filas">
              {(b.filas ?? []).map((x) => (
                <li key={x.id}>
                  <input
                    defaultValue={x.texto}
                    aria-label="Conocimiento"
                    placeholder="Un conocimiento concreto"
                    onBlur={(e) => e.target.value !== x.texto && cambiarBloque(ficha.id, b.id, (bb) => ({ ...bb, filas: (bb.filas ?? []).map((y) => (y.id === x.id ? { ...y, texto: e.target.value } : y)) }))}
                  />
                  <select value={x.estado} onChange={(e) => cambiarBloque(ficha.id, b.id, (bb) => ({ ...bb, filas: (bb.filas ?? []).map((y) => (y.id === x.id ? { ...y, estado: Number(e.target.value) } : y)) }))} aria-label="Hasta dónde llegas" title={ESTADOS_TEORIA[x.estado]?.que}>
                    {ESTADOS_TEORIA.map((s, i) => (
                      <option key={s.nombre} value={i}>
                        {s.nombre}
                      </option>
                    ))}
                  </select>
                  {x.caraId && tituloCara(x.caraId) ? (
                    <button className="btn-icono" title={`Ir a ${tituloCara(x.caraId)}`} aria-label="Ir a la cara" onClick={() => irACara(x.caraId!)}>
                      <ExternalLink size={14} />
                    </button>
                  ) : (
                    <button
                      className="btn-icono"
                      disabled={!caraActiva}
                      title={caraActiva ? `Vincular con la cara abierta (${tituloCara(caraActiva)})` : 'Abre una cara para vincularla'}
                      aria-label="Vincular con la cara abierta"
                      onClick={() => caraActiva && cambiarBloque(ficha.id, b.id, (bb) => ({ ...bb, filas: (bb.filas ?? []).map((y) => (y.id === x.id ? { ...y, caraId: caraActiva } : y)) }))}
                    >
                      <Link2 size={14} />
                    </button>
                  )}
                  <BotonBorrar etiqueta="Quitar" alBorrar={() => cambiarBloque(ficha.id, b.id, (bb) => ({ ...bb, filas: (bb.filas ?? []).filter((y) => y.id !== x.id) }))} />
                </li>
              ))}
            </ul>
            <div className="cv-fila-botones">
              <button className="btn btn-sm" onClick={() => cambiarBloque(ficha.id, b.id, (bb) => ({ ...bb, filas: [...(bb.filas ?? []), { id: uid('co'), texto: '', estado: 0 }] }))}>
                <Plus size={14} /> Conocimiento
              </button>
              {!(b.filas ?? []).length && !ficha.evidencias.some((e) => e.bloqueId === b.id) && <BotonBorrar etiqueta="Quitar el bloque" texto=" Quitar bloque" alBorrar={() => cambiarFicha(ficha.id, (f) => ({ ...f, bloques: f.bloques.filter((x) => x.id !== b.id) }))} />}
            </div>
          </fieldset>
        )
      })}
      <div className="cv-fila-botones">
        <button className="btn btn-sm" onClick={() => cambiarFicha(ficha.id, (f) => ({ ...f, bloques: [...f.bloques, { id: uid('bl'), nombre: `Bloque ${f.bloques.length + 1}`, filas: [] }] }))}>
          <Plus size={14} /> Agregar bloque
        </button>
        <details className="cv-niv-que">
          <summary>¿Qué significa cada estado?</summary>
          <EstadosTeoria />
        </details>
      </div>
    </>
  )
}

function irACara(caraId: string) {
  const st = getStore()
  if (!st.biblioteca.caras[caraId]) {
    st.avisar('Esa cara ya no existe.', 'error')
    return
  }
  st.cerrarDialogo()
  st.irA(caraId)
}

/* ───────────── Evidencias ───────────── */

const TIPOS_A_MANO = (Object.keys(TIPOS_EVIDENCIA) as TipoEvidencia[]).filter((t) => t !== 'prueba')

function FormEvidencia({ ficha, reglas, bloqueInicial, cerrar }: { ficha: FichaNivel; reglas: ReglasNiveles; bloqueInicial: string; cerrar: () => void }) {
  const teoria = ficha.tipo === 'teoria'
  const [tipo, setTipo] = useState<TipoEvidencia>(teoria ? 'curso' : 'caso')
  const [nivel, setNivel] = useState(1)
  const [bloqueId, setBloqueId] = useState(bloqueInicial)
  const [fecha, setFecha] = useState(aFechaInput(Date.now()))
  const [aprobada, setAprobada] = useState(true)
  const [porcentaje, setPorcentaje] = useState('')
  const [detalle, setDetalle] = useState('')
  const [enlace, setEnlace] = useState('')
  const caraActiva = caraDestino()
  const [conCara, setConCara] = useState(false)
  const historial = useStore((s) => s.biblioteca.meta.historialCuestionarios)

  const pct = porcentaje.trim() === '' ? undefined : Number(porcentaje.replace(',', '.'))
  const pctValido = pct === undefined || (Number.isFinite(pct) && pct >= 0 && pct <= 100)
  const t = deFechaInput(fecha)
  const enlaceValido = !enlace.trim() || /^https?:\/\/\S+$/i.test(enlace.trim())
  const valido = Number.isFinite(t) && pctValido && enlaceValido && (detalle.trim() || enlace.trim())

  const guardar = () => {
    if (!valido) return
    const e: EvidenciaNivel = {
      id: uid('ev'),
      tipo,
      fecha: t,
      nivel: teoria ? 1 : nivel,
      aprobada: tipo === 'cuestionario' && pct !== undefined ? pct >= reglas.umbral : aprobada,
      detalle: detalle.trim(),
      ...(bloqueId ? { bloqueId } : {}),
      ...(pct !== undefined ? { porcentaje: pct } : {}),
      ...(enlace.trim() ? { enlace: enlace.trim() } : {}),
      ...(conCara && caraActiva ? { caraId: caraActiva } : {}),
    }
    cambiarFicha(ficha.id, (f) => ({ ...f, evidencias: [e, ...f.evidencias] }))
    getStore().avisar('Evidencia guardada')
    cerrar()
  }

  return (
    <div className="cv-niv-form">
      <div className="cv-fila-campos">
        <Campo etiqueta="Tipo">
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoEvidencia)}>
            {TIPOS_A_MANO.map((x) => (
              <option key={x} value={x}>
                {TIPOS_EVIDENCIA[x].nombre}
              </option>
            ))}
          </select>
        </Campo>
        {!teoria && (
          <Campo etiqueta="Nivel que demuestra">
            <select value={nivel} onChange={(e) => setNivel(Number(e.target.value))}>
              {NIVELES.slice(1).map((n, i) => (
                <option key={n} value={i + 1}>
                  {n}
                </option>
              ))}
            </select>
          </Campo>
        )}
        <Campo etiqueta="Bloque">
          <select value={bloqueId} onChange={(e) => setBloqueId(e.target.value)}>
            <option value="">{teoria ? 'Todo el tema' : 'Toda la herramienta'}</option>
            {ficha.bloques.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Fecha">
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </Campo>
      </div>
      <p className="cv-ayuda">{TIPOS_EVIDENCIA[tipo].ayuda}</p>
      {tipo === 'cuestionario' && (historial?.length ?? 0) > 0 && (
        <Campo etiqueta="Tomar de mis Cuestionarios con IA (opcional)">
          <select
            value=""
            onChange={(e) => {
              const r = historial?.find((x) => x.id === e.target.value)
              if (!r) return
              setPorcentaje(String(Math.round((r.nota / 20) * 100)))
              setFecha(aFechaInput(r.fecha))
              setDetalle(`${r.titulo} (${r.alcance}), nota ${r.nota}/20`)
            }}
          >
            <option value="">Elegir…</option>
            {historial!.slice(0, 40).map((r) => (
              <option key={r.id} value={r.id}>
                {fechaCorta(r.fecha)} · {r.titulo} · {r.nota}/20
              </option>
            ))}
          </select>
        </Campo>
      )}
      <div className="cv-fila-campos">
        {tipo === 'cuestionario' ? (
          <Campo etiqueta={`Porcentaje (aprueba con ${reglas.umbral} %)`}>
            <input inputMode="decimal" value={porcentaje} onChange={(e) => setPorcentaje(e.target.value)} placeholder="p. ej., 85" aria-invalid={!pctValido} />
          </Campo>
        ) : (
          <label className="cv-check cv-niv-aprobada">
            <input type="checkbox" checked={aprobada} onChange={(e) => setAprobada(e.target.checked)} />
            {tipo === 'caso' ? 'Lo resolví bien, sin mirar la solución' : tipo === 'explicacion' ? 'Me salió completa, sin mirar' : tipo === 'curso' ? 'Lo terminé' : 'Fue aceptado o aprobado'}
          </label>
        )}
        <Campo etiqueta="Enlace (opcional)">
          <input value={enlace} onChange={(e) => setEnlace(e.target.value)} placeholder="https://…" aria-invalid={!enlaceValido} />
        </Campo>
      </div>
      <Campo etiqueta="Qué hiciste">
        <textarea rows={2} value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="p. ej., Ejercicio 14 de SQL (LEFT JOIN con la fecha en el ON), sin mirar la solución." />
      </Campo>
      <div className="cv-fila-botones">
        <label className="cv-check">
          <input type="checkbox" checked={conCara} disabled={!caraActiva} onChange={(e) => setConCara(e.target.checked)} />
          {caraActiva ? `Vincular con la cara abierta (${tituloCara(caraActiva)})` : 'Abre una cara para vincularla'}
        </label>
        <span style={{ flex: 1 }} />
        <button className="btn btn-sm" onClick={cerrar}>
          Cancelar
        </button>
        <button className="btn btn-sm primario" onClick={guardar} disabled={!valido} title={valido ? '' : 'Escribe qué hiciste o pon un enlace; revisa la fecha y el porcentaje'}>
          Guardar evidencia
        </button>
      </div>
    </div>
  )
}

function ListaEvidencias({ ficha, reglas }: { ficha: FichaNivel; reglas: ReglasNiveles }) {
  const [verPrueba, setVerPrueba] = useState<string | null>(null)
  if (!ficha.evidencias.length) return <p className="cv-vacio">Sin evidencias todavía. Una prueba, un caso resuelto o una explicación cuentan.</p>
  const bloque = (id?: string) => (id ? (ficha.bloques.find((b) => b.id === id)?.nombre ?? 'Bloque quitado') : ficha.tipo === 'teoria' ? 'Todo el tema' : 'Toda la herramienta')
  const orden = [...ficha.evidencias].sort((a, z) => z.fecha - a.fecha)
  return (
    <ul className="cv-niv-evidencias">
      {orden.map((e) => {
        const bancoTodo = e.prueba ? bancoDe(e.prueba.banco) : undefined
        const banco = bancoTodo && bancoDePrueba(bancoTodo, e.prueba?.sel)
        const aprobada = e.tipo === 'cuestionario' && e.porcentaje !== undefined ? e.porcentaje >= reglas.umbral : e.aprobada
        return (
          <li key={e.id}>
            <div className="cv-niv-ev-cab">
              <span className="cv-niv-tipo">{TIPOS_EVIDENCIA[e.tipo].nombre}</span>
              <span>{fechaCorta(e.fecha)}</span>
              {ficha.tipo === 'herramienta' && e.tipo !== 'curso' && <span>{e.prueba ? `Lectura: ${e.prueba.nivelGeneral ? NIVELES[e.prueba.nivelGeneral] : 'por debajo de Básico'}` : NIVELES[e.nivel]}</span>}
              {!e.prueba && <span>{bloque(e.bloqueId)}</span>}
              {e.porcentaje !== undefined && <span>{Math.round(e.porcentaje)} %{e.prueba ? ' del total' : ''}</span>}
              <span className={aprobada ? 'cv-niv-ok' : 'cv-niv-no'}>{aprobada ? (e.tipo === 'curso' ? 'Terminado' : 'Aprobada') : 'No aprobada'}</span>
              <span style={{ flex: 1 }} />
              {e.enlace && /^https?:\/\//i.test(e.enlace) && (
                <a className="btn-icono" href={e.enlace} target="_blank" rel="noopener noreferrer" title={e.enlace} aria-label="Abrir el enlace">
                  <ExternalLink size={14} />
                </a>
              )}
              {e.caraId && tituloCara(e.caraId) && (
                <button className="btn-icono" title={`Ir a ${tituloCara(e.caraId)}`} aria-label="Ir a la cara" onClick={() => irACara(e.caraId!)}>
                  <BookMarked size={14} />
                </button>
              )}
              <BotonBorrar etiqueta="Eliminar la evidencia" alBorrar={() => cambiarFicha(ficha.id, (f) => ({ ...f, evidencias: f.evidencias.filter((x) => x.id !== e.id) }))} />
            </div>
            {e.detalle && <p>{e.detalle}</p>}
            {e.prueba && (
              <p className="cv-ayuda">
                {reloj(e.prueba.segundos)} en total
                {e.prueba.disposicion?.energia ? ` · llegó ${ENERGIAS[e.prueba.disposicion.energia].toLowerCase()}` : ''}
                {' · '}
                {Object.entries(e.prueba.porBloque)
                  .map(([clave, n]) => `${ficha.bloques.find((b) => b.clave === clave)?.nombre ?? clave}: ${n ? NIVELES[n] : '—'}`)
                  .join(' · ')}
                {banco && (
                  <>
                    {' · '}
                    <button className="btn-link" onClick={() => setVerPrueba(verPrueba === e.id ? null : e.id)}>
                      {verPrueba === e.id ? 'Ocultar respuestas' : 'Ver respuestas'}
                    </button>
                  </>
                )}
              </p>
            )}
            {e.prueba && banco && verPrueba === e.id && <RevisionRespuestas banco={banco} respuestas={e.prueba.respuestas ?? []} />}
          </li>
        )
      })}
    </ul>
  )
}

/* ───────────── Constancia ───────────── */

function Constancia({ fichas, reglas }: { fichas: FichaNivel[]; reglas: ReglasNiveles }) {
  const autor = useStore((s) => s.biblioteca.meta.autor)
  const [nombre, setNombre] = useState(autor ?? '')
  const conAlgo = (f: FichaNivel) => (f.tipo === 'teoria' ? f.bloques.some((b) => (b.filas ?? []).some((x) => x.estado >= 1)) : f.bloques.some((b) => estadoBloque(f, b, reglas).nivel > 0))
  const [incluir, setIncluir] = useState<Set<string>>(() => new Set(fichas.filter(conAlgo).map((f) => f.id)))
  const elegidas = useMemo(() => fichas.filter((f) => incluir.has(f.id)), [fichas, incluir])
  const html = useMemo(() => constanciaHTML({ nombre, fichas: elegidas, reglas }), [nombre, elegidas, reglas])
  const archivo = `constancia-${(nombre || 'cuaderno-vivo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${aFechaInput(Date.now())}.html`

  return (
    <div className="cv-niv-constancia">
      <div className="cv-niv-constancia-op">
        <Campo etiqueta="Tu nombre" ayuda="Se guarda como autor de la biblioteca.">
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} onBlur={() => nombre.trim() && nombre.trim() !== autor && getStore().setMeta({ autor: nombre.trim() })} />
        </Campo>
        <fieldset className="cv-opciones">
          <legend>Qué incluir</legend>
          {!fichas.length && <span className="cv-ayuda">Primero agrega fichas y evidencias.</span>}
          {fichas.map((f) => (
            <label key={f.id} className="cv-check">
              <input
                type="checkbox"
                checked={incluir.has(f.id)}
                onChange={(e) => {
                  const n = new Set(incluir)
                  if (e.target.checked) n.add(f.id)
                  else n.delete(f.id)
                  setIncluir(n)
                }}
              />
              {f.nombre}
              {!conAlgo(f) && <small className="cv-ayuda"> (sin niveles aún)</small>}
            </label>
          ))}
        </fieldset>
        <p className="cv-ayuda">Solo salen los bloques con nivel acreditado; el resto aparece como «en formación». Dice claramente que es una autoevaluación con evidencias y no un certificado oficial.</p>
        <div className="cv-fila-botones">
          <button
            className="btn primario"
            disabled={!elegidas.length}
            onClick={() =>
              void imprimirHTML(html).then((ok) => {
                if (!ok) getStore().avisar('Aquí no se puede imprimir. Descarga el HTML y ábrelo en el navegador.', 'info')
              })
            }
          >
            <Printer size={14} /> Imprimir o guardar PDF
          </button>
          <button
            className="btn"
            disabled={!elegidas.length}
            onClick={() =>
              void descargar(archivo, html, 'text/html').then((ok) => {
                if (ok) getStore().avisar('Constancia descargada')
              })
            }
          >
            <Download size={14} /> Descargar HTML
          </button>
        </div>
      </div>
      <iframe className="cv-niv-vista" title="Vista previa de la constancia" sandbox="" srcDoc={html} />
    </div>
  )
}

/* ───────────── Reglas y fuentes ───────────── */

function EstadosTeoria() {
  return (
    <>
      <ol className="cv-niv-estados" start={0}>
        {ESTADOS_TEORIA.map((s) => (
          <li key={s.nombre}>
            <strong>{s.nombre}:</strong> {s.que}
            {s.bloom && <span className="cv-ayuda"> (Bloom: {s.bloom})</span>}
          </li>
        ))}
      </ol>
      <p className="cv-ayuda">«Sustento» y «argumento» van juntos: los dos se demuestran igual, citando la fuente y respondiendo una objeción. Si quieres separarlos, se separan.</p>
    </>
  )
}

function Reglas({ reglas }: { reglas: ReglasNiveles }) {
  const poner = (patch: Partial<ReglasNiveles>) => getStore().setMeta({ reglasNiveles: reglasDe({ ...reglas, ...patch }) })
  const num = (etiqueta: string, clave: keyof ReglasNiveles, ayuda: string, paso = 1) => (
    <Campo etiqueta={etiqueta} ayuda={ayuda}>
      <input
        type="number"
        step={paso}
        defaultValue={reglas[clave]}
        key={`${clave}-${reglas[clave]}`}
        onBlur={(e) => {
          const v = Number(e.target.value)
          if (Number.isFinite(v) && v !== reglas[clave]) poner({ [clave]: v })
        }}
      />
    </Campo>
  )
  const deFabrica = JSON.stringify(reglas) === JSON.stringify(REGLAS_FABRICA)
  return (
    <div className="cv-niv-reglas">
      <div className="cv-fila-campos">
        {num('Para aprobar una prueba (%)', 'umbral', 'Entre 50 y 100.')}
        {num('Repetir la prueba tras (días)', 'diasRepeticion', '0 = no pide repetir.')}
        {num('Vigencia de un nivel (días)', 'diasVigencia', '180 ≈ 6 meses.')}
        {num('Valor de un acierto por descarte', 'pesoDescarte', 'Entre 0 y 1.', 0.1)}
      </div>
      <div className="cv-fila-botones">
        <button className="btn btn-sm" disabled={deFabrica} onClick={() => getStore().setMeta({ reglasNiveles: { ...REGLAS_FABRICA } })}>
          Volver a las de fábrica
        </button>
      </div>

      <h4>Qué pide cada nivel</h4>
      <p>{textoProtocolo(reglas)}</p>
      <ol>
        {DESCRIPCION_NIVEL.slice(1).map((d, i) => (
          <li key={i}>
            <strong>{NIVELES[i + 1]}:</strong> {d}
          </li>
        ))}
      </ol>
      <p className="cv-ayuda">Cada bloque tiene su propio nivel: puedes ser Intermedio en fórmulas y Básico en Power Query. La prueba le da a cada bloque el nivel de sus propias preguntas y, como un bloque se mide con pocas, como mucho un nivel por encima de la lectura general. A los bloques sin preguntas no les da nada: ahí sirve un Cuestionario con IA sobre el tema. La disposición con la que llegas se guarda, pero no cambia la nota.</p>

      <h4>Estados de la teoría</h4>
      <EstadosTeoria />

      <h4>De dónde sale</h4>
      <p className="cv-ayuda">Citado de memoria: verifícalo antes de usarlo en un trabajo.</p>
      <ul>
        <li>Cinco etapas de novato a experto: modelo de adquisición de habilidades de Dreyfus y Dreyfus (1980, 1986).</li>
        <li>Describir cada nivel por lo que la persona «puede hacer»: descriptores del Marco Común Europeo de Referencia (Consejo de Europa, 2001; volumen complementario, 2020).</li>
        <li>Estados de la teoría: taxonomía de Bloom revisada (Anderson y Krathwohl, 2001).</li>
        <li>Repetir la prueba días después: práctica de recuperación y repaso espaciado (Roediger y Karpicke, 2006; Cepeda y otros, 2006).</li>
        <li>Preguntar si lo sabías: puntuación según la seguridad (certainty-based marking, Gardner-Medwin, University College London).</li>
        <li>Bloques de Power BI y Power Platform: «habilidades medidas» de los exámenes PL-300 y PL-900 de Microsoft. Excel: temarios de Microsoft Office Specialist.</li>
      </ul>
      <h4>Propuesta propia (cámbiala cuando quieras)</h4>
      <ul>
        <li>Los números: {reglas.umbral} %, {reglas.diasRepeticion} días, {reglas.diasVigencia} días y {String(reglas.pesoDescarte).replace('.', ',')} por descarte.</li>
        <li>Qué pide cada nivel, que Básico se logre solo con la prueba y que Avanzado pida un proyecto o un certificado.</li>
        <li>Que un acierto adivinado valga 0 y que la disposición no cambie la nota.</li>
        <li>Las {BANCO.reduce((s, b) => s + b.preguntas.length, 0)} preguntas del banco (cada intento saca hasta {POR_NIVEL} por nivel): sirven para una primera lectura, no para afirmar un nivel por sí solas.</li>
      </ul>
    </div>
  )
}

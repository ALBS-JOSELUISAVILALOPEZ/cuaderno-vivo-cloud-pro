import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { EditorView } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Flotante } from '../Flotante'
import { HistorialCalc } from './HistorialCalc'
import { todosLosEditores } from '../../editor/registro'
import { ANCHO_MIN, anchoDe, calcHojaJSON, estadoCalc, ultimaParte, type EstiloCalc, type LetraParte, type ParteCalc } from '../../editor/nodos/CalcPartes'
import { calculadora } from '../../lib/calc/laboral'
import { getStore } from '../../store/useStore'
import { ponerAtributos } from '../../editor/atributosNodo'
import { escribirColor, leerColor, type FormatoColor } from '../../lib/colores'

interface Pedido {
  cual: 'estilo' | 'historial'
  view: EditorView
  getPos: () => number | undefined
  ancla: HTMLElement
}

/** Colores que se pueden cambiar, con el de siempre (verde). Los de «hereda» toman la letra general. */
const COLORES: { k: keyof EstiloCalc; et: string; defecto: string; hereda?: keyof EstiloCalc }[] = [
  { k: 'tituloFondo', et: 'Fondo del título', defecto: '#059669' },
  { k: 'tituloTexto', et: 'Letra del título', defecto: '#ffffff' },
  { k: 'fondo', et: 'Fondo del recuadro', defecto: '#ecfdf5' },
  { k: 'acento', et: 'Borde y líneas', defecto: '#10b981' },
  { k: 'texto', et: 'Letra general', defecto: '#064e3b' },
  { k: 'subtitulos', et: 'Subtítulos', defecto: '#065f46' },
  { k: 'etiquetas', et: 'Nombres de los datos', defecto: '#064e3b', hereda: 'texto' },
  { k: 'casillas', et: 'Fondo de casillas y listas', defecto: '#ffffff' },
  { k: 'casillasTexto', et: 'Letra de casillas y listas', defecto: '#064e3b' },
  { k: 'filas', et: 'Conceptos del resultado', defecto: '#064e3b', hereda: 'texto' },
  { k: 'montos', et: 'Montos', defecto: '#064e3b', hereda: 'filas' },
  { k: 'total', et: 'Total', defecto: '#064e3b', hereda: 'texto' },
  { k: 'notas', et: 'Notas y base legal', defecto: '#065f46' },
]

/** Combinaciones listas (la verde es la de siempre). */
const TEMAS: { nombre: string; muestra: [string, string]; colores: Partial<EstiloCalc> }[] = [
  { nombre: 'Verde', muestra: ['#059669', '#ecfdf5'], colores: {} },
  {
    nombre: 'Rojo y naranja',
    muestra: ['#dc2626', '#fff7f2'],
    colores: { acento: '#ea580c', tituloFondo: '#dc2626', tituloTexto: '#ffffff', fondo: '#fff7f2', texto: '#431407', subtitulos: '#9a3412', casillasTexto: '#431407', notas: '#9a3412' },
  },
  {
    nombre: 'Azul',
    muestra: ['#1d4ed8', '#eff6ff'],
    colores: { acento: '#3b82f6', tituloFondo: '#1d4ed8', tituloTexto: '#ffffff', fondo: '#eff6ff', texto: '#172554', subtitulos: '#1e40af', casillasTexto: '#172554', notas: '#1e40af' },
  },
  {
    nombre: 'Morado',
    muestra: ['#6d28d9', '#f5f3ff'],
    colores: { acento: '#8b5cf6', tituloFondo: '#6d28d9', tituloTexto: '#ffffff', fondo: '#f5f3ff', texto: '#2e1065', subtitulos: '#5b21b6', casillasTexto: '#2e1065', notas: '#5b21b6' },
  },
  {
    nombre: 'Gris',
    muestra: ['#334155', '#f8fafc'],
    colores: { acento: '#64748b', tituloFondo: '#334155', tituloTexto: '#ffffff', fondo: '#f8fafc', texto: '#0f172a', subtitulos: '#334155', casillasTexto: '#0f172a', notas: '#475569' },
  },
  {
    nombre: 'Blanco y negro (para imprimir)',
    muestra: ['#000000', '#ffffff'],
    colores: { acento: '#000000', tituloFondo: '#000000', tituloTexto: '#ffffff', fondo: '#ffffff', texto: '#000000', subtitulos: '#000000', casillas: '#ffffff', casillasTexto: '#000000', notas: '#000000' },
  },
]

/** Partes con letra propia; «negrita» dice cómo vienen. */
const PARTES: { k: ParteCalc; et: string; negrita: boolean }[] = [
  { k: 'titulo', et: 'Título', negrita: true },
  { k: 'subtitulos', et: 'Subtítulos', negrita: true },
  { k: 'etiquetas', et: 'Nombres de los datos', negrita: false },
  { k: 'casillas', et: 'Casillas y listas', negrita: false },
  { k: 'filas', et: 'Filas del resultado', negrita: false },
  { k: 'total', et: 'Total', negrita: true },
  { k: 'notas', et: 'Notas y base legal', negrita: false },
]
const TAMANOS = [70, 80, 90, 100, 115, 130, 150, 175, 200]

const editorDeVista = (view: EditorView) => [...todosLosEditores().values()].find((e) => !e.isDestroyed && e.view === view)

/** Quita lo vacío; sin nada queda null (el estilo de siempre). */
function limpiar(e: EstiloCalc): EstiloCalc | null {
  const out: EstiloCalc = {}
  for (const [k, v] of Object.entries(e)) if (k !== 'letra' && typeof v === 'string' && v) (out as Record<string, unknown>)[k] = v
  const letra: Partial<Record<ParteCalc, LetraParte>> = {}
  for (const [p, l] of Object.entries(e.letra ?? {}) as [ParteCalc, LetraParte][]) {
    if (!l) continue
    const x: LetraParte = {}
    if (typeof l.tam === 'number' && l.tam !== 100) x.tam = l.tam
    if (typeof l.negrita === 'boolean') x.negrita = l.negrita
    if (typeof l.cursiva === 'boolean') x.cursiva = l.cursiva
    if (Object.keys(x).length) letra[p] = x
  }
  if (Object.keys(letra).length) out.letra = letra
  return Object.keys(out).length ? out : null
}

/**
 * Paneles de la calculadora que está en la hoja (Estilo e Historial). Flotan junto a ella: no ocupan
 * sitio en la cara ni la empujan a la siguiente. Los pide la barra de la calculadora.
 */
export function PanelesCalc() {
  const [p, setP] = useState<Pedido | null>(null)
  const [, setVersion] = useState(0)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const abrir = (e: Event) => {
      const d = (e as CustomEvent<Pedido>).detail
      if (!d?.view || !d.ancla) return
      setP((prev) => (prev && prev.ancla === d.ancla && prev.cual === d.cual ? null : d))
    }
    window.addEventListener('cv-panel-calc', abrir)
    return () => window.removeEventListener('cv-panel-calc', abrir)
  }, [])

  // se redibuja con cada cambio de la cara (para mostrar lo de ahora y cerrarse si la calculadora ya no está)
  useEffect(() => {
    if (!p) return
    const ed = editorDeVista(p.view)
    if (!ed) return
    const f = () => setVersion((v) => v + 1)
    ed.on('transaction', f)
    return () => {
      ed.off('transaction', f)
    }
  }, [p])

  // clic fuera (que no sea en la propia calculadora) o Esc: se cierra
  useEffect(() => {
    if (!p) return
    const abajo = (e: PointerEvent) => {
      const t = e.target as globalThis.Node | null
      if (!t || caja.current?.contains(t) || p.ancla.contains(t)) return
      if ((t as HTMLElement).closest?.('.cv-flotante-calc')) return
      setP(null)
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setP(null)
    }
    document.addEventListener('pointerdown', abajo, true)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', abajo, true)
      document.removeEventListener('keydown', tecla)
    }
  }, [p])

  const pos = p?.getPos()
  const node: PMNode | null | undefined = p && typeof pos === 'number' ? p.view.state.doc.nodeAt(pos) : null
  const vivo = !!p && !!node && node.type.name === 'calcHoja' && p.ancla.isConnected

  useEffect(() => {
    if (p && !vivo) setP(null)
  }, [p, vivo])

  if (!p || !vivo || !node) return null

  const cambiar = (patch: Record<string, unknown>) => {
    const q = p.getPos()
    if (typeof q !== 'number' || !p.view.editable) return
    const n = p.view.state.doc.nodeAt(q)
    if (!n || n.type.name !== 'calcHoja') return
    const tr = ponerAtributos(p.view.state.tr, q, patch)
    // texto al costado: hace falta una línea después para escribir
    if (patch.ajuste === 'costado') {
      const despues = tr.doc.resolve(q + n.nodeSize).nodeAfter
      if (!despues || !despues.isTextblock) tr.insert(q + n.nodeSize, p.view.state.schema.nodes.paragraph.create())
    }
    p.view.dispatch(tr)
  }

  const titulo = p.cual === 'estilo' ? '🎨 Estilo de la calculadora' : `🕘 Historial · ${calculadora(node.attrs.tipo).nombre}`

  return (
    <Flotante ancla={() => (p.ancla.isConnected ? p.ancla : null)} ancho={p.cual === 'estilo' ? 460 : 520} className="cv-flotante-calc" etiqueta={titulo}>
      <div ref={caja} className="cv-pcalc" onKeyDown={(e) => e.key === 'Escape' && setP(null)}>
        <div className="cv-arrastre cv-pcalc-cab">
          <strong>{titulo}</strong>
          <button type="button" className="btn-icono" onClick={() => setP(null)} title="Cerrar (Esc)" aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>
        {p.cual === 'estilo' ? (
          <PanelEstilo node={node} cambiar={cambiar} />
        ) : (
          <HistorialCalc
            tipo={String(node.attrs.tipo)}
            entradas={estadoCalc(node).e}
            textoUsar="Usar estos datos aquí"
            onUsar={(h) => {
              cambiar({ entradas: { ...h.entradas } })
              getStore().avisar(`Datos de «${h.nombre}» puestos en la calculadora (Ctrl+Z lo deshace)`)
            }}
            onInsertar={(h) => {
              const q = p.getPos()
              if (typeof q !== 'number') return
              const u = ultimaParte(p.view, q)
              if (!u) return
              const nueva = u.view.state.schema.nodeFromJSON(calcHojaJSON(h.tipo, h.entradas))
              u.view.dispatch(u.view.state.tr.insert(u.pos + u.node.nodeSize, nueva).scrollIntoView())
              getStore().avisar(`«${h.nombre}» insertado debajo de esta calculadora`)
            }}
          />
        )}
      </div>
    </Flotante>
  )
}

/** Formato en que se escriben los colores (se recuerda mientras la app está abierta). */
let formatoGuardado: FormatoColor = 'hex'

/** Casilla para escribir un color a mano en HEX, RGB o HSL. Se aplica con Enter o al salir. */
export function CasillaColor({ valor, formato, etiqueta, onCambio }: { valor: string; formato: FormatoColor; etiqueta: string; onCambio: (hex: string) => void }) {
  const mostrado = escribirColor(valor, formato)
  const [texto, setTexto] = useState(mostrado)
  const [malo, setMalo] = useState(false)
  useEffect(() => {
    setTexto(mostrado)
    setMalo(false)
  }, [mostrado])
  const aplicar = () => {
    if (texto.trim() === mostrado) return
    const hex = leerColor(texto)
    if (!hex) return setMalo(true)
    setMalo(false)
    if (hex !== valor.toLowerCase()) onCambio(hex)
    else setTexto(mostrado)
  }
  return (
    <input
      type="text"
      className={`cv-pcalc-codigo${malo ? ' malo' : ''}`}
      value={texto}
      spellCheck={false}
      aria-label={`${etiqueta} en ${formato.toUpperCase()}`}
      aria-invalid={malo}
      title={malo ? 'No se entiende ese color. Ejemplos: #dc2626 · rgb(220, 38, 38) · hsl(0, 72%, 51%)' : `${etiqueta}: escribe el color y pulsa Enter`}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={aplicar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          aplicar()
        } else if (e.key === 'Escape') {
          e.stopPropagation()
          setTexto(mostrado)
          setMalo(false)
        }
      }}
    />
  )
}

function PanelEstilo({ node, cambiar }: { node: PMNode; cambiar: (patch: Record<string, unknown>) => void }) {
  const a = node.attrs
  const ancho = anchoDe(a)
  const escala = Number(a.escala) || 100
  const alinear = String(a.alinear || 'izquierda')
  const costado = a.ajuste === 'costado'
  const estilo: EstiloCalc = (a.estilo as EstiloCalc | null) ?? {}

  const ponerEstilo = (f: (e: EstiloCalc) => EstiloCalc) => cambiar({ estilo: limpiar(f({ ...estilo, letra: { ...(estilo.letra ?? {}) } })) })
  const colorDe = (k: keyof EstiloCalc): string => {
    const c = COLORES.find((x) => x.k === k)!
    const v = estilo[k]
    if (typeof v === 'string' && v) return v
    return c.hereda ? colorDe(c.hereda) : c.defecto
  }
  const [formato, setFormato] = useState<FormatoColor>(formatoGuardado)
  const cambiarFormato = (f: FormatoColor) => {
    formatoGuardado = f
    setFormato(f)
  }
  const letraDe = (k: ParteCalc): LetraParte => estilo.letra?.[k] ?? {}
  const ponerLetra = (k: ParteCalc, l: LetraParte) => ponerEstilo((e) => ({ ...e, letra: { ...e.letra, [k]: { ...e.letra?.[k], ...l } } }))

  return (
    <div className="cv-pcalc-cuerpo">
      <fieldset className="cv-pcalc-grupo">
        <legend>Tamaño y lugar</legend>
        <label className="cv-pcalc-fila">
          <span>Ancho</span>
          <input
            type="range"
            min={ANCHO_MIN}
            max={100}
            step={1}
            value={ancho}
            onChange={(e) => cambiar({ ancho: Number(e.target.value) })}
            aria-valuetext={`${ancho} % de la cara`}
          />
          <output>{ancho} %</output>
        </label>
        <p className="cv-ayuda">También puedes arrastrar los bordes izquierdo, derecho, de abajo o la esquina de la calculadora: todo se achica o agranda igual.</p>
        <div className="cv-pcalc-fila">
          <span>Letra</span>
          <button type="button" className="btn btn-sm" onClick={() => cambiar({ escala: Math.max(60, escala - 10) })} disabled={escala <= 60} title="Letra más chica">
            A−
          </button>
          <output>{escala} %</output>
          <button type="button" className="btn btn-sm" onClick={() => cambiar({ escala: Math.min(200, escala + 10) })} disabled={escala >= 200} title="Letra más grande">
            A+
          </button>
        </div>
        <div className="cv-pcalc-fila" role="radiogroup" aria-label="Lugar en la cara">
          <span>Lugar</span>
          {(
            [
              ['izquierda', 'Izquierda'],
              ['centro', 'Centro'],
              ['derecha', 'Derecha'],
            ] as const
          ).map(([v, et]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={alinear === v}
              className={`btn btn-sm${alinear === v ? ' on' : ''}`}
              disabled={ancho >= 100 || (costado && v === 'centro')}
              onClick={() => cambiar({ alinear: v })}
              title={ancho >= 100 ? 'Primero hazla más angosta' : `A la ${et.toLowerCase()}`}
            >
              {et}
            </button>
          ))}
        </div>
        <label className="cv-pcalc-check">
          <input
            type="checkbox"
            checked={costado}
            onChange={(e) =>
              cambiar(
                e.target.checked
                  ? { ajuste: 'costado', ancho: ancho >= 100 ? 55 : ancho, alinear: alinear === 'centro' ? 'izquierda' : alinear }
                  : { ajuste: 'linea' },
              )
            }
          />
          <span>
            Texto al costado
            <small>Escribe tus notas al lado de la calculadora (a la derecha si está a la izquierda, y al revés).</small>
          </span>
        </label>
      </fieldset>

      <fieldset className="cv-pcalc-grupo">
        <legend>Colores</legend>
        <div className="cv-pcalc-temas">
          {TEMAS.map((t) => (
            <button
              key={t.nombre}
              type="button"
              className="cv-pcalc-tema"
              title={t.nombre}
              onClick={() => ponerEstilo((e) => ({ letra: e.letra, ...t.colores }))}
            >
              <span style={{ background: `linear-gradient(135deg, ${t.muestra[0]} 50%, ${t.muestra[1]} 50%)` }} />
              {t.nombre}
            </button>
          ))}
        </div>
        <div className="cv-pcalc-formato" role="radiogroup" aria-label="Escribir los colores en">
          <span>Escribir en</span>
          {(['hex', 'rgb', 'hsl'] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={formato === f} className={`btn btn-sm${formato === f ? ' on' : ''}`} onClick={() => cambiarFormato(f)}>
              {f.toUpperCase()}
            </button>
          ))}
          <small>Escribe el color (por ejemplo #dc2626, rgb(220, 38, 38) o hsl(0, 72%, 51%)) y pulsa Enter, o elígelo en el cuadrito.</small>
        </div>
        <div className="cv-pcalc-colores">
          {COLORES.map((c) => {
            const propio = typeof estilo[c.k] === 'string' && !!estilo[c.k]
            return (
              <label key={c.k} className="cv-pcalc-color">
                <input type="color" value={colorDe(c.k)} onChange={(e) => ponerEstilo((x) => ({ ...x, [c.k]: e.target.value }))} />
                <span>{c.et}</span>
                <CasillaColor valor={colorDe(c.k)} formato={formato} etiqueta={c.et} onCambio={(hex) => ponerEstilo((x) => ({ ...x, [c.k]: hex }))} />
                {propio && (
                  <button
                    type="button"
                    className="btn-icono"
                    title="Volver al color de siempre"
                    aria-label={`Volver al color de siempre: ${c.et}`}
                    onClick={(e) => {
                      e.preventDefault()
                      ponerEstilo((x) => ({ ...x, [c.k]: undefined }))
                    }}
                  >
                    ↺
                  </button>
                )}
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="cv-pcalc-grupo">
        <legend>Letra de cada parte</legend>
        <table className="cv-pcalc-letras">
          <thead>
            <tr>
              <th scope="col">Parte</th>
              <th scope="col">Tamaño</th>
              <th scope="col">Negrita</th>
              <th scope="col">Cursiva</th>
            </tr>
          </thead>
          <tbody>
            {PARTES.map((pt) => {
              const l = letraDe(pt.k)
              const negrita = l.negrita ?? pt.negrita
              const cursiva = l.cursiva ?? false
              return (
                <tr key={pt.k}>
                  <th scope="row">{pt.et}</th>
                  <td>
                    <select value={l.tam ?? 100} onChange={(e) => ponerLetra(pt.k, { tam: Number(e.target.value) })} aria-label={`Tamaño: ${pt.et}`}>
                      {TAMANOS.map((t) => (
                        <option key={t} value={t}>
                          {t} %
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button type="button" className={`btn btn-sm cv-pcalc-n${negrita ? ' on' : ''}`} aria-pressed={negrita} onClick={() => ponerLetra(pt.k, { negrita: !negrita })} title={`Negrita: ${pt.et}`}>
                      N
                    </button>
                  </td>
                  <td>
                    <button type="button" className={`btn btn-sm cv-pcalc-c${cursiva ? ' on' : ''}`} aria-pressed={cursiva} onClick={() => ponerLetra(pt.k, { cursiva: !cursiva })} title={`Cursiva: ${pt.et}`}>
                      C
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="cv-ayuda">El título, los subtítulos y las notas son texto: también puedes seleccionar una parte y usar la barra de formato (negrita, cursiva, color, resaltado), como en cualquier línea.</p>
      </fieldset>

      <div className="cv-pcalc-pie">
        <button type="button" className="btn btn-sm" onClick={() => cambiar({ estilo: null, ancho: 100, alinear: 'izquierda', ajuste: 'linea', escala: 100 })}>
          Restablecer todo
        </button>
        <span className="cv-ayuda">Ctrl+Z deshace cualquier cambio.</span>
      </div>
    </div>
  )
}

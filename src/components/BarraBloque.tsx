import { useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/core'
import type { EditorState } from '@tiptap/pm/state'
import { NodeSelection } from '@tiptap/pm/state'
import type { Node as PMNode } from '@tiptap/pm/model'
import { useEditorState } from '@tiptap/react'
import { ArrowDown, ArrowLeftToLine, ArrowRightToLine, ArrowUp, Columns2, Lock, LockOpen, Palette, StickyNote, Trash2, X } from 'lucide-react'
import { Flotante } from './Flotante'
import { CasillaColor } from './calc/PanelesCalc'
import { FUENTES, pilaFuente } from '../lib/paper'
import type { FormatoColor } from '../lib/colores'
import { abrirMenuCaja, NOMBRES } from '../editor/extensions/menuCaja'
import { agregarNota, cajaDe, moverBloque } from '../editor/extensions/disposicion'
import { borrarBloque } from '../editor/extensions/bordesBloque'
import { filaDe, quitarFilaCentro } from '../editor/nodos/FilaCentro'
import { alternarCandado, candadosDe, ponerLugar, type Candado, type Lado } from '../editor/lugarBloque'
import {
  cambiarLetra,
  estiloDe,
  ponerEstilo,
  tieneEstilo,
  LETRA_MAX,
  LETRA_MIN,
  PASO_LETRA,
  SIN_LETRA,
  type EstiloBloque,
} from '../editor/extensions/estiloBloque'

/**
 * El bloque (hijo directo de la cara) donde está el cursor o que está seleccionado entero. Si es el
 * bloque del centro de una fila con texto a los dos lados, también dice dónde está la fila.
 */
export function bloqueActual(state: EditorState): { pos: number; node: PMNode; fila?: number } | null {
  const sel = state.selection
  const f = filaDe(state.doc, sel.from)
  if (f) {
    // también con el cursor en un lado de la fila: antes, al poner el bloque al centro (el cursor pasa al lado
    // izquierdo) la barra del bloque desaparecía y no se podía volver a cambiar (José, 13 dic 2026)
    const inner = state.doc.nodeAt(f.bloque)
    return inner && tieneEstilo(inner) ? { pos: f.bloque, node: inner, fila: f.fila } : null
  }
  if (sel instanceof NodeSelection && sel.$from.depth === 0 && tieneEstilo(sel.node)) return { pos: sel.from, node: sel.node }
  const $f = sel.$from
  if ($f.depth < 1) return null
  const n = $f.node(1)
  return tieneEstilo(n) ? { pos: $f.before(1), node: n } : null
}

/** Botón de la barra que no roba el foco al editor (y entrega el elemento, para anclar menús). */
function Btn({ titulo, onClick, children, deshabilitado, activo }: { titulo: string; onClick: (el: HTMLElement) => void; children: React.ReactNode; deshabilitado?: boolean; activo?: boolean }) {
  return (
    <button
      type="button"
      className={`btn-herr ${activo ? 'on' : ''}`}
      title={titulo}
      aria-label={titulo}
      aria-pressed={activo}
      disabled={deshabilitado}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => onClick(e.currentTarget)}
    >
      {children}
    </button>
  )
}

/**
 * Opciones del bloque elegido, ARRIBA en la barra de formato (José, 2 dic 2026): así no ocupan sitio
 * dentro de la cara ni empujan el bloque. Letra A− / A+, Estilo, ancho y lugar, subir, bajar, a la
 * izquierda o a la derecha, nota debajo y eliminar.
 */
export function BarraBloque({ editor }: { editor: Editor }) {
  const b = useEditorState({
    editor,
    selector: () => {
      const x = bloqueActual(editor.state)
      if (!x) return null
      const i = editor.state.doc.resolve(x.fila ?? x.pos).index(0)
      return {
        enFila: x.fila != null,
        tipo: x.node.type.name,
        estilo: JSON.stringify(estiloDe(x.node)),
        caja: JSON.stringify(cajaDe(x.node)),
        candados: JSON.stringify(candadosDe(editor.state, x.pos)),
        primero: i === 0,
        ultimo: i >= editor.state.doc.childCount - 1,
      }
    },
    equalityFn: (a, z) => JSON.stringify(a) === JSON.stringify(z),
  })
  const [estiloAbierto, setEstiloAbierto] = useState(false)
  const botonEstilo = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!b) setEstiloAbierto(false)
  }, [b])

  if (!b) return null
  const view = editor.view
  const pos = () => bloqueActual(editor.state)?.pos ?? null
  const hacer = (f: (p: number) => unknown) => {
    const p = pos()
    if (p != null && view.editable) f(p)
  }
  const estilo = JSON.parse(b.estilo) as EstiloBloque
  const caja = JSON.parse(b.caja) as ReturnType<typeof cajaDe>
  const conLetra = !SIN_LETRA.has(b.tipo)
  const letra = estilo.letra ?? 100
  const nombre = NOMBRES[b.tipo] ?? 'Bloque'
  const fila = () => bloqueActual(editor.state)?.fila ?? null
  // en una fila con texto a los dos lados, mover o subir y bajar es mover la fila entera
  const deFila = (f: (p: number) => unknown) => {
    const q = fila() ?? pos()
    if (q != null && view.editable) f(q)
  }
  const candados = JSON.parse(b.candados) as { izq: Candado; der: Candado }
  // un candado por lado: se puede usar si ese lado tiene espacio (José, 13 dic 2026)
  const btnCandado = (lado: Lado) => {
    const c = candados[lado]
    const nombreLado = lado === 'izq' ? 'izquierda' : 'derecha'
    const titulo = !c
      ? `A la ${nombreLado} no hay espacio para escribir (el bloque llega al borde)`
      : c.bloqueado
        ? `Escribir a la ${nombreLado}: bloqueado. Clic para permitirlo`
        : `Escribir a la ${nombreLado}: permitido. Clic para bloquearlo (lo escrito ahí pasa a la línea de abajo, no se borra)`
    return (
      <Btn titulo={titulo} deshabilitado={!c} activo={!!c?.bloqueado} onClick={() => hacer((p) => alternarCandado(view, p, lado))}>
        <span className={`cv-candado cv-candado-${lado}`}>
          {lado === 'izq' && <span aria-hidden="true">◂</span>}
          {c?.bloqueado ? <Lock size={13} /> : <LockOpen size={13} />}
          {lado === 'der' && <span aria-hidden="true">▸</span>}
        </span>
      </Btn>
    )
  }

  return (
    <div className="cv-grupo cv-barra-tabla cv-barra-bloque" role="group" aria-label={`Opciones: ${nombre}`}>
      {b.tipo !== 'esquema' && <span className="cv-etq">{nombre}</span>}
      {conLetra && (
        <>
          <Btn titulo="Letra más chica en todo el bloque" deshabilitado={letra <= LETRA_MIN} onClick={() => hacer((p) => cambiarLetra(view, p, -PASO_LETRA))}>
            <span className="cv-btn-letra">A−</span>
          </Btn>
          <span className="cv-etq cv-letra-valor" title="Tamaño de la letra del bloque">
            {letra} %
          </span>
          <Btn titulo="Letra más grande en todo el bloque" deshabilitado={letra >= LETRA_MAX} onClick={() => hacer((p) => cambiarLetra(view, p, PASO_LETRA))}>
            <span className="cv-btn-letra">A+</span>
          </Btn>
        </>
      )}
      <span ref={botonEstilo} className="cv-ancla-estilo">
        <Btn titulo="Estilo del bloque: letra, fuente, colores, borde y esquinas" activo={estiloAbierto} onClick={() => setEstiloAbierto((v) => !v)}>
          <Palette size={15} /> <span className="cv-btn-texto">Estilo</span>
        </Btn>
      </span>
      <span className="sep" />
      {!b.enFila && (
        <Btn titulo="Ancho y lugar: todo, 1/2, 1/3…; texto u otro bloque al costado" onClick={(el) => hacer((p) => abrirMenuCaja(view, p, el))}>
          <Columns2 size={15} />
        </Btn>
      )}
      <Btn titulo="A la izquierda (se escribe a su derecha)" activo={!b.enFila && caja.ancho < 100 && caja.lugar === 'izquierda'} onClick={() => hacer((p) => ponerLugar(view, p, 'izquierda'))}>
        <ArrowLeftToLine size={15} />
      </Btn>
      <Btn titulo="Al centro (se escribe a los dos lados)" activo={b.enFila || (caja.ancho < 100 && caja.lugar === 'centro')} onClick={() => hacer((p) => ponerLugar(view, p, 'centro'))}>
        <span className="cv-btn-letra">⇹</span>
      </Btn>
      <Btn titulo="A la derecha (se escribe a su izquierda)" activo={!b.enFila && caja.ancho < 100 && caja.lugar === 'derecha'} onClick={() => hacer((p) => ponerLugar(view, p, 'derecha'))}>
        <ArrowRightToLine size={15} />
      </Btn>
      {btnCandado('izq')}
      {btnCandado('der')}
      <Btn titulo="Subir el bloque (pasa encima de la línea o del bloque de arriba)" deshabilitado={b.primero} onClick={() => deFila((p) => moverBloque(view, p, -1))}>
        <ArrowUp size={15} />
      </Btn>
      <Btn titulo="Bajar el bloque (pasa debajo de la línea o del bloque de abajo)" deshabilitado={b.ultimo} onClick={() => deFila((p) => moverBloque(view, p, 1))}>
        <ArrowDown size={15} />
      </Btn>
      <span className="sep" />
      <Btn titulo="Nota debajo del bloque («Nota. Extraído de…»)" onClick={() => deFila((p) => agregarNota(view, p))}>
        <StickyNote size={15} />
      </Btn>
      <Btn
        titulo={b.enFila ? `Eliminar ${nombre.toLowerCase()} (el texto de los lados se queda; Ctrl+Z lo devuelve)` : `Eliminar ${nombre.toLowerCase()} (Ctrl+Z lo devuelve)`}
        onClick={() => hacer((p) => (b.enFila ? quitarFilaCentro(view, p, true) : borrarBloque(view, p)))}
      >
        <Trash2 size={15} />
      </Btn>
      {estiloAbierto && (
        <PanelEstiloBloque
          ancla={() => botonEstilo.current}
          nombre={nombre}
          estilo={estilo}
          conLetra={conLetra}
          cambiar={(c) => hacer((p) => ponerEstilo(view, p, c))}
          cerrar={() => setEstiloAbierto(false)}
        />
      )}
    </div>
  )
}

/** Combinaciones listas (dentro del tema de la app y para imprimir). */
const TEMAS: { nombre: string; e: EstiloBloque }[] = [
  { nombre: 'Rojo y naranja', e: { fondo: '#fff7f2', borde: '#ea580c', grosor: 2, color: '#431407', redondeo: 10 } },
  { nombre: 'Azul', e: { fondo: '#eff6ff', borde: '#2563eb', grosor: 2, color: '#172554', redondeo: 10 } },
  { nombre: 'Verde', e: { fondo: '#ecfdf5', borde: '#10b981', grosor: 2, color: '#064e3b', redondeo: 10 } },
  { nombre: 'Gris', e: { fondo: '#f8fafc', borde: '#64748b', grosor: 1, color: '#0f172a', redondeo: 6 } },
  { nombre: 'Blanco y negro', e: { fondo: '#ffffff', borde: '#000000', grosor: 1, color: '#000000', redondeo: 0 } },
]

let formatoGuardado: FormatoColor = 'hex'

function PanelEstiloBloque({
  ancla,
  nombre,
  estilo,
  conLetra,
  cambiar,
  cerrar,
}: {
  ancla: () => HTMLElement | null
  nombre: string
  estilo: EstiloBloque
  conLetra: boolean
  cambiar: (c: Partial<EstiloBloque> | null) => void
  cerrar: () => void
}) {
  const caja = useRef<HTMLDivElement>(null)
  const [formato, setFormato] = useState<FormatoColor>(formatoGuardado)

  // clic fuera (que no sea en el botón Estilo) o Esc: se cierra
  useEffect(() => {
    const abajo = (e: PointerEvent) => {
      const t = e.target as globalThis.Node | null
      if (!t || caja.current?.contains(t) || ancla()?.contains(t)) return
      cerrar()
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrar()
    }
    document.addEventListener('pointerdown', abajo, true)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', abajo, true)
      document.removeEventListener('keydown', tecla)
    }
  }, [ancla, cerrar])

  const colorFila = (k: 'color' | 'fondo' | 'borde', et: string, defecto: string) => {
    const v = estilo[k] ?? defecto
    return (
      <label className="cv-pcalc-color">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(v) ? v : defecto} onChange={(e) => cambiar({ [k]: e.target.value })} />
        <span>{et}</span>
        <CasillaColor valor={v} formato={formato} etiqueta={et} onCambio={(hex) => cambiar({ [k]: hex })} />
        {estilo[k] && (
          <button
            type="button"
            className="btn-icono"
            title="Volver al de siempre"
            aria-label={`Volver al de siempre: ${et}`}
            onClick={(e) => {
              e.preventDefault()
              cambiar({ [k]: undefined })
            }}
          >
            ↺
          </button>
        )}
      </label>
    )
  }

  return (
    <Flotante ancla={ancla} ancho={420} className="cv-flotante-calc" etiqueta={`Estilo: ${nombre}`}>
      <div ref={caja} className="cv-pcalc" onKeyDown={(e) => e.key === 'Escape' && cerrar()}>
        <div className="cv-arrastre cv-pcalc-cab">
          <strong>🎨 Estilo · {nombre}</strong>
          <button type="button" className="btn-icono" onClick={cerrar} title="Cerrar (Esc)" aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>
        <div className="cv-pcalc-cuerpo">
          <fieldset className="cv-pcalc-grupo">
            <legend>Combinaciones listas</legend>
            <div className="cv-pcalc-temas">
              {TEMAS.map((t) => (
                <button key={t.nombre} type="button" className="cv-pcalc-tema" title={t.nombre} onClick={() => cambiar({ ...t.e, letra: estilo.letra, fuente: estilo.fuente })}>
                  <span style={{ background: `linear-gradient(135deg, ${t.e.borde} 50%, ${t.e.fondo} 50%)` }} />
                  {t.nombre}
                </button>
              ))}
            </div>
          </fieldset>

          {conLetra && (
            <fieldset className="cv-pcalc-grupo">
              <legend>Letra</legend>
              <div className="cv-pcalc-fila">
                <span>Tamaño</span>
                <button type="button" className="btn btn-sm" onClick={() => cambiar({ letra: Math.max(LETRA_MIN, (estilo.letra ?? 100) - PASO_LETRA) })} disabled={(estilo.letra ?? 100) <= LETRA_MIN} title="Letra más chica">
                  A−
                </button>
                <output>{estilo.letra ?? 100} %</output>
                <button type="button" className="btn btn-sm" onClick={() => cambiar({ letra: Math.min(LETRA_MAX, (estilo.letra ?? 100) + PASO_LETRA) })} disabled={(estilo.letra ?? 100) >= LETRA_MAX} title="Letra más grande">
                  A+
                </button>
              </div>
              <label className="cv-pcalc-fila">
                <span>Fuente</span>
                <select value={estilo.fuente ?? ''} onChange={(e) => cambiar({ fuente: e.target.value || undefined })} style={estilo.fuente ? { fontFamily: pilaFuente(estilo.fuente) } : undefined}>
                  <option value="">La de siempre</option>
                  {FUENTES.map((f) => (
                    <option key={f} value={f} style={{ fontFamily: pilaFuente(f) }}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <p className="cv-ayuda">Lo que tenga un tamaño o una fuente puesta a mano (con la barra de formato) se queda como está.</p>
            </fieldset>
          )}

          <fieldset className="cv-pcalc-grupo">
            <legend>Colores</legend>
            <div className="cv-pcalc-formato" role="radiogroup" aria-label="Escribir los colores en">
              <span>Escribir en</span>
              {(['hex', 'rgb', 'hsl'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={formato === f}
                  className={`btn btn-sm${formato === f ? ' on' : ''}`}
                  onClick={() => {
                    formatoGuardado = f
                    setFormato(f)
                  }}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="cv-pcalc-colores">
              {conLetra && colorFila('color', 'Letra', '#0f172a')}
              {colorFila('fondo', 'Fondo', '#ffffff')}
              {colorFila('borde', 'Borde', '#94a3b8')}
            </div>
          </fieldset>

          <fieldset className="cv-pcalc-grupo">
            <legend>Borde y espacio</legend>
            <label className="cv-pcalc-fila">
              <span>Grosor del borde</span>
              <select value={estilo.grosor ?? ''} onChange={(e) => cambiar({ grosor: e.target.value === '' ? undefined : Number(e.target.value) })}>
                <option value="">El de siempre</option>
                <option value="0">Sin borde</option>
                {[1, 2, 3, 4, 6, 8].map((g) => (
                  <option key={g} value={g}>
                    {g} px
                  </option>
                ))}
              </select>
            </label>
            <label className="cv-pcalc-fila">
              <span>Esquinas</span>
              <input type="range" min={0} max={30} value={estilo.redondeo ?? 0} onChange={(e) => cambiar({ redondeo: Number(e.target.value) })} aria-valuetext={`${estilo.redondeo ?? 0} px`} />
              <output>{estilo.redondeo != null ? `${estilo.redondeo} px` : 'de siempre'}</output>
            </label>
            <label className="cv-pcalc-fila">
              <span>Espacio interior</span>
              <input type="range" min={0} max={40} value={estilo.relleno ?? 0} onChange={(e) => cambiar({ relleno: Number(e.target.value) })} aria-valuetext={`${estilo.relleno ?? 0} px`} />
              <output>{estilo.relleno != null ? `${estilo.relleno} px` : 'de siempre'}</output>
            </label>
          </fieldset>

          <div className="cv-pcalc-pie">
            <button type="button" className="btn btn-sm" onClick={() => cambiar(null)}>
              Volver al estilo de siempre
            </button>
            <span className="cv-ayuda">Ctrl+Z deshace cualquier cambio.</span>
          </div>
        </div>
      </div>
    </Flotante>
  )
}

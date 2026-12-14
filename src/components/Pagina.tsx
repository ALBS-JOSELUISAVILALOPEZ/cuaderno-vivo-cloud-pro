import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { TextSelection } from '@tiptap/pm/state'
import type { EditorProps, EditorView } from '@tiptap/pm/view'
import type { EditorState } from '@tiptap/pm/state'
import { ArrowLeftRight, Check, ChevronsUpDown, Copy, Lock, MoreHorizontal, Plus, Square, Trash2, X, FileStack, Settings2 } from 'lucide-react'
import { useStore, getStore, numeracion, DOC_VACIO } from '../store/useStore'
import { crearExtensiones, esquemaCV } from '../editor/extensiones'
import { abrirSeguro } from '../lib/sanear'
import { escribirClave, leerClave } from '../lib/storage'
import type { JSONContent } from '@tiptap/core'
import { registrarEditor, quitarEditor, setEditorActivo, tomarFoco, marcarPendiente, limpiarPendiente, marcarEdicionTexto, editorDe } from '../editor/registro'
import { acomodarAncho } from '../editor/acomodarAncho'
import { programarRevision, sigueEnLaSiguiente } from '../editor/paginacion'
import { migrarCalculadoras } from '../editor/nodos/CalcPartes'
import { dimensionesMm, MM, pilaFuente } from '../lib/paper'
import type { Cara, Trama } from '../types'
import { CapaTinta } from './drawing/CapaTinta'
import { Regla } from './Regla'
import { FranjaComentarios } from './FranjaComentarios'
import { ponerAtributos } from '../editor/atributosNodo'

const NOMBRE_TRAMA: Record<Trama, string> = { liso: 'Liso', rayado: 'Rayado', cuadriculado: 'Cuadriculado', punteado: 'Punteado' }

export function esOscuro(hex: string): boolean {
  const h = hex.replace('#', '')
  if (h.length < 6) return false
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110
}

export function fondoTrama(t: Trama, mm: number, color: string): React.CSSProperties {
  const p = mm * MM
  if (t === 'rayado') return { backgroundImage: `linear-gradient(to bottom, transparent ${p - 1}px, ${color} ${p - 1}px, ${color} ${p}px)`, backgroundSize: `100% ${p}px` }
  if (t === 'cuadriculado')
    return {
      backgroundImage: `linear-gradient(to right, ${color}66 1px, transparent 1px), linear-gradient(to bottom, ${color}66 1px, transparent 1px)`,
      backgroundSize: `${p}px ${p}px`,
    }
  if (t === 'punteado') return { backgroundImage: `radial-gradient(circle, ${color} 1px, transparent 1.4px)`, backgroundSize: `${p}px ${p}px`, backgroundPosition: `${p / 2}px ${p / 2}px` }
  return {}
}

interface Props {
  caraId: string
  zoom: number
}

/** Una cara: encabezado con temas, área de escritura (editor), pie "Cara N · Hoja M" y tinta. */
export const Pagina = memo(function Pagina({ caraId, zoom }: Props) {
  const cara = useStore((s) => s.biblioteca.caras[caraId]) as Cara | undefined
  const numHoja = useStore((s) => numeracion(s.biblioteca, caraId).hoja)
  const numCara = useStore((s) => numeracion(s.biblioteca, caraId).cara)
  const num = { hoja: numHoja, cara: numCara }
  const nCarasHoja = useStore((s) => (cara ? (s.biblioteca.hojas[cara.hojaId]?.caraIds.length ?? 0) : 0))
  const hojaDesborde = useStore((s) => (cara ? s.biblioteca.hojas[cara.hojaId]?.desborde : undefined))
  const ultimaDeHoja = useStore((s) => {
    const ids = cara ? s.biblioteca.hojas[cara.hojaId]?.caraIds : undefined
    return !!ids && ids[ids.length - 1] === caraId
  })
  // por defecto la hoja agrega caras; el interruptor la hace pasar a la hoja siguiente (y vuelve)
  const alternarDesborde = () => {
    if (!cara) return
    const st = getStore()
    const agrega = st.biblioteca.hojas[cara.hojaId]?.desborde !== 'hoja'
    st.setDesbordeHoja(cara.hojaId, agrega ? 'hoja' : null)
    st.avisar(agrega ? 'Al llenarse, esta hoja pasa a la hoja siguiente' : 'Al llenarse, esta hoja agrega caras (no mueve la hoja siguiente)')
  }
  const activa = useStore((s) => s.ui.caraActivaId === caraId)
  const lectura = useStore((s) => s.ui.lectura)
  const tintaActiva = useStore((s) => s.ui.tinta.activa)
  const pagina = useRef<HTMLDivElement>(null)
  const envoltura = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState(false)

  if (!cara) return null
  const p = cara.props
  const dim = dimensionesMm(p)
  const altoMm = cara.modo === 'paginado' && cara.altoBloqueadoMm ? Math.max(dim.h, cara.altoBloqueadoMm) : dim.h
  const wPx = dim.w * MM
  const hPx = altoMm * MM
  const oscuro = esOscuro(p.colorHoja)
  const nombreTam = p.tamano === 'custom' ? `${Math.round(dim.w)}×${Math.round(dim.h)} mm` : p.tamano

  return (
    <div className={`cv-cara-bloque ${activa ? 'activa' : ''}`} id={`cara-${caraId}`} data-cara-bloque={caraId}>
      <div className="cv-cara-tira no-imprimir" style={{ width: wPx * zoom }}>
        <span className="cv-tira-info" title="Ubicación de esta cara">
          Hoja {num.hoja} · {cara.titulo} · {nombreTam} ·{' '}
          <button className="cv-tira-modo cv-tira-ori" title={p.orientacion === 'horizontal' ? 'Horizontal. Clic para pasarla a vertical (los bloques grandes se acomodan al ancho).' : 'Vertical. Clic para pasarla a horizontal.'} onClick={() => girarCara(caraId)}>
            {p.orientacion === 'horizontal' ? '▭ Horizontal' : '▯ Vertical'}
          </button>{' '}
          <button
            className={`cv-tira-modo ${cara.modo}`}
            title={cara.modo === 'paginado' ? 'Paginado: lo que no cabe pasa a la cara siguiente. Clic para expandible.' : 'Expandible: la cara crece. Clic para paginado (conserva el alto alcanzado).'}
            onClick={() => cambiarModo(caraId, pagina.current)}
          >
            {cara.modo === 'paginado' ? (
              <>
                <Lock size={11} /> Paginado
              </>
            ) : (
              <>
                <ChevronsUpDown size={11} /> Expandible
              </>
            )}
          </button>
          {ultimaDeHoja && cara.modo === 'paginado' && (
            <button
              type="button"
              className={`cv-tira-desborde ${hojaDesborde === 'hoja' ? 'hoja' : 'caras'}`}
              aria-pressed={hojaDesborde !== 'hoja'}
              title={hojaDesborde === 'hoja' ? 'Al llenarse esta cara, lo que sobra pasa a la hoja siguiente. Clic para agregar caras en esta hoja.' : 'Al llenarse esta cara, se agregan caras en esta misma hoja (la hoja siguiente no se mueve). Clic para pasar a la hoja siguiente.'}
              onClick={alternarDesborde}
            >
              {hojaDesborde === 'hoja' ? '→ Sigue en la hoja siguiente' : '+ Caras en esta hoja'}
            </button>
          )}
        </span>
        <span className="flex" />
        <select
          className="cv-tira-select"
          value={p.trama}
          aria-label="Trama de la cara"
          title="Trama de la cara"
          onChange={(e) => getStore().aplicarProps(caraId, { trama: e.target.value as Trama }, 'cara')}
        >
          {(Object.keys(NOMBRE_TRAMA) as Trama[]).map((t) => (
            <option key={t} value={t}>
              {NOMBRE_TRAMA[t]}
            </option>
          ))}
        </select>
        <div className="cv-tira-menu">
          <button className="btn-icono" title="Más acciones de la cara" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <MoreHorizontal size={15} />
          </button>
          {menu && (
            <div className="cv-menu" role="menu" onMouseLeave={() => setMenu(false)}>
              <button role="menuitem" onClick={() => { setMenu(false); getStore().abrirDialogo('nuevaCara', { hojaId: cara.hojaId, despuesDeCaraId: caraId }) }}>
                <Plus size={14} /> Caras después de esta…
              </button>
              <button role="menuitem" onClick={() => { setMenu(false); getStore().abrirDialogo('nuevaHoja', { despuesDeCaraId: caraId }) }}>
                <FileStack size={14} /> Hojas después de esta…
              </button>
              <button role="menuitemcheckbox" aria-checked={hojaDesborde !== 'hoja'} onClick={() => { setMenu(false); alternarDesborde() }}>
                {hojaDesborde !== 'hoja' ? <Check size={14} /> : <Square size={14} />} Al llenarse, agregar caras en esta hoja
              </button>
              <button role="menuitem" onClick={() => { setMenu(false); getStore().duplicar('cara', caraId) }}>
                <Copy size={14} /> Duplicar cara
              </button>
              {nCarasHoja >= 2 && (
                <button role="menuitem" onClick={() => { setMenu(false); getStore().intercambiarCaras(cara.hojaId) }}>
                  <ArrowLeftRight size={14} /> Intercambiar Cara A ↔ Cara B
                </button>
              )}
              <button role="menuitem" onClick={() => { setMenu(false); getStore().setUI({ caraActivaId: caraId }); getStore().abrirDialogo('propiedades') }}>
                <Settings2 size={14} /> Propiedades de la cara…
              </button>
              <button role="menuitem" className="peligro" onClick={() => { setMenu(false); getStore().abrirDialogo('eliminar', { nivel: 'cara', id: caraId }) }}>
                <Trash2 size={14} /> Eliminar cara
              </button>
            </div>
          )}
        </div>
      </div>
      <div className={`cv-pagina-env ${p.regla ? 'con-regla' : ''}`} ref={envoltura} style={{ width: wPx * zoom, minHeight: hPx * zoom }}>
        {p.regla && <Regla anchoMm={dim.w} altoMm={altoMm} zoom={zoom} margenes={p.margenes} />}
        <div
          ref={pagina}
          className={`cv-pagina modo-${cara.modo} ${oscuro ? 'oscura' : ''}`}
          data-cara-id={caraId}
          style={{
            width: wPx,
            height: cara.modo === 'paginado' ? hPx : undefined,
            minHeight: hPx,
            transform: zoom !== 1 ? `scale(${zoom})` : undefined,
            background: p.colorHoja,
            paddingTop: p.margenes.top * MM,
            paddingRight: p.margenes.right * MM,
            paddingBottom: p.margenes.bottom * MM,
            paddingLeft: p.margenes.left * MM,
            ['--cv-tam' as string]: `${p.tamanoBasePx}px`,
          }}
        >
          <Encabezado cara={cara} lectura={lectura} />
          <div
            ref={area}
            className="cv-area"
            style={{
              fontFamily: pilaFuente(p.fuenteBase),
              fontSize: p.tamanoBasePx,
              lineHeight: p.interlineado,
              ...fondoTrama(p.trama, p.tramaMm, p.tramaColor),
            }}
          >
            <EditorCara caraId={caraId} area={area} lectura={lectura} nombre={`Hoja ${num.hoja} · ${cara.titulo}`} />
          </div>
          <div className="cv-pie" style={{ bottom: Math.max(3, p.margenes.bottom / 2 - 2.5) * MM }}>
            {cara.titulo} · Hoja {num.hoja} · Cara {num.cara}
          </div>
          <CapaTinta caraId={caraId} anchoMm={dim.w} activa={tintaActiva && !lectura} pagina={pagina} />
        </div>
        <FranjaComentarios caraId={caraId} envoltura={envoltura} zoom={zoom} />
      </div>
      <AjusteAltura envoltura={envoltura} pagina={pagina} zoom={zoom} />
    </div>
  )
})

/** Con zoom (transform) el contenedor necesita el alto real de la página escalada. */
function AjusteAltura({ envoltura, pagina, zoom }: { envoltura: React.RefObject<HTMLDivElement | null>; pagina: React.RefObject<HTMLDivElement | null>; zoom: number }) {
  useLayoutEffect(() => {
    const p = pagina.current
    const e = envoltura.current
    if (!p || !e) return
    const ajustar = () => {
      e.style.height = `${p.offsetHeight * zoom}px`
    }
    ajustar()
    const ro = new ResizeObserver(ajustar)
    ro.observe(p)
    return () => ro.disconnect()
  }, [envoltura, pagina, zoom])
  return null
}

/**
 * Gira la cara entre vertical y horizontal desde la tira de la cara (José, 2 dic 2026: antes solo estaba
 * en Propiedades). Al pasar a una cara más angosta, las imágenes y tablas que no caben se acomodan.
 */
export function girarCara(caraId: string) {
  const st = getStore()
  const cara = st.biblioteca.caras[caraId]
  if (!cara) return
  const orientacion = cara.props.orientacion === 'horizontal' ? 'vertical' : 'horizontal'
  st.aplicarProps(caraId, { orientacion }, 'cara')
  const d = dimensionesMm({ ...cara.props, orientacion })
  const util = (d.w - cara.props.margenes.left - cara.props.margenes.right) * MM
  const ed = editorDe(caraId)
  const n = ed ? acomodarAncho(ed, util) : 0
  st.avisar(`Cara en ${orientacion}.${n ? ` ${n === 1 ? 'Un bloque grande se acomodó' : `${n} bloques grandes se acomodaron`} al nuevo ancho (Ctrl+Z lo deshace).` : ''}`, 'info')
  setTimeout(() => programarRevision(caraId), 80)
}

/** Cambia la cara entre paginado y expandible (al paginar conserva el alto alcanzado). */
export function cambiarModo(caraId: string, paginaEl?: HTMLDivElement | null) {
  const pagina = paginaEl ?? document.querySelector<HTMLDivElement>(`.cv-pagina[data-cara-id="${caraId}"]`)
  const st = getStore()
  const cara = st.biblioteca.caras[caraId]
  if (!cara) return
  if (cara.modo === 'expandible') {
    // Al pasar a paginado se conserva el alto alcanzado; lo nuevo que no quepa pasa a la cara siguiente.
    const base = dimensionesMm(cara.props).h
    const altoMm = pagina ? pagina.offsetHeight / MM : base
    st.setModo(caraId, 'paginado', altoMm > base + 1 ? Math.ceil(altoMm) : undefined)
    st.avisar(altoMm > base + 1 ? `Paginado: la cara conserva su alto (${Math.ceil(altoMm)} mm). Lo que siga pasará a la cara siguiente.` : 'Paginado: lo que no quepa pasará a la cara siguiente.', 'info')
  } else {
    st.setModo(caraId, 'expandible')
    st.avisar('Expandible: la cara crecerá hacia abajo según escribas.', 'info')
  }
  setTimeout(() => programarRevision(caraId), 50)
}

// ───────────────────────── Encabezado con temas (subtítulos) ─────────────────────────

function Encabezado({ cara, lectura }: { cara: Cara; lectura: boolean }) {
  const actualizar = useStore((s) => s.actualizarCara)
  const renombrar = useStore((s) => s.renombrar)
  const [titulo, setTitulo] = useState(cara.titulo)
  useEffect(() => setTitulo(cara.titulo), [cara.titulo])
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const [enfocar, setEnfocar] = useState<number | null>(null)
  useEffect(() => {
    if (enfocar != null) {
      refs.current[enfocar]?.focus()
      setEnfocar(null)
    }
  }, [enfocar, cara.temas.length])

  const setTema = (i: number, v: string) => {
    const t = [...cara.temas]
    t[i] = v
    actualizar(cara.id, { temas: t })
  }
  const agregar = (despues = cara.temas.length - 1) => {
    const t = [...cara.temas]
    t.splice(despues + 1, 0, '')
    actualizar(cara.id, { temas: t })
    setEnfocar(despues + 1)
  }
  const quitar = (i: number) => {
    const t = cara.temas.filter((_, k) => k !== i)
    actualizar(cara.id, { temas: t })
  }
  return (
    <header className="cv-cab">
      <input
        className="cv-cab-titulo"
        value={titulo}
        readOnly={lectura}
        aria-label="Nombre de la cara"
        onChange={(e) => setTitulo(e.target.value)}
        onBlur={() => titulo.trim() && titulo !== cara.titulo && renombrar('cara', cara.id, titulo.trim())}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <div className="cv-cab-temas">
        {cara.temas.map((t, i) => (
          <span key={i} className="cv-tema">
            <input
              ref={(el) => {
                refs.current[i] = el
              }}
              value={t}
              placeholder="Subtítulo / tema"
              readOnly={lectura}
              aria-label={`Tema ${i + 1}`}
              size={Math.max(8, t.length + 1)}
              onChange={(e) => setTema(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  agregar(i)
                }
                if (e.key === 'Backspace' && !t) {
                  e.preventDefault()
                  quitar(i)
                  setEnfocar(Math.max(0, i - 1))
                }
              }}
              onBlur={() => !t.trim() && quitar(i)}
            />
            {!lectura && (
              <button className="cv-tema-x no-imprimir" title="Quitar tema" onClick={() => quitar(i)} tabIndex={-1}>
                <X size={11} />
              </button>
            )}
          </span>
        ))}
        {!lectura && (
          <button className="cv-tema-mas no-imprimir" onClick={() => agregar()} title="Agregar subtítulo (aparece en el Índice temático)">
            <Plus size={12} /> tema
          </button>
        )}
      </div>
    </header>
  )
}

// ───────────────────────── Editor de la cara ─────────────────────────

/**
 * Distancia entre dos líneas vacías seguidas: alto de línea más el espacio de párrafo
 * (`.cv-pm p { margin-bottom: 0.35em }` en app.css).
 */
function pasoLinea(view: EditorView): number {
  const cs = getComputedStyle(view.dom)
  const fs = parseFloat(cs.fontSize) || 15
  const lh = parseFloat(cs.lineHeight) || fs * 1.5
  return lh + fs * 0.35
}

/** Altura horizontal del clic en mm desde el borde del texto, en pasos de 5 mm (null = al borde izquierdo). */
function xDelClic(view: EditorView, event: MouseEvent, caja: HTMLElement = view.dom as HTMLElement): number | null {
  const dom = view.dom as HTMLElement
  const esc = dom.getBoundingClientRect().width / (dom.offsetWidth || 1) || 1
  // dentro de una parte del protocolo se mide desde el borde de su texto (sin el relleno)
  const cs = getComputedStyle(caja)
  const izq = parseFloat(cs.paddingLeft) || 0
  const ancho = caja.clientWidth - izq - (parseFloat(cs.paddingRight) || 0)
  const x = ((event.clientX - caja.getBoundingClientRect().left) / esc - izq) / MM
  if (x <= 8) return null
  // deja al menos 10 mm para escribir antes del margen derecho
  const tope = Math.max(10, Math.floor((ancho / MM - 10) / 5) * 5)
  return Math.min(tope, Math.round(x / 5) * 5)
}

/** Pone el inicio de la línea vacía que empieza en `antes` a la altura `xMm` y deja el cursor ahí. */
function fijarInicioLinea(view: EditorView, antes: number, xMm: number | null) {
  const par = view.state.doc.nodeAt(antes)
  if (!par) return
  const tr = view.state.tr
  if ((par.attrs.margenIzq ?? null) !== xMm || Number(par.attrs.sangria || 0) > 0) {
    ponerAtributos(tr, antes, { margenIzq: xMm, sangria: 0 })
  }
  tr.setSelection(TextSelection.create(tr.doc, antes + 1))
  view.dispatch(tr)
  view.focus()
}

/**
 * Clic sobre una línea vacía que ya existe (de un clic anterior o de Enter): su inicio pasa a donde
 * se tocó, más a la derecha, más a la izquierda o al borde. Igual en caras vacías y en caras con texto.
 */
function clicEnLineaVacia(view: EditorView, event: MouseEvent, desdeLaHoja = false): boolean {
  if (event.detail > 1 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false
  const dom = view.dom as HTMLElement
  const r = dom.getBoundingClientRect()
  const esc = r.width / (dom.offsetWidth || 1) || 1
  const hueco = (parseFloat(getComputedStyle(dom).fontSize) || 15) * 0.35 * esc
  const t = event.target as Node
  // líneas sueltas de la cara o del cuerpo de una parte del protocolo
  // (13 dic 2026: también los lados de un bloque al centro; antes el clic ahí mandaba al borde izquierdo)
  const esCaja = (el: Element | null): el is HTMLElement => !!el && (el === dom || el.classList.contains('cv-parte-cuerpo') || el.classList.contains('cv-fila-lado'))
  const tocado = t instanceof Element ? t.closest('p') : null
  let fila: HTMLElement | null = null
  let caja: HTMLElement = dom
  if (tocado && esCaja(tocado.parentElement)) {
    fila = tocado
    caja = tocado.parentElement
  } else if (desdeLaHoja || (t instanceof Element && esCaja(t))) {
    if (t instanceof HTMLElement && t !== dom && esCaja(t)) caja = t
    // clic a un lado de la línea (antes de su inicio) o en el hueco entre líneas
    for (const hijo of Array.from(caja.children) as HTMLElement[]) {
      if (hijo.tagName !== 'P') continue
      const rr = hijo.getBoundingClientRect()
      if (event.clientY >= rr.top - 1 && event.clientY < rr.bottom + hueco) {
        fila = hijo
        break
      }
    }
  }
  if (!fila) return false
  let dentro: number
  try {
    dentro = view.posAtDOM(fila, 0)
  } catch {
    return false
  }
  const $p = view.state.doc.resolve(dentro)
  if ($p.depth < 1 || $p.parent.type.name !== 'paragraph' || $p.parent.content.size > 0) return false
  if ($p.depth > 1 && !['protocoloParte', 'ladoTexto'].includes($p.node($p.depth - 1).type.name)) return false
  const antes = $p.before()
  const xMm = xDelClic(view, event, caja)
  if (desdeLaHoja) {
    event.preventDefault()
    fijarInicioLinea(view, antes, xMm)
    return true
  }
  // Dentro del texto se deja seguir al navegador: si el mouse se arrastra, es una selección normal
  // (antes este clic se «comía» el arrastre y no se podía seleccionar desde una línea vacía).
  // Si se suelta sin moverse, la línea empieza donde se tocó.
  const x0 = event.clientX
  const y0 = event.clientY
  const docAntes = view.state.doc
  const soltar = (e: MouseEvent) => {
    window.removeEventListener('mouseup', soltar, true)
    if (Math.abs(e.clientX - x0) > 4 || Math.abs(e.clientY - y0) > 4) return
    setTimeout(() => {
      if (view.isDestroyed || view.state.doc !== docAntes) return
      fijarInicioLinea(view, antes, xMm)
    }, 0)
  }
  window.addEventListener('mouseup', soltar, true)
  return false
}

/**
 * Clic en el espacio libre de un lado de un bloque al centro, debajo de lo escrito en ese lado: se crean
 * las líneas que faltan hasta ahí y la última empieza donde se tocó (como en el resto de la hoja).
 */
function clicEnLado(view: EditorView, event: MouseEvent): boolean {
  const t = event.target as Element | null
  // lado con candado: ahí no se escribe; el cursor pasa a la línea de debajo del bloque (José, 13 dic 2026)
  const conCandado = t instanceof Element ? t.closest('.cv-fila-lado[data-bloqueado]') : null
  if (conCandado && view.dom.contains(conCandado)) {
    event.preventDefault()
    try {
      const $l = view.state.doc.resolve(view.posAtDOM(conCandado, 0))
      for (let d = $l.depth; d > 0; d--) {
        if ($l.node(d).type.name !== 'filaCentro') continue
        const fin = $l.after(d)
        const tr = view.state.tr
        const sig = tr.doc.resolve(fin).nodeAfter
        if (!sig || !sig.isTextblock || sig.type.name === 'codeBlock') tr.insert(fin, view.state.schema.nodes.paragraph.create())
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, fin + 1)).scrollIntoView())
        view.focus()
        break
      }
    } catch {
      /* sin cambio */
    }
    return true
  }
  if (event.detail > 1 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false
  const lado = t instanceof HTMLElement && t.classList.contains('cv-fila-lado') ? t : null
  if (!lado) return false
  const ultimo = lado.lastElementChild as HTMLElement | null
  const dom = view.dom as HTMLElement
  const esc = dom.getBoundingClientRect().width / (dom.offsetWidth || 1) || 1
  const fondo = ultimo ? ultimo.getBoundingClientRect().bottom : lado.getBoundingClientRect().top
  if (event.clientY <= fondo + 2) return false
  let dentro: number
  try {
    dentro = view.posAtDOM(lado, 0)
  } catch {
    return false
  }
  const $p = view.state.doc.resolve(dentro)
  if ($p.parent.type.name !== 'ladoTexto') return false
  const paso = pasoLinea(view)
  const margen = ultimo ? parseFloat(getComputedStyle(ultimo).marginBottom) || 0 : 0
  const lineas = Math.max(1, Math.floor(((event.clientY - fondo) / esc - margen) / paso) + 1)
  event.preventDefault()
  const xMm = xDelClic(view, event, lado)
  const tipo = view.state.schema.nodes.paragraph
  // si lo último del lado es una línea vacía, se usa esa como la primera
  const ultNodo = $p.parent.lastChild
  const reusar = !!ultNodo && ultNodo.type.name === 'paragraph' && ultNodo.content.size === 0
  const n = reusar ? lineas - 1 : lineas
  const tr = view.state.tr
  const fin = $p.end()
  if (n > 0) tr.insert(fin, Array.from({ length: n }, (_, i) => tipo.create(i === n - 1 && xMm ? { margenIzq: xMm } : null)))
  else if (reusar && ultNodo) ponerAtributos(tr, fin - ultNodo.nodeSize, { margenIzq: xMm, sangria: 0 })
  tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(fin) - 1))
  view.dispatch(tr)
  view.focus()
  return true
}

/** Espacios que puso el último clic a la derecha de un texto: si no se escribe nada, se quitan al hacer otro clic. */
let espaciosDelClic: { view: EditorView; doc: EditorState['doc']; desde: number; hasta: number } | null = null

function quitarEspaciosDelClic(view: EditorView) {
  const e = espaciosDelClic
  espaciosDelClic = null
  if (!e || e.view !== view || view.isDestroyed || view.state.doc !== e.doc) return
  view.dispatch(view.state.tr.delete(e.desde, e.hasta).setMeta('addToHistory', false))
}

/**
 * Clic a la derecha del final de una línea con texto (como el «hacer clic y escribir» de Word): el cursor
 * queda donde se tocó, con espacios hasta ahí. Si después no se escribe nada, esos espacios se quitan.
 * No se adelanta al arrastre: si el mouse se mueve, es una selección normal (13 dic 2026).
 */
function clicTrasTexto(view: EditorView, event: MouseEvent) {
  if (event.detail > 1 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
  const t = event.target as Element | null
  const p = t instanceof Element ? t.closest('p') : null
  if (!p || !view.dom.contains(p)) return
  let dentro: number
  try {
    dentro = view.posAtDOM(p, 0)
  } catch {
    return
  }
  const $p = view.state.doc.resolve(dentro)
  const par = $p.parent
  if (par.type.name !== 'paragraph' || par.content.size === 0) return
  if ($p.depth > 1 && !['protocoloParte', 'ladoTexto'].includes($p.node($p.depth - 1).type.name)) return
  const fin = $p.end()
  const c = view.coordsAtPos(fin)
  const dom = view.dom as HTMLElement
  const esc = dom.getBoundingClientRect().width / (dom.offsetWidth || 1) || 1
  // solo en la última línea del párrafo y lejos del final del texto (más de 8 mm)
  if (event.clientY < c.top - 2 || event.clientY > c.bottom + 2 || event.clientX - c.right < 8 * MM * esc) return
  const cs = getComputedStyle(p)
  const lienzo = document.createElement('canvas').getContext('2d')
  if (!lienzo) return
  lienzo.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  const espacio = lienzo.measureText(' ').width || 4
  const n = Math.min(200, Math.round((event.clientX - c.right) / esc / espacio))
  if (n < 1) return
  const x0 = event.clientX
  const y0 = event.clientY
  const docAntes = view.state.doc
  const soltar = (e: MouseEvent) => {
    window.removeEventListener('mouseup', soltar, true)
    if (Math.abs(e.clientX - x0) > 4 || Math.abs(e.clientY - y0) > 4) return
    setTimeout(() => {
      if (view.isDestroyed || view.state.doc !== docAntes) return
      const marcas = view.state.doc.resolve(fin).marks()
      const tr = view.state.tr.insert(fin, view.state.schema.text(' '.repeat(n), marcas))
      tr.setSelection(TextSelection.create(tr.doc, fin + n))
      view.dispatch(tr)
      espaciosDelClic = { view, doc: view.state.doc, desde: fin, hasta: fin + n }
    }, 0)
  }
  window.addEventListener('mouseup', soltar, true)
}

let avisoPartido = 0

/**
 * Escribir en cualquier punto: un clic debajo del texto crea las líneas que faltan hasta ahí
 * (y, si fue lejos del margen, la última empieza a esa altura horizontal).
 * Devuelve false si no corresponde (clic a la altura del texto o cara que sigue en la siguiente).
 */
function escribirDondeClic(view: EditorView, event: MouseEvent, caraId: string): boolean {
  const doc = view.state.doc
  const ultimo = view.dom.lastElementChild as HTMLElement | null
  if (!ultimo) return false
  const dom = view.dom as HTMLElement
  const r = dom.getBoundingClientRect()
  const esc = r.width / (dom.offsetWidth || 1) || 1
  const fondo = (ultimo.getBoundingClientRect().bottom - r.top) / esc
  const y = (event.clientY - r.top) / esc
  if (y <= fondo) return false
  const cs = getComputedStyle(dom)
  const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 15) * 1.5
  const paso = pasoLinea(view)
  const antes = parseFloat(getComputedStyle(ultimo).marginBottom) || 0
  // la línea nueva k ocupa [fondo + antes + (k-1)·paso, fondo + antes + k·paso)
  let lineas = Math.max(1, Math.floor((y - fondo - antes) / paso) + 1)
  // que la última no se salga por abajo (pasaría a la cara siguiente)
  const zona = dom.closest('.cv-area') as HTMLElement | null
  const alto = zona ? Math.max(y, (zona.getBoundingClientRect().bottom - r.top) / esc) : Infinity
  while (lineas > 1 && fondo + antes + (lineas - 1) * paso + lh > alto) lineas--
  if (fondo + antes + (lineas - 1) * paso + lh > alto) return false
  const ultimoNodo = doc.lastChild
  // si el último bloque está partido (sigue en la cara siguiente), escribir debajo lo cortaría en dos
  if (ultimoNodo?.attrs.splitId && ultimoNodo.type.name !== 'paragraph' && sigueEnLaSiguiente(caraId, ultimoNodo.attrs.splitId as string)) {
    // se explica una vez por minuto (antes el clic no hacía nada y no se sabía por qué)
    const ahora = Date.now()
    if (ahora - avisoPartido > 60_000) {
      avisoPartido = ahora
      getStore().avisar(
        'Aquí no se puede escribir: el bloque de arriba sigue en la cara siguiente. Escribe después de su última parte, o achícalo (letra o ancho) para que entre entero en esta cara.',
        'info',
      )
    }
    return false
  }
  event.preventDefault()
  const xMm = xDelClic(view, event)
  const tipo = view.state.schema.nodes.paragraph
  const tr = view.state.tr
  const nuevos = Array.from({ length: lineas }, (_, i) => tipo.create(i === lineas - 1 && xMm ? { margenIzq: xMm } : null))
  tr.insert(doc.content.size, nuevos)
  tr.setSelection(TextSelection.atEnd(tr.doc))
  view.dispatch(tr)
  view.focus()
  return true
}

/**
 * Contenido de la cara listo para el editor. Si trae algo que esta versión no conoce, se abre con
 * todo su texto (en vez de vacía) y el original se guarda una vez como copia de rescate.
 */
function contenidoSeguro(caraId: string): JSONContent {
  const c = getStore().contenidos[caraId] ?? DOC_VACIO
  // las calculadoras antiguas (un bloque que no se podía partir) pasan a la calculadora en partes
  const r = abrirSeguro(migrarCalculadoras(c), esquemaCV())
  if (r.reparado) {
    const clave = `rescate:${caraId}`
    void leerClave(clave).then((ya) => (ya ? undefined : escribirClave(clave, { fecha: Date.now(), original: c })))
    getStore().avisar('Una cara traía elementos que esta versión de la app no conoce: se abrió con todo su texto y se guardó una copia del original. Si usas la app en otra pestaña o equipo, recarga esta página (Ctrl + F5).', 'error')
  }
  return r.doc
}

function EditorCara({ caraId, area, lectura, nombre }: { caraId: string; area: React.RefObject<HTMLDivElement | null>; lectura: boolean; nombre: string }) {
  const extensiones = useMemo(() => crearExtensiones(), [])
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const volcar = useRef<() => void>(() => {})
  // Último documento que ya está en el store: si la paginación mueve texto y lo devuelve,
  // el documento queda igual y no se marca como cambio (evita subidas a la nube sin cambios reales).
  const base = useRef<EditorState['doc'] | null>(null)

  // El contenido solo se usa al crear el editor: se lee una vez (antes se revisaba el documento entero en
  // cada redibujo, y si la cara traía algo desconocido el aviso salía otra vez).
  const [contenidoInicial] = useState(() => contenidoSeguro(caraId))
  // Las opciones del editor no cambian entre redibujos. Si fueran un objeto nuevo cada vez, TipTap las
  // volvía a aplicar enteras en cada clic que cambiaba la cara activa (más lento en caras largas).
  const editorProps = useMemo<EditorProps>(
    () => ({
      // El editor es un campo de texto (role="textbox"): con nombre, el lector de pantalla dice qué cara es
      // (aviso de accesibilidad de Vercel, 2 dic 2026: «ARIA input fields must have an accessible name»).
      attributes: { class: 'cv-pm', spellcheck: 'true', lang: 'es', 'data-cara': caraId, 'aria-label': `Texto de la ${nombre}`, 'aria-multiline': 'true' },
      // al escribir cerca del borde de la pantalla, el cursor queda con aire (no pegado abajo)
      scrollThreshold: 48,
      scrollMargin: 96,
      handleClick(view, _pos, event) {
        const a = (event.target as HTMLElement).closest('a[href]') as HTMLAnchorElement | null
        if (!a || a.closest('.cv-indice-nodo') || a.hasAttribute('data-adjunto')) return false
        const href = a.getAttribute('href') || ''
        if (href.startsWith('#cara:')) {
          event.preventDefault()
          const destino = href.slice(6)
          if (getStore().biblioteca.caras[destino]) getStore().irA(destino)
          else getStore().avisar('La cara de este enlace ya no existe (se eliminó). Edita el enlace con Ctrl+K para apuntar a otra.', 'error')
          return true
        }
        if (event.ctrlKey || event.metaKey || !view.editable) {
          window.open(href, '_blank', 'noopener')
          return true
        }
        getStore().avisar('Ctrl + clic para abrir el enlace', 'info')
        return false
      },
      handleDOMEvents: {
        mousedown(view, event) {
          if (!view.editable || event.button !== 0) return false
          quitarEspaciosDelClic(view)
          if (clicEnLado(view, event)) return true
          clicTrasTexto(view, event)
          clicEnLineaVacia(view, event)
          if (event.target !== view.dom) return false
          return escribirDondeClic(view, event, caraId)
        },
        mouseover(_view, event) {
          const el = (event.target as HTMLElement).closest('.cv-nota[data-nota]') as HTMLElement | null
          if (el) window.dispatchEvent(new CustomEvent('cv-nota-hover', { detail: { caraId, id: el.dataset.nota, el } }))
          return false
        },
      },
    }),
    [caraId, nombre],
  )

  const editor = useEditor({
    extensions: extensiones,
    content: contenidoInicial,
    editable: !lectura,
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps,
    onCreate({ editor: ed }) {
      base.current = ed.state.doc
      if (area.current) registrarEditor(caraId, ed, area.current)
      const foco = tomarFoco(caraId)
      setTimeout(() => {
        programarRevision(caraId)
        if (foco != null && !ed.isDestroyed) {
          try {
            ed.chain().setTextSelection(Math.min(foco, ed.state.doc.content.size)).focus().run()
            ed.view.dom.closest('[data-cara-bloque]')?.scrollIntoView({ block: 'nearest' })
          } catch {
            /* nada */
          }
        }
      }, 30)
    },
    onUpdate({ editor: ed, transaction }) {
      if (temporizador.current) clearTimeout(temporizador.current)
      volcar.current = () => {
        if (temporizador.current) {
          clearTimeout(temporizador.current)
          temporizador.current = null
        }
        limpiarPendiente(caraId)
        if (!ed.isDestroyed && !(base.current && ed.state.doc.eq(base.current))) {
          getStore().setContenido(caraId, ed.getJSON())
          base.current = ed.state.doc
        }
        volcar.current = () => {}
      }
      marcarPendiente(caraId, () => volcar.current())
      temporizador.current = setTimeout(() => volcar.current(), transaction.getMeta('paginacion') ? 60 : 350)
      if (transaction.getMeta('addToHistory') !== false && !transaction.getMeta('paginacion')) marcarEdicionTexto()
      programarRevision(caraId)
    },
    onFocus() {
      setEditorActivo(caraId)
      if (getStore().ui.caraActivaId !== caraId) getStore().setUI({ caraActivaId: caraId })
    },
    onBlur() {
      if (temporizador.current) volcar.current()
    },
  })

  // Clic en la hoja fuera del texto (el editor solo mide lo que ocupa su contenido):
  // se escribe donde se tocó, igual que un clic debajo del texto.
  useEffect(() => {
    const el = area.current
    if (!el || !editor || lectura) return
    const alPulsar = (e: MouseEvent) => {
      if (editor.isDestroyed || e.button !== 0) return
      const t = e.target as HTMLElement
      if (editor.view.dom.contains(t) || (t !== el && !t.classList.contains('cv-editor'))) return
      e.preventDefault()
      if (clicEnLineaVacia(editor.view, e, true)) return
      if (!escribirDondeClic(editor.view, e, caraId)) editor.commands.focus('end')
    }
    el.addEventListener('mousedown', alPulsar)
    return () => el.removeEventListener('mousedown', alPulsar)
  }, [editor, area, caraId, lectura])

  // registro y volcado pendiente al desmontar
  useEffect(() => {
    if (!editor) return
    if (area.current) registrarEditor(caraId, editor, area.current)
    const ed = editor
    return () => {
      if (temporizador.current) volcar.current()
      quitarEditor(caraId, ed)
    }
  }, [editor, caraId, area])

  // Contenido cambiado desde fuera (importar, deshacer de estructura, restaurar versión)
  const version = useStore((s) => s.versiones[caraId] ?? 0)
  const primera = useRef(true)
  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    if (!editor || editor.isDestroyed) return
    // Fuera del deshacer del texto: Ctrl+Z no debe devolver una importación o una bajada de la nube
    // a medias, ni borrar lo que se puede rehacer.
    editor.chain().setMeta('addToHistory', false).setContent(contenidoSeguro(caraId), { emitUpdate: false }).run()
    base.current = editor.state.doc
    programarRevision(caraId)
  }, [version, editor, caraId])

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.setEditable(!lectura)
  }, [editor, lectura])

  // Al cambiar el tamaño de la hoja o de la letra, se revisa el paginado.
  const props = useStore((s) => s.biblioteca.caras[caraId]?.props)
  const modo = useStore((s) => s.biblioteca.caras[caraId]?.modo)
  const temas = useStore((s) => s.biblioteca.caras[caraId]?.temas.length)
  useEffect(() => {
    const t = setTimeout(() => programarRevision(caraId), 40)
    return () => clearTimeout(t)
  }, [props, modo, temas, caraId])

  return <EditorContent editor={editor} className="cv-editor" />
}


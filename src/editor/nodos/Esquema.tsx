import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react'
import { createElement, useRef, useState } from 'react'
import { ArrowRight, Circle, Copy, Diamond, Grid3x3, Minus, Square, Trash2, Type } from 'lucide-react'
import { uid } from '../../lib/ids'

export type TipoForma =
  | 'rect'
  | 'elipse'
  | 'rombo'
  | 'texto'
  | 'flecha'
  | 'linea'
  | 'terminal'
  | 'datos'
  | 'documento'
  | 'subproceso'
  | 'cilindro'
  | 'hexagono'
  | 'manual'
  | 'nota'

/** Punto de una forma donde se engancha un conector: arriba, abajo, derecha, izquierda. */
export type PuntoAnclaje = 'n' | 's' | 'e' | 'o'
export interface Anclaje {
  id: string
  punto: PuntoAnclaje
}

export interface Forma {
  id: string
  tipo: TipoForma
  x: number
  y: number
  w: number
  h: number
  texto: string
  /** Color del borde (y del texto en la forma «texto»). */
  color: string
  relleno: string
  /** Color del texto; si no hay, se elige solo para que se lea sobre el relleno. */
  colorTexto?: string
  /** Conectores (línea o flecha) enganchados a otra forma: siguen a la forma al moverla. */
  desde?: Anclaje | null
  hasta?: Anclaje | null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    esquemaCV: {
      insertarEsquema: () => ReturnType
    }
  }
}

const COLORES = ['#1d4ed8', '#0f766e', '#b91c1c', '#c2410c', '#7c3aed', '#334155']
const RELLENOS = ['#dbeafe', '#ccfbf1', '#fee2e2', '#ffedd5', '#ede9fe', '#ffffff', 'none']
const PASO_CUADRICULA = 20
const IMAN = 10

/** Formas de diagramas de flujo y procesos (además de las de la barra). */
export const FORMAS_PROCESO: { tipo: TipoForma; nombre: string }[] = [
  { tipo: 'terminal', nombre: 'Inicio / fin' },
  { tipo: 'rect', nombre: 'Proceso' },
  { tipo: 'rombo', nombre: 'Decisión' },
  { tipo: 'datos', nombre: 'Entrada / salida de datos' },
  { tipo: 'documento', nombre: 'Documento' },
  { tipo: 'subproceso', nombre: 'Subproceso' },
  { tipo: 'cilindro', nombre: 'Base de datos' },
  { tipo: 'hexagono', nombre: 'Preparación' },
  { tipo: 'manual', nombre: 'Operación manual' },
  { tipo: 'nota', nombre: 'Nota / comentario' },
  { tipo: 'elipse', nombre: 'Conector / evento' },
]

const esLinea = (f: Forma) => f.tipo === 'linea' || f.tipo === 'flecha'

/** Negro o blanco, lo que mejor se lea sobre el relleno. */
export function contraste(relleno: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(relleno.trim())
  if (!m) return '#0f172a'
  const hex = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1]
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return (r * 299 + g * 587 + b * 114) / 1000 < 150 ? '#ffffff' : '#0f172a'
}

export function colorDelTexto(f: Forma): string {
  if (f.colorTexto) return f.colorTexto
  if (f.tipo === 'texto') return f.color
  return f.relleno === 'none' ? '#0f172a' : contraste(f.relleno)
}

export function puntoDeAnclaje(f: Forma, p: PuntoAnclaje): { x: number; y: number } {
  if (p === 'n') return { x: f.x + f.w / 2, y: f.y }
  if (p === 's') return { x: f.x + f.w / 2, y: f.y + f.h }
  if (p === 'e') return { x: f.x + f.w, y: f.y + f.h / 2 }
  return { x: f.x, y: f.y + f.h / 2 }
}

/** Recalcula los extremos de los conectores enganchados (si la forma ya no existe, quedan sueltos). */
export function resolverConectores(formas: Forma[]): Forma[] {
  const porId = new Map(formas.filter((f) => !esLinea(f)).map((f) => [f.id, f]))
  return formas.map((f) => {
    if (!esLinea(f) || (!f.desde && !f.hasta)) return f
    const a = f.desde && porId.get(f.desde.id)
    const b = f.hasta && porId.get(f.hasta.id)
    const ini = a ? puntoDeAnclaje(a, f.desde!.punto) : { x: f.x, y: f.y }
    const fin = b ? puntoDeAnclaje(b, f.hasta!.punto) : { x: f.x + f.w, y: f.y + f.h }
    return { ...f, x: ini.x, y: ini.y, w: fin.x - ini.x, h: fin.y - ini.y, desde: a ? f.desde : null, hasta: b ? f.hasta : null }
  })
}

type Geometria = { el: 'rect' | 'ellipse' | 'polygon' | 'path'; attrs: Record<string, string | number> }

/** Figura SVG de una forma (la misma para la hoja y para exportar). */
function geometria(f: Forma): Geometria | null {
  const { x, y, w, h } = f
  const r = (n: number) => Math.round(n * 10) / 10
  const poligono = (pts: [number, number][]): Geometria => ({ el: 'polygon', attrs: { points: pts.map(([a, b]) => `${r(a)},${r(b)}`).join(' ') } })
  const s = Math.min(20, w * 0.2)
  switch (f.tipo) {
    case 'rect':
      return { el: 'rect', attrs: { x, y, width: w, height: h, rx: 8 } }
    case 'terminal':
      return { el: 'rect', attrs: { x, y, width: w, height: h, rx: r(Math.min(h, w) / 2) } }
    case 'elipse':
      return { el: 'ellipse', attrs: { cx: x + w / 2, cy: y + h / 2, rx: Math.abs(w / 2), ry: Math.abs(h / 2) } }
    case 'rombo':
      return poligono([[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]])
    case 'datos':
      return poligono([[x + s, y], [x + w, y], [x + w - s, y + h], [x, y + h]])
    case 'manual':
      return poligono([[x, y], [x + w, y], [x + w - s, y + h], [x + s, y + h]])
    case 'hexagono':
      return poligono([[x + s, y], [x + w - s, y], [x + w, y + h / 2], [x + w - s, y + h], [x + s, y + h], [x, y + h / 2]])
    case 'documento': {
      const b = y + h * 0.85
      return { el: 'path', attrs: { d: `M${x},${y} H${x + w} V${r(b)} Q${r(x + w * 0.75)},${r(y + h * 1.02)} ${r(x + w / 2)},${r(b)} T${x},${r(b)} Z` } }
    }
    case 'subproceso': {
      const m = Math.min(12, w * 0.1)
      return { el: 'path', attrs: { d: `M${x},${y} H${x + w} V${y + h} H${x} Z M${r(x + m)},${y} V${y + h} M${r(x + w - m)},${y} V${y + h}` } }
    }
    case 'cilindro': {
      const ry = Math.min(12, h * 0.15)
      const rx = r(w / 2)
      return {
        el: 'path',
        attrs: { d: `M${x},${r(y + ry)} A${rx},${r(ry)} 0 0 1 ${x + w},${r(y + ry)} V${r(y + h - ry)} A${rx},${r(ry)} 0 0 1 ${x},${r(y + h - ry)} Z M${x},${r(y + ry)} A${rx},${r(ry)} 0 0 0 ${x + w},${r(y + ry)}` },
      }
    }
    case 'nota': {
      const c = Math.min(16, w * 0.2, h * 0.3)
      return { el: 'path', attrs: { d: `M${x},${y} H${r(x + w - c)} L${x + w},${r(y + c)} V${y + h} H${x} Z M${r(x + w - c)},${y} V${r(y + c)} H${x + w}` } }
    }
    default:
      return null
  }
}

const relleno = (f: Forma) => (f.relleno === 'none' ? 'transparent' : f.relleno)

/** Figura de una forma cerrada (las líneas y flechas se dibujan aparte). */
function svgForma(f: Forma) {
  const g = geometria(f)
  if (!g) return null
  return createElement(g.el, { ...g.attrs, stroke: f.color, strokeWidth: 2, fill: relleno(f) })
}

/** SVG estático (para exportar, imprimir y Google Sites). */
export function svgEsquemaTexto(formasGuardadas: Forma[], ancho: number, alto: number): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const formas = resolverConectores(formasGuardadas)
  const marcadores = new Set<string>()
  const partes = formas.map((f) => {
    let g = ''
    if (esLinea(f)) {
      if (f.tipo === 'flecha') marcadores.add(f.color)
      const id = `p${f.color.replace(/[^0-9a-z]/gi, '')}`
      g = `<line x1="${f.x}" y1="${f.y}" x2="${f.x + f.w}" y2="${f.y + f.h}" stroke="${esc(f.color)}" stroke-width="2"${f.tipo === 'flecha' ? ` marker-end="url(#${id})"` : ''}/>`
    } else {
      const geo = geometria(f)
      if (geo) {
        const attrs = Object.entries(geo.attrs)
          .map(([k, v]) => `${k}="${esc(String(v))}"`)
          .join(' ')
        g = `<${geo.el} ${attrs} stroke="${esc(f.color)}" stroke-width="2" fill="${esc(relleno(f))}"/>`
      }
    }
    const t = f.texto
      ? `<text x="${f.x + (f.tipo === 'texto' ? 0 : f.w / 2)}" y="${f.y + f.h / 2}" text-anchor="${f.tipo === 'texto' ? 'start' : 'middle'}" dominant-baseline="middle" font-family="Inter, Arial, sans-serif" font-size="14" fill="${esc(colorDelTexto(f))}">${esc(f.texto)}</text>`
      : ''
    return g + t
  })
  const defs = [...marcadores]
    .map((c) => `<marker id="p${c.replace(/[^0-9a-z]/gi, '')}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${esc(c)}"/></marker>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}"><defs>${defs}</defs>${partes.join('')}</svg>`
}

export const Esquema = Node.create({
  name: 'esquema',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { formas: { default: [] }, ancho: { default: 600 }, alto: { default: 320 }, cuadricula: { default: false } }
  },
  parseHTML: () => [
    {
      tag: 'div[data-esquema]',
      getAttrs: (el) => {
        try {
          return JSON.parse((el as HTMLElement).getAttribute('data-esquema') || '{}')
        } catch {
          return {}
        }
      },
    },
  ],
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-esquema': JSON.stringify(node.attrs), class: 'cv-esquema' }), ['span', {}, `Esquema (${(node.attrs.formas as Forma[]).length} formas)`]]
  },
  addCommands() {
    return {
      insertarEsquema:
        () =>
        ({ commands }) => {
          const a = uid('f')
          const b = uid('f')
          return commands.insertContent({
            type: this.name,
            attrs: {
              ancho: 600,
              alto: 300,
              formas: [
                { id: a, tipo: 'rect', x: 40, y: 110, w: 150, h: 70, texto: 'Idea', color: '#1d4ed8', relleno: '#dbeafe' },
                { id: uid('f'), tipo: 'flecha', x: 190, y: 145, w: 120, h: 0, texto: '', color: '#334155', relleno: 'none', desde: { id: a, punto: 'e' }, hasta: { id: b, punto: 'o' } },
                { id: b, tipo: 'rombo', x: 310, y: 95, w: 170, h: 100, texto: '¿Decisión?', color: '#c2410c', relleno: '#ffedd5' },
              ],
            },
          })
        },
    }
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaEsquema)
  },
})

type ModoArrastre = 'mover' | 'tamano' | 'inicio' | 'fin'

function VistaEsquema({ node, updateAttributes, selected, deleteNode, editor }: ReactNodeViewProps) {
  const guardadas = (node.attrs.formas as Forma[]) || []
  const formas = resolverConectores(guardadas)
  const ancho = node.attrs.ancho as number
  const alto = node.attrs.alto as number
  const cuadricula = !!node.attrs.cuadricula
  const [activa, setActiva] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [uniendo, setUniendo] = useState<{ x: number; y: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const editable = editor.isEditable && selected
  const guardar = (fs: Forma[]) => updateAttributes({ formas: resolverConectores(fs) })
  const iman = (n: number) => (cuadricula ? Math.round(n / IMAN) * IMAN : Math.round(n))

  const punto = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * ancho, y: ((e.clientY - r.top) / r.height) * alto }
  }

  /** Punto de anclaje de otra forma cerca del ratón (para enganchar un conector). */
  const anclajeCerca = (p: { x: number; y: number }, excepto: string): (Anclaje & { x: number; y: number }) | null => {
    let mejor: (Anclaje & { x: number; y: number }) | null = null
    let dist = 16
    for (const f of formas) {
      if (f.id === excepto || esLinea(f) || f.tipo === 'texto') continue
      for (const k of ['n', 's', 'e', 'o'] as PuntoAnclaje[]) {
        const a = puntoDeAnclaje(f, k)
        const d = Math.hypot(a.x - p.x, a.y - p.y)
        if (d < dist) {
          dist = d
          mejor = { id: f.id, punto: k, ...a }
        }
      }
    }
    return mejor
  }

  const arrastrar = (e: React.MouseEvent, f: Forma, modo: ModoArrastre) => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
    setActiva(f.id)
    const p0 = punto(e)
    const orig = { ...f }
    const mover = (ev: MouseEvent) => {
      const p = punto(ev)
      const dx = p.x - p0.x
      const dy = p.y - p0.y
      let cambio: Partial<Forma>
      if (modo === 'mover') cambio = esLinea(orig) ? { x: iman(orig.x + dx), y: iman(orig.y + dy), desde: null, hasta: null } : { x: iman(orig.x + dx), y: iman(orig.y + dy) }
      else if (modo === 'tamano') cambio = { w: Math.max(20, iman(orig.w + dx)), h: Math.max(16, iman(orig.h + dy)) }
      else {
        // extremo de un conector: se engancha al punto de una forma si está cerca
        const a = anclajeCerca(p, orig.id)
        const q = a ?? { x: iman(p.x), y: iman(p.y) }
        setUniendo({ x: q.x, y: q.y })
        const ancla = a ? { id: a.id, punto: a.punto } : null
        const fin = { x: orig.x + orig.w, y: orig.y + orig.h }
        cambio = modo === 'inicio' ? { x: q.x, y: q.y, w: fin.x - q.x, h: fin.y - q.y, desde: ancla } : { w: q.x - orig.x, h: q.y - orig.y, hasta: ancla }
      }
      guardar(guardadas.map((x) => (x.id === f.id ? { ...x, ...cambio } : x)))
    }
    const soltar = () => {
      setUniendo(null)
      window.removeEventListener('mousemove', mover)
      window.removeEventListener('mouseup', soltar)
    }
    window.addEventListener('mousemove', mover)
    window.addEventListener('mouseup', soltar)
  }

  const agregar = (tipo: TipoForma) => {
    const base: Forma = { id: uid('f'), tipo, x: iman(30 + Math.random() * 60), y: iman(30 + Math.random() * 40), w: 140, h: 60, texto: '', color: '#1d4ed8', relleno: '#dbeafe' }
    if (tipo === 'texto') Object.assign(base, { w: 160, h: 28, texto: 'Texto', relleno: 'none', color: '#0f172a' })
    if (esLinea(base)) Object.assign(base, { w: 120, h: 0, relleno: 'none', color: '#334155' })
    if (tipo === 'elipse') Object.assign(base, { w: 120, h: 70 })
    if (tipo === 'rombo') Object.assign(base, { w: 140, h: 90, relleno: '#ffedd5', color: '#c2410c' })
    if (tipo === 'terminal') Object.assign(base, { w: 140, h: 50, relleno: '#dcfce7', color: '#15803d', texto: 'Inicio' })
    if (tipo === 'documento' || tipo === 'nota') Object.assign(base, { relleno: '#fef9c3', color: '#a16207', h: 70 })
    if (tipo === 'cilindro') Object.assign(base, { w: 110, h: 80, relleno: '#e0e7ff', color: '#4338ca' })
    const nombre = FORMAS_PROCESO.find((x) => x.tipo === tipo)?.nombre
    if (!base.texto && nombre && tipo !== 'rect' && tipo !== 'elipse') base.texto = nombre.split(' / ')[0]
    guardar([...guardadas, base])
    setActiva(base.id)
  }
  const fa = formas.find((f) => f.id === activa)
  const actualizar = (patch: Partial<Forma>) => fa && guardar(guardadas.map((f) => (f.id === fa.id ? { ...f, ...patch } : f)))
  const borrar = (id: string) => {
    // los conectores enganchados a la forma quedan sueltos donde estaban
    guardar(guardadas.filter((f) => f.id !== id).map((f) => ({ ...f, desde: f.desde?.id === id ? null : f.desde, hasta: f.hasta?.id === id ? null : f.hasta })))
    setActiva(null)
  }

  const redimensionarLienzo = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const x0 = e.clientX
    const y0 = e.clientY
    const el = svg.current!
    const esc = el.getBoundingClientRect().width / ancho || 1
    let w = ancho
    let h = alto
    const mover = (ev: MouseEvent) => {
      w = Math.max(200, Math.round(ancho + (ev.clientX - x0) / esc))
      h = Math.max(120, Math.round(alto + (ev.clientY - y0) / esc))
      el.style.width = `${w}px`
      el.style.height = `${h}px`
    }
    const soltar = () => {
      window.removeEventListener('mousemove', mover)
      window.removeEventListener('mouseup', soltar)
      updateAttributes({ ancho: w, alto: h })
    }
    window.addEventListener('mousemove', mover)
    window.addEventListener('mouseup', soltar)
  }

  const colorFijo = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff')
  const flechas = [...new Set(formas.filter((f) => f.tipo === 'flecha').map((f) => f.color))]
  const idPunta = (c: string) => `cv-punta-${c.replace(/[^0-9a-z]/gi, '')}`

  return (
    <NodeViewWrapper className={`cv-esquema ${selected ? 'cv-sel' : ''}`}>
      {editable && (
        <div className="cv-fig-barra cv-esquema-barra" contentEditable={false}>
          <button title="Rectángulo (proceso)" onClick={() => agregar('rect')}>
            <Square size={14} />
          </button>
          <button title="Elipse" onClick={() => agregar('elipse')}>
            <Circle size={14} />
          </button>
          <button title="Rombo (decisión)" onClick={() => agregar('rombo')}>
            <Diamond size={14} />
          </button>
          <button title="Flecha (arrastra sus puntas a una forma para engancharla)" onClick={() => agregar('flecha')}>
            <ArrowRight size={14} />
          </button>
          <button title="Línea" onClick={() => agregar('linea')}>
            <Minus size={14} />
          </button>
          <button title="Texto" onClick={() => agregar('texto')}>
            <Type size={14} />
          </button>
          <select
            className="cv-esquema-mas"
            value=""
            aria-label="Más formas de procesos"
            title="Más formas de procesos y proyectos"
            onChange={(e) => e.target.value && agregar(e.target.value as TipoForma)}
          >
            <option value="">Más formas…</option>
            {FORMAS_PROCESO.map((f) => (
              <option key={f.tipo} value={f.tipo}>
                {f.nombre}
              </option>
            ))}
          </select>
          <button title={cuadricula ? 'Quitar la cuadrícula' : 'Mostrar cuadrícula (las formas se alinean solas)'} className={cuadricula ? 'on' : ''} onClick={() => updateAttributes({ cuadricula: !cuadricula })}>
            <Grid3x3 size={14} />
          </button>
          {fa && (
            <>
              <span className="sep" />
              <span className="cv-esquema-rotulo">Borde</span>
              {COLORES.map((c) => (
                <button key={c} className="cv-muestra" style={{ background: c }} title="Color del borde" onClick={() => actualizar({ color: c })} />
              ))}
              <input type="color" className="cv-esquema-color" value={colorFijo(fa.color)} title="Otro color del borde (HEX, RGB, HSL o cuentagotas)" aria-label="Otro color del borde" onChange={(e) => actualizar({ color: e.target.value })} />
              {!esLinea(fa) && fa.tipo !== 'texto' && (
                <>
                  <span className="sep" />
                  <span className="cv-esquema-rotulo">Relleno</span>
                  {RELLENOS.map((c) => (
                    <button key={c} className="cv-muestra" style={{ background: c === 'none' ? 'repeating-linear-gradient(45deg,#fff,#fff 3px,#cbd5e1 3px,#cbd5e1 6px)' : c }} title={c === 'none' ? 'Sin relleno' : 'Relleno'} onClick={() => actualizar({ relleno: c })} />
                  ))}
                  <input type="color" className="cv-esquema-color" value={colorFijo(fa.relleno)} title="Otro relleno (HEX, RGB, HSL o cuentagotas)" aria-label="Otro relleno" onChange={(e) => actualizar({ relleno: e.target.value })} />
                </>
              )}
              {!esLinea(fa) && (
                <>
                  <span className="sep" />
                  <span className="cv-esquema-rotulo">Texto</span>
                  <input type="color" className="cv-esquema-color" value={colorFijo(colorDelTexto(fa))} title="Color del texto (HEX, RGB, HSL o cuentagotas)" aria-label="Color del texto" onChange={(e) => actualizar(fa.tipo === 'texto' ? { color: e.target.value, colorTexto: e.target.value } : { colorTexto: e.target.value })} />
                  {fa.colorTexto && fa.tipo !== 'texto' && (
                    <button className="cv-esquema-auto" title="Color del texto automático (el que mejor se lea)" onClick={() => actualizar({ colorTexto: undefined })}>
                      Auto
                    </button>
                  )}
                </>
              )}
              <span className="sep" />
              <button title="Duplicar forma" onClick={() => { const n = { ...fa, id: uid('f'), x: fa.x + 20, y: fa.y + 20, desde: null, hasta: null }; guardar([...guardadas, n]); setActiva(n.id) }}>
                <Copy size={14} />
              </button>
              <button title="Borrar forma" onClick={() => borrar(fa.id)}>
                <Trash2 size={14} />
              </button>
            </>
          )}
          <span className="sep" />
          <button className="cv-esquema-quitar" title="Eliminar el esquema" onClick={() => deleteNode()}>
            Quitar esquema
          </button>
        </div>
      )}
      <div className="cv-esquema-lienzo" contentEditable={false} style={{ width: ancho, maxWidth: '100%' }}>
        <svg ref={svg} viewBox={`0 0 ${ancho} ${alto}`} width={ancho} height={alto} style={{ maxWidth: '100%', height: 'auto' }} onMouseDown={() => editable && setActiva(null)}>
          <defs>
            {flechas.map((c) => (
              <marker key={c} id={idPunta(c)} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={c} />
              </marker>
            ))}
            <pattern id={`cv-cuad-${node.attrs.ancho}-${node.attrs.alto}`} width={PASO_CUADRICULA} height={PASO_CUADRICULA} patternUnits="userSpaceOnUse">
              <path d={`M${PASO_CUADRICULA},0 L0,0 0,${PASO_CUADRICULA}`} fill="none" stroke="#cbd5e1" strokeWidth={0.6} />
            </pattern>
          </defs>
          {cuadricula && <rect x={0} y={0} width={ancho} height={alto} fill={`url(#cv-cuad-${node.attrs.ancho}-${node.attrs.alto})`} pointerEvents="none" />}
          {formas.map((f) => {
            const linea = esLinea(f)
            return (
              <g key={f.id} className={`cv-forma ${activa === f.id && editable ? 'activa' : ''}`} onMouseDown={(e) => arrastrar(e, f, 'mover')} onDoubleClick={() => editable && !linea && setEditando(f.id)}>
                {linea ? (
                  <line x1={f.x} y1={f.y} x2={f.x + f.w} y2={f.y + f.h} stroke={f.color} strokeWidth={2} markerEnd={f.tipo === 'flecha' ? `url(#${idPunta(f.color)})` : undefined} />
                ) : (
                  svgForma(f)
                )}
                {linea && <line x1={f.x} y1={f.y} x2={f.x + f.w} y2={f.y + f.h} stroke="transparent" strokeWidth={12} />}
                {f.tipo === 'texto' && <rect x={f.x} y={f.y} width={f.w} height={f.h} fill="transparent" />}
                {f.texto && editando !== f.id && (
                  <text x={f.x + (f.tipo === 'texto' ? 0 : f.w / 2)} y={f.y + f.h / 2} textAnchor={f.tipo === 'texto' ? 'start' : 'middle'} dominantBaseline="middle" fontSize={14} fill={colorDelTexto(f)}>
                    {f.texto}
                  </text>
                )}
                {editando === f.id && (
                  <foreignObject x={f.x} y={f.y + f.h / 2 - 14} width={Math.max(120, Math.abs(f.w))} height={28}>
                    <input
                      className="cv-esquema-input"
                      autoFocus
                      defaultValue={f.texto}
                      onKeyDown={(e) => {
                        e.stopPropagation()
                        if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur()
                      }}
                      onBlur={(e) => {
                        guardar(guardadas.map((x) => (x.id === f.id ? { ...x, texto: e.target.value } : x)))
                        setEditando(null)
                      }}
                    />
                  </foreignObject>
                )}
                {activa === f.id && editable && !linea && <circle cx={f.x + f.w} cy={f.y + f.h} r={6} className="cv-forma-asa" onMouseDown={(e) => arrastrar(e, f, 'tamano')} />}
                {activa === f.id && editable && linea && (
                  <>
                    <circle cx={f.x} cy={f.y} r={6} className={`cv-forma-asa ${f.desde ? 'enganchada' : ''}`} onMouseDown={(e) => arrastrar(e, f, 'inicio')} />
                    <circle cx={f.x + f.w} cy={f.y + f.h} r={6} className={`cv-forma-asa ${f.hasta ? 'enganchada' : ''}`} onMouseDown={(e) => arrastrar(e, f, 'fin')} />
                  </>
                )}
              </g>
            )
          })}
          {/* puntos de enganche: se ven al elegir un conector o al arrastrar su punta */}
          {editable && fa && esLinea(fa) &&
            formas
              .filter((f) => !esLinea(f) && f.tipo !== 'texto')
              .flatMap((f) => (['n', 's', 'e', 'o'] as PuntoAnclaje[]).map((k) => ({ k, f, ...puntoDeAnclaje(f, k) })))
              .map((a) => <circle key={`${a.f.id}-${a.k}`} cx={a.x} cy={a.y} r={4} className={`cv-anclaje ${uniendo && Math.hypot(uniendo.x - a.x, uniendo.y - a.y) < 1 ? 'cerca' : ''}`} pointerEvents="none" />)}
        </svg>
        {editable && <span className="cv-esquema-asa" title="Cambiar el tamaño del lienzo" onMouseDown={redimensionarLienzo} />}
        {editable && <small className="cv-esquema-ayuda">Arrastra para mover · doble clic para escribir · punto azul para cambiar el tamaño · arrastra la punta de una flecha a un punto de otra forma para engancharla</small>}
      </div>
    </NodeViewWrapper>
  )
}

import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react'
import { useRef, useState } from 'react'
import { ArrowRight, Circle, Diamond, Minus, Square, Trash2, Type, Copy } from 'lucide-react'
import { uid } from '../../lib/ids'

export type TipoForma = 'rect' | 'elipse' | 'rombo' | 'texto' | 'flecha' | 'linea'
export interface Forma {
  id: string
  tipo: TipoForma
  x: number
  y: number
  w: number
  h: number
  texto: string
  color: string
  relleno: string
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

function svgForma(f: Forma) {
  const comun = { stroke: f.color, strokeWidth: 2, fill: f.relleno === 'none' ? 'transparent' : f.relleno }
  switch (f.tipo) {
    case 'rect':
      return <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={8} {...comun} />
    case 'elipse':
      return <ellipse cx={f.x + f.w / 2} cy={f.y + f.h / 2} rx={Math.abs(f.w / 2)} ry={Math.abs(f.h / 2)} {...comun} />
    case 'rombo':
      return <polygon points={`${f.x + f.w / 2},${f.y} ${f.x + f.w},${f.y + f.h / 2} ${f.x + f.w / 2},${f.y + f.h} ${f.x},${f.y + f.h / 2}`} {...comun} />
    case 'linea':
      return <line x1={f.x} y1={f.y} x2={f.x + f.w} y2={f.y + f.h} stroke={f.color} strokeWidth={2} />
    case 'flecha':
      return <line x1={f.x} y1={f.y} x2={f.x + f.w} y2={f.y + f.h} stroke={f.color} strokeWidth={2} markerEnd="url(#cv-punta)" style={{ color: f.color }} />
    default:
      return null
  }
}

/** SVG estático (para exportar, imprimir y Google Sites). */
export function svgEsquemaTexto(formas: Forma[], ancho: number, alto: number): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const partes = formas.map((f) => {
    const fill = f.relleno === 'none' ? 'transparent' : f.relleno
    let g = ''
    if (f.tipo === 'rect') g = `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="8" stroke="${f.color}" stroke-width="2" fill="${fill}"/>`
    if (f.tipo === 'elipse') g = `<ellipse cx="${f.x + f.w / 2}" cy="${f.y + f.h / 2}" rx="${Math.abs(f.w / 2)}" ry="${Math.abs(f.h / 2)}" stroke="${f.color}" stroke-width="2" fill="${fill}"/>`
    if (f.tipo === 'rombo') g = `<polygon points="${f.x + f.w / 2},${f.y} ${f.x + f.w},${f.y + f.h / 2} ${f.x + f.w / 2},${f.y + f.h} ${f.x},${f.y + f.h / 2}" stroke="${f.color}" stroke-width="2" fill="${fill}"/>`
    if (f.tipo === 'linea' || f.tipo === 'flecha') g = `<line x1="${f.x}" y1="${f.y}" x2="${f.x + f.w}" y2="${f.y + f.h}" stroke="${f.color}" stroke-width="2"${f.tipo === 'flecha' ? ' marker-end="url(#p)"' : ''}/>`
    const t = f.texto
      ? `<text x="${f.x + (f.tipo === 'texto' ? 0 : f.w / 2)}" y="${f.y + f.h / 2}" text-anchor="${f.tipo === 'texto' ? 'start' : 'middle'}" dominant-baseline="middle" font-family="Inter, Arial, sans-serif" font-size="14" fill="${f.tipo === 'texto' ? f.color : '#0f172a'}">${esc(f.texto)}</text>`
      : ''
    return g + t
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}"><defs><marker id="p" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#334155"/></marker></defs>${partes.join('')}</svg>`
}

export const Esquema = Node.create({
  name: 'esquema',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { formas: { default: [] }, ancho: { default: 600 }, alto: { default: 320 } }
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
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              ancho: 600,
              alto: 300,
              formas: [
                { id: uid('f'), tipo: 'rect', x: 40, y: 110, w: 150, h: 70, texto: 'Idea', color: '#1d4ed8', relleno: '#dbeafe' },
                { id: uid('f'), tipo: 'flecha', x: 195, y: 145, w: 110, h: 0, texto: '', color: '#334155', relleno: 'none' },
                { id: uid('f'), tipo: 'rombo', x: 310, y: 95, w: 170, h: 100, texto: '¿Decisión?', color: '#c2410c', relleno: '#ffedd5' },
              ],
            },
          }),
    }
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaEsquema)
  },
})

function VistaEsquema({ node, updateAttributes, selected, deleteNode, editor }: ReactNodeViewProps) {
  const formas = (node.attrs.formas as Forma[]) || []
  const ancho = node.attrs.ancho as number
  const alto = node.attrs.alto as number
  const [activa, setActiva] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const editable = editor.isEditable && selected
  const guardar = (fs: Forma[]) => updateAttributes({ formas: fs })

  const punto = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * ancho, y: ((e.clientY - r.top) / r.height) * alto }
  }

  const arrastrar = (e: React.MouseEvent, f: Forma, modo: 'mover' | 'tamano') => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
    setActiva(f.id)
    const p0 = punto(e)
    const orig = { ...f }
    let ult = formas
    const mover = (ev: MouseEvent) => {
      const p = punto(ev)
      const dx = p.x - p0.x
      const dy = p.y - p0.y
      ult = formas.map((x) =>
        x.id !== f.id
          ? x
          : modo === 'mover'
            ? { ...x, x: Math.round(orig.x + dx), y: Math.round(orig.y + dy) }
            : { ...x, w: Math.round(orig.tipo === 'linea' || orig.tipo === 'flecha' ? orig.w + dx : Math.max(20, orig.w + dx)), h: Math.round(orig.tipo === 'linea' || orig.tipo === 'flecha' ? orig.h + dy : Math.max(16, orig.h + dy)) },
      )
      guardar(ult)
    }
    const soltar = () => {
      window.removeEventListener('mousemove', mover)
      window.removeEventListener('mouseup', soltar)
    }
    window.addEventListener('mousemove', mover)
    window.addEventListener('mouseup', soltar)
  }

  const agregar = (tipo: TipoForma) => {
    const base: Forma = { id: uid('f'), tipo, x: 30 + Math.random() * 60, y: 30 + Math.random() * 40, w: 140, h: 60, texto: '', color: '#1d4ed8', relleno: '#dbeafe' }
    if (tipo === 'texto') Object.assign(base, { w: 160, h: 28, texto: 'Texto', relleno: 'none', color: '#0f172a' })
    if (tipo === 'linea' || tipo === 'flecha') Object.assign(base, { w: 120, h: 0, relleno: 'none', color: '#334155' })
    if (tipo === 'elipse') Object.assign(base, { w: 120, h: 70 })
    if (tipo === 'rombo') Object.assign(base, { w: 140, h: 90, relleno: '#ffedd5', color: '#c2410c' })
    guardar([...formas, base])
    setActiva(base.id)
  }
  const fa = formas.find((f) => f.id === activa)
  const actualizar = (patch: Partial<Forma>) => fa && guardar(formas.map((f) => (f.id === fa.id ? { ...f, ...patch } : f)))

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

  return (
    <NodeViewWrapper className={`cv-esquema ${selected ? 'cv-sel' : ''}`}>
      {editable && (
        <div className="cv-fig-barra cv-esquema-barra" contentEditable={false}>
          <button title="Rectángulo" onClick={() => agregar('rect')}>
            <Square size={14} />
          </button>
          <button title="Elipse" onClick={() => agregar('elipse')}>
            <Circle size={14} />
          </button>
          <button title="Rombo (decisión)" onClick={() => agregar('rombo')}>
            <Diamond size={14} />
          </button>
          <button title="Flecha" onClick={() => agregar('flecha')}>
            <ArrowRight size={14} />
          </button>
          <button title="Línea" onClick={() => agregar('linea')}>
            <Minus size={14} />
          </button>
          <button title="Texto" onClick={() => agregar('texto')}>
            <Type size={14} />
          </button>
          {fa && (
            <>
              <span className="sep" />
              {COLORES.map((c) => (
                <button key={c} className="cv-muestra" style={{ background: c }} title="Color del borde" onClick={() => actualizar({ color: c })} />
              ))}
              <span className="sep" />
              {RELLENOS.map((c) => (
                <button key={c} className="cv-muestra" style={{ background: c === 'none' ? 'repeating-linear-gradient(45deg,#fff,#fff 3px,#cbd5e1 3px,#cbd5e1 6px)' : c }} title={c === 'none' ? 'Sin relleno' : 'Relleno'} onClick={() => actualizar({ relleno: c })} />
              ))}
              <span className="sep" />
              <button title="Duplicar forma" onClick={() => { const n = { ...fa, id: uid('f'), x: fa.x + 20, y: fa.y + 20 }; guardar([...formas, n]); setActiva(n.id) }}>
                <Copy size={14} />
              </button>
              <button title="Borrar forma" onClick={() => { guardar(formas.filter((f) => f.id !== fa.id)); setActiva(null) }}>
                <Trash2 size={14} />
              </button>
            </>
          )}
          <span className="sep" />
          <button title="Eliminar el esquema" onClick={() => deleteNode()}>
            Quitar esquema
          </button>
        </div>
      )}
      <div className="cv-esquema-lienzo" contentEditable={false} style={{ width: ancho, maxWidth: '100%' }}>
        <svg ref={svg} viewBox={`0 0 ${ancho} ${alto}`} width={ancho} height={alto} style={{ maxWidth: '100%', height: 'auto' }} onMouseDown={() => editable && setActiva(null)}>
          <defs>
            <marker id="cv-punta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
            </marker>
          </defs>
          {formas.map((f) => (
            <g key={f.id} className={`cv-forma ${activa === f.id && editable ? 'activa' : ''}`} onMouseDown={(e) => arrastrar(e, f, 'mover')} onDoubleClick={() => editable && setEditando(f.id)}>
              {svgForma(f)}
              {(f.tipo === 'linea' || f.tipo === 'flecha') && <line x1={f.x} y1={f.y} x2={f.x + f.w} y2={f.y + f.h} stroke="transparent" strokeWidth={12} />}
              {f.tipo === 'texto' && <rect x={f.x} y={f.y} width={f.w} height={f.h} fill="transparent" />}
              {f.texto && editando !== f.id && (
                <text x={f.x + (f.tipo === 'texto' ? 0 : f.w / 2)} y={f.y + f.h / 2} textAnchor={f.tipo === 'texto' ? 'start' : 'middle'} dominantBaseline="middle" fontSize={14} fill={f.tipo === 'texto' ? f.color : '#0f172a'}>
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
                      guardar(formas.map((x) => (x.id === f.id ? { ...x, texto: e.target.value } : x)))
                      setEditando(null)
                    }}
                  />
                </foreignObject>
              )}
              {activa === f.id && editable && <circle cx={f.x + f.w} cy={f.y + f.h} r={6} className="cv-forma-asa" onMouseDown={(e) => arrastrar(e, f, 'tamano')} />}
            </g>
          ))}
        </svg>
        {editable && <span className="cv-esquema-asa" title="Cambiar el tamaño del lienzo" onMouseDown={redimensionarLienzo} />}
        {editable && <small className="cv-esquema-ayuda">Arrastra para mover · doble clic para escribir · punto azul para cambiar el tamaño</small>}
      </div>
    </NodeViewWrapper>
  )
}

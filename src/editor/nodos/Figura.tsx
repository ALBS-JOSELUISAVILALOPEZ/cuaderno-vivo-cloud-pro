import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Crop, Lock, MapPin, MessageSquareText, Trash2, Unlock, X, Check, RotateCcw } from 'lucide-react'
import { uid } from '../../lib/ids'
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import { comprimirImagen } from '../../lib/archivos'
import { getStore } from '../../store/useStore'
import { esReferencia } from '../../lib/imagenesNube'
import { esMarcadorImagen } from '../../lib/imagenVacia'

export interface Recorte {
  x: number
  y: number
  w: number
  h: number
}
export interface Anotacion {
  id: string
  x: number
  y: number
  texto: string
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    figura: {
      insertarFigura: (o: { src: string; alt?: string; ancho?: number; natW?: number; natH?: number }) => ReturnType
    }
  }
}

/** Imagen con tamaño, alineación, recorte, proporción, leyenda y anotaciones. */
export const Figura = Node.create({
  name: 'figura',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      src: { default: '' },
      alt: { default: '' },
      ancho: { default: null },
      alto: { default: null },
      natW: { default: null },
      natH: { default: null },
      alineacion: { default: 'centro' },
      leyenda: { default: '' },
      mostrarLeyenda: { default: false },
      proporcion: { default: true },
      recorte: { default: null },
      anotaciones: { default: [] },
    }
  },
  parseHTML: () => [
    {
      tag: 'figure[data-figura]',
      getAttrs: (el) => {
        const img = (el as HTMLElement).querySelector('img')
        const json = (el as HTMLElement).getAttribute('data-figura')
        let extra = {}
        try {
          extra = json ? JSON.parse(json) : {}
        } catch {
          /* nada */
        }
        return { src: img?.getAttribute('src') || '', alt: img?.getAttribute('alt') || '', ...extra }
      },
    },
    {
      tag: 'img[src]',
      getAttrs: (el) => ({ src: (el as HTMLElement).getAttribute('src'), alt: (el as HTMLElement).getAttribute('alt') || '', ancho: Number((el as HTMLElement).getAttribute('width')) || null }),
    },
  ],
  renderHTML({ node, HTMLAttributes }) {
    const a = node.attrs
    const { src: _s, alt: _a, ...resto } = a
    void _s
    void _a
    const estilo = a.ancho ? `width:${a.ancho}px;max-width:100%` : 'max-width:100%'
    const hijos: unknown[] = [['img', { src: a.src, alt: a.alt || '', style: estilo }]]
    if (a.mostrarLeyenda && a.leyenda) hijos.push(['figcaption', {}, a.leyenda])
    return ['figure', mergeAttributes(HTMLAttributes, { 'data-figura': JSON.stringify(resto), class: `cv-figura cv-al-${a.alineacion}` }), ...hijos] as never
  },
  addCommands() {
    return {
      insertarFigura:
        (o) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { ...o } }),
    }
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaFigura)
  },
  /** Pegar (Ctrl+V) o arrastrar imágenes directo a la hoja: se reducen igual que desde Insertar › Imagen. */
  addProseMirrorPlugins() {
    const editor = this.editor
    const nombre = this.name
    const insertar = async (archivos: File[], pos: number | null) => {
      if (archivos.length > 1) getStore().avisar(`Insertando ${archivos.length} imágenes…`, 'info')
      const util = Math.max(160, (editor.view.dom as HTMLElement).clientWidth - 4 || 600)
      let p = pos
      for (const f of archivos) {
        try {
          const r = await comprimirImagen(f)
          if (editor.isDestroyed) return
          const alt = f.name && !/^image\.(png|jpe?g|gif|webp)$/i.test(f.name) ? f.name.replace(/\.[^.]+$/, '') : ''
          const nodo = { type: nombre, attrs: { src: r.src, alt, ancho: Math.min(util, r.ancho), natW: r.ancho, natH: r.alto } }
          if (p == null) editor.chain().focus().insertContent(nodo).run()
          else editor.chain().focus().insertContentAt(Math.min(p, editor.state.doc.content.size), nodo).run()
          // El cursor queda en la línea siguiente a la imagen (no sobre la imagen), para seguir escribiendo
          // o pegar la próxima sin reemplazarla.
          const sel = editor.state.selection
          if (sel instanceof NodeSelection) {
            const tras = sel.to
            const siguiente = editor.state.doc.resolve(tras).nodeAfter
            if (siguiente?.isTextblock) editor.commands.setTextSelection(tras + 1)
            else editor.chain().insertContentAt(tras, { type: 'paragraph' }).setTextSelection(tras + 1).run()
          }
          if (p != null) p = editor.state.selection.from
        } catch {
          getStore().avisar(`No se pudo leer la imagen ${f.name || ''}.`, 'error')
        }
      }
    }
    const imagenes = (dt: DataTransfer | null) => (dt ? Array.from(dt.files).filter((f) => f.type.startsWith('image/')) : [])
    return [
      new Plugin({
        key: new PluginKey('pegarImagenes'),
        props: {
          handlePaste: (view, event) => {
            if (!view.editable) return false
            const archivos = imagenes(event.clipboardData)
            if (!archivos.length) return false
            const texto = event.clipboardData?.getData('text/plain') ?? ''
            const html = event.clipboardData?.getData('text/html') ?? ''
            // Al copiar de Word o Excel llega el texto y además una foto de él: ahí manda el texto.
            if (texto.trim() && !/<img/i.test(html)) return false
            event.preventDefault()
            void insertar(archivos, null)
            return true
          },
          handleDrop: (view, event, _slice, movido) => {
            if (movido || !view.editable) return false
            const archivos = imagenes(event.dataTransfer)
            if (!archivos.length) return false
            event.preventDefault()
            void insertar(archivos, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? null)
            return true
          },
        },
      }),
    ]
  },
})

type AsaFig = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
const ASAS_FIG: AsaFig[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

function VistaFigura({ node, updateAttributes, selected, deleteNode, editor }: ReactNodeViewProps) {
  const a = node.attrs as {
    src: string
    alt: string
    ancho: number | null
    alto: number | null
    natW: number | null
    natH: number | null
    alineacion: string
    leyenda: string
    mostrarLeyenda: boolean
    proporcion: boolean
    recorte: Recorte | null
    anotaciones: Anotacion[]
  }
  const caja = useRef<HTMLDivElement>(null)
  const [recortando, setRecortando] = useState(false)
  const [sel, setSel] = useState<Recorte | null>(null)
  const [anotando, setAnotando] = useState(false)
  const [editAnot, setEditAnot] = useState<string | null>(null)
  const editable = editor.isEditable
  // La imagen no cargó o era un marcador vacío de otra página: en vez de un recuadro en blanco del tamaño
  // de la foto (que se veía como un espacio que no se podía seleccionar), un aviso corto con «Quitar».
  const [fallaDe, setFallaDe] = useState<{ src: string; tipo: 'error' | 'vacia' } | null>(null)
  const falla = esReferencia(a.src) ? null : esMarcadorImagen(a.src) ? 'vacia' : fallaDe?.src === a.src ? fallaDe.tipo : null

  const natW = a.natW || 800
  const natH = a.natH || 600
  const anchoMax = (caja.current?.parentElement?.clientWidth ?? 700) - 4
  const ancho = Math.min(a.ancho || Math.min(natW, anchoMax), Math.max(60, anchoMax))
  const r = a.recorte
  const proporcionVisible = r ? (r.h * natH) / (r.w * natW) : natH / natW
  const alto = a.proporcion || !a.alto ? ancho * proporcionVisible : a.alto

  useEffect(() => {
    if ((a.natW && a.natH) || esReferencia(a.src)) return
    const img = new Image()
    img.onload = () => updateAttributes({ natW: img.naturalWidth, natH: img.naturalHeight })
    img.src = a.src
  }, [a.src, a.natW, a.natH, updateAttributes])

  const escalaPantalla = () => {
    const el = caja.current
    if (!el) return 1
    return el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1
  }

  /**
   * Asas en las 4 esquinas y los 4 lados (José, 2 dic 2026). Lados: ancho o alto; esquinas: las dos
   * cosas. Con la proporción bloqueada, cualquier asa agranda o achica la imagen entera sin deformarla.
   */
  const iniciarResize = (e: React.MouseEvent, asa: AsaFig) => {
    e.preventDefault()
    e.stopPropagation()
    const x0 = e.clientX
    const y0 = e.clientY
    const w0 = ancho
    const h0 = alto
    const esc = escalaPantalla()
    const k = a.alineacion === 'centro' ? 2 : 1
    let w = w0
    let h = h0
    const mover = (ev: MouseEvent) => {
      const dx = ((ev.clientX - x0) / esc) * k
      const dy = (ev.clientY - y0) / esc
      const wN = asa.includes('e') ? w0 + dx : asa.includes('w') ? w0 - dx : w0
      const hN = asa.includes('s') ? h0 + dy : asa.includes('n') ? h0 - dy : h0
      if (a.proporcion) {
        // una sola medida manda: la del lado que se arrastra (en la esquina, la que más cambió, para agrandar o achicar)
        const f = asa === 'n' || asa === 's' ? hN / h0 : asa === 'e' || asa === 'w' ? wN / w0 : Math.abs(wN / w0 - 1) > Math.abs(hN / h0 - 1) ? wN / w0 : hN / h0
        w = Math.max(40, Math.min(anchoMax, w0 * f))
        h = w * proporcionVisible
      } else {
        w = Math.max(40, Math.min(anchoMax, wN))
        h = Math.max(30, hN)
      }
      if (caja.current) {
        caja.current.style.width = `${w}px`
        caja.current.style.height = `${h}px`
      }
    }
    const soltar = () => {
      window.removeEventListener('mousemove', mover)
      window.removeEventListener('mouseup', soltar)
      updateAttributes(a.proporcion ? { ancho: Math.round(w), alto: null } : { ancho: Math.round(w), alto: Math.round(h) })
    }
    window.addEventListener('mousemove', mover)
    window.addEventListener('mouseup', soltar)
  }

  // Recorte: se dibuja un rectángulo sobre la imagen completa.
  const iniciarSeleccionRecorte = (e: React.MouseEvent) => {
    if (!recortando) return
    e.preventDefault()
    e.stopPropagation()
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const px = (cx: number) => Math.max(0, Math.min(100, ((cx - rect.left) / rect.width) * 100))
    const py = (cy: number) => Math.max(0, Math.min(100, ((cy - rect.top) / rect.height) * 100))
    const x0 = px(e.clientX)
    const y0 = py(e.clientY)
    const mover = (ev: MouseEvent) => {
      const x1 = px(ev.clientX)
      const y1 = py(ev.clientY)
      setSel({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) })
    }
    const soltar = () => {
      window.removeEventListener('mousemove', mover)
      window.removeEventListener('mouseup', soltar)
    }
    window.addEventListener('mousemove', mover)
    window.addEventListener('mouseup', soltar)
  }

  const clicAnotar = (e: React.MouseEvent) => {
    if (!anotando) return
    e.preventDefault()
    e.stopPropagation()
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const nueva: Anotacion = { id: uid('an'), x: ((e.clientX - rect.left) / rect.width) * 100, y: ((e.clientY - rect.top) / rect.height) * 100, texto: '' }
    updateAttributes({ anotaciones: [...(a.anotaciones || []), nueva] })
    setEditAnot(nueva.id)
    setAnotando(false)
  }

  const imgAncho = r ? ancho / (r.w / 100) : ancho
  const imgAlto = r ? alto / (r.h / 100) : alto
  const imgEstilo: React.CSSProperties = r
    ? { width: imgAncho, height: imgAlto, marginLeft: -(r.x / 100) * imgAncho, marginTop: -(r.y / 100) * imgAlto, maxWidth: 'none' }
    : { width: '100%', height: '100%', objectFit: a.proporcion ? 'contain' : 'fill' }

  return (
    <NodeViewWrapper className={`cv-figura cv-al-${a.alineacion} ${selected ? 'cv-sel' : ''}`} data-drag-handle="">
      {selected && editable && !recortando && (
        <div className="cv-fig-barra" contentEditable={false}>
          <button title="Alinear a la izquierda" onClick={() => updateAttributes({ alineacion: 'izquierda' })} className={a.alineacion === 'izquierda' ? 'on' : ''}>
            <AlignLeft size={14} />
          </button>
          <button title="Centrar" onClick={() => updateAttributes({ alineacion: 'centro' })} className={a.alineacion === 'centro' ? 'on' : ''}>
            <AlignCenter size={14} />
          </button>
          <button title="Alinear a la derecha" onClick={() => updateAttributes({ alineacion: 'derecha' })} className={a.alineacion === 'derecha' ? 'on' : ''}>
            <AlignRight size={14} />
          </button>
          <span className="sep" />
          <button title="Recortar" onClick={() => { setSel(r ?? { x: 5, y: 5, w: 90, h: 90 }); setRecortando(true) }}>
            <Crop size={14} />
          </button>
          {r && (
            <button title="Quitar recorte" onClick={() => updateAttributes({ recorte: null })}>
              <RotateCcw size={14} />
            </button>
          )}
          <button title={a.proporcion ? 'Proporción bloqueada (clic para liberar)' : 'Proporción libre (clic para bloquear)'} onClick={() => updateAttributes({ proporcion: !a.proporcion, alto: a.proporcion ? Math.round(alto) : null })}>
            {a.proporcion ? <Lock size={14} /> : <Unlock size={14} />}
          </button>
          <button title="Leyenda" onClick={() => updateAttributes({ mostrarLeyenda: !a.mostrarLeyenda })} className={a.mostrarLeyenda ? 'on' : ''}>
            <MessageSquareText size={14} />
          </button>
          <button title="Agregar anotación (clic sobre la imagen)" onClick={() => setAnotando(true)} className={anotando ? 'on' : ''}>
            <MapPin size={14} />
          </button>
          <span className="sep" />
          <span className="cv-fig-medida">{Math.round(ancho)} px</span>
          <button title="Eliminar imagen" onClick={() => deleteNode()}>
            <Trash2 size={14} />
          </button>
        </div>
      )}
      {falla ? (
        <div className="cv-fig-falla" contentEditable={false}>
          <span>
            {falla === 'error'
              ? 'Aquí iba una imagen que no se pudo cargar (la página de donde se copió ya no la deja ver).'
              : 'Aquí hay un espacio vacío: la página de donde se copió puso un marcador en lugar de la foto.'}
          </span>
          {editable && (
            <button className="btn btn-sm" onClick={() => deleteNode()}>
              <Trash2 size={13} /> Quitar
            </button>
          )}
        </div>
      ) : recortando ? (
        <div className="cv-fig-recortar" contentEditable={false}>
          <div className="cv-fig-recortar-lienzo" style={{ width: ancho, height: (ancho * natH) / natW }} onMouseDown={iniciarSeleccionRecorte}>
            <img src={a.src} alt="" draggable={false} />
            {sel && <div className="cv-fig-recorte-sel" style={{ left: `${sel.x}%`, top: `${sel.y}%`, width: `${sel.w}%`, height: `${sel.h}%` }} />}
          </div>
          <div className="cv-fig-recortar-acciones">
            <span>Arrastra sobre la imagen para elegir el área.</span>
            <button className="btn" onClick={() => setRecortando(false)}>
              <X size={14} /> Cancelar
            </button>
            <button
              className="btn primario"
              onClick={() => {
                if (sel && sel.w > 2 && sel.h > 2) updateAttributes({ recorte: sel })
                setRecortando(false)
              }}
            >
              <Check size={14} /> Aplicar recorte
            </button>
          </div>
        </div>
      ) : (
        <div className="cv-fig-caja" ref={caja} style={{ width: ancho, height: alto }} contentEditable={false} onMouseDown={anotando ? clicAnotar : undefined}>
          <div className="cv-fig-recorte">
            {esReferencia(a.src) ? (
              // la imagen está en la nube y aún no se pudo bajar (sin internet): se conserva y se verá al sincronizar
              <div className="cv-fig-falta">Imagen guardada en la nube. Se verá al sincronizar con internet.</div>
            ) : (
              <img
                src={a.src}
                alt={a.alt}
                style={imgEstilo}
                draggable={false}
                onError={() => setFallaDe({ src: a.src, tipo: 'error' })}
                onLoad={(e) => {
                  const i = e.currentTarget
                  if (i.naturalWidth <= 2 && i.naturalHeight <= 2) setFallaDe({ src: a.src, tipo: 'vacia' })
                }}
              />
            )}
          </div>
          {(a.anotaciones || []).map((an, i) => (
            <div key={an.id} className="cv-fig-anot" style={{ left: `${an.x}%`, top: `${an.y}%` }} title={an.texto}>
              <span className="cv-fig-anot-num" onClick={(e) => { e.stopPropagation(); setEditAnot(editAnot === an.id ? null : an.id) }}>
                {i + 1}
              </span>
              {editAnot === an.id && editable && (
                <div className="cv-fig-anot-edit" onMouseDown={(e) => e.stopPropagation()}>
                  <textarea
                    autoFocus
                    defaultValue={an.texto}
                    placeholder="Texto de la anotación"
                    onBlur={(e) => updateAttributes({ anotaciones: a.anotaciones.map((x) => (x.id === an.id ? { ...x, texto: e.target.value } : x)) })}
                  />
                  <div>
                    <button className="btn" onClick={() => setEditAnot(null)}>Cerrar</button>
                    <button className="btn peligro" onClick={() => { updateAttributes({ anotaciones: a.anotaciones.filter((x) => x.id !== an.id) }); setEditAnot(null) }}>
                      Quitar
                    </button>
                  </div>
                </div>
              )}
              {editAnot !== an.id && an.texto && <div className="cv-fig-anot-tip">{an.texto}</div>}
            </div>
          ))}
          {editable &&
            ASAS_FIG.map((x) => (
              <span
                key={x}
                className={`cv-fig-asa ${x}`}
                title={x.length === 2 ? 'Arrastra la esquina para agrandar o achicar la imagen' : x === 'e' || x === 'w' ? 'Arrastra para hacerla más ancha o más angosta' : 'Arrastra para hacerla más alta o más baja'}
                onMouseDown={(e) => iniciarResize(e, x)}
              />
            ))}
        </div>
      )}
      {a.mostrarLeyenda && (
        <input
          className="cv-fig-leyenda"
          value={a.leyenda}
          placeholder="Escribe la leyenda de la imagen…"
          readOnly={!editable}
          onChange={(e) => updateAttributes({ leyenda: e.target.value })}
          onKeyDown={(e) => e.stopPropagation()}
        />
      )}
      {(a.anotaciones || []).some((x) => x.texto) && (
        <ol className="cv-fig-lista-anot" contentEditable={false}>
          {a.anotaciones.map((x, i) =>
            x.texto ? (
              <li key={x.id} value={i + 1}>
                {x.texto}
              </li>
            ) : null,
          )}
        </ol>
      )}
    </NodeViewWrapper>
  )
}

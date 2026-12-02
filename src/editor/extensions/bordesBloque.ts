import { Extension, type Editor } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { todosLosEditores } from '../registro'
import { getStore } from '../../store/useStore'
import { pasarACara } from './entreCaras'
import { abrirMenuCaja } from './menuCaja'
import { tieneCaja } from './disposicion'

/**
 * Bordes de los bloques (calculadora, bloque de código, esquema, imagen, tabla, protocolo…).
 *
 * Al pasar el mouse por un bloque aparece una franja arriba y otra abajo. Con un clic en una de ellas
 * (o con las flechas, saliendo del bloque cuando no hay una línea de texto al lado) el cursor queda en
 * el borde del bloque, fuera de él:
 *  - Borde de arriba + Enter: el bloque baja una línea (se agrega una línea vacía encima). Repite para
 *    bajarlo más.
 *  - Borde de abajo + Enter: línea nueva debajo, lista para escribir (sin entrar al bloque).
 *  - Escribir una letra: la línea nueva se crea con esa letra (arriba o abajo).
 *  - Supr o Retroceso: borra el bloque entero (en todas sus caras si está partido). Ctrl+Z lo devuelve.
 *  - Flechas: entrar al bloque o salir hacia el texto de al lado (o a la cara vecina). Esc: quitar.
 */

export const TIPOS_BLOQUE = new Set([
  'calcHoja',
  'calculadora',
  'codeBlock',
  'esquema',
  'figura',
  'video',
  'adjunto',
  'table',
  'indiceCuaderno',
  'protocolo',
  'repregunta',
  'blockquote',
])

type Lado = 'antes' | 'despues'
export type Borde = { pos: number; lado: Lado } | null
export const claveBorde = new PluginKey<Borde>('bordesBloque')

const esBloque = (n: PMNode | null | undefined): n is PMNode => !!n && TIPOS_BLOQUE.has(n.type.name)

/** Posición del bloque (hijo directo de la cara) que contiene la posición dada, o null. */
function bloqueDe(state: EditorState, pos: number): { pos: number; node: PMNode } | null {
  const $p = state.doc.resolve(Math.max(0, Math.min(pos, state.doc.content.size)))
  if ($p.depth < 1) {
    const n = state.doc.nodeAt(pos)
    return esBloque(n) ? { pos, node: n } : null
  }
  const n = $p.node(1)
  return esBloque(n) ? { pos: $p.before(1), node: n } : null
}

function ponerBorde(view: EditorView, pos: number, lado: Lado) {
  const n = view.state.doc.nodeAt(pos)
  if (!esBloque(n)) return
  const tr = view.state.tr.setMeta(claveBorde, { pos, lado })
  try {
    tr.setSelection(NodeSelection.create(tr.doc, pos))
  } catch {
    /* sin selección de nodo: igual queda el borde */
  }
  view.dispatch(tr.scrollIntoView())
  view.focus()
}

function quitarBorde(view: EditorView) {
  if (claveBorde.getState(view.state)) view.dispatch(view.state.tr.setMeta(claveBorde, null))
}

/** Borra el bloque y, si está partido entre caras, también sus otras partes. */
export function borrarBloque(view: EditorView, pos: number): boolean {
  const n = view.state.doc.nodeAt(pos)
  if (!n || !view.editable) return false
  const split = n.attrs.splitId as string | undefined
  const calcId = n.attrs.calcId as string | undefined
  if (split) {
    // las otras partes (sin historial), como al quitar la calculadora desde su botón
    for (const ed of todosLosEditores().values()) {
      if (ed.isDestroyed || ed.view === view) continue
      const doc = ed.state.doc
      const tr = ed.state.tr
      const borrar: [number, number][] = []
      doc.forEach((h, p) => {
        if (h.type === undefined || h.type.name !== n.type.name || h.attrs.splitId !== split) return
        if (calcId && h.attrs.calcId !== calcId) return
        borrar.push([p, p + h.nodeSize])
      })
      if (!borrar.length) continue
      for (const [a, b] of borrar.reverse()) tr.delete(a, b)
      if (!tr.doc.childCount) tr.insert(0, ed.schema.nodes.paragraph.create())
      ed.view.dispatch(tr.setMeta('addToHistory', false))
    }
  }
  const p = view.state.doc.nodeAt(pos) === n ? pos : -1
  if (p < 0) return false
  const tr = view.state.tr.setMeta(claveBorde, null).delete(p, p + n.nodeSize)
  if (!tr.doc.childCount) tr.insert(0, view.state.schema.nodes.paragraph.create())
  const $p = tr.doc.resolve(Math.min(p, tr.doc.content.size))
  const s = Selection.findFrom($p, -1, true) ?? Selection.findFrom($p, 1, true)
  if (s) tr.setSelection(s)
  view.dispatch(tr.scrollIntoView())
  getStore().avisar('Bloque borrado. Ctrl+Z lo devuelve.', 'info')
  return true
}

/** Línea vacía junto al bloque. «antes»: el bloque baja y el borde sigue arriba; «despues»: cursor en la línea. */
function lineaJunto(view: EditorView, b: { pos: number; lado: Lado }, texto = '') {
  const n = view.state.doc.nodeAt(b.pos)
  if (!n) return
  const par = view.state.schema.nodes.paragraph.create(null, texto ? view.state.schema.text(texto) : null)
  if (b.lado === 'antes') {
    const tr = view.state.tr.insert(b.pos, par)
    if (texto) {
      tr.setMeta(claveBorde, null).setSelection(TextSelection.create(tr.doc, b.pos + 1 + texto.length))
    } else {
      const nuevo = b.pos + par.nodeSize
      tr.setMeta(claveBorde, { pos: nuevo, lado: 'antes' })
      try {
        tr.setSelection(NodeSelection.create(tr.doc, nuevo))
      } catch {
        /* nada */
      }
    }
    view.dispatch(tr.scrollIntoView())
    return
  }
  const fin = b.pos + n.nodeSize
  const tr = view.state.tr.insert(fin, par).setMeta(claveBorde, null)
  tr.setSelection(TextSelection.create(tr.doc, fin + 1 + texto.length))
  view.dispatch(tr.scrollIntoView())
}

export const BordesBloque = Extension.create({
  name: 'bordesBloque',
  priority: 1100,
  addProseMirrorPlugins() {
    const editor = this.editor as Editor
    return [
      new Plugin<Borde>({
        key: claveBorde,
        state: {
          init: () => null,
          apply(tr, v) {
            const m = tr.getMeta(claveBorde) as Borde | undefined
            if (m !== undefined) return m
            if (!v) return v
            // cualquier otro movimiento del cursor (clic, flechas en el texto) quita el borde
            if (tr.selectionSet && !tr.docChanged) return null
            if (!tr.docChanged) return v
            const pos = tr.mapping.map(v.pos, 1)
            return esBloque(tr.doc.nodeAt(pos)) ? { pos, lado: v.lado } : null
          },
        },
        props: {
          decorations(state) {
            const b = claveBorde.getState(state)
            const n = b ? state.doc.nodeAt(b.pos) : null
            if (!b || !n) return null
            const donde = b.lado === 'antes' ? b.pos : b.pos + n.nodeSize
            const linea = Decoration.widget(
              donde,
              () => {
                const d = document.createElement('div')
                d.className = `cv-borde-cursor ${b.lado}`
                d.contentEditable = 'false'
                const s = document.createElement('span')
                s.textContent =
                  b.lado === 'antes'
                    ? 'Enter: bajar el bloque una línea · Supr o Retroceso: borrar el bloque · Esc: salir'
                    : 'Enter: línea nueva debajo · Supr o Retroceso: borrar el bloque · Esc: salir'
                d.append(s)
                return d
              },
              { side: b.lado === 'antes' ? -1 : 1, key: `borde-${b.lado}-${b.pos}`, ignoreSelection: true },
            )
            return DecorationSet.create(state.doc, [linea, Decoration.node(b.pos, b.pos + n.nodeSize, { class: `cv-borde-activo ${b.lado}` })])
          },
          handleKeyDown(view, e) {
            if (e.isComposing) return false
            const b = claveBorde.getState(view.state)
            const mod = e.ctrlKey || e.metaKey || e.altKey
            if (!b) return entrarAlBorde(view, e, editor)
            const n = view.state.doc.nodeAt(b.pos)
            if (!n) return false
            const fin = b.pos + n.nodeSize
            const k = e.key
            if (k === 'Escape') {
              quitarBorde(view)
              return true
            }
            if (k === 'Enter' && !mod && !e.shiftKey) {
              lineaJunto(view, b)
              return true
            }
            if ((k === 'Backspace' || k === 'Delete') && !mod) {
              borrarBloque(view, b.pos)
              return true
            }
            if (k.length === 1 && !mod) {
              e.preventDefault()
              lineaJunto(view, b, k)
              return true
            }
            const sube = k === 'ArrowUp' || k === 'ArrowLeft'
            const baja = k === 'ArrowDown' || k === 'ArrowRight'
            if ((!sube && !baja) || e.shiftKey || mod) return k === 'Tab'
            const atom = n.isAtom || n.isLeaf
            const fijar = (s: Selection | null) => {
              if (!s) return false
              view.dispatch(view.state.tr.setMeta(claveBorde, null).setSelection(s).scrollIntoView())
              return true
            }
            if (b.lado === 'antes') {
              if (sube) {
                const s = Selection.findFrom(view.state.doc.resolve(b.pos), -1, true)
                if (s && s.to <= b.pos) return fijar(s)
                quitarBorde(view)
                return pasarACara(editor, -1) || true
              }
              if (atom) {
                ponerBorde(view, b.pos, 'despues')
                return true
              }
              return fijar(Selection.findFrom(view.state.doc.resolve(b.pos + 1), 1, true))
            }
            if (baja) {
              const s = fin < view.state.doc.content.size ? Selection.findFrom(view.state.doc.resolve(fin), 1, true) : null
              if (s && s.from >= fin) return fijar(s)
              quitarBorde(view)
              return pasarACara(editor, 1) || true
            }
            if (atom) {
              ponerBorde(view, b.pos, 'antes')
              return true
            }
            return fijar(Selection.findFrom(view.state.doc.resolve(fin - 1), -1, true))
          },
        },
        view: (v) => new AsasBordes(v),
      }),
    ]
  },
})

/**
 * Flechas que salen de un bloque: si al lado no hay una línea de texto (el bloque está al inicio o al
 * final de la cara, o pegado a otro bloque), el cursor se queda primero en el borde.
 */
function entrarAlBorde(view: EditorView, e: KeyboardEvent, editor: Editor): boolean {
  void editor
  if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false
  const arriba = e.key === 'ArrowUp'
  const abajo = e.key === 'ArrowDown'
  if (!arriba && !abajo) return false
  const { state } = view
  const sel = state.selection
  const b = bloqueDe(state, sel.from)
  if (!b) return false
  const doc = state.doc
  const $b = doc.resolve(b.pos)
  const idx = $b.index(0)
  const vecino = arriba ? (idx > 0 ? doc.child(idx - 1) : null) : idx < doc.childCount - 1 ? doc.child(idx + 1) : null
  if (vecino && vecino.isTextblock) return false
  // el bloque entero seleccionado (imagen, esquema…)
  if (sel instanceof NodeSelection && sel.from === b.pos) {
    ponerBorde(view, b.pos, arriba ? 'antes' : 'despues')
    return true
  }
  // el cursor está en la primera (o última) línea del bloque
  if (sel instanceof TextSelection && sel.empty) {
    if (!view.endOfTextblock(arriba ? 'up' : 'down')) return false
    const $c = sel.$from
    const borde = arriba ? $c.before() : $c.after()
    const otra = Selection.findFrom(doc.resolve(borde), arriba ? -1 : 1, false)
    const fuera = !otra || (arriba ? otra.from < b.pos + 1 : otra.to > b.pos + b.node.nodeSize - 1)
    if (!fuera) return false
    ponerBorde(view, b.pos, arriba ? 'antes' : 'despues')
    return true
  }
  return false
}

/** Las franjas de arriba y de abajo que aparecen al pasar el mouse por un bloque. */
class AsasBordes {
  private capa: HTMLElement
  private arriba: HTMLElement
  private abajo: HTMLElement
  /** pastilla «⇔ Ancho y lugar» (abajo a la izquierda del bloque) */
  private lugar: HTMLButtonElement
  private pos: number | null = null
  private ocultar: ReturnType<typeof setTimeout> | null = null
  private cont: HTMLElement | null

  constructor(private view: EditorView) {
    this.capa = document.createElement('div')
    this.capa.className = 'cv-asas-bloque'
    this.capa.contentEditable = 'false'
    this.arriba = this.asa('antes', 'Borde de arriba: clic y Enter baja el bloque una línea; Supr lo borra')
    this.abajo = this.asa('despues', 'Borde de abajo: clic y Enter agrega una línea debajo; Supr borra el bloque')
    this.lugar = document.createElement('button')
    this.lugar.type = 'button'
    this.lugar.className = 'cv-asa-caja'
    this.lugar.textContent = '⇔'
    this.lugar.title = 'Ancho y lugar: todo, 1/2, 1/3, 1/4…; a la izquierda, al centro o a la derecha; texto u otro bloque al costado; nota debajo'
    this.lugar.setAttribute('aria-label', 'Ancho y lugar del bloque')
    this.lugar.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
    })
    this.lugar.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (this.pos != null && this.view.editable) abrirMenuCaja(this.view, this.pos, this.lugar)
    })
    this.capa.append(this.arriba, this.abajo, this.lugar)
    this.cont = view.dom.parentElement
    this.cont?.appendChild(this.capa)
    view.dom.addEventListener('mousemove', this.mover)
    this.capa.addEventListener('mouseenter', this.quedarse)
    this.capa.addEventListener('mouseleave', this.salir)
    view.dom.addEventListener('mouseleave', this.salir)
  }

  private asa(lado: Lado, titulo: string) {
    const a = document.createElement('div')
    a.className = `cv-asa cv-asa-borde ${lado}`
    a.title = titulo
    const s = document.createElement('span')
    s.textContent = lado === 'antes' ? '↵ arriba' : '↵ abajo'
    a.append(s)
    a.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (this.pos != null && this.view.editable) ponerBorde(this.view, this.pos, lado)
    })
    return a
  }

  private quedarse = () => {
    if (this.ocultar) clearTimeout(this.ocultar)
    this.ocultar = null
  }

  private salir = () => {
    if (this.ocultar) clearTimeout(this.ocultar)
    this.ocultar = setTimeout(() => {
      this.capa.classList.remove('visible')
      this.pos = null
    }, 350)
  }

  private mover = (e: MouseEvent) => {
    if (!this.view.editable || e.buttons) return
    let el = e.target as HTMLElement | null
    while (el && el.parentElement !== this.view.dom) el = el.parentElement
    if (!el) return
    let pos = -1
    this.view.state.doc.forEach((n, p) => {
      if (pos < 0 && esBloque(n) && this.view.nodeDOM(p) === el) pos = p
    })
    if (pos < 0) {
      if (this.pos != null) this.salir()
      return
    }
    this.quedarse()
    this.pos = pos
    this.ubicar(el)
  }

  private ubicar(el: HTMLElement) {
    if (!this.cont) return
    const rc = this.cont.getBoundingClientRect()
    const esc = rc.width / (this.cont.offsetWidth || 1) || 1
    const r = el.getBoundingClientRect()
    const top = (r.top - rc.top) / esc
    const alto = r.height / esc
    const left = (r.left - rc.left) / esc
    const ancho = r.width / esc
    for (const a of [this.arriba, this.abajo]) {
      a.style.left = `${left}px`
      a.style.width = `${ancho}px`
    }
    this.arriba.style.top = `${top - 9}px`
    this.abajo.style.top = `${top + alto + 1}px`
    const n = this.pos != null ? this.view.state.doc.nodeAt(this.pos) : null
    // (en un bloque partido, el cambio llega también a sus otras partes)
    this.lugar.hidden = !tieneCaja(n)
    // sobre el borde de arriba del bloque, a la izquierda; si el bloque es alto y su parte de arriba
    // no se ve, baja con la vista (siempre a la mano, sin ir hasta el borde)
    const visibleArriba = (Math.max(r.top, 8) - rc.top) / esc
    const y = Math.min(Math.max(top - 11, visibleArriba), top + alto - 22)
    this.lugar.style.left = `${left + 6}px`
    this.lugar.style.top = `${Math.max(top - 11, y)}px`
    this.capa.classList.add('visible')
  }

  update() {
    if (!this.view.editable) this.capa.classList.remove('visible')
  }

  destroy() {
    this.view.dom.removeEventListener('mousemove', this.mover)
    this.view.dom.removeEventListener('mouseleave', this.salir)
    if (this.ocultar) clearTimeout(this.ocultar)
    this.capa.remove()
  }
}

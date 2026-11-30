import { Extension, findParentNode, type CommandProps } from '@tiptap/core'
import { Table, TableCell, TableHeader, TableRow, TableView } from '@tiptap/extension-table'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { columnResizingPluginKey, TableMap } from '@tiptap/pm/tables'
import type { Node as PMNode } from '@tiptap/pm/model'
import type { EditorView } from '@tiptap/pm/view'

export type AlineaTabla = 'left' | 'center' | 'right'
export type DensidadTabla = 'compacta' | 'normal' | 'amplia'
export type BordeTabla = 'solido' | 'punteado' | 'discontinuo' | 'doble' | 'grueso' | 'sin'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    tablaCV: {
      insertarTabla: (o: { filas: number; columnas: number; cabecera: boolean; anchoPx: number }) => ReturnType
      setTablaAtributo: (nombre: 'alineacion' | 'densidad' | 'borde' | 'colorBorde', valor: string) => ReturnType
      distribuirColumnas: (anchoPx?: number) => ReturnType
      setAltoFila: (px: number | null) => ReturnType
    }
  }
}

/** La vista de tabla aplica alineación, densidad y bordes al contenedor. */
class VistaTabla extends TableView {
  constructor(node: PMNode, cellMinWidth: number, view: EditorView, attrs: Record<string, unknown> = {}) {
    super(node, cellMinWidth, view, attrs)
    this.aplicar(node)
  }
  aplicar(node: PMNode) {
    const d = this.dom as HTMLElement
    d.dataset.alinea = node.attrs.alineacion || 'left'
    d.dataset.densidad = node.attrs.densidad || 'normal'
    d.dataset.borde = node.attrs.borde || 'solido'
    d.style.setProperty('--borde-tabla', node.attrs.colorBorde || '')
    if (node.attrs.splitId) d.dataset.split = node.attrs.splitId
    else delete d.dataset.split
    if (node.attrs.continuacion) d.dataset.continuacion = '1'
    else delete d.dataset.continuacion
  }
  update(node: PMNode) {
    const ok = super.update(node)
    if (ok) this.aplicar(node)
    return ok
  }
}

export const TablaCV = Table.extend({
  addOptions() {
    return { ...this.parent!(), resizable: true, cellMinWidth: 36, lastColumnResizable: true, View: VistaTabla as unknown as typeof TableView }
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      alineacion: { default: 'left', parseHTML: (el) => el.getAttribute('data-alinea') || 'left', renderHTML: (a) => ({ 'data-alinea': a.alineacion }) },
      densidad: { default: 'normal', parseHTML: (el) => el.getAttribute('data-densidad') || 'normal', renderHTML: (a) => ({ 'data-densidad': a.densidad }) },
      borde: { default: 'solido', parseHTML: (el) => el.getAttribute('data-borde') || 'solido', renderHTML: (a) => ({ 'data-borde': a.borde }) },
      colorBorde: { default: null, parseHTML: (el) => el.getAttribute('data-color-borde'), renderHTML: (a) => (a.colorBorde ? { 'data-color-borde': a.colorBorde } : {}) },
    }
  },
  addCommands() {
    return {
      ...this.parent?.(),
      insertarTabla:
        ({ filas, columnas, cabecera, anchoPx }) =>
        ({ tr, dispatch, editor }: CommandProps) => {
          const s = editor.schema
          const ancho = Math.max(40, Math.floor(anchoPx / columnas))
          const celda = (tipo: 'tableCell' | 'tableHeader') => s.nodes[tipo].createAndFill({ colwidth: [ancho] })!
          const rows: PMNode[] = []
          for (let r = 0; r < filas; r++) {
            const cells: PMNode[] = []
            for (let c = 0; c < columnas; c++) cells.push(celda(cabecera && r === 0 ? 'tableHeader' : 'tableCell'))
            rows.push(s.nodes.tableRow.create(null, cells))
          }
          const tabla = s.nodes.table.create(null, rows)
          if (dispatch) {
            const desde = tr.selection.from
            tr.replaceSelectionWith(tabla).scrollIntoView()
            const pos = Math.min(tr.doc.content.size, desde + 3)
            try {
              tr.setSelection(TextSelection.near(tr.doc.resolve(pos)))
            } catch {
              /* posición fuera de rango: se deja la selección donde quedó */
            }
          }
          return true
        },
      setTablaAtributo:
        (nombre, valor) =>
        ({ editor }: CommandProps) =>
          editor.commands.updateAttributes('table', { [nombre]: valor }),
      distribuirColumnas:
        (anchoPx) =>
        ({ state, tr, dispatch }: CommandProps) => {
          const t = findParentNode((n) => n.type.name === 'table')(state.selection)
          if (!t) return false
          const map = TableMap.get(t.node)
          let total = 0
          if (anchoPx) total = anchoPx
          else {
            t.node.firstChild?.forEach((cell) => {
              const cw: number[] | null = cell.attrs.colwidth
              for (let i = 0; i < cell.attrs.colspan; i++) total += cw?.[i] || 120
            })
          }
          const ancho = Math.max(36, Math.floor(total / map.width))
          if (dispatch) {
            t.node.descendants((n, p) => {
              if (n.type.name === 'tableCell' || n.type.name === 'tableHeader') {
                tr.setNodeMarkup(t.start + p, undefined, { ...n.attrs, colwidth: Array(n.attrs.colspan).fill(ancho) })
                return false
              }
              return true
            })
          }
          return true
        },
      setAltoFila:
        (px) =>
        ({ state, tr, dispatch }: CommandProps) => {
          const f = findParentNode((n) => n.type.name === 'tableRow')(state.selection)
          if (!f) return false
          if (dispatch) tr.setNodeMarkup(f.pos, undefined, { ...f.node.attrs, alto: px })
          return true
        },
    }
  },
})

const atributosCelda = {
  fondo: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-fondo') || el.style.backgroundColor || null,
    renderHTML: (a: Record<string, unknown>) => (a.fondo ? { 'data-fondo': a.fondo, style: `background-color: ${a.fondo}` } : {}),
  },
  valign: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-valign') || null,
    renderHTML: (a: Record<string, unknown>) => (a.valign ? { 'data-valign': a.valign, style: `vertical-align: ${a.valign}` } : {}),
  },
}

export const CeldaCV = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...atributosCelda }
  },
})
export const CabeceraCV = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...atributosCelda }
  },
})
export const FilaCV = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      alto: {
        default: null,
        parseHTML: (el) => (el.style.height ? parseFloat(el.style.height) : null),
        renderHTML: (a) => (a.alto ? { style: `height: ${a.alto}px` } : {}),
      },
      /** fila de cabecera repetida al partir la tabla entre caras */
      repetida: {
        default: null,
        parseHTML: (el) => (el.getAttribute('data-repetida') ? true : null),
        renderHTML: (a) => (a.repetida ? { 'data-repetida': '1' } : {}),
      },
    }
  },
})

/** Fija el ancho de todas las columnas al empezar a arrastrar un borde: así la tabla crece y no hay "suma cero". */
function congelarAnchos(view: EditorView, celdaPos: number): void {
  const $c = view.state.doc.resolve(celdaPos)
  let tablaPos = -1
  for (let d = $c.depth; d > 0; d--) {
    if ($c.node(d).type.name === 'table') {
      tablaPos = $c.before(d)
      break
    }
  }
  if (tablaPos < 0) {
    // celdaPos apunta al inicio de la celda: el nodo tabla está dos niveles arriba
    const $p = view.state.doc.resolve(Math.min(celdaPos + 1, view.state.doc.content.size))
    for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === 'table') tablaPos = $p.before(d)
  }
  if (tablaPos < 0) return
  const tabla = view.state.doc.nodeAt(tablaPos)
  if (!tabla) return
  const dom = view.nodeDOM(tablaPos) as HTMLElement | null
  const tableEl = dom?.querySelector('table') ?? (dom?.tagName === 'TABLE' ? dom : null)
  if (!tableEl) return
  const cols = Array.from(tableEl.querySelectorAll(':scope > colgroup > col')) as HTMLElement[]
  const firstRow = tableEl.querySelector('tr')
  const anchos: number[] = []
  if (firstRow) {
    let i = 0
    for (const td of Array.from(firstRow.children) as HTMLTableCellElement[]) {
      const span = td.colSpan || 1
      const w = td.getBoundingClientRect().width / (span || 1)
      for (let k = 0; k < span; k++) anchos[i++] = w
    }
  }
  // en pantalla puede haber zoom: se convierte a px de diseño
  const escala = tableEl.getBoundingClientRect().width / (tableEl.offsetWidth || 1) || 1
  const reales = anchos.map((w, i) => Math.round((cols[i] && cols[i].style.width ? parseFloat(cols[i].style.width) : w / escala) || w / escala))
  let faltan = false
  tabla.descendants((n) => {
    if (n.type.name === 'tableCell' || n.type.name === 'tableHeader') {
      const cw: number[] | null = n.attrs.colwidth
      if (!cw || cw.length < n.attrs.colspan || cw.some((x) => !x)) faltan = true
      return false
    }
    return true
  })
  if (!faltan) return
  const map = TableMap.get(tabla)
  const tr = view.state.tr
  tabla.descendants((n, p) => {
    if (n.type.name === 'tableCell' || n.type.name === 'tableHeader') {
      const rect = map.findCell(p)
      const cw: number[] = []
      for (let c = rect.left; c < rect.right; c++) cw.push(reales[c] || 100)
      tr.setNodeMarkup(tablaPos + 1 + p, undefined, { ...n.attrs, colwidth: cw })
      return false
    }
    return true
  })
  tr.setMeta('addToHistory', false)
  view.dispatch(tr)
}

/** Arrastre del borde inferior de una fila para cambiar su alto. */
function pluginAltoFila() {
  let arrastre: { fila: HTMLElement; pos: number; y0: number; h0: number; escala: number } | null = null
  return new Plugin({
    key: new PluginKey('altoFila'),
    props: {
      handleDOMEvents: {
        mousemove(view, e) {
          if (arrastre) return false
          const tr = (e.target as HTMLElement).closest?.('tr') as HTMLElement | null
          if (!tr || !view.dom.contains(tr)) return false
          const r = tr.getBoundingClientRect()
          const cerca = Math.abs(e.clientY - r.bottom) <= 4
          view.dom.classList.toggle('cv-cursor-fila', cerca)
          return false
        },
        mouseleave(view) {
          view.dom.classList.remove('cv-cursor-fila')
          return false
        },
        mousedown(view, e) {
          // primero: si el usuario empieza a arrastrar un borde de columna, se congelan los anchos
          const rs = columnResizingPluginKey.getState(view.state) as { activeHandle: number } | undefined
          if (rs && rs.activeHandle > -1) {
            congelarAnchos(view, rs.activeHandle)
            return false
          }
          const trEl = (e.target as HTMLElement).closest?.('tr') as HTMLElement | null
          if (!trEl || !view.dom.contains(trEl)) return false
          const r = trEl.getBoundingClientRect()
          if (Math.abs(e.clientY - r.bottom) > 4) return false
          const pos = view.posAtDOM(trEl, 0) - 1
          const escala = r.height / (trEl.offsetHeight || 1) || 1
          arrastre = { fila: trEl, pos, y0: e.clientY, h0: trEl.offsetHeight, escala }
          e.preventDefault()
          const mover = (ev: MouseEvent) => {
            if (!arrastre) return
            const h = Math.max(18, arrastre.h0 + (ev.clientY - arrastre.y0) / arrastre.escala)
            arrastre.fila.style.height = `${h}px`
          }
          const soltar = (ev: MouseEvent) => {
            window.removeEventListener('mousemove', mover)
            window.removeEventListener('mouseup', soltar)
            if (!arrastre) return
            const h = Math.round(Math.max(18, arrastre.h0 + (ev.clientY - arrastre.y0) / arrastre.escala))
            const $p = view.state.doc.resolve(Math.max(0, Math.min(arrastre.pos + 1, view.state.doc.content.size)))
            let filaPos = -1
            for (let d = $p.depth; d >= 0; d--) if ($p.node(d).type.name === 'tableRow') filaPos = $p.before(d)
            const nodo = filaPos >= 0 ? view.state.doc.nodeAt(filaPos) : view.state.doc.nodeAt(arrastre.pos)
            const posFinal = filaPos >= 0 ? filaPos : arrastre.pos
            if (nodo && nodo.type.name === 'tableRow') view.dispatch(view.state.tr.setNodeMarkup(posFinal, undefined, { ...nodo.attrs, alto: h }))
            arrastre = null
          }
          window.addEventListener('mousemove', mover)
          window.addEventListener('mouseup', soltar)
          return true
        },
      },
    },
  })
}

/**
 * Arrastrar para seleccionar desde una celda hacia fuera de la tabla. prosemirror-tables deja la
 * selección presa en una celda cuando el ratón sale de la tabla; aquí, en cuanto sale, la
 * selección pasa a ser de texto normal desde donde empezó hasta donde está el ratón.
 */
function pluginSalirDeTabla() {
  return new Plugin({
    key: new PluginKey('salirDeTabla'),
    props: {
      handleDOMEvents: {
        mousedown(view, ev) {
          if (ev.button !== 0 || ev.shiftKey || ev.ctrlKey || ev.metaKey) return false
          const objetivo = ev.target as HTMLElement | null
          const tabla = objetivo?.closest?.('td, th') ? objetivo.closest('table') : null
          if (!tabla || !view.dom.contains(tabla)) return false
          const inicio = view.posAtCoords({ left: ev.clientX, top: ev.clientY })
          if (!inicio) return false
          const ancla = inicio.pos
          const mover = (e: MouseEvent) => {
            if (view.isDestroyed || !(e.buttons & 1)) return soltar()
            const r = tabla.getBoundingClientRect()
            if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return
            const destino = view.posAtCoords({ left: e.clientX, top: e.clientY })
            if (!destino) return
            const { doc } = view.state
            let cabeza = destino.pos
            // Si la selección acaba justo al inicio de una línea, prosemirror-tables la recorta a la
            // celda; se deja al final de la línea anterior, que se ve igual.
            if (cabeza > ancla && doc.resolve(cabeza).parentOffset === 0 && cabeza > 1) cabeza -= 1
            try {
              const sel = TextSelection.between(doc.resolve(ancla), doc.resolve(cabeza))
              if (!view.state.selection.eq(sel)) view.dispatch(view.state.tr.setSelection(sel))
            } catch {
              /* posición no válida: se ignora este movimiento */
            }
          }
          const soltar = () => {
            window.removeEventListener('mousemove', mover)
            window.removeEventListener('mouseup', soltar)
          }
          // En window (después de los oyentes de prosemirror-tables, que van en el documento).
          window.addEventListener('mousemove', mover)
          window.addEventListener('mouseup', soltar)
          return false
        },
      },
    },
  })
}

export const TablaExtras = Extension.create({
  name: 'tablaExtras',
  priority: 1000,
  addProseMirrorPlugins() {
    return [pluginAltoFila(), pluginSalirDeTabla()]
  },
})

import { Extension, Mark, Node, mergeAttributes } from '@tiptap/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    marcasCV: {
      setNotaMarginal: (id: string, color?: string) => ReturnType
      quitarNotaMarginal: (id: string) => ReturnType
      setComentario: (hiloId: string) => ReturnType
      quitarComentario: (hiloId: string) => ReturnType
      setBusqueda: (termino: string, actual?: number) => ReturnType
      insertarSaltoCara: () => ReturnType
    }
  }
}

function quitarMarcaConAtributo(nombreMarca: string, attr: string, valor: string) {
  return ({ tr, state, dispatch }: { tr: import('@tiptap/pm/state').Transaction; state: import('@tiptap/pm/state').EditorState; dispatch?: unknown }) => {
    const tipo = state.schema.marks[nombreMarca]
    let hallado = false
    state.doc.descendants((n, pos) => {
      if (!n.isText) return true
      const m = n.marks.find((mk) => mk.type === tipo && mk.attrs[attr] === valor)
      if (m) {
        hallado = true
        if (dispatch) tr.removeMark(pos, pos + n.nodeSize, m)
      }
      return false
    })
    return hallado
  }
}

/** Texto con nota al margen: al pasar el mouse se muestra la nota. */
export const NotaMarginal = Mark.create({
  name: 'notaMarginal',
  inclusive: false,
  excludes: '',
  addAttributes() {
    return {
      id: { default: null, parseHTML: (el) => el.getAttribute('data-nota'), renderHTML: (a) => ({ 'data-nota': a.id }) },
      color: {
        default: '#f59e0b',
        parseHTML: (el) => el.getAttribute('data-color') || '#f59e0b',
        renderHTML: (a) => ({ 'data-color': a.color, style: `--nota: ${a.color}` }),
      },
    }
  },
  parseHTML: () => [{ tag: 'span[data-nota]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'cv-nota' }), 0],
  addCommands() {
    return {
      setNotaMarginal:
        (id, color) =>
        ({ commands }) =>
          commands.setMark(this.name, { id, color: color ?? '#f59e0b' }),
      quitarNotaMarginal: (id) => (p) => quitarMarcaConAtributo('notaMarginal', 'id', id)(p),
    }
  },
})

/** Comentario anclado a un texto (hilo con respuestas en el panel). */
export const Comentario = Mark.create({
  name: 'comentario',
  inclusive: false,
  excludes: '',
  addAttributes() {
    return {
      hiloId: { default: null, parseHTML: (el) => el.getAttribute('data-hilo'), renderHTML: (a) => ({ 'data-hilo': a.hiloId }) },
    }
  },
  parseHTML: () => [{ tag: 'span[data-hilo]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'cv-comentario' }), 0],
  addCommands() {
    return {
      setComentario:
        (hiloId) =>
        ({ commands }) =>
          commands.setMark(this.name, { hiloId }),
      quitarComentario: (hiloId) => (p) => quitarMarcaConAtributo('comentario', 'hiloId', hiloId)(p),
    }
  },
})

// ───────────────────────── #tags y búsqueda (resaltado sin tocar el texto) ─────────────────────────

const RE_TAG = /(^|[\s(])#([\p{L}\p{N}_-]{2,40})/gu

function decorarTags(doc: PMNode): DecorationSet {
  const decos: Decoration[] = []
  doc.descendants((n, pos) => {
    if (!n.isText || !n.text) return true
    if (n.marks.some((m) => m.type.name === 'code')) return false
    RE_TAG.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = RE_TAG.exec(n.text))) {
      const ini = pos + m.index + m[1].length
      decos.push(Decoration.inline(ini, ini + m[2].length + 1, { class: 'cv-hashtag', 'data-tag': m[2].toLowerCase() }))
    }
    return false
  })
  return DecorationSet.create(doc, decos)
}

export const claveBusqueda = new PluginKey<{ termino: string; actual: number; decos: DecorationSet }>('busquedaCV')

export function buscarEnDoc(doc: PMNode, termino: string): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []
  const t = termino.trim()
  if (t.length < 2) return out
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
  const nt = norm(t)
  doc.descendants((n, pos) => {
    if (!n.isText || !n.text) return true
    const texto = norm(n.text)
    let i = texto.indexOf(nt)
    while (i >= 0) {
      out.push({ from: pos + i, to: pos + i + nt.length })
      i = texto.indexOf(nt, i + nt.length)
    }
    return false
  })
  return out
}

function decorarBusqueda(doc: PMNode, termino: string, actual: number): DecorationSet {
  const res = buscarEnDoc(doc, termino)
  return DecorationSet.create(
    doc,
    res.map((r, i) => Decoration.inline(r.from, r.to, { class: i === actual ? 'cv-busqueda cv-busqueda-actual' : 'cv-busqueda' })),
  )
}

export const ResaltadosCV = Extension.create({
  name: 'resaltadosCV',
  addCommands() {
    return {
      setBusqueda:
        (termino, actual = -1) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(claveBusqueda, { termino, actual }).setMeta('addToHistory', false)
          return true
        },
    }
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('tagsCV'),
        state: {
          init: (_, s) => decorarTags(s.doc),
          apply: (tr, old) => (tr.docChanged ? decorarTags(tr.doc) : old),
        },
        props: {
          decorations(state) {
            return this.getState(state)
          },
        },
      }),
      new Plugin({
        key: claveBusqueda,
        state: {
          init: () => ({ termino: '', actual: -1, decos: DecorationSet.empty }),
          apply: (tr, v) => {
            const meta = tr.getMeta(claveBusqueda) as { termino: string; actual: number } | undefined
            if (meta) return { ...meta, decos: decorarBusqueda(tr.doc, meta.termino, meta.actual) }
            if (tr.docChanged && v.termino) return { ...v, decos: decorarBusqueda(tr.doc, v.termino, v.actual) }
            return v
          },
        },
        props: {
          decorations(state) {
            return claveBusqueda.getState(state)?.decos
          },
        },
      }),
    ]
  },
})

/** Salto de cara: lo que sigue pasa a la cara siguiente. */
export const SaltoCara = Node.create({
  name: 'saltoCara',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: 'div[data-salto-cara]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-salto-cara': '', class: 'cv-salto-cara' }), ['span', {}, 'Salto de cara']],
  addCommands() {
    return {
      insertarSaltoCara:
        () =>
        ({ state, tr, dispatch, commands }) => {
          const { $from, empty } = state.selection
          // dentro de listas, tablas, protocolos…: como antes
          if (!empty || $from.depth !== 1 || !$from.parent.isTextblock) return commands.insertContent([{ type: 'saltoCara' }, { type: 'paragraph' }])
          if (!dispatch) return true
          const salto = state.schema.nodes.saltoCara.create()
          const par = $from.parent
          let pos: number
          if ($from.parentOffset === 0 && par.content.size > 0) {
            // al inicio de una línea con texto: el salto va antes y la línea entera pasa a la cara siguiente
            pos = $from.before()
            tr.insert(pos, salto)
          } else if ($from.parentOffset === par.content.size) {
            // al final de una línea: el salto va después; solo se crea una línea nueva si no hay nada más abajo
            pos = $from.after()
            tr.insert(pos, salto)
            if (pos + 1 >= tr.doc.content.size) tr.insert(pos + 1, state.schema.nodes.paragraph.create())
          } else {
            // en medio: se parte la línea y lo que queda a la derecha pasa a la cara siguiente
            tr.split($from.pos)
            pos = $from.pos + 1
            tr.insert(pos, salto)
          }
          tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos + 2, tr.doc.content.size)), 1))
          dispatch(tr.scrollIntoView())
          return true
        },
    }
  },
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => this.editor.commands.insertarSaltoCara() }
  },
  // Franja visible y seleccionable (clic → queda marcada; Supr o Retroceso la quitan) con su botón ×.
  addNodeView() {
    return ({ editor, getPos }) => {
      const dom = document.createElement('div')
      dom.className = 'cv-salto-cara'
      dom.setAttribute('data-salto-cara', '')
      dom.contentEditable = 'false'
      dom.title = 'Salto a la cara siguiente: haz clic para marcarlo y pulsa Supr para quitarlo'
      const txt = document.createElement('span')
      txt.className = 'cv-salto-txt'
      txt.textContent = 'Salto a la cara siguiente'
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'cv-salto-quitar'
      btn.title = 'Quitar el salto de cara'
      btn.setAttribute('aria-label', 'Quitar el salto de cara')
      btn.textContent = '×'
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        const pos = typeof getPos === 'function' ? getPos() : null
        if (typeof pos !== 'number' || !editor.isEditable) return
        editor.chain().focus().deleteRange({ from: pos, to: pos + 1 }).run()
      })
      dom.append(txt, btn)
      return {
        dom,
        stopEvent: (e: Event) => e.target instanceof globalThis.Node && btn.contains(e.target),
        ignoreMutation: () => true,
      }
    }
  },
})

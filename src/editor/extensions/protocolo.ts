import { Node, mergeAttributes } from '@tiptap/core'
import type { JSONContent } from '@tiptap/core'
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { DOMOutputSpec, Node as PMNode, ResolvedPos } from '@tiptap/pm/model'
import {
  attrsParte,
  cabeceraParte,
  defVersion,
  infoParte,
  nodoProtocolo,
  nodoRepregunta,
  parPregunta,
  rotuloParte,
  ROTULO_PREGUNTA,
  type ContenidoProtocolo,
  type VersionProtocolo,
} from '../../lib/protocolo'
import { ponerAtributos } from '../atributosNodo'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    protocoloCV: {
      insertarProtocolo: (c: ContenidoProtocolo, anchoPx?: number) => ReturnType
      insertarRepregunta: (titulo?: string, tipo?: 'libre' | 'protocolo', anchoPx?: number, version?: VersionProtocolo) => ReturnType
      /** Agrega un par «Pregunta n / Mi respuesta» al punto 6 (lo crea si no está). */
      agregarPreguntaCierre: () => ReturnType
      /** Quita la parte del protocolo donde está el cursor (no la última que queda). */
      quitarParteProtocolo: () => ReturnType
      /** Borra el protocolo donde está el cursor (en esta cara). */
      borrarProtocolo: () => ReturnType
    }
  }
}

/** Profundidad del ancestro más cercano con ese nombre, o -1. */
function ancestro($p: ResolvedPos, nombre: string): number {
  for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === nombre) return d
  return -1
}

const ROTULO_PREG = /^\s*pregunta\s+(\d+)\s*:/i

/** Cuántas preguntas tiene ya el punto 6 (para numerar la siguiente). */
function ultimaPregunta(parte: PMNode): number {
  let n = 0
  parte.forEach((h) => {
    const m = h.textContent.match(ROTULO_PREG)
    if (m) n = Math.max(n, Number(m[1]))
  })
  return n
}

/** Agrega un par «Pregunta n / Mi respuesta» al punto 6 del protocolo donde está el cursor (lo crea si falta). */
export function trAgregarPregunta(state: EditorState, tr: Transaction): boolean {
  const $f = state.selection.$from
  const dp = ancestro($f, 'protocolo')
  if (dp < 0) return false
  const proto = $f.node(dp)
  const inicio = $f.before(dp)
  let pos6 = -1
  let p6: PMNode | null = null
  for (let k = 0, off = inicio + 1; k < proto.childCount; k++) {
    const h = proto.child(k)
    if (h.type.name === 'protocoloParte' && h.attrs.parte === '6') {
      pos6 = off
      p6 = h
    }
    off += h.nodeSize
  }
  const schema = state.schema
  if (p6 && pos6 >= 0) {
    const n = ultimaPregunta(p6) + 1
    // si el cuerpo del punto 6 es solo un párrafo vacío, se reemplaza en vez de dejarlo arriba
    let nCab = 0
    while (nCab < p6.childCount && esCabecera(p6.child(nCab))) nCab++
    let ini = pos6 + 1
    for (let k = 0; k < nCab; k++) ini += p6.child(k).nodeSize
    const unico = p6.childCount - nCab === 1 ? p6.child(nCab) : null
    const soloVacio = !!unico && unico.type.name === 'paragraph' && unico.content.size === 0
    const nodos = parPregunta(n).map((j) => schema.nodeFromJSON(j))
    const fin = pos6 + p6.nodeSize - 1
    if (soloVacio) tr.replaceWith(ini, fin, nodos)
    else tr.insert(fin, nodos)
    const donde = soloVacio ? ini : fin
    tr.setSelection(TextSelection.create(tr.doc, donde + 1 + ROTULO_PREGUNTA(n).length))
  } else {
    const def = defVersion(proto.attrs.version as string | null)
    const cab = cabeceraParte(def.pregunta).map((j) => schema.nodeFromJSON(j))
    const parte = schema.nodes.protocoloParte.create(attrsParte(def.pregunta), [...cab, ...parPregunta(1).map((j) => schema.nodeFromJSON(j))])
    const fin = inicio + proto.nodeSize - 1
    tr.insert(fin, parte)
    const tamCab = cab.reduce((a, n) => a + n.nodeSize, 0)
    tr.setSelection(TextSelection.create(tr.doc, fin + 1 + tamCab + 1 + ROTULO_PREGUNTA(1).length))
  }
  return true
}

/** Quita la parte del protocolo donde está el cursor (siempre queda al menos una). */
export function trQuitarParte(state: EditorState, tr: Transaction): boolean {
  const $f = state.selection.$from
  const dParte = ancestro($f, 'protocoloParte')
  if (dParte < 1) return false
  const proto = $f.node(dParte - 1)
  let partes = 0
  proto.forEach((h) => {
    if (h.type.name === 'protocoloParte') partes++
  })
  if (partes <= 1) return false
  const desde = $f.before(dParte)
  tr.delete(desde, $f.after(dParte))
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(desde, tr.doc.content.size)), -1))
  return true
}

// ───────────────────────── Subtítulos editables y borrar ─────────────────────────

const CABECERAS = ['protocoloGrupo', 'protocoloRotulo']
const esCabecera = (n: PMNode) => CABECERAS.includes(n.type.name)

/** ¿No tiene nada escrito? Las imágenes, calculadoras y otros objetos cuentan como contenido. */
export function vacio(n: PMNode): boolean {
  if (n.isText) return !n.text
  if (n.isLeaf) return n.type.name === 'hardBreak'
  let v = true
  n.forEach((h) => {
    if (v && !vacio(h)) v = false
  })
  return v
}

/** Cursor al final del texto anterior a `pos` (si no hay nada antes, se queda donde está). */
function irAntes(tr: Transaction, pos: number): boolean {
  const s = Selection.findFrom(tr.doc.resolve(pos), -1, true)
  if (s) tr.setSelection(s)
  return true
}

/** Quita un bloque; si su contenedor se quedaría sin lo obligatorio, deja un párrafo vacío en su lugar. */
function quitarBloque(tr: Transaction, pos: number): boolean {
  const nodo = tr.doc.nodeAt(pos)
  if (!nodo) return false
  const $p = tr.doc.resolve(pos)
  const i = $p.index()
  if ($p.parent.canReplace(i, i + 1)) {
    tr.delete(pos, pos + nodo.nodeSize)
    const $q = tr.doc.resolve(Math.min(pos, tr.doc.content.size))
    const s = Selection.findFrom($q, -1, true) ?? Selection.findFrom($q, 1, true)
    if (s) tr.setSelection(s)
  } else {
    tr.replaceWith(pos, pos + nodo.nodeSize, tr.doc.type.schema.nodes.paragraph.create())
    tr.setSelection(TextSelection.create(tr.doc, pos + 1))
  }
  return true
}

/** Quita una parte vacía; si es la única, el protocolo entero cuando tampoco tiene título. */
function quitarParteVacia(tr: Transaction, $c: ResolvedPos, dParte: number): boolean {
  const proto = $c.node(dParte - 1)
  const posParte = $c.before(dParte)
  let partes = 0
  proto.forEach((h) => {
    if (h.type.name === 'protocoloParte') partes++
  })
  if (partes > 1) {
    tr.delete(posParte, posParte + $c.node(dParte).nodeSize)
    return irAntes(tr, posParte)
  }
  if (vacio(proto)) return quitarBloque(tr, $c.before(dParte - 1))
  return irAntes(tr, posParte)
}

/**
 * Retroceso al inicio de un texto dentro del protocolo, la repregunta o una tabla, para poder borrar todo yendo hacia atrás:
 *  - Con texto antes en la misma parte o celda, borra como siempre.
 *  - Al inicio de una parte, de una celda o de un subtítulo con texto: pasa al final de lo anterior (no junta partes).
 *  - Lo que ya está vacío se quita: la línea, el subtítulo, la parte, la tabla y, al final, el protocolo entero.
 */
export function trBorrarAtras(state: EditorState, tr: Transaction): boolean {
  const sel = state.selection
  if (!(sel instanceof TextSelection) || !sel.$cursor || sel.$cursor.parentOffset !== 0) return false
  const $c = sel.$cursor
  const d = $c.depth
  if (d < 1) return false
  const tb = $c.parent
  const padre = $c.node(d - 1)
  const idx = $c.index(d - 1)
  const posTb = $c.before(d)
  const tipoPadre = padre.type.name

  // celdas: de una a otra hacia atrás; en la primera, la tabla vacía se quita
  if ((tipoPadre === 'tableCell' || tipoPadre === 'tableHeader') && idx === 0 && d >= 4) {
    const dTabla = d - 3
    const posTabla = $c.before(dTabla)
    const posCelda = $c.before(d - 1)
    if (posCelda !== posTabla + 2) return irAntes(tr, posCelda)
    if (vacio($c.node(dTabla))) return quitarBloque(tr, posTabla)
    return irAntes(tr, posTabla)
  }

  // títulos del protocolo y de la repregunta
  if (tb.type.name === 'protocoloTitulo' || tb.type.name === 'repreguntaTitulo') {
    if (vacio(padre)) return quitarBloque(tr, $c.before(d - 1))
    return irAntes(tr, $c.before(d - 1))
  }

  // subtítulos y primera línea de una parte
  if (tipoPadre === 'protocoloParte') {
    let nCab = 0
    while (nCab < padre.childCount && esCabecera(padre.child(nCab))) nCab++
    if (idx <= nCab) {
      if (vacio(padre)) return quitarParteVacia(tr, $c, d - 1)
      if (tb.content.size === 0 && (esCabecera(tb) || padre.childCount > nCab + 1)) {
        tr.delete(posTb, posTb + tb.nodeSize)
        return irAntes(tr, posTb)
      }
      return irAntes(tr, posTb)
    }
  }

  // justo después de un protocolo, una repregunta o una tabla: entrar en ella (la línea vacía se quita)
  if (idx > 0) {
    const antes = padre.child(idx - 1)
    if (['protocolo', 'repregunta', 'table'].includes(antes.type.name)) {
      if (tb.content.size === 0 && tb.type.name === 'paragraph' && !tb.attrs.margenIzq) tr.delete(posTb, posTb + tb.nodeSize)
      return irAntes(tr, tr.mapping.map(posTb))
    }
  }
  return false
}

/**
 * Supr al final de un subtítulo, del título o de la última línea de una parte: no junta partes ni subtítulos.
 * Un subtítulo vacío sí se quita con Supr.
 */
export function trSuprimirAdelante(state: EditorState, tr: Transaction): boolean {
  const sel = state.selection
  if (!(sel instanceof TextSelection) || !sel.$cursor) return false
  const $c = sel.$cursor
  if ($c.depth < 1 || $c.parentOffset !== $c.parent.content.size) return false
  const tb = $c.parent
  const padre = $c.node($c.depth - 1)
  const idx = $c.index($c.depth - 1)
  if (tb.type.name === 'protocoloTitulo' || tb.type.name === 'repreguntaTitulo') return true
  if (padre.type.name !== 'protocoloParte') return false
  if (esCabecera(tb)) {
    if (tb.content.size === 0 && !vacio(padre)) {
      const pos = $c.before()
      tr.delete(pos, pos + tb.nodeSize)
      const s = Selection.findFrom(tr.doc.resolve(pos), 1, true)
      if (s) tr.setSelection(s)
    }
    return true
  }
  return idx === padre.childCount - 1
}

/** Pasa los protocolos antiguos (rótulo fijo) a subtítulos editables, con el mismo texto de siempre. */
export function trRotulosEditables(state: EditorState): Transaction | null {
  const cambios: { pos: number; nodo: PMNode }[] = []
  state.doc.descendants((n, pos) => {
    if (n.type.name === 'protocoloParte') {
      if (n.attrs.rotulo !== 'nodo') cambios.push({ pos, nodo: n })
      return false
    }
    return n.type.name === 'protocolo' || n.type.name === 'repregunta'
  })
  if (!cambios.length) return null
  const tr = state.tr
  const schema = state.schema
  for (const { pos, nodo } of cambios.reverse()) {
    ponerAtributos(tr, pos, { rotulo: 'nodo' })
    if (!nodo.attrs.continuacion && !(nodo.firstChild && esCabecera(nodo.firstChild))) {
      const info = infoParte(String(nodo.attrs.parte), nodo.attrs)
      tr.insert(pos + 1, cabeceraParte(info).map((j) => schema.nodeFromJSON(j)))
    }
  }
  return tr.setMeta('addToHistory', false)
}

/** Subtítulo editable de un grupo de partes («1. Explicación clásica»). */
export const ProtocoloGrupo = Node.create({
  name: 'protocoloGrupo',
  content: 'inline*',
  defining: true,
  marks: '_',
  parseHTML: () => [{ tag: 'div[data-grupo-parte]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-grupo-parte': '', class: 'cv-parte-grupo cv-subtitulo' }), 0],
})

/** Subtítulo editable de una parte («💡 1.1 Explicación sencilla…»): se selecciona, copia y da formato como cualquier texto. */
export const ProtocoloRotulo = Node.create({
  name: 'protocoloRotulo',
  content: 'inline*',
  defining: true,
  marks: '_',
  parseHTML: () => [{ tag: 'div[data-rotulo-parte]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-rotulo-parte': '', class: 'cv-parte-cab cv-subtitulo' }), 0],
})

/** Título editable del protocolo (va dentro del recuadro, arriba). */
export const ProtocoloTitulo = Node.create({
  name: 'protocoloTitulo',
  content: 'inline*',
  defining: true,
  marks: '_',
  parseHTML: () => [{ tag: 'div[data-protocolo-titulo]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-protocolo-titulo': '', class: 'cv-protocolo-titulo' }), 0],
})

/**
 * Protocolo de 6 partes: una fila por parte, fondo celeste y borde azul.
 * Se puede partir entre caras: la segunda mitad lleva "continuación".
 */
export const Protocolo = Node.create({
  name: 'protocolo',
  group: 'block',
  content: 'protocoloTitulo? protocoloParte+',
  defining: true,
  addAttributes() {
    return {
      version: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-version') || null,
        renderHTML: (a) => (a.version ? { 'data-version': a.version } : {}),
      },
    }
  },
  parseHTML: () => [{ tag: 'div[data-protocolo]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-protocolo': '', class: 'cv-protocolo' }), 0],
  addCommands() {
    return {
      insertarProtocolo:
        (c, anchoPx) =>
        ({ commands }) =>
          commands.insertContent(nodoProtocolo(c, anchoPx) as JSONContent),
      insertarRepregunta:
        (titulo = '', tipo = 'libre', anchoPx, version) =>
        ({ chain, tr }) => {
          const inicio = tr.selection.from
          return chain()
            .insertContent(nodoRepregunta(titulo, tipo, anchoPx, version) as JSONContent)
            .command(({ tr }) => {
              // el cursor queda al final de «❓ Repregunta: …», listo para escribir la pregunta
              const desde = Math.max(0, tr.mapping.map(inicio, -1) - 2)
              let pos = -1
              tr.doc.nodesBetween(desde, Math.min(tr.doc.content.size, tr.selection.to + 1), (n, p) => {
                if (pos < 0 && p >= desde && n.type.name === 'repregunta') pos = p
                return pos < 0
              })
              const primero = pos >= 0 ? tr.doc.nodeAt(pos)?.firstChild : null
              if (primero?.isTextblock) tr.setSelection(TextSelection.create(tr.doc, pos + primero.nodeSize))
              return true
            })
            .run()
        },
      agregarPreguntaCierre:
        () =>
        ({ state, tr, dispatch }) => {
          if (!trAgregarPregunta(state, tr)) return false
          if (dispatch) dispatch(tr.scrollIntoView())
          return true
        },
      quitarParteProtocolo:
        () =>
        ({ state, tr, dispatch }) => {
          if (!trQuitarParte(state, tr)) return false
          if (dispatch) dispatch(tr.scrollIntoView())
          return true
        },
      borrarProtocolo:
        () =>
        ({ state, tr, dispatch }) => {
          const $f = state.selection.$from
          const dp = ancestro($f, 'protocolo')
          if (dp < 1) return false
          quitarBloque(tr, $f.before(dp))
          if (dispatch) dispatch(tr.scrollIntoView())
          return true
        },
    }
  },
  addKeyboardShortcuts() {
    const intentar = (fn: (state: EditorState, tr: Transaction) => boolean) => () => {
      const { state, view } = this.editor
      const tr = state.tr
      try {
        if (!fn(state, tr)) return false
      } catch {
        return false
      }
      if (tr.docChanged || tr.selectionSet) view.dispatch(tr.scrollIntoView())
      return true
    }
    return {
      Backspace: intentar(trBorrarAtras),
      Delete: intentar(trSuprimirAdelante),
    }
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('pegarEnParte'),
        props: {
          // con una parte entera seleccionada, lo pegado reemplazaba su contenido: ahora va al final de esa parte
          handlePaste: (view) => {
            const sel = view.state.selection
            if (!(sel instanceof NodeSelection) || sel.node.type.name !== 'protocoloParte') return false
            const fin = Selection.findFrom(view.state.doc.resolve(sel.to - 1), -1, true)
            if (fin) view.dispatch(view.state.tr.setSelection(fin))
            return false
          },
        },
      }),
      new Plugin({
        key: new PluginKey('rotulosEditables'),
        appendTransaction: (trs, _antes, state) => (trs.some((t) => t.docChanged) ? trRotulosEditables(state) : null),
        view: (view) => {
          // los protocolos ya guardados pasan a subtítulos editables al abrir la cara
          setTimeout(() => {
            if (!view.editable || !view.dom.isConnected) return
            try {
              const tr = trRotulosEditables(view.state)
              if (tr) view.dispatch(tr)
            } catch {
              /* se queda como estaba */
            }
          }, 0)
          return {}
        },
      }),
    ]
  },
})


const attrTexto = (nombre: string) => ({
  default: null,
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${nombre}`) || null,
  renderHTML: (a: Record<string, unknown>) => (a[nombre] ? { [`data-${nombre}`]: a[nombre] } : {}),
})

export const ProtocoloParte = Node.create({
  name: 'protocoloParte',
  content: 'protocoloGrupo? protocoloRotulo? block+',
  defining: true,
  // un clic en el rótulo fijo «(continuación)» seleccionaba la parte entera y lo que se pegaba la reemplazaba (13 dic)
  selectable: false,
  addAttributes() {
    return {
      parte: {
        default: '1.1',
        parseHTML: (el) => el.getAttribute('data-parte') || '1.1',
        renderHTML: (a) => ({ 'data-parte': a.parte }),
      },
      // rótulo propio de la versión (los protocolos antiguos no lo traen y usan el de siempre)
      titulo: attrTexto('titulo'),
      icono: attrTexto('icono'),
      grupo: attrTexto('grupo'),
      // 'nodo': los subtítulos son texto editable dentro de la parte; vacío: protocolo antiguo con rótulo fijo
      rotulo: attrTexto('rotulo'),
    }
  },
  parseHTML: () => [{ tag: 'div[data-parte]', contentElement: '.cv-parte-cuerpo' }],
  renderHTML({ node, HTMLAttributes }) {
    const info = infoParte(node.attrs.parte, node.attrs)
    const cont = !!node.attrs.continuacion
    const fijos: DOMOutputSpec[] = []
    if (node.attrs.rotulo === 'nodo') {
      if (cont) fijos.push(['div', { class: 'cv-parte-cab cv-parte-cont', contenteditable: 'false' }, `${rotuloParte(info)} (continuación)`])
    } else {
      if (info.grupo && !cont) fijos.push(['div', { class: 'cv-parte-grupo', contenteditable: 'false' }, info.grupo])
      fijos.push(['div', { class: 'cv-parte-cab', contenteditable: 'false' }, `${rotuloParte(info)}${cont ? ' (continuación)' : ''}`])
    }
    return ['div', mergeAttributes(HTMLAttributes, { class: 'cv-parte' }), ...fijos, ['div', { class: 'cv-parte-cuerpo' }, 0]]
  },
})

export const RepreguntaTitulo = Node.create({
  name: 'repreguntaTitulo',
  content: 'inline*',
  defining: true,
  marks: '_',
  parseHTML: () => [{ tag: 'div[data-repregunta-titulo]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-repregunta-titulo': '', class: 'cv-repregunta-titulo' }), 0],
})

/** Repregunta: título vacío por defecto; libre o con el formato del protocolo. */
export const Repregunta = Node.create({
  name: 'repregunta',
  group: 'block',
  content: 'repreguntaTitulo? block+',
  defining: true,
  addAttributes() {
    return {
      tipo: {
        default: 'libre',
        parseHTML: (el) => el.getAttribute('data-tipo') || 'libre',
        renderHTML: (a) => ({ 'data-tipo': a.tipo }),
      },
    }
  },
  parseHTML: () => [{ tag: 'div[data-repregunta]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-repregunta': '', class: 'cv-repregunta' }), 0],
})

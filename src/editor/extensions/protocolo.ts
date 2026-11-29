import { Node, mergeAttributes } from '@tiptap/core'
import type { JSONContent } from '@tiptap/core'
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { Node as PMNode, ResolvedPos } from '@tiptap/pm/model'
import {
  attrsParte,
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

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    protocoloCV: {
      insertarProtocolo: (c: ContenidoProtocolo, anchoPx?: number) => ReturnType
      insertarRepregunta: (titulo?: string, tipo?: 'libre' | 'protocolo', anchoPx?: number, version?: VersionProtocolo) => ReturnType
      /** Agrega un par «Pregunta n / Mi respuesta» al punto 6 (lo crea si no está). */
      agregarPreguntaCierre: () => ReturnType
      /** Quita la parte del protocolo donde está el cursor (no la última que queda). */
      quitarParteProtocolo: () => ReturnType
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
    // si el punto 6 solo tiene un párrafo vacío, se reemplaza en vez de dejarlo arriba
    const soloVacio = p6.childCount === 1 && p6.firstChild!.type.name === 'paragraph' && p6.firstChild!.content.size === 0
    const nodos = parPregunta(n).map((j) => schema.nodeFromJSON(j))
    const fin = pos6 + p6.nodeSize - 1
    if (soloVacio) tr.replaceWith(pos6 + 1, fin, nodos)
    else tr.insert(fin, nodos)
    const ini = soloVacio ? pos6 + 1 : fin
    tr.setSelection(TextSelection.create(tr.doc, ini + 1 + ROTULO_PREGUNTA(n).length))
  } else {
    const def = defVersion(proto.attrs.version as string | null)
    const parte = schema.nodes.protocoloParte.create(
      attrsParte(def.pregunta),
      parPregunta(1).map((j) => schema.nodeFromJSON(j)),
    )
    const fin = inicio + proto.nodeSize - 1
    tr.insert(fin, parte)
    tr.setSelection(TextSelection.create(tr.doc, fin + 2 + ROTULO_PREGUNTA(1).length))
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
        ({ commands }) =>
          commands.insertContent(nodoRepregunta(titulo, tipo, anchoPx, version) as JSONContent),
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
    }
  },
})

const attrTexto = (nombre: string) => ({
  default: null,
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${nombre}`) || null,
  renderHTML: (a: Record<string, unknown>) => (a[nombre] ? { [`data-${nombre}`]: a[nombre] } : {}),
})

export const ProtocoloParte = Node.create({
  name: 'protocoloParte',
  content: 'block+',
  defining: true,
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
    }
  },
  parseHTML: () => [{ tag: 'div[data-parte]', contentElement: '.cv-parte-cuerpo' }],
  renderHTML({ node, HTMLAttributes }) {
    const info = infoParte(node.attrs.parte, node.attrs)
    const cab = `${rotuloParte(info)}${node.attrs.continuacion ? ' (continuación)' : ''}`
    return [
      'div',
      mergeAttributes(HTMLAttributes, { class: 'cv-parte' }),
      ...(info.grupo && !node.attrs.continuacion ? [['div', { class: 'cv-parte-grupo', contenteditable: 'false' }, info.grupo]] : []),
      ['div', { class: 'cv-parte-cab', contenteditable: 'false' }, cab],
      ['div', { class: 'cv-parte-cuerpo' }, 0],
    ]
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

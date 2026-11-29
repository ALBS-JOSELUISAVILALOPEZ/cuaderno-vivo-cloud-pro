import { Node, mergeAttributes } from '@tiptap/core'
import type { JSONContent } from '@tiptap/core'
import { infoParte, nodoProtocolo, nodoRepregunta, type ContenidoProtocolo } from '../../lib/protocolo'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    protocoloCV: {
      insertarProtocolo: (c: ContenidoProtocolo, anchoPx?: number) => ReturnType
      insertarRepregunta: (titulo?: string, tipo?: 'libre' | 'protocolo', anchoPx?: number) => ReturnType
    }
  }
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
 * Protocolo de 6 partes: 6 filas × 1 columna, fondo celeste y borde azul.
 * Se puede partir entre caras: la segunda mitad lleva "continuación".
 */
export const Protocolo = Node.create({
  name: 'protocolo',
  group: 'block',
  content: 'protocoloTitulo? protocoloParte+',
  defining: true,
  addAttributes() {
    return {}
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
        (titulo = '', tipo = 'libre', anchoPx) =>
        ({ commands }) =>
          commands.insertContent(nodoRepregunta(titulo, tipo, anchoPx) as JSONContent),
    }
  },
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
    }
  },
  parseHTML: () => [{ tag: 'div[data-parte]', contentElement: '.cv-parte-cuerpo' }],
  renderHTML({ node, HTMLAttributes }) {
    const info = infoParte(node.attrs.parte)
    return [
      'div',
      mergeAttributes(HTMLAttributes, { class: 'cv-parte' }),
      ['div', { class: 'cv-parte-cab', contenteditable: 'false' }, `${info.icono} ${info.num} ${info.titulo}${node.attrs.continuacion ? ' (continuación)' : ''}`],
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

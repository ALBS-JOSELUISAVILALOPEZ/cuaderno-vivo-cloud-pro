import { Extension, type CommandProps } from '@tiptap/core'
import { Selection, TextSelection } from '@tiptap/pm/state'

/** Tipos de bloque que pueden partirse entre caras o moverse por el paginado. */
export const TIPOS_BLOQUE = [
  'paragraph',
  'heading',
  'blockquote',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'codeBlock',
  'table',
  'horizontalRule',
  'protocolo',
  'protocoloParte',
  'repregunta',
  'figura',
  'video',
  'calculadora',
  'esquema',
  'adjunto',
  'indiceCuaderno',
  'saltoCara',
]

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    formatoParrafo: {
      setInterlineado: (valor: string | null) => ReturnType
      setEspaciado: (antes: number | null, despues: number | null) => ReturnType
      aumentarSangria: () => ReturnType
      reducirSangria: () => ReturnType
      setMargenIzq: (mm: number | null) => ReturnType
    }
  }
}

const TIPOS_TEXTO = ['paragraph', 'heading']

/**
 * Atributos comunes:
 *  - flujo: el bloque llegó desde la cara anterior por el paginado (puede volver si hay espacio)
 *  - splitId / continuacion: el bloque es la segunda mitad de un bloque partido entre caras
 *  - interlineado, espacio antes/después, sangría y margen izquierdo de párrafos y títulos
 */
export const AtributosBloque = Extension.create({
  name: 'atributosBloque',

  addGlobalAttributes() {
    return [
      {
        types: TIPOS_BLOQUE,
        attributes: {
          flujo: {
            default: null,
            keepOnSplit: true,
            parseHTML: (el) => (el.getAttribute('data-flujo') ? true : null),
            renderHTML: (a) => (a.flujo ? { 'data-flujo': '1' } : {}),
          },
          splitId: {
            default: null,
            keepOnSplit: false,
            parseHTML: (el) => el.getAttribute('data-split') || null,
            renderHTML: (a) => (a.splitId ? { 'data-split': a.splitId } : {}),
          },
          continuacion: {
            default: null,
            keepOnSplit: false,
            parseHTML: (el) => (el.getAttribute('data-continuacion') ? true : null),
            renderHTML: (a) => (a.continuacion ? { 'data-continuacion': '1' } : {}),
          },
        },
      },
      {
        types: TIPOS_TEXTO,
        attributes: {
          interlineado: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (a) => (a.interlineado ? { style: `line-height: ${a.interlineado}` } : {}),
          },
          espacioAntes: {
            default: null,
            parseHTML: (el) => (el.style.marginTop ? parseFloat(el.style.marginTop) : null),
            renderHTML: (a) => (a.espacioAntes != null ? { style: `margin-top: ${a.espacioAntes}pt` } : {}),
          },
          espacioDespues: {
            default: null,
            parseHTML: (el) => (el.style.marginBottom ? parseFloat(el.style.marginBottom) : null),
            renderHTML: (a) => (a.espacioDespues != null ? { style: `margin-bottom: ${a.espacioDespues}pt` } : {}),
          },
          sangria: {
            default: 0,
            parseHTML: (el) => Number(el.getAttribute('data-sangria') || 0),
            renderHTML: (a) => (a.sangria ? { 'data-sangria': a.sangria, style: `padding-left: ${a.sangria * 10}mm` } : {}),
          },
          margenIzq: {
            default: null,
            parseHTML: (el) => (el.getAttribute('data-x') ? Number(el.getAttribute('data-x')) : null),
            renderHTML: (a) => (a.margenIzq ? { 'data-x': a.margenIzq, style: `margin-left: ${a.margenIzq}mm` } : {}),
          },
        },
      },
    ]
  },

  addCommands() {
    const conTipos = (fn: (attrs: Record<string, unknown>) => Record<string, unknown>) => ({ tr, state, dispatch }: CommandProps) => {
      const { from, to } = state.selection
      let cambio = false
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (TIPOS_TEXTO.includes(node.type.name)) {
          if (dispatch) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...fn(node.attrs) })
          cambio = true
        }
      })
      return cambio
    }
    return {
      setInterlineado: (valor) => conTipos(() => ({ interlineado: valor })),
      setEspaciado: (antes, despues) => conTipos(() => ({ espacioAntes: antes, espacioDespues: despues })),
      aumentarSangria: () => conTipos((a) => ({ sangria: Math.min(8, Number(a.sangria || 0) + 1) })),
      reducirSangria: () => conTipos((a) => ({ sangria: Math.max(0, Number(a.sangria || 0) - 1) })),
      setMargenIzq: (mm) => conTipos(() => ({ margenIzq: mm })),
    }
  },

  addKeyboardShortcuts() {
    const enLista = () =>
      this.editor.isActive('listItem') || this.editor.isActive('taskItem') || this.editor.isActive('table') || this.editor.isActive('codeBlock')
    // Ctrl+Fin / Ctrl+Inicio: al final o al inicio de la cara. Si la cara termina en un bloque
    // (tabla, protocolo, imagen…), se agrega una línea debajo para seguir escribiendo fuera de él.
    const irAlFinal = (extender: boolean) => {
      const { state, view } = this.editor
      const tr = state.tr
      const ult = state.doc.lastChild
      // (no si el último bloque está partido y sigue en la cara siguiente: se quedaría en medio)
      if (!extender && ult && ult.type.name !== 'paragraph' && !ult.attrs.splitId) tr.insert(state.doc.content.size, state.schema.nodes.paragraph.create())
      const fin = Selection.atEnd(tr.doc)
      tr.setSelection(extender ? TextSelection.create(tr.doc, state.selection.anchor, fin.head) : fin)
      view.dispatch(tr.scrollIntoView())
      return true
    }
    const irAlInicio = (extender: boolean) => {
      const { state, view } = this.editor
      const ini = Selection.atStart(state.doc)
      view.dispatch(state.tr.setSelection(extender ? TextSelection.create(state.doc, state.selection.anchor, ini.head) : ini).scrollIntoView())
      return true
    }
    return {
      'Mod-End': () => irAlFinal(false),
      'Mod-Shift-End': () => irAlFinal(true),
      'Mod-Home': () => irAlInicio(false),
      'Mod-Shift-Home': () => irAlInicio(true),
      Tab: () => {
        if (enLista()) return false
        return this.editor.commands.aumentarSangria()
      },
      'Shift-Tab': () => {
        if (enLista()) return false
        return this.editor.commands.reducirSangria()
      },
    }
  },
})

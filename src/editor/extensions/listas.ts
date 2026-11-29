import { BulletList, OrderedList } from '@tiptap/extension-list'

/**
 * Viñetas: "auto" alterna por nivel (● → ○ → ■ → –), o un estilo fijo.
 * Numeración: decimal, jerárquica (1 → 1.1 → 1.1.1 con Tab / Shift+Tab), letras o romanos.
 */
export type EstiloVineta = 'auto' | 'disc' | 'circle' | 'square' | 'guion' | 'flecha' | 'check'
export type EstiloNumero = 'decimal' | 'jerarquico' | 'lower-alpha' | 'upper-alpha' | 'lower-roman' | 'upper-roman'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    estiloLista: {
      setEstiloVinetas: (estilo: EstiloVineta) => ReturnType
      setEstiloNumeros: (estilo: EstiloNumero) => ReturnType
    }
  }
}

export const ListaVinetas = BulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      estilo: {
        default: 'auto',
        parseHTML: (el) => el.getAttribute('data-estilo') || 'auto',
        renderHTML: (a) => ({ 'data-estilo': a.estilo || 'auto' }),
      },
    }
  },
  addCommands() {
    return {
      ...this.parent?.(),
      setEstiloVinetas:
        (estilo) =>
        ({ editor, chain }) => {
          if (!editor.isActive('bulletList')) chain().toggleBulletList().run()
          return editor.commands.updateAttributes('bulletList', { estilo })
        },
    }
  },
})

export const ListaNumerada = OrderedList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      estilo: {
        default: 'decimal',
        parseHTML: (el) => el.getAttribute('data-estilo') || 'decimal',
        renderHTML: (a) => ({ 'data-estilo': a.estilo || 'decimal' }),
      },
    }
  },
  addCommands() {
    return {
      ...this.parent?.(),
      setEstiloNumeros:
        (estilo) =>
        ({ editor, chain }) => {
          if (!editor.isActive('orderedList')) chain().toggleOrderedList().run()
          return editor.commands.updateAttributes('orderedList', { estilo })
        },
    }
  },
})

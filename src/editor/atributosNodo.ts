import type { Transaction } from '@tiptap/pm/state'

/**
 * Cambia atributos de un nodo con pasos de atributo (uno por atributo que cambia), sin reemplazar el
 * nodo como hace setNodeMarkup. Así Ctrl+Z lo deshace aunque después el paginado haya movido parte
 * del contenido de ese nodo a otra cara (con setNodeMarkup, ese deshacer se perdía sin avisar).
 * Los atributos que el nodo no tiene se ignoran.
 */
export function ponerAtributos(tr: Transaction, pos: number, attrs: Record<string, unknown>): Transaction {
  const n = tr.doc.nodeAt(pos)
  if (!n) return tr
  const definidos = n.type.spec.attrs ?? {}
  for (const [k, v] of Object.entries(attrs)) {
    if (!(k in definidos) && !(k in n.attrs)) continue
    if (n.attrs[k] !== v) tr.setNodeAttribute(pos, k, v)
  }
  return tr
}

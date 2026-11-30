import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import type { Fragment, Node as PMNode } from '@tiptap/pm/model'

const LISTAS = new Set(['bulletList', 'orderedList', 'taskList'])
const FILAS = new Set(['tableRow'])
const CELDAS = new Set(['tableCell', 'tableHeader'])

/** Texto de un nodo en línea: saltos de línea donde haya saltos manuales. */
function enLinea(n: PMNode): string {
  if (n.isText) return n.text ?? ''
  if (n.type.name === 'hardBreak') return '\n'
  return n.type.spec.leafText?.(n) ?? ''
}

/** Todo el texto de un nodo en una sola línea (para las celdas de tabla). */
function plano(n: PMNode): string {
  if (n.isInline) return enLinea(n).replace(/\n/g, ' ')
  const partes: string[] = []
  n.forEach((c) => {
    const t = plano(c).trim()
    if (t) partes.push(t)
  })
  return partes.join(' ')
}

/**
 * Texto plano de lo copiado, compacto: una línea por párrafo o subtítulo (sin las
 * líneas en blanco dobles que salían entre las partes del protocolo), las filas de
 * tabla con tabuladores entre celdas (se pegan bien en Excel) y las listas con su viñeta.
 */
export function textoPlano(frag: Fragment): string {
  const lineas: string[] = []
  let linea: string | null = null
  const cerrar = () => {
    if (linea !== null) lineas.push(linea)
    linea = null
  }
  const bloque = (n: PMNode, sangria: string, marca: string) => {
    if (n.isInline) {
      linea = (linea ?? sangria + marca) + enLinea(n)
      return
    }
    cerrar()
    const t = n.type.name
    if (n.isTextblock) {
      let s = ''
      n.forEach((c) => (s += enLinea(c)))
      lineas.push(sangria + marca + s)
      return
    }
    if (FILAS.has(t)) {
      const celdas: string[] = []
      n.forEach((c) => celdas.push(plano(c)))
      lineas.push(sangria + celdas.join('\t'))
      return
    }
    if (CELDAS.has(t)) {
      lineas.push(sangria + plano(n))
      return
    }
    if (LISTAS.has(t)) {
      let i = Number(n.attrs.start ?? 1) || 1
      n.forEach((item) => {
        const m = t === 'orderedList' ? `${i++}. ` : t === 'taskList' ? (item.attrs.checked ? '[x] ' : '[ ] ') : '• '
        let primero = true
        item.forEach((c) => {
          bloque(c, LISTAS.has(c.type.name) ? sangria + '  ' : sangria, primero ? marca + m : marca ? ' '.repeat(marca.length + m.length) : ' '.repeat(m.length))
          primero = false
        })
      })
      return
    }
    if (t === 'figura') {
      const leyenda = String(n.attrs.leyenda || n.attrs.alt || '').trim()
      if (leyenda) lineas.push(sangria + leyenda)
      return
    }
    if (n.isLeaf) {
      const lt = n.type.spec.leafText?.(n)
      if (lt) lineas.push(sangria + lt)
      return
    }
    let primero = true
    n.forEach((c) => {
      bloque(c, sangria, primero ? marca : marca ? ' '.repeat(marca.length) : '')
      primero = false
    })
  }
  frag.forEach((n) => bloque(n, '', ''))
  cerrar()
  return lineas
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '')
}

/** Copiar como texto plano (al pegar en un chat, Bloc de notas o Excel). */
export const TextoPlanoCompacto = Extension.create({
  name: 'textoPlanoCompacto',
  // va antes que el serializador de TipTap, que separa cada bloque con una línea en blanco
  priority: 1000,
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('textoPlanoCompacto'),
        props: { clipboardTextSerializer: (slice) => textoPlano(slice.content) },
      }),
    ]
  },
})

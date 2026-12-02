import { describe, expect, it } from 'vitest'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'
import { esquemaCV } from '../extensiones'
import { filaDe, ponerFilaCentro, quitarFilaCentro } from './FilaCentro'

const esquema = esquemaCV()
const p = (t: string) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] })
const codigo = (caja: unknown = null) => ({ type: 'codeBlock', attrs: { language: 'sql', caja }, content: [{ type: 'text', text: 'SELECT 1;' }] })

function vista(content: unknown[]) {
  const v = {
    state: EditorState.create({ doc: esquema.nodeFromJSON({ type: 'doc', content }) }),
    editable: true,
    focus() {},
    dispatch(tr: Parameters<EditorState['apply']>[0]) {
      v.state = v.state.apply(tr)
    },
  }
  return v as unknown as EditorView & { state: EditorState }
}
const resumen = (doc: PMNode) => {
  const out: string[] = []
  doc.forEach((n) => {
    if (n.type.name === 'filaCentro') {
      const lado = (l: PMNode) => l.textContent || '·'
      out.push(`[${lado(n.child(0))} | ${n.child(1).firstChild?.type.name} ${n.attrs.ancho}% | ${lado(n.child(2))}]`)
    } else if (n.type.name === 'paragraph') out.push(`«${n.textContent}»`)
    else out.push(`${n.type.name}${n.attrs.caja ? `(${n.attrs.caja.lugar} ${n.attrs.caja.ancho})` : ''}`)
  })
  return out.join(' ')
}

describe('bloque al centro con texto a los dos lados', () => {
  it('arma la fila con el ancho que tenía el bloque y deja el cursor en el lado izquierdo', () => {
    const v = vista([p('Arriba'), codigo({ ancho: 40, lugar: 'centro', costado: false }), p('Abajo')])
    expect(ponerFilaCentro(v, 8)).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» [· | codeBlock 40% | ·] «Abajo»')
    v.state.doc.check()
    // el cursor está en el lado izquierdo
    const $s = v.state.selection.$from
    expect($s.node($s.depth - 1).type.name).toBe('ladoTexto')
    // el bloque del centro queda sin caja propia
    const f = filaDe(v.state.doc, v.state.selection.from)!
    expect(v.state.doc.nodeAt(f.bloque)!.attrs.caja).toBeNull()
    // vuelve igual desde JSON (se guarda bien)
    expect(esquema.nodeFromJSON(v.state.doc.toJSON()).eq(v.state.doc)).toBe(true)
  })

  it('sin línea después, agrega una para seguir escribiendo debajo', () => {
    const v = vista([p('Arriba'), codigo()])
    expect(ponerFilaCentro(v, 8)).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» [· | codeBlock 50% | ·] «»')
  })

  it('quitar la fila deja el texto arriba y abajo del bloque (o solo el texto)', () => {
    const v = vista([p('Arriba'), codigo(), p('Abajo')])
    ponerFilaCentro(v, 8)
    // escribe en los dos lados
    let tr = v.state.tr.insertText('Izquierda')
    v.dispatch(tr)
    const f = filaDe(v.state.doc, v.state.selection.from)!
    const der = f.fila + 1 + f.nodo.child(0).nodeSize + f.nodo.child(1).nodeSize + 2
    tr = v.state.tr.setSelection(TextSelection.create(v.state.doc, der)).insertText('Derecha')
    v.dispatch(tr)
    expect(resumen(v.state.doc)).toBe('«Arriba» [Izquierda | codeBlock 50% | Derecha] «Abajo»')
    const copia = v.state
    expect(quitarFilaCentro(v, filaDe(v.state.doc, v.state.selection.from)!.bloque)).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» «Izquierda» codeBlock(centro 50) «Derecha» «Abajo»')
    v.state = copia
    expect(quitarFilaCentro(v, filaDe(v.state.doc, v.state.selection.from)!.bloque, true)).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» «Izquierda» «Derecha» «Abajo»')
  })

  it('un bloque partido entre caras no se pone en fila', () => {
    const v = vista([p('Arriba'), { ...codigo(), attrs: { language: 'sql', splitId: 's1' } }])
    expect(ponerFilaCentro(v, 8)).toBe(false)
  })
})

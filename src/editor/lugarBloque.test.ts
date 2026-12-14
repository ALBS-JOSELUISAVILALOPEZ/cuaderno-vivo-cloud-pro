import { describe, expect, it } from 'vitest'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'
import { esquemaCV } from './extensiones'
import { alternarCandado, candadosDe, ponerLugar } from './lugarBloque'
import { filaDe } from './nodos/FilaCentro'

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
      const lado = (l: PMNode) => (l.attrs.bloqueado ? '🔒' : '') + (l.textContent || '·')
      out.push(`[${lado(n.child(0))} | ${n.child(1).firstChild?.type.name} | ${lado(n.child(2))}]`)
    } else if (n.type.name === 'paragraph') out.push(`«${n.textContent}»`)
    else out.push(`${n.type.name}${n.attrs.caja ? `(${n.attrs.caja.lugar} ${n.attrs.caja.ancho}${n.attrs.caja.costado ? ' costado' : ''})` : ''}`)
  })
  return out.join(' ')
}
/** Escribe en un lado de la fila (0 izquierdo, 2 derecho). */
function escribirEnLado(v: EditorView & { state: EditorState }, i: 0 | 2, texto: string) {
  const f = filaDe(v.state.doc, v.state.selection.from)!
  let q = f.fila + 1
  for (let k = 0; k < i; k++) q += f.nodo.child(k).nodeSize
  v.dispatch(v.state.tr.insertText(texto, q + 2))
}

describe('lugar del bloque y candado por lado (13 dic 2026)', () => {
  it('a la izquierda o a la derecha, el espacio de al lado queda libre para escribir', () => {
    const v = vista([p('Arriba'), codigo(), p('Abajo')])
    expect(candadosDe(v.state, 8)).toEqual({ izq: null, der: null })
    expect(ponerLugar(v, 8, 'izquierda')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» codeBlock(izquierda 50 costado) «Abajo»')
    expect(candadosDe(v.state, 8)).toEqual({ izq: null, der: { bloqueado: false } })
    expect(ponerLugar(v, 8, 'derecha')).toBe(true)
    expect(candadosDe(v.state, 8)).toEqual({ izq: { bloqueado: false }, der: null })
    // candado: el texto ya no sigue al costado (pasa abajo); otra vez, vuelve
    expect(alternarCandado(v, 8, 'izq')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» codeBlock(derecha 50) «Abajo»')
    expect(alternarCandado(v, 8, 'izq')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» codeBlock(derecha 50 costado) «Abajo»')
    // el mismo lugar otra vez no cambia nada
    expect(ponerLugar(v, 8, 'derecha')).toBe(false)
  })

  it('al centro, se escribe a los dos lados; el candado pasa el texto de ese lado debajo, sin borrarlo', () => {
    const v = vista([p('Arriba'), codigo(), p('Abajo')])
    expect(ponerLugar(v, 8, 'centro')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» [· | codeBlock | ·] «Abajo»')
    escribirEnLado(v, 0, 'izquierdo')
    escribirEnLado(v, 2, 'derecho')
    expect(resumen(v.state.doc)).toBe('«Arriba» [izquierdo | codeBlock | derecho] «Abajo»')
    const pos = filaDe(v.state.doc, v.state.selection.from)!.bloque
    expect(candadosDe(v.state, pos)).toEqual({ izq: { bloqueado: false }, der: { bloqueado: false } })
    expect(alternarCandado(v, pos, 'izq')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» [🔒· | codeBlock | derecho] «izquierdo» «Abajo»')
    v.state.doc.check()
    // el cursor queda en el lado libre (la barra del bloque sigue a la vista)
    const $s = v.state.selection.$from
    expect($s.node($s.depth - 1).type.name).toBe('ladoTexto')
    expect($s.node($s.depth - 1).attrs.bloqueado).toBe(false)
    // se guarda y vuelve igual
    expect(esquema.nodeFromJSON(v.state.doc.toJSON()).eq(v.state.doc)).toBe(true)
    // los dos con candado: el bloque queda al centro, sin fila, y el texto debajo
    const pos2 = filaDe(v.state.doc, v.state.selection.from)!.bloque
    expect(alternarCandado(v, pos2, 'der')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» codeBlock(centro 50) «derecho» «izquierdo» «Abajo»')
    // y desde ahí se abre un lado: vuelve la fila con el otro lado con candado
    expect(candadosDe(v.state, 8)).toEqual({ izq: { bloqueado: true }, der: { bloqueado: true } })
    expect(alternarCandado(v, 8, 'der')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» [🔒· | codeBlock | ·] «derecho» «izquierdo» «Abajo»')
    // el cursor, en el lado abierto (el derecho)
    const $t = v.state.selection.$from
    expect($t.node($t.depth - 1).attrs.bloqueado).toBe(false)
    expect($t.index($t.depth - 2)).toBe(2)
  })

  it('las listas al centro van sin texto a los lados (sin candados)', () => {
    const lista = { type: 'bulletList', content: [{ type: 'listItem', content: [p('uno')] }] }
    const v = vista([p('Arriba'), lista, p('Abajo')])
    expect(ponerLugar(v, 8, 'centro')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» bulletList(centro 50) «Abajo»')
    expect(candadosDe(v.state, 8)).toEqual({ izq: null, der: null })
  })

  it('de la fila a un lado: sale de la fila con el texto al costado', () => {
    const v = vista([p('Arriba'), codigo(), p('Abajo')])
    ponerLugar(v, 8, 'centro')
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 11)))
    const pos = filaDe(v.state.doc, v.state.selection.from)!.bloque
    expect(ponerLugar(v, pos, 'izquierda')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» codeBlock(izquierda 50 costado) «Abajo»')
  })
})

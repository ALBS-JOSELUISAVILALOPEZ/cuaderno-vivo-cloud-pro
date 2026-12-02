import { describe, expect, it } from 'vitest'
import { EditorState } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'
import { esquemaCV } from '../extensiones'
import { cssEstilo, estiloSano } from './estiloBloque'
import { llevarBloque, moverBloque } from './disposicion'

const esquema = esquemaCV()
const p = (t: string, attrs?: Record<string, unknown>) => ({ type: 'paragraph', attrs, content: t ? [{ type: 'text', text: t }] : [] })
const celda = (t: string) => ({ type: 'tableCell', content: [p(t)] })
const tabla = { type: 'table', content: [{ type: 'tableRow', content: [celda('A1'), celda('B1')] }] }
const codigo = { type: 'codeBlock', attrs: { language: 'sql' }, content: [{ type: 'text', text: 'SELECT 1;' }] }

/** Una vista mínima (sin pantalla): basta para los cambios que hacen estas funciones. */
function vista(content: unknown[]) {
  const v = {
    state: EditorState.create({ doc: esquema.nodeFromJSON({ type: 'doc', content }) }),
    editable: true,
    dispatch(tr: Parameters<EditorState['apply']>[0]) {
      v.state = v.state.apply(tr)
    },
  }
  return v as unknown as EditorView & { state: EditorState }
}
const resumen = (doc: PMNode) => {
  const out: string[] = []
  doc.forEach((n) => {
    const c = n.attrs.caja as { ancho: number; lugar: string; costado: boolean } | null
    out.push(n.isTextblock && n.type.name !== 'codeBlock' ? `«${n.textContent}»${n.attrs.nota ? '(nota)' : ''}` : `${n.type.name}${c ? `[${c.ancho} ${c.lugar}${c.costado ? ' costado' : ''}]` : ''}`)
  })
  return out.join(' ')
}
const posDe = (doc: PMNode, tipo: string) => {
  let r = -1
  doc.forEach((n, q) => {
    if (r < 0 && n.type.name === tipo) r = q
  })
  return r
}
const posTexto = (doc: PMNode, t: string) => {
  let r = -1
  doc.forEach((n, q) => {
    if (r < 0 && n.isTextblock && n.textContent === t) r = q
  })
  return r
}

describe('estilo de los bloques', () => {
  it('limpia valores raros y no guarda lo de siempre', () => {
    expect(estiloSano(null)).toBeNull()
    expect(estiloSano({ letra: 100 })).toBeNull()
    expect(estiloSano({ letra: 900, fuente: 'Comic Raro', color: 'rojo', fondo: '#fff7f2', grosor: 20 })).toEqual({ letra: 250, fondo: '#fff7f2', grosor: 8 })
    expect(estiloSano({ color: 'rgb(220, 38, 38)', borde: 'hsl(0, 72%, 51%)', redondeo: 6 })).toEqual({ color: 'rgb(220, 38, 38)', borde: 'hsl(0, 72%, 51%)', redondeo: 6 })
  })

  it('arma el CSS: letra, borde, sin borde', () => {
    expect(cssEstilo({ letra: 120 })).toContain('font-size: 120%')
    expect(cssEstilo({ letra: 120 })).toContain('--bloque-letra: 1.2')
    expect(cssEstilo({ borde: '#000000' })).toBe('border: 1px solid #000000')
    expect(cssEstilo({ grosor: 0, borde: '#000000' })).toBe('border: none')
    expect(cssEstilo(null)).toBe('')
  })

  it('el atributo se guarda y vuelve igual', () => {
    const doc = esquema.nodeFromJSON({ type: 'doc', content: [{ ...codigo, attrs: { language: 'sql', estilo: { letra: 130, fondo: '#ffffff' } } }] })
    doc.check()
    expect(esquema.nodeFromJSON(doc.toJSON()).eq(doc)).toBe(true)
    expect(doc.child(0).attrs.estilo).toEqual({ letra: 130, fondo: '#ffffff' })
  })
})

describe('mover bloques', () => {
  it('el código a la izquierda de la tabla: quedan lado a lado y la tabla pasa a la derecha', () => {
    const v = vista([p('Arriba'), tabla, p('Medio'), codigo, p('Abajo')])
    expect(llevarBloque(v, posDe(v.state.doc, 'codeBlock'), posDe(v.state.doc, 'table'), 'izquierda')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» codeBlock[50 izquierda costado] table[50 izquierda costado] «Medio» «Abajo»')
  })

  it('a la derecha de un bloque angosto: toma lo que queda del ancho', () => {
    const v = vista([{ ...tabla, attrs: { caja: { ancho: 60, lugar: 'izquierda', costado: false } } }, p('Medio'), codigo])
    expect(llevarBloque(v, posDe(v.state.doc, 'codeBlock'), posDe(v.state.doc, 'table'), 'derecha')).toBe(true)
    // después de la fila queda una línea para escribir
    expect(resumen(v.state.doc)).toBe('table[60 izquierda costado] codeBlock[40 izquierda costado] «Medio»')
  })

  it('debajo de una línea, con su nota', () => {
    const v = vista([p('Arriba'), codigo, p('Nota. Mía.', { nota: true }), p('Medio'), p('Abajo')])
    expect(llevarBloque(v, posDe(v.state.doc, 'codeBlock'), posTexto(v.state.doc, 'Abajo'), 'debajo')).toBe(true)
    expect(resumen(v.state.doc)).toBe('«Arriba» «Medio» «Abajo» codeBlock «Nota. Mía.»(nota)')
  })

  it('debajo de un bloque que está en una fila: va después de toda la fila', () => {
    const lado = { ancho: 50, lugar: 'izquierda', costado: true }
    const v = vista([{ ...codigo, attrs: { language: 'sql', caja: lado } }, { ...tabla, attrs: { caja: lado } }, p('Medio'), p('Abajo'), { type: 'blockquote', content: [p('Cita')] }])
    expect(llevarBloque(v, posDe(v.state.doc, 'blockquote'), posDe(v.state.doc, 'codeBlock'), 'debajo')).toBe(true)
    expect(resumen(v.state.doc)).toBe('codeBlock[50 izquierda costado] table[50 izquierda costado] blockquote «Medio» «Abajo»')
  })

  it('subir y bajar pasa una línea o un bloque entero con su nota', () => {
    const v = vista([p('Uno'), tabla, p('Nota. T.', { nota: true }), p('Dos'), codigo, p('Tres')])
    expect(moverBloque(v, posDe(v.state.doc, 'codeBlock'), -1)).not.toBeNull()
    expect(resumen(v.state.doc)).toBe('«Uno» table «Nota. T.»(nota) codeBlock «Dos» «Tres»')
    expect(moverBloque(v, posDe(v.state.doc, 'codeBlock'), -1)).not.toBeNull()
    expect(resumen(v.state.doc)).toBe('«Uno» codeBlock table «Nota. T.»(nota) «Dos» «Tres»')
    expect(moverBloque(v, posDe(v.state.doc, 'table'), 1)).not.toBeNull()
    expect(resumen(v.state.doc)).toBe('«Uno» codeBlock «Dos» table «Nota. T.»(nota) «Tres»')
  })
})

import { describe, expect, it } from 'vitest'
import { EditorState } from '@tiptap/pm/state'
import type { Editor } from '@tiptap/core'
import { esquemaCV } from './extensiones'
import { acomodarAncho } from './acomodarAncho'

const esquema = esquemaCV()
function editor(content: unknown[]) {
  const view = {
    state: EditorState.create({ doc: esquema.nodeFromJSON({ type: 'doc', content }) }),
    dispatch(tr: Parameters<EditorState['apply']>[0]) {
      view.state = view.state.apply(tr)
    },
  }
  return { isDestroyed: false, isEditable: true, view } as unknown as Editor & { view: typeof view }
}
const celda = (w: number) => ({ type: 'tableCell', attrs: { colwidth: [w] }, content: [{ type: 'paragraph' }] })
const tabla = (...ws: number[]) => ({ type: 'table', content: [{ type: 'tableRow', content: ws.map(celda) }, { type: 'tableRow', content: ws.map(celda) }] })

describe('acomodar al pasar a vertical', () => {
  it('achica las imágenes más anchas que la cara y deja las que caben', () => {
    const ed = editor([
      { type: 'figura', attrs: { src: 'a.png', ancho: 900 } },
      { type: 'figura', attrs: { src: 'b.png', ancho: 300 } },
      { type: 'figura', attrs: { src: 'c.png', ancho: 1000, alto: 500, proporcion: false } },
    ])
    expect(acomodarAncho(ed, 600)).toBe(2)
    const figs: Record<string, unknown>[] = []
    ed.view.state.doc.forEach((n) => figs.push(n.attrs))
    expect(figs[0].ancho).toBe(600)
    expect(figs[1].ancho).toBe(300)
    expect(figs[2]).toMatchObject({ ancho: 600, alto: 300 })
  })
  it('reparte a escala las columnas de una tabla que no cabe', () => {
    const ed = editor([tabla(400, 400, 200), tabla(100, 100)])
    expect(acomodarAncho(ed, 500)).toBe(1)
    const anchos: number[][] = []
    ed.view.state.doc.child(0).firstChild!.forEach((c) => anchos.push(c.attrs.colwidth))
    expect(anchos).toEqual([[200], [200], [100]])
    expect(ed.view.state.doc.child(1).firstChild!.firstChild!.attrs.colwidth).toEqual([100])
  })
  it('si todo cabe no cambia nada', () => {
    const ed = editor([{ type: 'paragraph' }, tabla(100)])
    const antes = ed.view.state.doc
    expect(acomodarAncho(ed, 700)).toBe(0)
    expect(ed.view.state.doc).toBe(antes)
  })
})

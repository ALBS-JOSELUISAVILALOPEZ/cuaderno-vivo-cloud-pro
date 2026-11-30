import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react'
import { useState } from 'react'
import { Calculator, ChevronDown, ChevronUp, FileText, Trash2 } from 'lucide-react'
import { calculadoraATexto } from '../../lib/calc/aTexto'
import { calculadora, entradasPorDefecto, formatear, soles, type Entradas } from '../../lib/calc/laboral'
import { FormCalculadora, calcularSeguro } from '../../components/calc/FormCalculadora'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    calculadoraCV: {
      insertarCalculadora: (tipo: string, entradas?: Entradas) => ReturnType
    }
  }
}

/**
 * Calculadora dentro de la hoja: se edita en vivo y el resultado queda guardado
 * en el cuaderno (también en el PDF y en las exportaciones).
 */
export const CalculadoraNodo = Node.create({
  name: 'calculadora',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      tipo: { default: 'cts' },
      entradas: { default: null },
      abierta: { default: true },
    }
  },
  parseHTML: () => [
    {
      tag: 'div[data-calculadora]',
      getAttrs: (el) => {
        let entradas = null
        try {
          entradas = JSON.parse((el as HTMLElement).getAttribute('data-entradas') || 'null')
        } catch {
          /* nada */
        }
        return { tipo: (el as HTMLElement).getAttribute('data-calculadora') || 'cts', entradas }
      },
    },
  ],
  renderHTML({ node, HTMLAttributes }) {
    const def = calculadora(node.attrs.tipo)
    const e = { ...entradasPorDefecto(def), ...(node.attrs.entradas || {}) }
    const r = calcularSeguro(def, e)
    const filas = r.filas.map((f) => ['tr', {}, ['td', {}, f.etiqueta], ['td', { class: 'num' }, formatear(f)]])
    if (r.total) filas.push(['tr', { class: 'total' }, ['td', {}, r.total.etiqueta], ['td', { class: 'num' }, soles(r.total.valor)]])
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-calculadora': node.attrs.tipo, 'data-entradas': JSON.stringify(e), class: 'cv-calc-nodo' }),
      ['div', { class: 'cv-calc-nodo-cab' }, `🧮 ${def.nombre}`],
      ['table', { class: 'cv-calc-tabla' }, ['tbody', {}, ...filas]],
      ['div', { class: 'cv-calc-base' }, `Base: ${def.base}`],
    ] as never
  },
  addCommands() {
    return {
      insertarCalculadora:
        (tipo, entradas) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { tipo, entradas: entradas ?? entradasPorDefecto(calculadora(tipo)) } }),
    }
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaCalculadora)
  },
})

function VistaCalculadora({ node, updateAttributes, deleteNode, editor, selected, getPos }: ReactNodeViewProps) {
  /** Cambia la calculadora por su resultado como texto y tablas normales (Ctrl+Z la devuelve). */
  const aTexto = () => {
    const pos = typeof getPos === 'function' ? getPos() : undefined
    if (typeof pos !== 'number') return
    editor
      .chain()
      .focus()
      .insertContentAt({ from: pos, to: pos + node.nodeSize }, calculadoraATexto(node.attrs.tipo, node.attrs.entradas))
      // el cursor queda en el título (en esta cara), aunque el final pase a la cara siguiente
      .setTextSelection(pos + 1)
      .run()
  }
  const def = calculadora(node.attrs.tipo)
  const entradas: Entradas = { ...entradasPorDefecto(def), ...(node.attrs.entradas || {}) }
  const [abierta, setAbierta] = useState<boolean>(node.attrs.abierta !== false)
  const r = calcularSeguro(def, entradas)
  return (
    <NodeViewWrapper className={`cv-calc-nodo ${selected ? 'cv-sel' : ''}`}>
      <div className="cv-calc-nodo-cab" contentEditable={false}>
        <Calculator size={16} />
        <strong>{def.nombre}</strong>
        {r.total && !abierta && <span className="cv-calc-nodo-total">{r.total.etiqueta}: {soles(r.total.valor)}</span>}
        <span className="flex" />
        <button className="btn-icono" title={abierta ? 'Plegar' : 'Desplegar'} onClick={() => { setAbierta(!abierta); updateAttributes({ abierta: !abierta }) }}>
          {abierta ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {editor.isEditable && (
          <button className="btn-icono" title="Convertir en texto editable: el resultado pasa a texto y tablas normales que puedes cambiar de tamaño, formato o borrar en partes (ya no se recalcula; Ctrl+Z la devuelve)" onClick={aTexto}>
            <FileText size={15} />
            <span className="cv-calc-a-texto">Texto editable</span>
          </button>
        )}
        {editor.isEditable && (
          <button className="btn-icono" title="Quitar calculadora" onClick={() => deleteNode()}>
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {abierta && (
        <div contentEditable={false} onMouseDown={(e) => e.stopPropagation()}>
          <FormCalculadora def={def} entradas={entradas} soloLectura={!editor.isEditable} compacto onChange={(e) => updateAttributes({ entradas: e })} />
        </div>
      )}
    </NodeViewWrapper>
  )
}

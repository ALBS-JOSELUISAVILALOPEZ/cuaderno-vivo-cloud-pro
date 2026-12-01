import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react'
import { useState } from 'react'
import { Calculator, ChevronDown, ChevronUp, Trash2 } from 'lucide-react'
import { calculadora, calcularSeguro, entradasPorDefecto, formatear, soles, type Entradas } from '../../lib/calc/laboral'
import { FormCalculadora } from '../../components/calc/FormCalculadora'

/**
 * Calculadora antigua (un solo bloque). Ya no se inserta: al abrir una cara se cambia por la
 * calculadora en partes (CalcPartes.ts) con los mismos datos. Sigue aquí para abrir y exportar
 * cualquier contenido guardado con ella.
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
  addNodeView() {
    return ReactNodeViewRenderer(VistaCalculadora)
  },
})

function VistaCalculadora({ node, updateAttributes, deleteNode, editor, selected }: ReactNodeViewProps) {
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

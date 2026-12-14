import { useState } from 'react'
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import {
  ArrowDownToLine, ArrowUpToLine, ArrowLeftToLine, ArrowRightToLine, Trash2, Merge, Split, Rows3, Columns3, PaintBucket,
  AlignLeft, AlignCenter, AlignRight, AlignStartVertical, AlignCenterVertical, AlignEndVertical, Heading, Grid2x2,
} from 'lucide-react'
import { BtnHerr } from './BarraFormato'
import { getStore } from '../store/useStore'
import { MM } from '../lib/paper'
import { dimensionesMm } from '../lib/paper'

/** Herramientas de tabla: aparecen solo cuando el cursor está dentro de una tabla. */
export function BarraTabla({ editor }: { editor: Editor }) {
  const [fondo, setFondo] = useState('#dbeafe')
  const t = useEditorState({
    editor,
    selector: () => {
      const e = editor
      const a = e.getAttributes('table')
      return {
        alineacion: (a.alineacion as string) || 'left',
        densidad: (a.densidad as string) || 'normal',
        borde: (a.borde as string) || 'solido',
        adaptar: a.ajusteTabla !== 'cortar',
        puedeUnir: e.can().mergeCells(),
        puedeDividir: e.can().splitCell(),
      }
    },
  })
  const c = () => editor.chain().focus()
  const anchoUtil = () => {
    const id = getStore().ui.caraActivaId
    const cara = id ? getStore().biblioteca.caras[id] : undefined
    if (!cara) return 600
    const d = dimensionesMm(cara.props)
    return (d.w - cara.props.margenes.left - cara.props.margenes.right) * MM - 4
  }
  // alinear el texto de las celdas seleccionadas (izquierda / centro / derecha)
  const alinearTexto = (al: 'left' | 'center' | 'right') => c().setTextAlign(al).setCellAttribute('align', al).run()
  return (
    <div className="cv-grupo cv-barra-tabla" role="group" aria-label="Tabla">
      <span className="cv-etq">Tabla</span>
      <BtnHerr titulo="Fila arriba" onClick={() => c().addRowBefore().run()}>
        <ArrowUpToLine size={15} />
      </BtnHerr>
      <BtnHerr titulo="Fila abajo" onClick={() => c().addRowAfter().run()}>
        <ArrowDownToLine size={15} />
      </BtnHerr>
      <BtnHerr titulo="Columna a la izquierda" onClick={() => c().addColumnBefore().run()}>
        <ArrowLeftToLine size={15} />
      </BtnHerr>
      <BtnHerr titulo="Columna a la derecha" onClick={() => c().addColumnAfter().run()}>
        <ArrowRightToLine size={15} />
      </BtnHerr>
      <BtnHerr titulo="Eliminar fila" onClick={() => c().deleteRow().run()}>
        <Rows3 size={15} />
      </BtnHerr>
      <BtnHerr titulo="Eliminar columna" onClick={() => c().deleteColumn().run()}>
        <Columns3 size={15} />
      </BtnHerr>
      <BtnHerr titulo="Combinar celdas" deshabilitado={!t.puedeUnir} onClick={() => c().mergeCells().run()}>
        <Merge size={15} />
      </BtnHerr>
      <BtnHerr titulo="Dividir celda" deshabilitado={!t.puedeDividir} onClick={() => c().splitCell().run()}>
        <Split size={15} />
      </BtnHerr>
      <BtnHerr titulo="Fila de encabezado" onClick={() => c().toggleHeaderRow().run()}>
        <Heading size={15} />
      </BtnHerr>
      <span className="sep" />
      <span className="cv-color" title="Color de celda">
        <PaintBucket size={15} style={{ color: fondo }} />
        <input type="color" aria-label="Color de celda" value={fondo} onChange={(e) => setFondo(e.target.value)} />
        <button className="btn-mini" onMouseDown={(e) => e.preventDefault()} onClick={() => c().setCellAttribute('fondo', fondo).run()}>
          Aplicar
        </button>
        <button className="btn-mini" onMouseDown={(e) => e.preventDefault()} onClick={() => c().setCellAttribute('fondo', null).run()}>
          Quitar
        </button>
      </span>
      <BtnHerr titulo="Texto de la celda a la izquierda" onClick={() => alinearTexto('left')}>
        <AlignLeft size={15} />
      </BtnHerr>
      <BtnHerr titulo="Texto de la celda al centro" onClick={() => alinearTexto('center')}>
        <AlignCenter size={15} />
      </BtnHerr>
      <BtnHerr titulo="Texto de la celda a la derecha" onClick={() => alinearTexto('right')}>
        <AlignRight size={15} />
      </BtnHerr>
      <BtnHerr titulo="Arriba en la celda" onClick={() => c().setCellAttribute('valign', 'top').run()}>
        <AlignStartVertical size={15} style={{ transform: 'rotate(90deg)' }} />
      </BtnHerr>
      <BtnHerr titulo="Al medio de la celda" onClick={() => c().setCellAttribute('valign', 'middle').run()}>
        <AlignCenterVertical size={15} style={{ transform: 'rotate(90deg)' }} />
      </BtnHerr>
      <BtnHerr titulo="Abajo en la celda" onClick={() => c().setCellAttribute('valign', 'bottom').run()}>
        <AlignEndVertical size={15} style={{ transform: 'rotate(90deg)' }} />
      </BtnHerr>
      <span className="sep" />
      <select aria-label="Posición de la tabla" title="Mover la tabla (cuando ocupa menos que el ancho)" value={t.alineacion} onChange={(e) => c().setTablaAtributo('alineacion', e.target.value).run()}>
        <option value="left">Tabla a la izquierda</option>
        <option value="center">Tabla al centro</option>
        <option value="right">Tabla a la derecha</option>
      </select>
      <select aria-label="Densidad" title="Densidad de las celdas" value={t.densidad} onChange={(e) => c().setTablaAtributo('densidad', e.target.value).run()}>
        <option value="compacta">Compacta</option>
        <option value="normal">Normal</option>
        <option value="amplia">Amplia</option>
      </select>
      <select aria-label="Bordes" title="Estilo de bordes" value={t.borde} onChange={(e) => c().setTablaAtributo('borde', e.target.value).run()}>
        <option value="solido">Borde sólido</option>
        <option value="grueso">Borde grueso</option>
        <option value="punteado">Punteado</option>
        <option value="discontinuo">Discontinuo</option>
        <option value="doble">Doble</option>
        <option value="sin">Sin bordes</option>
      </select>
      <button
        className={`btn-mini ${t.adaptar ? 'on' : ''}`}
        aria-pressed={t.adaptar}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => c().setTablaAtributo('ajusteTabla', t.adaptar ? 'cortar' : 'adaptar').run()}
        title={
          t.adaptar
            ? 'Adaptar al marco: activo. Al achicar o agrandar el marco punteado, las columnas se ajustan y el texto baja de línea. Clic para que el marco corte lo que no cabe'
            : 'Adaptar al marco: inactivo. El marco corta lo que no cabe (se ve agrandándolo). Clic para que las columnas se ajusten al marco'
        }
      >
        {t.adaptar ? '✓ ' : ''}Adaptar al marco
      </button>
      <BtnHerr titulo="Repartir columnas por igual (ancho actual)" onClick={() => c().distribuirColumnas().run()}>
        <Grid2x2 size={15} />
      </BtnHerr>
      <button className="btn-mini" onMouseDown={(e) => e.preventDefault()} onClick={() => c().distribuirColumnas(anchoUtil()).run()} title="Ajustar la tabla al ancho de la hoja">
        Ajustar al ancho
      </button>
      <BtnHerr titulo="Eliminar tabla" onClick={() => c().deleteTable().run()}>
        <Trash2 size={15} />
      </BtnHerr>
    </div>
  )
}

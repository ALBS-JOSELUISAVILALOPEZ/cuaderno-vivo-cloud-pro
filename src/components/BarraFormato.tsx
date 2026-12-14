import { useState } from 'react'
import { tomarPincel, usePincel, type QueCopiar } from '../editor/pincel'
import { cadenaSeleccionCaras } from '../editor/seleccionCaras'
import { atajoLocal } from '../lib/teclas'
import { useEditorState } from '@tiptap/react'
import type { Editor } from '@tiptap/core'
import {
  Undo2, Redo2, Bold, Italic, Underline, Strikethrough, Subscript, Superscript, AlignLeft, AlignCenter, AlignRight, AlignJustify,
  List, ListOrdered, ListChecks, IndentDecrease, IndentIncrease, Quote, Code, SquareCode, Link2, Eraser, Highlighter, Baseline, Paintbrush,
  Table2, ImagePlus, ClipboardList, MessageCircleQuestion, StickyNote, MessageSquarePlus, Minus, Plus, ChevronDown,
} from 'lucide-react'
import { useEditorActivo } from '../editor/registro'
import { useStore, getStore } from '../store/useStore'
import { FUENTES, pilaFuente, PROPS_DEFECTO, pxAPt, tamanoEnPt } from '../lib/paper'
import type { EstiloNumero, EstiloVineta } from '../editor/extensions/listas'
import { BarraTabla } from './BarraTabla'
import { BarraProtocolo } from './BarraProtocolo'
import { BarraBloque } from './BarraBloque'
import { SelectorTamano, MIN_TAM, MAX_TAM } from './SelectorTamano'
import { etiquetasNiveles, NORMAS_TITULOS, normaTitulos } from '../lib/normasTitulos'

const INTERLINEADOS = ['0.7', '0.8', '0.9', '1', '1.08', '1.15', '1.2', '1.3', '1.4', '1.5', '1.75', '2', '2.5', '3']
const VINETAS: [EstiloVineta, string][] = [
  ['auto', 'Automática por nivel (● ○ ■ –)'],
  ['disc', '● Círculo relleno'],
  ['circle', '○ Círculo'],
  ['square', '■ Cuadrado'],
  ['guion', '– Guion'],
  ['flecha', '➤ Flecha'],
  ['check', '✓ Visto'],
]
const NUMEROS: [EstiloNumero, string][] = [
  ['decimal', '1. 2. 3.'],
  ['jerarquico', '1 → 1.1 → 1.1.1 (Tab / Shift+Tab)'],
  ['lower-alpha', 'a. b. c.'],
  ['upper-alpha', 'A. B. C.'],
  ['lower-roman', 'i. ii. iii.'],
  ['upper-roman', 'I. II. III.'],
]

function primeraFuente(ff: string | undefined): string {
  if (!ff) return ''
  return ff.split(',')[0].replace(/["']/g, '').trim()
}

/** Botón que no roba el foco al editor (la selección se conserva). */
export function BtnHerr({ titulo, activo, deshabilitado, onClick, children, className }: { titulo: string; activo?: boolean; deshabilitado?: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      className={`btn-herr ${activo ? 'on' : ''} ${className ?? ''}`}
      title={atajoLocal(titulo)}
      aria-label={atajoLocal(titulo)}
      aria-pressed={activo}
      disabled={deshabilitado}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

export function BarraFormato() {
  const editor = useEditorActivo()
  const caraActiva = useStore((s) => (s.ui.caraActivaId ? s.biblioteca.caras[s.ui.caraActivaId] : undefined))
  const lectura = useStore((s) => s.ui.lectura)
  const idNorma = useStore((s) => s.biblioteca.meta.normaTitulos)
  const norma = normaTitulos(idNorma)
  const nombresNivel = etiquetasNiveles(norma.id)
  // El selector lee el editor activo de ESTE render, no el de la última transacción:
  // al pasar a otra cara, useEditorState seguía mostrando el estado de la cara anterior
  // hasta la siguiente transacción (la barra del protocolo no salía al primer clic).
  const estado = useEditorState({
    editor,
    selector: () => {
      const e = editor
      if (!e || e.isDestroyed) return null
      const ts = e.getAttributes('textStyle')
      const nivel = [1, 2, 3, 4, 5, 6].find((l) => e.isActive('heading', { level: l }))
      const parrafo = e.getAttributes(nivel ? 'heading' : 'paragraph')
      return {
        bold: e.isActive('bold'),
        italic: e.isActive('italic'),
        underline: e.isActive('underline'),
        strike: e.isActive('strike'),
        sub: e.isActive('subscript'),
        sup: e.isActive('superscript'),
        code: e.isActive('code'),
        codeBlock: e.isActive('codeBlock'),
        quote: e.isActive('blockquote'),
        link: e.isActive('link'),
        bullet: e.isActive('bulletList'),
        ordered: e.isActive('orderedList'),
        task: e.isActive('taskList'),
        tabla: e.isActive('table'),
        protocolo: e.isActive('protocolo'),
        align: (['left', 'center', 'right', 'justify'] as const).find((a) => e.isActive({ textAlign: a })) ?? 'left',
        nivel: nivel ?? 0,
        fontSize: ts.fontSize as string | undefined,
        fontFamily: ts.fontFamily as string | undefined,
        color: ts.color as string | undefined,
        interlineado: (parrafo.interlineado as string | undefined) ?? '',
        puedeDeshacer: e.can().undo(),
        puedeRehacer: e.can().redo(),
        vacia: e.state.selection.empty,
      }
    },
  })
  const [colorLetra, setColorLetra] = useState('#dc2626')
  const [colorResaltado, setColorResaltado] = useState('#fde047')
  const [menuLista, setMenuLista] = useState<'vin' | 'num' | null>(null)
  // copiar formato (pincel) y borrar con lista, como en Word y Excel (José, 13 dic 2026)
  const [menuFormato, setMenuFormato] = useState<'copiar' | 'borrar' | null>(null)
  const [queCopiar, setQueCopiar] = useState<QueCopiar>('todo')
  const pincel = usePincel()

  const sin = !editor || !estado || lectura
  // con una selección que cruza caras, el formato se aplica a todas
  const cadena = () => cadenaSeleccionCaras() ?? (editor as Editor).chain().focus()
  // en puntos, como Word: antes la lista mostraba los números de Word pero los aplicaba en píxeles (11 salía como un 8 de Word)
  const base = pxAPt(caraActiva?.props.tamanoBasePx ?? PROPS_DEFECTO.tamanoBasePx)
  const marca = estado?.fontSize ? tamanoEnPt(estado.fontSize) : NaN
  const tamActual = Math.round((Number.isFinite(marca) ? marca : base) * 10) / 10
  const setTam = (n: number) => {
    if (!editor) return
    const v = Math.max(MIN_TAM, Math.min(MAX_TAM, Math.round(n * 2) / 2))
    cadena().setFontSize(`${v}pt`).setTamParrafo(`${v}pt`).run()
  }
  const fuenteActual = primeraFuente(estado?.fontFamily) || caraActiva?.props.fuenteBase || 'Inter'

  return (
    <div className="cv-barra" role="toolbar" aria-label="Formato del texto">
      <div className="cv-grupo">
        <BtnHerr titulo="Deshacer (Ctrl+Z)" deshabilitado={sin || !estado?.puedeDeshacer} onClick={() => cadena().undo().run()}>
          <Undo2 size={16} />
        </BtnHerr>
        <BtnHerr titulo="Rehacer (Ctrl+Y)" deshabilitado={sin || !estado?.puedeRehacer} onClick={() => cadena().redo().run()}>
          <Redo2 size={16} />
        </BtnHerr>
      </div>
      <div className="cv-grupo">
        <select
          className="cv-sel-fuente"
          aria-label="Fuente (solo la selección o donde está el cursor)"
          title="Fuente: se aplica solo a lo seleccionado o a lo que escribas desde el cursor"
          disabled={sin}
          value={fuenteActual}
          onChange={(e) => editor && cadena().setFontFamily(pilaFuente(e.target.value)).run()}
          style={{ fontFamily: pilaFuente(fuenteActual) }}
        >
          {FUENTES.map((f) => (
            <option key={f} value={f} style={{ fontFamily: pilaFuente(f) }}>
              {f}
            </option>
          ))}
        </select>
        <BtnHerr titulo="Reducir tamaño" deshabilitado={sin} onClick={() => setTam(tamActual - 1)}>
          <Minus size={14} />
        </BtnHerr>
        <SelectorTamano valor={tamActual} deshabilitado={sin} onElegir={setTam} onSalir={() => editor?.commands.focus()} />
        <BtnHerr titulo="Aumentar tamaño" deshabilitado={sin} onClick={() => setTam(tamActual + 1)}>
          <Plus size={14} />
        </BtnHerr>
      </div>
      <div className="cv-grupo">
        <BtnHerr titulo="Negrita (Ctrl+B)" activo={estado?.bold} deshabilitado={sin} onClick={() => cadena().toggleBold().run()}>
          <Bold size={16} />
        </BtnHerr>
        <BtnHerr titulo="Cursiva (Ctrl+I)" activo={estado?.italic} deshabilitado={sin} onClick={() => cadena().toggleItalic().run()}>
          <Italic size={16} />
        </BtnHerr>
        <BtnHerr titulo="Subrayado (Ctrl+U)" activo={estado?.underline} deshabilitado={sin} onClick={() => cadena().toggleUnderline().run()}>
          <Underline size={16} />
        </BtnHerr>
        <BtnHerr titulo="Tachado (Ctrl+Shift+S)" activo={estado?.strike} deshabilitado={sin} onClick={() => cadena().toggleStrike().run()}>
          <Strikethrough size={16} />
        </BtnHerr>
        <BtnHerr titulo="Subíndice (Ctrl+,)" activo={estado?.sub} deshabilitado={sin} onClick={() => cadena().toggleSubscript().run()}>
          <Subscript size={16} />
        </BtnHerr>
        <BtnHerr titulo="Superíndice (Ctrl+.)" activo={estado?.sup} deshabilitado={sin} onClick={() => cadena().toggleSuperscript().run()}>
          <Superscript size={16} />
        </BtnHerr>
      </div>
      <div className="cv-grupo cv-color" title="Color de letra">
        <Baseline size={16} style={{ color: colorLetra }} />
        <input type="color" aria-label="Elegir color de letra" value={colorLetra} onChange={(e) => setColorLetra(e.target.value)} />
        <button className="btn-mini" disabled={sin} onMouseDown={(e) => e.preventDefault()} onClick={() => cadena().setColor(colorLetra).run()}>
          Aplicar
        </button>
        <button className="btn-mini" disabled={sin} onMouseDown={(e) => e.preventDefault()} onClick={() => cadena().unsetColor().run()}>
          Quitar
        </button>
      </div>
      <div className="cv-grupo cv-color" title="Resaltador">
        <Highlighter size={16} style={{ color: colorResaltado }} />
        <input type="color" aria-label="Elegir color del resaltador" value={colorResaltado} onChange={(e) => setColorResaltado(e.target.value)} />
        <button className="btn-mini" disabled={sin} onMouseDown={(e) => e.preventDefault()} onClick={() => cadena().setHighlight({ color: colorResaltado }).run()}>
          Aplicar
        </button>
        <button className="btn-mini" disabled={sin} onMouseDown={(e) => e.preventDefault()} onClick={() => cadena().unsetHighlight().run()}>
          Quitar
        </button>
      </div>
      <div className="cv-grupo">
        <select
          className="cv-sel-norma"
          aria-label="Norma de los títulos"
          title={`Norma de los títulos: ${norma.nombre}. Cambia cómo se ven y se numeran Título 1, 2, 3… en todas las caras, en el índice y al exportar.${norma.verifica ? ' Ojo: ' + norma.verifica : ''}`}
          value={norma.id}
          onChange={(e) => getStore().setMeta({ normaTitulos: e.target.value })}
        >
          <optgroup label="Normas con formato de títulos">
            {NORMAS_TITULOS.filter((n) => !n.deCitas).map((n) => (
              <option key={n.id} value={n.id}>
                {n.nombre}
              </option>
            ))}
          </optgroup>
          <optgroup label="Normas de citas (formato común, verifica)">
            {NORMAS_TITULOS.filter((n) => n.deCitas).map((n) => (
              <option key={n.id} value={n.id}>
                {n.nombre}
              </option>
            ))}
          </optgroup>
        </select>
        <select
          className="cv-sel-nivel"
          aria-label="Estilo de párrafo"
          title={norma.id === 'libre' ? 'Estilo de párrafo' : `Estilo de párrafo según ${norma.nombre}`}
          disabled={sin}
          value={estado?.nivel ?? 0}
          onChange={(e) => {
            const n = Number(e.target.value)
            if (n === 0) cadena().setParagraph().run()
            else cadena().setHeading({ level: n as 1 | 2 | 3 | 4 | 5 | 6 }).run()
          }}
        >
          <option value={0}>Normal (Ctrl+Alt+0)</option>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {nombresNivel[n - 1]} (Ctrl+Alt+{n})
            </option>
          ))}
        </select>
        <BtnHerr titulo="Alinear a la izquierda (Ctrl+Shift+L)" activo={estado?.align === 'left'} deshabilitado={sin} onClick={() => cadena().setTextAlign('left').run()}>
          <AlignLeft size={16} />
        </BtnHerr>
        <BtnHerr titulo="Centrar (Ctrl+Shift+E)" activo={estado?.align === 'center'} deshabilitado={sin} onClick={() => cadena().setTextAlign('center').run()}>
          <AlignCenter size={16} />
        </BtnHerr>
        <BtnHerr titulo="Alinear a la derecha (Ctrl+Shift+R)" activo={estado?.align === 'right'} deshabilitado={sin} onClick={() => cadena().setTextAlign('right').run()}>
          <AlignRight size={16} />
        </BtnHerr>
        <BtnHerr titulo="Justificar (Ctrl+Shift+J)" activo={estado?.align === 'justify'} deshabilitado={sin} onClick={() => cadena().setTextAlign('justify').run()}>
          <AlignJustify size={16} />
        </BtnHerr>
        <select
          aria-label="Interlineado"
          title="Interlineado del párrafo"
          disabled={sin}
          value={estado?.interlineado ?? ''}
          onChange={(e) => cadena().setInterlineado(e.target.value || null).run()}
        >
          <option value="">Interl. base</option>
          {INTERLINEADOS.map((v) => (
            <option key={v} value={v}>
              {v.replace('.', ',')}
            </option>
          ))}
        </select>
      </div>
      <div className="cv-grupo cv-listas">
        <BtnHerr titulo="Viñetas" activo={estado?.bullet} deshabilitado={sin} onClick={() => cadena().toggleBulletList().run()}>
          <List size={16} />
        </BtnHerr>
        <BtnHerr titulo="Estilo de viñetas" deshabilitado={sin} className="flecha" onClick={() => setMenuLista(menuLista === 'vin' ? null : 'vin')}>
          <ChevronDown size={12} />
        </BtnHerr>
        <BtnHerr titulo="Numeración" activo={estado?.ordered} deshabilitado={sin} onClick={() => cadena().toggleOrderedList().run()}>
          <ListOrdered size={16} />
        </BtnHerr>
        <BtnHerr titulo="Estilo de numeración" deshabilitado={sin} className="flecha" onClick={() => setMenuLista(menuLista === 'num' ? null : 'num')}>
          <ChevronDown size={12} />
        </BtnHerr>
        <BtnHerr titulo="Lista de tareas" activo={estado?.task} deshabilitado={sin} onClick={() => cadena().toggleTaskList().run()}>
          <ListChecks size={16} />
        </BtnHerr>
        {menuLista && (
          <div className="cv-menu cv-menu-listas" role="menu" onMouseLeave={() => setMenuLista(null)}>
            {(menuLista === 'vin' ? VINETAS : NUMEROS).map(([v, et]) => (
              <button
                key={v}
                role="menuitem"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (menuLista === 'vin') cadena().setEstiloVinetas(v as EstiloVineta).run()
                  else cadena().setEstiloNumeros(v as EstiloNumero).run()
                  setMenuLista(null)
                }}
              >
                {et}
              </button>
            ))}
          </div>
        )}
        <BtnHerr titulo="Reducir sangría / subir nivel (Shift+Tab)" deshabilitado={sin} onClick={() => (estado?.bullet || estado?.ordered ? cadena().liftListItem('listItem').run() : estado?.task ? cadena().liftListItem('taskItem').run() : cadena().reducirSangria().run())}>
          <IndentDecrease size={16} />
        </BtnHerr>
        <BtnHerr titulo="Aumentar sangría / bajar nivel (Tab)" deshabilitado={sin} onClick={() => (estado?.bullet || estado?.ordered ? cadena().sinkListItem('listItem').run() : estado?.task ? cadena().sinkListItem('taskItem').run() : cadena().aumentarSangria().run())}>
          <IndentIncrease size={16} />
        </BtnHerr>
      </div>
      <div className="cv-grupo">
        <BtnHerr titulo="Cita" activo={estado?.quote} deshabilitado={sin} onClick={() => cadena().toggleBlockquote().run()}>
          <Quote size={16} />
        </BtnHerr>
        <BtnHerr titulo="Código en línea (Ctrl+E)" activo={estado?.code} deshabilitado={sin} onClick={() => cadena().toggleCode().run()}>
          <Code size={16} />
        </BtnHerr>
        <BtnHerr titulo="Bloque de código (Ctrl+Alt+C)" activo={estado?.codeBlock} deshabilitado={sin} onClick={() => cadena().toggleCodeBlock().run()}>
          <SquareCode size={16} />
        </BtnHerr>
        <BtnHerr titulo="Enlace (Ctrl+K)" activo={estado?.link} deshabilitado={sin} onClick={() => getStore().abrirDialogo('enlace')}>
          <Link2 size={16} />
        </BtnHerr>
      </div>
      <div className="cv-grupo cv-listas">
        <button
          type="button"
          className={`btn-herr ${pincel ? 'on' : ''}`}
          title="Copiar formato: toma el formato de donde está el cursor y lo pone en lo próximo que selecciones (en esta cara o en otra). Doble clic: para varias veces; Esc termina"
          aria-label="Copiar formato"
          aria-pressed={!!pincel}
          disabled={sin}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor && tomarPincel(editor as Editor, queCopiar, false)}
          onDoubleClick={() => editor && tomarPincel(editor as Editor, queCopiar, true)}
        >
          <Paintbrush size={16} />
        </button>
        <BtnHerr titulo="Qué copia el pincel" deshabilitado={sin} className="flecha" onClick={() => setMenuFormato(menuFormato === 'copiar' ? null : 'copiar')}>
          <ChevronDown size={12} />
        </BtnHerr>
        <BtnHerr titulo="Borrar formato: letra, color, tamaño, interlineado, espacios, sangría y alineación de lo seleccionado (sin selección, del párrafo donde está el cursor)" deshabilitado={sin} onClick={() => cadena().quitarFormato().run()}>
          <Eraser size={16} />
        </BtnHerr>
        <BtnHerr titulo="Qué borrar: formato, solo letra, solo párrafo, contenido, todo o enlaces" deshabilitado={sin} className="flecha" onClick={() => setMenuFormato(menuFormato === 'borrar' ? null : 'borrar')}>
          <ChevronDown size={12} />
        </BtnHerr>
        {menuFormato === 'copiar' && (
          <div className="cv-menu cv-menu-listas" role="menu" onMouseLeave={() => setMenuFormato(null)}>
            {(
              [
                ['todo', 'Todo el formato (letra y párrafo)'],
                ['letra', 'Solo la letra (negrita, color, tamaño, fuente…)'],
                ['parrafo', 'Solo el párrafo (interlineado, alineación, sangría, espacios)'],
              ] as [QueCopiar, string][]
            ).map(([v, et]) => (
              <button
                key={v}
                role="menuitemradio"
                aria-checked={queCopiar === v}
                className={queCopiar === v ? 'on' : ''}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQueCopiar(v)
                  setMenuFormato(null)
                  if (editor) tomarPincel(editor as Editor, v, false)
                }}
              >
                {queCopiar === v ? '✓ ' : ''}
                {et}
              </button>
            ))}
            <p className="cv-ayuda">Después de elegir, selecciona el texto que debe tomar el formato. Doble clic en el pincel: para varias veces (Esc termina).</p>
          </div>
        )}
        {menuFormato === 'borrar' && (
          <div className="cv-menu cv-menu-listas" role="menu" onMouseLeave={() => setMenuFormato(null)}>
            {(
              [
                ['Borrar formato (letra y párrafo)', () => cadena().quitarFormato('todo').run()],
                ['Solo el formato de letra', () => cadena().quitarFormato('letra').run()],
                ['Solo el formato de párrafo', () => cadena().quitarFormato('parrafo').run()],
                ['Borrar el contenido (deja el formato)', () => cadena().borrarContenido(false).run()],
                ['Borrar todo (contenido y formato)', () => cadena().borrarContenido(true).run()],
                ['Quitar enlaces (deja el texto)', () => cadena().quitarEnlaces().run()],
              ] as [string, () => void][]
            ).map(([et, f]) => (
              <button
                key={et}
                role="menuitem"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  f()
                  setMenuFormato(null)
                }}
              >
                {et}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="cv-grupo">
        <BtnHerr titulo="Insertar tabla" deshabilitado={sin} onClick={() => getStore().abrirDialogo('tabla')}>
          <Table2 size={16} />
        </BtnHerr>
        <BtnHerr titulo="Insertar imagen" deshabilitado={sin} onClick={() => getStore().abrirDialogo('imagen')}>
          <ImagePlus size={16} />
        </BtnHerr>
        <BtnHerr titulo="Protocolo de 6 partes" deshabilitado={sin} onClick={() => getStore().abrirDialogo('protocolo')}>
          <ClipboardList size={16} />
        </BtnHerr>
        <BtnHerr titulo="Repregunta" deshabilitado={sin} onClick={() => getStore().abrirDialogo('repregunta')}>
          <MessageCircleQuestion size={16} />
        </BtnHerr>
        <BtnHerr titulo="Nota al margen (sobre el texto seleccionado)" deshabilitado={sin} onClick={() => getStore().abrirDialogo('nota')}>
          <StickyNote size={16} />
        </BtnHerr>
        <BtnHerr titulo="Comentario anclado (sobre el texto seleccionado)" deshabilitado={sin} onClick={() => getStore().abrirDialogo('comentario')}>
          <MessageSquarePlus size={16} />
        </BtnHerr>
      </div>
      {estado?.protocolo && !lectura && editor && <BarraProtocolo editor={editor} />}
      {estado?.tabla && !lectura && editor && <BarraTabla editor={editor} />}
      {!lectura && editor && <BarraBloque editor={editor} />}
      {/* aquí se muestran las opciones del bloque elegido (esquema): no ocupan lugar dentro de la cara */}
      {!lectura && <div id="cv-slot-bloque" className="cv-slot-bloque" />}
    </div>
  )
}

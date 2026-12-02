import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { MessageCirclePlus, SquareX, Trash2 } from 'lucide-react'
import { BtnHerr } from './BarraFormato'

/** Herramientas del protocolo: aparecen solo cuando el cursor está dentro de uno. */
export function BarraProtocolo({ editor }: { editor: Editor }) {
  const p = useEditorState({
    editor,
    selector: () => ({
      puedeQuitar: editor.can().quitarParteProtocolo(),
      enParte6: editor.isActive('protocoloParte', { parte: '6' }),
    }),
  })
  const c = () => editor.chain().focus()
  return (
    <div className="cv-grupo cv-barra-tabla" role="group" aria-label="Protocolo">
      <span className="cv-etq">Protocolo</span>
      <BtnHerr titulo="Agregar una pregunta de cierre y mi respuesta (punto 6)" onClick={() => c().agregarPreguntaCierre().run()}>
        <MessageCirclePlus size={15} />
      </BtnHerr>
      <BtnHerr
        titulo={p.enParte6 ? 'Quitar el punto 6 (preguntas y respuestas)' : 'Quitar la parte donde está el cursor'}
        deshabilitado={!p.puedeQuitar}
        onClick={() => c().quitarParteProtocolo().run()}
      >
        <Trash2 size={15} />
      </BtnHerr>
      <BtnHerr titulo="Borrar todo el protocolo (en esta cara). Se deshace con Ctrl+Z" onClick={() => c().borrarProtocolo().run()}>
        <SquareX size={15} />
      </BtnHerr>
    </div>
  )
}

import type { AnyExtension } from '@tiptap/core'
import { getSchema } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TextStyleKit } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { AtributosBloque, AvisoLineaVacia, TabSinSalir, TeclasMargen } from './extensions/atributos'
import { ListaNumerada, ListaVinetas } from './extensions/listas'
import { CabeceraCV, CeldaCV, FilaCV, TablaCV, TablaExtras } from './extensions/tablas'
import { Protocolo, ProtocoloGrupo, ProtocoloParte, ProtocoloRotulo, ProtocoloTitulo, Repregunta, RepreguntaTitulo } from './extensions/protocolo'
import { Comentario, NotaMarginal, ResaltadosCV, SaltoCara } from './extensions/marcas'
import { PegarLimpio, TextoPlanoCompacto } from './extensions/portapapeles'
import { EntreCaras } from './extensions/entreCaras'
import { SeleccionCaras } from './seleccionCaras'
import { BordesBloque } from './extensions/bordesBloque'
import { FlechasFuera } from './extensions/flechasFuera'
import { Disposicion } from './extensions/disposicion'
import { EstiloDeBloque } from './extensions/estiloBloque'
import { VerificadorCodigo } from './extensions/verificadorCodigo'
import { Figura } from './nodos/Figura'
import { Adjunto, BloqueCodigo, Video } from './nodos/Medios'
import { CalculadoraNodo } from './nodos/Calculadora'
import { CalcAviso, CalcDato, CalcFila, CalcHoja, CalcTexto } from './nodos/CalcPartes'
import { Esquema } from './nodos/Esquema'
import { IndiceCuaderno } from './nodos/IndiceCuaderno'
import { CentroFila, FilaCentro, LadoTexto } from './nodos/FilaCentro'

/** Todas las extensiones del editor de una cara (el mismo esquema para todas). */
export function crearExtensiones(opciones: { placeholder?: string } = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      bulletList: false,
      orderedList: false,
      codeBlock: false,
      trailingNode: false,
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: 'https',
        HTMLAttributes: { rel: 'noopener noreferrer', target: null },
        isAllowedUri: (url, ctx) => url.startsWith('#cara:') || ctx.defaultValidate(url),
      },
      dropcursor: { color: '#3b82f6', width: 2 },
      // Sin tope práctico: 10 000 pasos (cada pausa al escribir es un paso).
      undoRedo: { depth: 10_000 },
    }),
    ListaVinetas,
    ListaNumerada,
    TaskList,
    TaskItem.configure({ nested: true }),
    TextStyleKit.configure({ lineHeight: false }),
    TextAlign.configure({ types: ['heading', 'paragraph', 'calcTexto'], alignments: ['left', 'center', 'right', 'justify'] }),
    Highlight.configure({ multicolor: true }),
    Subscript,
    Superscript,
    TablaCV,
    FilaCV,
    CeldaCV,
    CabeceraCV,
    TablaExtras,
    ProtocoloTitulo,
    Protocolo,
    ProtocoloParte,
    ProtocoloGrupo,
    ProtocoloRotulo,
    RepreguntaTitulo,
    Repregunta,
    NotaMarginal,
    Comentario,
    ResaltadosCV,
    SaltoCara,
    Figura,
    Video,
    Adjunto,
    BloqueCodigo,
    VerificadorCodigo,
    CalculadoraNodo,
    CalcHoja,
    CalcTexto,
    CalcDato,
    CalcFila,
    CalcAviso,
    Esquema,
    IndiceCuaderno,
    FilaCentro,
    LadoTexto,
    CentroFila,
    AtributosBloque,
    TeclasMargen,
    TabSinSalir,
    TextoPlanoCompacto,
    PegarLimpio,
    EntreCaras,
    SeleccionCaras,
    BordesBloque,
    FlechasFuera,
    Disposicion,
    EstiloDeBloque,
    AvisoLineaVacia.configure({ texto: opciones.placeholder ?? 'Haz clic y escribe…' }),
    Placeholder.configure({
      includeChildren: true,
      showOnlyCurrent: false,
      // «Haz clic y escribe…» en los párrafos lo pone AvisoLineaVacia
      placeholder: ({ node }) => {
        if (node.type.name === 'protocoloTitulo') return 'Título del protocolo…'
        if (node.type.name === 'repreguntaTitulo') return 'Escribe la repregunta…'
        if (node.type.name === 'protocoloRotulo') return 'Subtítulo de la parte…'
        if (node.type.name === 'protocoloGrupo') return 'Subtítulo…'
        if (node.type.name === 'calcTexto') return node.attrs.rol === 'titulo' ? 'Título de la calculadora…' : 'Escribe una nota…'
        return ''
      },
    }),
  ]
}

let _schema: ReturnType<typeof getSchema> | null = null
/** Esquema de ProseMirror para trabajar con contenidos sin editor montado (índice, exportar). */
export function esquemaCV() {
  if (!_schema) _schema = getSchema(crearExtensiones())
  return _schema
}

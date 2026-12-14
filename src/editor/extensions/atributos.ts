import { Extension, getMarkRange, type CommandProps } from '@tiptap/core'
import { Plugin, PluginKey, Selection, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { MM } from '../../lib/paper'
import { ponerAtributos } from '../atributosNodo'

/** Tipos de bloque que pueden partirse entre caras o moverse por el paginado. */
export const TIPOS_BLOQUE = [
  'paragraph',
  'heading',
  'blockquote',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'codeBlock',
  'table',
  'horizontalRule',
  'protocolo',
  'protocoloParte',
  'protocoloGrupo',
  'protocoloRotulo',
  'repregunta',
  'figura',
  'video',
  'calculadora',
  'calcHoja',
  'calcTexto',
  'esquema',
  'adjunto',
  'indiceCuaderno',
  'saltoCara',
]

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    formatoParrafo: {
      setInterlineado: (valor: string | null) => ReturnType
      setEspaciado: (antes: number | null, despues: number | null) => ReturnType
      aumentarSangria: () => ReturnType
      reducirSangria: () => ReturnType
      setMargenIzq: (mm: number | null) => ReturnType
      /** Tamaño de letra del párrafo entero o vacío («9pt»): lo que se escriba o pegue sin formato ahí lo toma. */
      setTamParrafo: (valor: string | null) => ReturnType
      /**
       * Quita el formato de lo seleccionado (o del párrafo del cursor): de letra y de párrafo ('todo'), solo
       * de letra ('letra') o solo de párrafo ('parrafo'). Deja enlaces y comentarios.
       */
      quitarFormato: (que?: 'todo' | 'letra' | 'parrafo') => ReturnType
      /** Borra lo seleccionado (en una tabla, el contenido de las celdas): con `conFormato`, también su formato. */
      borrarContenido: (conFormato?: boolean) => ReturnType
      /** Quita los enlaces de lo seleccionado (o el enlace donde está el cursor), deja el texto. */
      quitarEnlaces: () => ReturnType
      /** Pone el formato copiado con el pincel (marcas de letra y atributos de párrafo) en lo seleccionado. */
      ponerFormatoCopiado: (f: FormatoCopiado) => ReturnType
    }
  }
}

const TIPOS_TEXTO = ['paragraph', 'heading', 'calcTexto']

/** Formato que copia el pincel («Copiar formato»): marcas de letra (en JSON) y atributos de párrafo. */
export interface FormatoCopiado {
  marcas: { type: string; attrs?: Record<string, unknown> }[] | null
  parrafo: Record<string, unknown> | null
}

/** Rangos donde actúa un comando de formato: la selección o, sin selección, el párrafo del cursor. */
function rangosDe(sel: Selection): { from: number; to: number }[] {
  return sel.empty ? [{ from: sel.$from.start(), to: sel.$from.end() }] : sel.ranges.map((r) => ({ from: r.$from.pos, to: r.$to.pos }))
}

/** Interlineado como lo pone la app (1 a 3, sin unidades); cualquier otro se ignora. */
export function interlineadoSano(v: unknown): string | null {
  const t = String(v ?? '').trim()
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  const n = Number(t)
  return n >= 0.7 && n <= 4 ? t : null
}
/** Tamaño de letra de párrafo como lo pone la app («10.5pt»); cualquier otro se ignora. */
export function tamParrafoSano(v: unknown): string | null {
  const t = String(v ?? '').trim()
  if (!/^\d+(\.\d+)?pt$/.test(t)) return null
  const n = parseFloat(t)
  return n >= 4 && n <= 96 ? t : null
}
/** Atributos de formato de un párrafo (los que se copian al pegar sin formato y se quitan con «Quitar formato»). */
export const ATTRS_FORMATO_PARRAFO = ['interlineado', 'espacioAntes', 'espacioDespues', 'sangria', 'textAlign', 'tamLetra']
/** Marcas que no son formato: no se quitan con «Quitar formato». */
const MARCAS_NO_FORMATO = new Set(['link', 'comentario', 'notaMarginal', 'saltoCara'])
/** Espacio antes o después en pt (como lo pone la app), nunca negativo. */
export function espacioSano(v: string): number | null {
  const t = v.trim()
  if (!/^-?\d+(\.\d+)?pt$/.test(t)) return null
  const n = parseFloat(t)
  return n >= 0 && n <= 72 ? n : null
}

/**
 * Atributos comunes:
 *  - flujo: el bloque llegó desde la cara anterior por el paginado (puede volver si hay espacio)
 *  - splitId / continuacion: el bloque es la segunda mitad de un bloque partido entre caras
 *  - interlineado, espacio antes/después, sangría y margen izquierdo de párrafos y títulos
 */
export const AtributosBloque = Extension.create({
  name: 'atributosBloque',

  addGlobalAttributes() {
    return [
      {
        types: TIPOS_BLOQUE,
        attributes: {
          flujo: {
            default: null,
            keepOnSplit: true,
            parseHTML: (el) => (el.getAttribute('data-flujo') ? true : null),
            renderHTML: (a) => (a.flujo ? { 'data-flujo': '1' } : {}),
          },
          splitId: {
            default: null,
            keepOnSplit: false,
            parseHTML: (el) => el.getAttribute('data-split') || null,
            renderHTML: (a) => (a.splitId ? { 'data-split': a.splitId } : {}),
          },
          continuacion: {
            default: null,
            keepOnSplit: false,
            parseHTML: (el) => (el.getAttribute('data-continuacion') ? true : null),
            renderHTML: (a) => (a.continuacion ? { 'data-continuacion': '1' } : {}),
          },
        },
      },
      {
        types: TIPOS_TEXTO,
        attributes: {
          // solo valores sanos: un interlineado 0 o un margen negativo pegados de otra página montaban las
          // líneas unas sobre otras y luego no se podían seleccionar (también arregla lo pegado antes)
          interlineado: {
            default: null,
            parseHTML: (el) => interlineadoSano(el.style.lineHeight),
            renderHTML: (a) => (interlineadoSano(a.interlineado) ? { style: `line-height: ${a.interlineado}` } : {}),
          },
          // tamaño del párrafo (13 dic 2026): una celda o línea vacía guarda el tamaño elegido, y lo pegado sin
          // formato (Ctrl+Shift+V) lo toma; la letra con tamaño propio (marca) manda sobre este
          tamLetra: {
            default: null,
            parseHTML: (el) => tamParrafoSano(el.getAttribute('data-tam')),
            renderHTML: (a) => (tamParrafoSano(a.tamLetra) ? { 'data-tam': a.tamLetra, style: `font-size: ${a.tamLetra}` } : {}),
          },
          espacioAntes: {
            default: null,
            parseHTML: (el) => espacioSano(el.style.marginTop),
            renderHTML: (a) => (a.espacioAntes != null ? { style: `margin-top: ${Math.max(0, Number(a.espacioAntes) || 0)}pt` } : {}),
          },
          espacioDespues: {
            default: null,
            parseHTML: (el) => espacioSano(el.style.marginBottom),
            renderHTML: (a) => (a.espacioDespues != null ? { style: `margin-bottom: ${Math.max(0, Number(a.espacioDespues) || 0)}pt` } : {}),
          },
          sangria: {
            default: 0,
            parseHTML: (el) => Number(el.getAttribute('data-sangria') || 0),
            renderHTML: (a) => (a.sangria ? { 'data-sangria': a.sangria, style: `padding-left: ${a.sangria * 10}mm` } : {}),
          },
          margenIzq: {
            default: null,
            parseHTML: (el) => (el.getAttribute('data-x') ? Number(el.getAttribute('data-x')) : null),
            renderHTML: (a) => (a.margenIzq ? { 'data-x': a.margenIzq, style: `margin-left: ${a.margenIzq}mm` } : {}),
          },
        },
      },
    ]
  },

  addCommands() {
    const conTipos = (fn: (attrs: Record<string, unknown>) => Record<string, unknown>) => ({ tr, state, dispatch }: CommandProps) => {
      let cambio = false
      const vistos = new Set<number>()
      // por tramos: con varias celdas seleccionadas solo cambian esas celdas, no las que quedan entre medio
      for (const { $from, $to } of state.selection.ranges) {
        state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
          if (TIPOS_TEXTO.includes(node.type.name) && !vistos.has(pos)) {
            vistos.add(pos)
            if (dispatch) ponerAtributos(tr, pos, fn(node.attrs))
            cambio = true
          }
        })
      }
      return cambio
    }
    return {
      setInterlineado: (valor) => conTipos(() => ({ interlineado: valor })),
      setEspaciado: (antes, despues) => conTipos(() => ({ espacioAntes: antes, espacioDespues: despues })),
      aumentarSangria: () => conTipos((a) => ({ sangria: Math.min(8, Number(a.sangria || 0) + 1) })),
      reducirSangria: () => conTipos((a) => ({ sangria: Math.max(0, Number(a.sangria || 0) - 1) })),
      setMargenIzq: (mm) => conTipos(() => ({ margenIzq: mm })),
      setTamParrafo:
        (valor) =>
        ({ state, tr, dispatch }) => {
          // solo los párrafos vacíos o seleccionados enteros: una palabra con otro tamaño no cambia el resto del párrafo
          for (const { $from, $to } of state.selection.ranges) {
            state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
              if (!TIPOS_TEXTO.includes(node.type.name)) return true
              const entero = node.content.size === 0 || ($from.pos <= pos + 1 && $to.pos >= pos + node.nodeSize - 1)
              if (entero && dispatch) ponerAtributos(tr, pos, { tamLetra: tamParrafoSano(valor) })
              return false
            })
          }
          return true
        },
      quitarFormato:
        (que = 'todo') =>
        ({ state, tr, dispatch }) => {
          const rangos = rangosDe(state.selection)
          if (!dispatch) return true
          for (const { from, to } of rangos) {
            if (que !== 'parrafo') for (const tipo of Object.values(state.schema.marks)) if (!MARCAS_NO_FORMATO.has(tipo.name)) tr.removeMark(from, to, tipo)
            if (que === 'letra') continue
            state.doc.nodesBetween(from, to, (node, pos) => {
              if (!TIPOS_TEXTO.includes(node.type.name)) return true
              const limpio: Record<string, unknown> = {}
              for (const k of ATTRS_FORMATO_PARRAFO) if (k in node.attrs) limpio[k] = k === 'sangria' ? 0 : null
              ponerAtributos(tr, pos, limpio)
              return false
            })
          }
          if (que !== 'parrafo') tr.setStoredMarks([])
          return true
        },
      borrarContenido:
        (conFormato = false) =>
        ({ state, tr, dispatch }) => {
          const sel = state.selection
          if (sel.empty) return false
          if (!dispatch) return true
          // lo que se escriba después sigue con el formato que tenía (salvo «borrar todo»)
          const marcas = sel.$from.marks()
          const enCeldas = sel.ranges.length > 1 || (sel as unknown as { $anchorCell?: unknown }).$anchorCell != null
          if (enCeldas) {
            // celdas seleccionadas: se vacía cada una (queda una línea con el formato de su primer párrafo)
            for (let i = sel.ranges.length - 1; i >= 0; i--) {
              const { $from, $to } = sel.ranges[i]
              const primero = state.doc.nodeAt($from.pos)
              const attrs = !conFormato && primero && TIPOS_TEXTO.includes(primero.type.name) ? primero.attrs : null
              const linea = state.schema.nodes.paragraph.create(attrs && primero?.type.name === 'paragraph' ? attrs : null)
              tr.replaceWith(tr.mapping.map($from.pos), tr.mapping.map($to.pos), linea)
            }
            return true
          }
          tr.deleteSelection()
          tr.setStoredMarks(conFormato ? [] : marcas)
          if (conFormato) {
            const $p = tr.selection.$from
            if (TIPOS_TEXTO.includes($p.parent.type.name) && $p.depth > 0) {
              const limpio: Record<string, unknown> = {}
              for (const k of ATTRS_FORMATO_PARRAFO) if (k in $p.parent.attrs) limpio[k] = k === 'sangria' ? 0 : null
              ponerAtributos(tr, $p.before(), limpio)
            }
          }
          return true
        },
      quitarEnlaces:
        () =>
        ({ state, tr, dispatch }) => {
          const enlace = state.schema.marks.link
          if (!enlace) return false
          const sel = state.selection
          if (!dispatch) return true
          if (!sel.empty) {
            for (const r of sel.ranges) tr.removeMark(r.$from.pos, r.$to.pos, enlace)
            return true
          }
          // sin selección: el enlace entero donde está el cursor
          const $p = sel.$from
          const r = getMarkRange($p, enlace) ?? ($p.pos > $p.start() ? getMarkRange(state.doc.resolve($p.pos - 1), enlace) : undefined)
          if (!r) return false
          tr.removeMark(r.from, r.to, enlace)
          return true
        },
      ponerFormatoCopiado:
        (f) =>
        ({ state, tr, dispatch }) => {
          if (!dispatch) return true
          const sel = state.selection
          const marcas = (f.marcas ?? []).flatMap((m) => {
            const t = state.schema.marks[m.type]
            return t && !MARCAS_NO_FORMATO.has(t.name) ? [t.create(m.attrs)] : []
          })
          for (const { from, to } of rangosDe(sel)) {
            if (f.marcas) {
              if (from < to && !sel.empty) {
                for (const tipo of Object.values(state.schema.marks)) if (!MARCAS_NO_FORMATO.has(tipo.name)) tr.removeMark(from, to, tipo)
                for (const m of marcas) tr.addMark(from, to, m)
              }
            }
            if (f.parrafo) {
              state.doc.nodesBetween(from, to, (node, pos) => {
                if (!TIPOS_TEXTO.includes(node.type.name)) return true
                const attrs: Record<string, unknown> = {}
                for (const k of ATTRS_FORMATO_PARRAFO) if (k in node.attrs && k in f.parrafo!) attrs[k] = f.parrafo![k]
                ponerAtributos(tr, pos, attrs)
                return false
              })
            }
          }
          // sin selección, lo que se escriba ahí toma la letra copiada
          if (f.marcas && sel.empty) tr.setStoredMarks(marcas)
          return true
        },
    }
  },

  addKeyboardShortcuts() {
    const enLista = () =>
      this.editor.isActive('listItem') || this.editor.isActive('taskItem') || this.editor.isActive('table') || this.editor.isActive('codeBlock')
    // Ctrl+Fin / Ctrl+Inicio: al final o al inicio de la cara. Si la cara termina en un bloque
    // (tabla, protocolo, imagen…), se agrega una línea debajo para seguir escribiendo fuera de él.
    const irAlFinal = (extender: boolean) => {
      const { state, view } = this.editor
      const tr = state.tr
      const ult = state.doc.lastChild
      // (no si el último bloque está partido y sigue en la cara siguiente: se quedaría en medio)
      if (!extender && ult && ult.type.name !== 'paragraph' && !ult.attrs.splitId) tr.insert(state.doc.content.size, state.schema.nodes.paragraph.create())
      const fin = Selection.atEnd(tr.doc)
      tr.setSelection(extender ? TextSelection.create(tr.doc, state.selection.anchor, fin.head) : fin)
      view.dispatch(tr.scrollIntoView())
      return true
    }
    const irAlInicio = (extender: boolean) => {
      const { state, view } = this.editor
      const ini = Selection.atStart(state.doc)
      view.dispatch(state.tr.setSelection(extender ? TextSelection.create(state.doc, state.selection.anchor, ini.head) : ini).scrollIntoView())
      return true
    }
    // Títulos también con Ctrl+Shift+número: en teclados en español, Ctrl+Alt es AltGr y
    // Ctrl+Alt+número puede escribir un símbolo en vez de poner el título.
    const titulos = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`Mod-Shift-${n}`, () => this.editor.commands.toggleHeading({ level: n as 1 | 2 | 3 | 4 | 5 | 6 })]))
    return {
      ...titulos,
      'Mod-Shift-0': () => this.editor.commands.setParagraph(),
      'Mod-End': () => irAlFinal(false),
      'Mod-Shift-End': () => irAlFinal(true),
      'Mod-Home': () => irAlInicio(false),
      'Mod-Shift-Home': () => irAlInicio(true),
      Tab: () => {
        if (enLista()) return false
        return this.editor.commands.aumentarSangria()
      },
      'Shift-Tab': () => {
        if (enLista()) return false
        return this.editor.commands.reducirSangria()
      },
    }
  },
})

let lienzo: CanvasRenderingContext2D | null = null

/** Ancho de un espacio con la letra de ese párrafo, en mm: lo que se corre cada vez a la izquierda. */
function pasoEspacioMm(view: EditorView, pos: number): number {
  try {
    const el = view.nodeDOM(pos)
    if (!el || el.nodeType !== 1) return 1.2
    const cs = getComputedStyle(el as HTMLElement)
    lienzo = lienzo ?? document.createElement('canvas').getContext('2d')
    if (!lienzo) return 1.2
    lienzo.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    const mm = lienzo.measureText(' ').width / MM
    return Number.isFinite(mm) && mm > 0 ? Math.min(5, Math.max(0.6, mm)) : 1.2
  } catch {
    return 1.2
  }
}

/**
 * Escribir en cualquier punto deja el cursor a la altura del clic (margen izquierdo del párrafo).
 * En una línea vacía las teclas mueven ese inicio como si fueran espacios:
 *  - Flecha derecha: un espacio a la derecha, sin borrar nada (hasta 10 mm antes del margen derecho).
 *  - Flecha izquierda: un espacio a la izquierda (en el borde, va a la línea anterior, como siempre).
 *  - Retroceso, al inicio del párrafo (vacío o con texto): un espacio a la izquierda, primero lo que puso Tab;
 *    en el borde, borra como siempre.
 *  - Supr no mueve nada: borra lo que está a la derecha, como siempre. Las flechas arriba y abajo cambian de línea.
 */
export const TeclasMargen = Extension.create({
  name: 'teclasMargen',
  priority: 1000,
  addKeyboardShortcuts() {
    const parrafoAlInicio = () => {
      const sel = this.editor.state.selection
      if (!sel.empty || !(sel instanceof TextSelection)) return null
      const $f = sel.$from
      if (!TIPOS_TEXTO.includes($f.parent.type.name) || $f.parentOffset !== 0 || $f.depth < 1) return null
      return { par: $f.parent, pos: $f.before() }
    }
    const correr = (tecla: 'Backspace' | 'ArrowLeft') => {
      const { state, view } = this.editor
      const ok = parrafoAlInicio()
      if (!ok) return false
      const { par, pos } = ok
      if (tecla !== 'Backspace' && par.content.size > 0) return false
      const sangria = Number(par.attrs.sangria || 0)
      const margen = Number(par.attrs.margenIzq || 0)
      if (sangria <= 0 && margen <= 0) return false
      let attrs: Record<string, unknown>
      if (sangria > 0) attrs = { ...par.attrs, sangria: sangria - 1 }
      else {
        const resto = Math.round((margen - pasoEspacioMm(view, pos)) * 10) / 10
        attrs = { ...par.attrs, margenIzq: resto >= 0.5 ? resto : null }
      }
      view.dispatch(ponerAtributos(state.tr, pos, attrs).scrollIntoView())
      return true
    }
    const avanzar = () => {
      const { state, view } = this.editor
      const ok = parrafoAlInicio()
      if (!ok || ok.par.content.size > 0) return false
      const { par, pos } = ok
      const el = view.nodeDOM(pos) as HTMLElement | null
      const ancho = (el?.parentElement?.clientWidth || (view.dom as HTMLElement).clientWidth) / MM
      const tope = Math.max(0, Math.floor(ancho - Number(par.attrs.sangria || 0) * 10 - 10))
      const margen = Number(par.attrs.margenIzq || 0)
      // en el tope no salta a la línea de abajo: para eso está la flecha abajo
      if (margen >= tope) return true
      const nuevo = Math.min(tope, Math.round((margen + pasoEspacioMm(view, pos)) * 10) / 10)
      view.dispatch(ponerAtributos(state.tr, pos, { margenIzq: nuevo }).scrollIntoView())
      return true
    }
    return {
      Backspace: () => correr('Backspace'),
      ArrowLeft: () => correr('ArrowLeft'),
      ArrowRight: () => avanzar(),
    }
  },
})


/**
 * «Haz clic y escribe…»: en la cara vacía, siempre; en una cara con texto (o con líneas vacías creadas con el clic),
 * en la línea vacía donde está el cursor mientras se escribe en esa cara. Solo líneas sueltas de la cara,
 * no dentro del protocolo, listas o tablas.
 */
export const AvisoLineaVacia = Extension.create<{ texto: string }>({
  name: 'avisoLineaVacia',
  addOptions() {
    return { texto: 'Haz clic y escribe…' }
  },
  addProseMirrorPlugins() {
    const editor = this.editor
    const texto = this.options.texto
    const marcar = (doc: Parameters<typeof DecorationSet.create>[0], pos: number, tam: number) =>
      DecorationSet.create(doc, [Decoration.node(pos, pos + tam, { class: 'cv-linea-aviso', 'data-aviso': texto })])
    return [
      new Plugin({
        key: new PluginKey('avisoLineaVacia'),
        props: {
          decorations(state) {
            if (!editor.isEditable) return null
            const doc = state.doc
            const primero = doc.firstChild
            if (doc.childCount === 1 && primero?.type.name === 'paragraph' && primero.content.size === 0) return marcar(doc, 0, primero.nodeSize)
            if (!editor.isFocused) return null
            const { empty, $anchor } = state.selection
            if (!empty || $anchor.depth !== 1) return null
            const par = $anchor.parent
            if (par.type.name !== 'paragraph' || par.content.size > 0) return null
            return marcar(doc, $anchor.before(1), par.nodeSize)
          },
        },
      }),
    ]
  },
})

/**
 * Tab nunca saca el cursor de la hoja. Si nadie lo usó (p. ej. el primer elemento de una lista, que no
 * puede bajar de nivel), el navegador pasaba el foco a un botón y la vista saltaba hacia arriba.
 * Va al final (prioridad mínima): listas, tablas, código y sangría lo usan antes.
 */
export const TabSinSalir = Extension.create({
  name: 'tabSinSalir',
  priority: 1,
  addKeyboardShortcuts() {
    return { Tab: () => this.editor.isEditable, 'Shift-Tab': () => this.editor.isEditable }
  },
})

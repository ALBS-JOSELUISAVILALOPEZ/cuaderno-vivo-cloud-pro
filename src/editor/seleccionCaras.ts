import { Extension, type ChainedCommands, type Editor } from '@tiptap/core'
import { DOMSerializer } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { caraDeEditor, editorActivo, editorDe } from './registro'
import { borrarCuidandoCalc } from './nodos/CalcPartes'
import { carasDeCuaderno, getStore } from '../store/useStore'

/**
 * Selección que cruza caras.
 *
 * Cada cara tiene su propio editor, y el navegador no deja que una selección pase de un editor a
 * otro. Aquí se arma una selección «por encima»: al arrastrar el mouse a otra cara, con Shift+clic en
 * otra cara, con Shift+flechas en el borde de la cara o con Ctrl+A dos veces, cada cara marca su
 * tramo (de donde empezaste al final de la cara, las caras de en medio enteras, y del inicio de la
 * última cara hasta donde soltaste). Con esa selección funcionan Supr, Retroceso, escribir encima,
 * copiar, cortar, Negrita/Cursiva/Subrayado, la barra de formato y la lectura en voz alta.
 */

export interface Punto {
  cara: string
  pos: number
}
type Tramo = { from: number; to: number } | null

export const claveSelCaras = new PluginKey<Tramo>('seleccionCaras')

/** Marca (decoración) del tramo de cada cara. Se mueve con los cambios del texto. */
export const SeleccionCaras = Extension.create({
  name: 'seleccionCaras',
  addProseMirrorPlugins() {
    return [
      new Plugin<Tramo>({
        key: claveSelCaras,
        state: {
          init: () => null,
          apply(tr, v) {
            const m = tr.getMeta(claveSelCaras) as Tramo | undefined
            if (m !== undefined) return m
            if (!v || !tr.docChanged) return v
            const from = tr.mapping.map(v.from, 1)
            const to = tr.mapping.map(v.to, -1)
            return to > from ? { from, to } : null
          },
        },
        props: {
          decorations(state) {
            const v = claveSelCaras.getState(state)
            if (!v) return null
            const decos = [Decoration.inline(v.from, v.to, { class: 'cv-sel-caras' })]
            state.doc.nodesBetween(v.from, v.to, (n, pos) => {
              if (n.isText) return false
              if (!n.isTextblock && pos >= v.from && pos + n.nodeSize <= v.to && (n.isAtom || n.isLeaf || !n.inlineContent)) {
                if (n.isAtom || n.isLeaf) decos.push(Decoration.node(pos, pos + n.nodeSize, { class: 'cv-sel-caras-nodo' }))
              }
              return true
            })
            return DecorationSet.create(state.doc, decos)
          },
        },
      }),
    ]
  },
})

// ───────────────────────── Estado ─────────────────────────

let actual: { caras: string[]; ancla: Punto; foco: Punto } | null = null
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())
export function suscribirSelCaras(f: () => void) {
  oyentes.add(f)
  return () => {
    oyentes.delete(f)
  }
}

export const haySeleccionCaras = () => !!actual

function ponerTramo(cara: string, t: Tramo) {
  const ed = editorDe(cara)
  if (!ed || ed.isDestroyed) return
  const ant = claveSelCaras.getState(ed.state)
  if ((ant?.from ?? -1) === (t?.from ?? -1) && (ant?.to ?? -1) === (t?.to ?? -1)) return
  ed.view.dispatch(ed.state.tr.setMeta(claveSelCaras, t).setMeta('addToHistory', false))
}

function carasEnOrden(cara: string): string[] {
  const b = getStore().biblioteca
  const c = b.caras[cara]
  const h = c && b.hojas[c.hojaId]
  return h ? carasDeCuaderno(b, h.cuadernoId).map((x) => x.id) : []
}

const tope = (ed: Editor, p: number) => Math.max(0, Math.min(p, ed.state.doc.content.size))

/** Selecciona desde `ancla` hasta `foco` (en caras distintas). Devuelve false si es la misma cara. */
export function seleccionarEntreCaras(ancla: Punto, foco: Punto): boolean {
  const lista = carasEnOrden(ancla.cara)
  const ia = lista.indexOf(ancla.cara)
  const ib = lista.indexOf(foco.cara)
  if (ia < 0 || ib < 0 || ia === ib) {
    limpiarSeleccionCaras()
    return false
  }
  const [ini, fin] = ia < ib ? [ancla, foco] : [foco, ancla]
  const caras = lista.slice(Math.min(ia, ib), Math.max(ia, ib) + 1)
  if (actual) for (const c of actual.caras) if (!caras.includes(c)) ponerTramo(c, null)
  caras.forEach((c, k) => {
    const ed = editorDe(c)
    if (!ed || ed.isDestroyed) return
    const from = k === 0 ? tope(ed, ini.pos) : 0
    const to = k === caras.length - 1 ? tope(ed, fin.pos) : ed.state.doc.content.size
    ponerTramo(c, to > from ? { from, to } : null)
  })
  actual = { caras, ancla, foco }
  document.body.classList.add('cv-sel-caras-activa')
  avisar()
  return true
}

export function limpiarSeleccionCaras() {
  if (!actual) return
  for (const c of actual.caras) ponerTramo(c, null)
  actual = null
  document.body.classList.remove('cv-sel-caras-activa')
  avisar()
}

/** Tramos actuales, en orden, con su editor. */
export function tramosSeleccion(): { cara: string; ed: Editor; from: number; to: number }[] {
  if (!actual) return []
  const out: { cara: string; ed: Editor; from: number; to: number }[] = []
  for (const c of actual.caras) {
    const ed = editorDe(c)
    const t = ed && !ed.isDestroyed ? claveSelCaras.getState(ed.state) : null
    if (ed && t && t.to > t.from) out.push({ cara: c, ed, from: t.from, to: t.to })
  }
  return out
}

/** Texto de la selección entre caras (para leer en voz alta o copiar como texto). */
export function textoSeleccionCaras(): string {
  return tramosSeleccion()
    .map(({ ed, from, to }) => ed.state.doc.textBetween(from, to, '\n', '\n'))
    .join('\n')
    .trim()
}

function htmlSeleccionCaras(): string {
  const caja = document.createElement('div')
  for (const { ed, from, to } of tramosSeleccion()) {
    const frag = DOMSerializer.fromSchema(ed.schema).serializeFragment(ed.state.doc.slice(from, to).content)
    caja.appendChild(frag)
  }
  return caja.innerHTML
}

/** Borra todo lo seleccionado en todas las caras y deja el cursor donde empezaba (devuelve ese editor). */
export function borrarSeleccionCaras(): Editor | null {
  const tramos = tramosSeleccion()
  if (!tramos.length) return null
  const primero = tramos[0]
  // de la última a la primera: así el paginado no mueve lo que falta borrar
  for (const { ed, from, to } of [...tramos].reverse()) {
    try {
      const tr = ed.state.tr.setMeta(claveSelCaras, null)
      if (!borrarCuidandoCalc(tr, from, to)) tr.deleteRange(from, to)
      if (!tr.doc.childCount) tr.insert(0, ed.schema.nodes.paragraph.create())
      ed.view.dispatch(tr)
    } catch {
      try {
        ed.view.dispatch(ed.state.tr.setMeta(claveSelCaras, null).delete(from, to))
      } catch {
        /* se deja como estaba */
      }
    }
  }
  actual = null
  document.body.classList.remove('cv-sel-caras-activa')
  avisar()
  const ed = primero.ed
  if (!ed.isDestroyed) {
    try {
      ed.view.dispatch(ed.state.tr.setSelection(TextSelection.near(ed.state.doc.resolve(tope(ed, primero.from)))).scrollIntoView())
      ed.view.focus()
    } catch {
      /* nada */
    }
  }
  return ed.isDestroyed ? null : ed
}

const MARCAS: Record<string, string> = {
  toggleBold: 'bold',
  toggleItalic: 'italic',
  toggleUnderline: 'underline',
  toggleStrike: 'strike',
  toggleSubscript: 'subscript',
  toggleSuperscript: 'superscript',
  toggleCode: 'code',
}

/**
 * Cadena de comandos que se aplica a todos los tramos (la barra de formato la usa igual que
 * `editor.chain().focus()`). Null si no hay selección entre caras.
 * Negrita, cursiva… se ponen o se quitan en todo según cómo esté el primer tramo.
 */
export function cadenaSeleccionCaras(): ChainedCommands | null {
  if (!actual) return null
  const llamadas: [string, unknown[]][] = []
  const proxy: ChainedCommands = new Proxy({} as ChainedCommands, {
    get(_o, prop: string) {
      if (prop === 'run')
        return () => {
          const tramos = tramosSeleccion()
          if (!tramos.length) return false
          // deshacer y rehacer: solo en la cara activa
          if (llamadas.some(([m]) => m === 'undo' || m === 'redo')) {
            const ed = editorActivo() ?? tramos[0].ed
            const m = llamadas.find(([x]) => x === 'undo' || x === 'redo')![0]
            return m === 'undo' ? ed.commands.undo() : ed.commands.redo()
          }
          let poner: Record<string, boolean> = {}
          const t0 = tramos[0]
          for (const [m] of llamadas) {
            const marca = MARCAS[m]
            if (!marca) continue
            let activa = true
            t0.ed.state.doc.nodesBetween(t0.from, t0.to, (n) => {
              if (n.isText && !n.marks.some((mk) => mk.type.name === marca)) activa = false
            })
            poner = { ...poner, [marca]: !activa }
          }
          let ok = false
          for (const { ed, from, to } of tramos) {
            let c = ed.chain().setTextSelection({ from, to }) as unknown as Record<string, (...a: unknown[]) => unknown>
            for (const [m, args] of llamadas) {
              if (m === 'focus') continue
              const marca = MARCAS[m]
              if (marca) c = (poner[marca] ? c.setMark(marca) : c.unsetMark(marca)) as typeof c
              else if (typeof c[m] === 'function') c = c[m](...args) as typeof c
            }
            ok = ((c as unknown as ChainedCommands).run() as boolean) || ok
          }
          // la marca sigue sobre lo mismo
          for (const { cara, from, to } of tramos) ponerTramo(cara, { from, to })
          return ok
        }
      return (...args: unknown[]) => {
        llamadas.push([prop, args])
        return proxy
      }
    },
  })
  return proxy
}

// ───────────────────────── Mouse y teclado ─────────────────────────

function caraEnPunto(x: number, y: number): { cara: string; ed: Editor } | null {
  const el = document.elementFromPoint(x, y)
  const pag = el?.closest('[data-cara-bloque]') as HTMLElement | null
  const cara = pag?.dataset.caraBloque
  const ed = cara ? editorDe(cara) : null
  return cara && ed && !ed.isDestroyed ? { cara, ed } : null
}

/** Posición en el texto bajo el mouse; fuera del texto, el inicio o el final de la cara. */
function posEnPunto(ed: Editor, x: number, y: number): number {
  const r = (ed.view.dom as HTMLElement).getBoundingClientRect()
  if (y < r.top) return 0
  if (y > r.bottom) return ed.state.doc.content.size
  const cx = Math.max(r.left + 1, Math.min(x, r.right - 1))
  const p = ed.view.posAtCoords({ left: cx, top: y })
  return p ? p.pos : y < (r.top + r.bottom) / 2 ? 0 : ed.state.doc.content.size
}

let instalado = false

/** Engancha el mouse y el teclado (una sola vez, al abrir la app). Devuelve cómo soltarlos. */
export function instalarSeleccionCaras(): () => void {
  if (instalado) return () => {}
  instalado = true
  let arrastre: { ancla: Punto; x: number; y: number } | null = null
  let extendido = false
  const arrastreActivo = () => extendido
  let scroller: number | null = null
  let ultimo = { x: 0, y: 0 }

  const enHoja = (t: EventTarget | null) => t instanceof Element && !!t.closest('.cv-espacio')
  const espacio = () => document.querySelector('.cv-espacio') as HTMLElement | null

  const extender = (x: number, y: number) => {
    if (!arrastre) return
    const bajo = caraEnPunto(x, y)
    if (!bajo) return
    if (bajo.cara === arrastre.ancla.cara) {
      if (actual) limpiarSeleccionCaras()
      extendido = false
      return
    }
    extendido = seleccionarEntreCaras(arrastre.ancla, { cara: bajo.cara, pos: posEnPunto(bajo.ed, x, y) })
  }

  const abajo = (e: MouseEvent) => {
    if (e.button !== 0) return
    if (!enHoja(e.target)) return
    const t = e.target as Element
    // los paneles flotantes, menús, casillas de las calculadoras, asas y la tinta no cuentan
    if (t.closest('input, select, textarea, button, .cv-flotante, .cv-asa, [draggable="true"], canvas') || getStore().ui.tinta.activa) return
    const bajo = caraEnPunto(e.clientX, e.clientY)
    if (e.shiftKey && bajo) {
      // Shift+clic en otra cara: extiende desde la selección que ya había
      const ancla: Punto | null = actual
        ? actual.ancla
        : (() => {
            const ed = editorActivo()
            const c = ed ? caraDeEditor(ed) : null
            return ed && c ? { cara: c, pos: ed.state.selection.anchor } : null
          })()
      if (ancla && ancla.cara !== bajo.cara) {
        e.preventDefault()
        e.stopPropagation()
        seleccionarEntreCaras(ancla, { cara: bajo.cara, pos: posEnPunto(bajo.ed, e.clientX, e.clientY) })
        return
      }
    }
    // se quita después del clic: cambiar el texto marcado en medio del clic confundiría al editor
    if (actual) setTimeout(() => !arrastreActivo() && limpiarSeleccionCaras(), 0)
    if (!bajo || !(bajo.ed.view.dom as HTMLElement).contains(t)) {
      arrastre = bajo ? { ancla: { cara: bajo.cara, pos: posEnPunto(bajo.ed, e.clientX, e.clientY) }, x: e.clientX, y: e.clientY } : null
      return
    }
    const p = bajo.ed.view.posAtCoords({ left: e.clientX, top: e.clientY })
    arrastre = p ? { ancla: { cara: bajo.cara, pos: p.pos }, x: e.clientX, y: e.clientY } : null
  }

  const mover = (e: MouseEvent) => {
    if (!arrastre || !(e.buttons & 1)) return
    ultimo = { x: e.clientX, y: e.clientY }
    extender(e.clientX, e.clientY)
    // cerca del borde de la ventana, el área de trabajo se desplaza sola
    const esp = espacio()
    if (!esp) return
    const r = esp.getBoundingClientRect()
    const cerca = e.clientY < r.top + 40 ? -1 : e.clientY > r.bottom - 40 ? 1 : 0
    if (cerca && scroller == null && actual) {
      scroller = window.setInterval(() => {
        const rr = esp.getBoundingClientRect()
        const dir = ultimo.y < rr.top + 40 ? -1 : ultimo.y > rr.bottom - 40 ? 1 : 0
        if (!dir || !arrastre) return pararScroll()
        esp.scrollTop += dir * 18
        extender(ultimo.x, Math.max(rr.top + 2, Math.min(ultimo.y, rr.bottom - 2)))
      }, 30)
    } else if (!cerca) pararScroll()
  }
  const pararScroll = () => {
    if (scroller != null) window.clearInterval(scroller)
    scroller = null
  }
  const arriba = () => {
    arrastre = null
    extendido = false
    pararScroll()
  }

  const tecla = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey
    // Ctrl+A con toda la cara ya seleccionada: selecciona todo el cuaderno
    if (mod && !e.altKey && e.key.toLowerCase() === 'a' && !actual) {
      const ed = editorActivo()
      const c = ed ? caraDeEditor(ed) : null
      const t = e.target as Element | null
      if (!ed || !c || !t || !(ed.view.dom as HTMLElement).contains(t)) return
      const { from, to } = ed.state.selection
      const todo = from <= 1 && to >= ed.state.doc.content.size - 1
      if (!todo) return
      const lista = carasEnOrden(c)
      if (lista.length < 2) return
      const ult = editorDe(lista[lista.length - 1])
      e.preventDefault()
      seleccionarEntreCaras({ cara: lista[0], pos: 0 }, { cara: lista[lista.length - 1], pos: ult ? ult.state.doc.content.size : 0 })
      getStore().avisar('Todo el cuaderno seleccionado (todas sus caras).', 'info')
      return
    }
    if (!actual) return
    if ((e.target as Element | null)?.closest?.('input, select, textarea, .cv-flotante, .cv-modal, [role="dialog"]')) return
    const k = e.key
    if (k === 'Escape') {
      limpiarSeleccionCaras()
      return
    }
    if (k === 'Backspace' || k === 'Delete') {
      e.preventDefault()
      e.stopPropagation()
      borrarSeleccionCaras()
      return
    }
    if (mod && !e.altKey && ['b', 'i', 'u'].includes(k.toLowerCase())) {
      e.preventDefault()
      e.stopPropagation()
      const c = cadenaSeleccionCaras()
      if (!c) return
      if (k.toLowerCase() === 'b') c.toggleBold().run()
      else if (k.toLowerCase() === 'i') c.toggleItalic().run()
      else c.toggleUnderline().run()
      return
    }
    if (mod && !e.altKey && (k.toLowerCase() === 'c' || k.toLowerCase() === 'x')) return // lo hacen copiar/cortar
    if (e.shiftKey && (k === 'ArrowDown' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowLeft' || k === 'End' || k === 'Home')) {
      e.preventDefault()
      e.stopPropagation()
      moverFoco(k)
      return
    }
    if (k.length === 1 && !mod && !e.altKey) {
      // escribir encima: borra lo seleccionado y escribe la letra
      e.preventDefault()
      e.stopPropagation()
      borrarSeleccionCaras()?.commands.insertContent(k)
      return
    }
    if (k === 'Enter' && !mod) {
      e.preventDefault()
      e.stopPropagation()
      borrarSeleccionCaras()?.commands.splitBlock()
      return
    }
    if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'PageDown', 'PageUp', 'Home', 'End'].includes(k)) limpiarSeleccionCaras()
  }

  const copiar = (cortar: boolean) => (e: ClipboardEvent) => {
    if (!actual || !e.clipboardData) return
    if ((e.target as Element | null)?.closest?.('input, textarea, .cv-flotante')) return
    e.preventDefault()
    e.stopPropagation()
    e.clipboardData.setData('text/html', htmlSeleccionCaras())
    e.clipboardData.setData('text/plain', textoSeleccionCaras())
    if (cortar) borrarSeleccionCaras()
  }
  const alCopiar = copiar(false)
  const alCortar = copiar(true)
  /**
   * Pegar con una selección que cruza caras: antes cada cara se quedaba con su trozo de selección y lo pegado
   * reemplazaba el comienzo de la cara siguiente (borró el cuerpo de la parte 1 de un protocolo, 13 dic 2026).
   * Ahora se borra lo seleccionado en todas las caras y se pega una sola vez donde empezaba.
   */
  const alPegar = (e: ClipboardEvent) => {
    if (!actual || !e.clipboardData) return
    if ((e.target as Element | null)?.closest?.('input, textarea, .cv-flotante')) return
    const html = e.clipboardData.getData('text/html')
    const texto = e.clipboardData.getData('text/plain')
    if (!html && !texto) return
    e.preventDefault()
    e.stopPropagation()
    const ed = borrarSeleccionCaras()
    if (!ed) return
    if (html) ed.view.pasteHTML(html)
    else ed.view.pasteText(texto)
  }

  document.addEventListener('mousedown', abajo, true)
  window.addEventListener('mousemove', mover)
  window.addEventListener('mouseup', arriba)
  window.addEventListener('keydown', tecla, true)
  document.addEventListener('copy', alCopiar, true)
  document.addEventListener('cut', alCortar, true)
  document.addEventListener('paste', alPegar, true)
  return () => {
    instalado = false
    pararScroll()
    document.removeEventListener('mousedown', abajo, true)
    window.removeEventListener('mousemove', mover)
    window.removeEventListener('mouseup', arriba)
    window.removeEventListener('keydown', tecla, true)
    document.removeEventListener('copy', alCopiar, true)
    document.removeEventListener('cut', alCortar, true)
    document.removeEventListener('paste', alPegar, true)
  }
}

/** Shift+flechas con la selección entre caras: mueve el extremo final (línea a línea o letra a letra). */
function moverFoco(k: string) {
  if (!actual) return
  const lista = carasEnOrden(actual.ancla.cara)
  let { cara, pos } = actual.foco
  const ed = editorDe(cara)
  if (!ed) return
  const doc = ed.state.doc
  const adelante = k === 'ArrowDown' || k === 'ArrowRight' || k === 'End'
  if (k === 'End') pos = doc.content.size
  else if (k === 'Home') pos = 0
  else if (k === 'ArrowRight' || k === 'ArrowLeft') pos += adelante ? 1 : -1
  else {
    // una línea: por coordenadas
    try {
      const c = ed.view.coordsAtPos(tope(ed, pos))
      const alto = c.bottom - c.top || 18
      const y = adelante ? c.bottom + alto / 2 : c.top - alto / 2
      const r = (ed.view.dom as HTMLElement).getBoundingClientRect()
      pos = y > r.bottom ? doc.content.size + 1 : y < r.top ? -1 : (ed.view.posAtCoords({ left: c.left, top: y })?.pos ?? pos)
    } catch {
      pos += adelante ? 1 : -1
    }
  }
  if (pos > doc.content.size) {
    const sig = lista[lista.indexOf(cara) + 1]
    if (sig && editorDe(sig)) {
      cara = sig
      pos = 1
    } else pos = doc.content.size
  } else if (pos < 0) {
    const ant = lista[lista.indexOf(cara) - 1]
    const ea = ant ? editorDe(ant) : null
    if (ant && ea) {
      cara = ant
      pos = ea.state.doc.content.size - 1
    } else pos = 0
  }
  if (!seleccionarEntreCaras(actual.ancla, { cara, pos })) {
    // volvió a la misma cara: selección normal ahí
    const e2 = editorDe(cara)
    if (e2) {
      e2.view.dispatch(e2.state.tr.setSelection(TextSelection.create(e2.state.doc, tope(e2, actual?.ancla.pos ?? pos), tope(e2, pos))))
      e2.view.focus()
    }
  }
}

/**
 * Shift+flecha abajo/derecha al final de la cara (o arriba/izquierda al inicio): la selección sigue en
 * la cara vecina. La usa EntreCaras.
 */
export function extenderAOtraCara(ed: Editor, dir: 1 | -1): boolean {
  const c = caraDeEditor(ed)
  if (!c) return false
  const lista = carasEnOrden(c)
  const vecina = lista[lista.indexOf(c) + dir]
  const ev = vecina ? editorDe(vecina) : null
  if (!vecina || !ev) return false
  const ancla = { cara: c, pos: ed.state.selection.anchor }
  const pos = dir > 0 ? Math.min(ev.state.doc.content.size, (ev.state.doc.firstChild?.nodeSize ?? 2) - 1) : Math.max(0, ev.state.doc.content.size - (ev.state.doc.lastChild?.nodeSize ?? 2) + 1)
  return seleccionarEntreCaras(ancla, { cara: vecina, pos })
}

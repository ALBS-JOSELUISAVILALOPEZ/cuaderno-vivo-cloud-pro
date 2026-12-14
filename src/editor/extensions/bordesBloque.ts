import { Extension, type Editor } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { todosLosEditores } from '../registro'
import { getStore } from '../../store/useStore'
import { pasarACara } from './entreCaras'
import { abrirMenuCaja } from './menuCaja'
import { anchoMinimo, cajaDe, esLinea, llevarBloque, ponerCaja, tieneCaja, type Destino } from './disposicion'
import { estiloDe, ponerEstilo, SIN_LETRA, LETRA_MAX, LETRA_MIN, TIPOS_ESTILO } from './estiloBloque'
import { ANCHO_CENTRO_MAX, ANCHO_CENTRO_MIN, anchoFila, filaDe } from '../nodos/FilaCentro'
import { anchosColumnas } from './tablas'

/**
 * Bordes de los bloques (calculadora, bloque de código, esquema, imagen, tabla, protocolo…).
 *
 * Al pasar el mouse por un bloque aparece una franja arriba y otra abajo. Con un clic en una de ellas
 * (o con las flechas, saliendo del bloque cuando no hay una línea de texto al lado) el cursor queda en
 * el borde del bloque, fuera de él:
 *  - Borde de arriba + Enter: el bloque baja una línea (se agrega una línea vacía encima). Repite para
 *    bajarlo más.
 *  - Borde de abajo + Enter: línea nueva debajo, lista para escribir (sin entrar al bloque).
 *  - Escribir una letra: la línea nueva se crea con esa letra (arriba o abajo).
 *  - Supr o Retroceso: borra el bloque entero (en todas sus caras si está partido). Ctrl+Z lo devuelve.
 *  - Flechas: entrar al bloque o salir hacia el texto de al lado (o a la cara vecina). Esc: quitar.
 */

export const TIPOS_BLOQUE = new Set([
  'calcHoja',
  'calculadora',
  'codeBlock',
  'esquema',
  'figura',
  'video',
  'adjunto',
  'table',
  'indiceCuaderno',
  'protocolo',
  'repregunta',
  'blockquote',
])

type Lado = 'antes' | 'despues'
export type Borde = { pos: number; lado: Lado } | null
export const claveBorde = new PluginKey<Borde>('bordesBloque')

const esBloque = (n: PMNode | null | undefined): n is PMNode => !!n && TIPOS_BLOQUE.has(n.type.name)

/** Posición del bloque (hijo directo de la cara) que contiene la posición dada, o null. */
function bloqueDe(state: EditorState, pos: number): { pos: number; node: PMNode } | null {
  const $p = state.doc.resolve(Math.max(0, Math.min(pos, state.doc.content.size)))
  if ($p.depth < 1) {
    const n = state.doc.nodeAt(pos)
    return esBloque(n) ? { pos, node: n } : null
  }
  const n = $p.node(1)
  return esBloque(n) ? { pos: $p.before(1), node: n } : null
}

function ponerBorde(view: EditorView, pos: number, lado: Lado) {
  const n = view.state.doc.nodeAt(pos)
  if (!esBloque(n)) return
  const tr = view.state.tr.setMeta(claveBorde, { pos, lado })
  try {
    tr.setSelection(NodeSelection.create(tr.doc, pos))
  } catch {
    /* sin selección de nodo: igual queda el borde */
  }
  view.dispatch(tr.scrollIntoView())
  view.focus()
}

function quitarBorde(view: EditorView) {
  if (claveBorde.getState(view.state)) view.dispatch(view.state.tr.setMeta(claveBorde, null))
}

/** Borra el bloque y, si está partido entre caras, también sus otras partes. */
export function borrarBloque(view: EditorView, pos: number): boolean {
  const n = view.state.doc.nodeAt(pos)
  if (!n || !view.editable) return false
  const split = n.attrs.splitId as string | undefined
  const calcId = n.attrs.calcId as string | undefined
  if (split) {
    // las otras partes (sin historial), como al quitar la calculadora desde su botón
    for (const ed of todosLosEditores().values()) {
      if (ed.isDestroyed || ed.view === view) continue
      const doc = ed.state.doc
      const tr = ed.state.tr
      const borrar: [number, number][] = []
      doc.forEach((h, p) => {
        if (h.type === undefined || h.type.name !== n.type.name || h.attrs.splitId !== split) return
        if (calcId && h.attrs.calcId !== calcId) return
        borrar.push([p, p + h.nodeSize])
      })
      if (!borrar.length) continue
      for (const [a, b] of borrar.reverse()) tr.delete(a, b)
      if (!tr.doc.childCount) tr.insert(0, ed.schema.nodes.paragraph.create())
      ed.view.dispatch(tr.setMeta('addToHistory', false))
    }
  }
  const p = view.state.doc.nodeAt(pos) === n ? pos : -1
  if (p < 0) return false
  const tr = view.state.tr.setMeta(claveBorde, null).delete(p, p + n.nodeSize)
  if (!tr.doc.childCount) tr.insert(0, view.state.schema.nodes.paragraph.create())
  const $p = tr.doc.resolve(Math.min(p, tr.doc.content.size))
  const s = Selection.findFrom($p, -1, true) ?? Selection.findFrom($p, 1, true)
  if (s) tr.setSelection(s)
  view.dispatch(tr.scrollIntoView())
  getStore().avisar('Bloque borrado. Ctrl+Z lo devuelve.', 'info')
  return true
}

/** Línea vacía junto al bloque. «antes»: el bloque baja y el borde sigue arriba; «despues»: cursor en la línea. */
function lineaJunto(view: EditorView, b: { pos: number; lado: Lado }, texto = '') {
  const n = view.state.doc.nodeAt(b.pos)
  if (!n) return
  const par = view.state.schema.nodes.paragraph.create(null, texto ? view.state.schema.text(texto) : null)
  if (b.lado === 'antes') {
    const tr = view.state.tr.insert(b.pos, par)
    if (texto) {
      tr.setMeta(claveBorde, null).setSelection(TextSelection.create(tr.doc, b.pos + 1 + texto.length))
    } else {
      const nuevo = b.pos + par.nodeSize
      tr.setMeta(claveBorde, { pos: nuevo, lado: 'antes' })
      try {
        tr.setSelection(NodeSelection.create(tr.doc, nuevo))
      } catch {
        /* nada */
      }
    }
    view.dispatch(tr.scrollIntoView())
    return
  }
  const fin = b.pos + n.nodeSize
  const tr = view.state.tr.insert(fin, par).setMeta(claveBorde, null)
  tr.setSelection(TextSelection.create(tr.doc, fin + 1 + texto.length))
  view.dispatch(tr.scrollIntoView())
}

export const BordesBloque = Extension.create({
  name: 'bordesBloque',
  priority: 1100,
  addProseMirrorPlugins() {
    const editor = this.editor as Editor
    return [
      new Plugin<Borde>({
        key: claveBorde,
        state: {
          init: () => null,
          apply(tr, v) {
            const m = tr.getMeta(claveBorde) as Borde | undefined
            if (m !== undefined) return m
            if (!v) return v
            // cualquier otro movimiento del cursor (clic, flechas en el texto) quita el borde
            if (tr.selectionSet && !tr.docChanged) return null
            if (!tr.docChanged) return v
            const pos = tr.mapping.map(v.pos, 1)
            return esBloque(tr.doc.nodeAt(pos)) ? { pos, lado: v.lado } : null
          },
        },
        props: {
          decorations(state) {
            const b = claveBorde.getState(state)
            const n = b ? state.doc.nodeAt(b.pos) : null
            if (!b || !n) return null
            const donde = b.lado === 'antes' ? b.pos : b.pos + n.nodeSize
            const linea = Decoration.widget(
              donde,
              () => {
                const d = document.createElement('div')
                d.className = `cv-borde-cursor ${b.lado}`
                d.contentEditable = 'false'
                const s = document.createElement('span')
                s.textContent =
                  b.lado === 'antes'
                    ? 'Enter: bajar el bloque una línea · Supr o Retroceso: borrar el bloque · Esc: salir'
                    : 'Enter: línea nueva debajo · Supr o Retroceso: borrar el bloque · Esc: salir'
                d.append(s)
                return d
              },
              { side: b.lado === 'antes' ? -1 : 1, key: `borde-${b.lado}-${b.pos}`, ignoreSelection: true },
            )
            return DecorationSet.create(state.doc, [linea, Decoration.node(b.pos, b.pos + n.nodeSize, { class: `cv-borde-activo ${b.lado}` })])
          },
          handleKeyDown(view, e) {
            if (e.isComposing) return false
            const b = claveBorde.getState(view.state)
            const mod = e.ctrlKey || e.metaKey || e.altKey
            if (!b) return entrarAlBorde(view, e, editor)
            const n = view.state.doc.nodeAt(b.pos)
            if (!n) return false
            const fin = b.pos + n.nodeSize
            const k = e.key
            if (k === 'Escape') {
              quitarBorde(view)
              return true
            }
            if (k === 'Enter' && !mod && !e.shiftKey) {
              lineaJunto(view, b)
              return true
            }
            if ((k === 'Backspace' || k === 'Delete') && !mod) {
              borrarBloque(view, b.pos)
              return true
            }
            if (k.length === 1 && !mod) {
              e.preventDefault()
              lineaJunto(view, b, k)
              return true
            }
            const sube = k === 'ArrowUp' || k === 'ArrowLeft'
            const baja = k === 'ArrowDown' || k === 'ArrowRight'
            if ((!sube && !baja) || e.shiftKey || mod) return k === 'Tab'
            const atom = n.isAtom || n.isLeaf
            const fijar = (s: Selection | null) => {
              if (!s) return false
              view.dispatch(view.state.tr.setMeta(claveBorde, null).setSelection(s).scrollIntoView())
              return true
            }
            if (b.lado === 'antes') {
              if (sube) {
                const s = Selection.findFrom(view.state.doc.resolve(b.pos), -1, true)
                if (s && s.to <= b.pos) return fijar(s)
                quitarBorde(view)
                return pasarACara(editor, -1) || true
              }
              if (atom) {
                ponerBorde(view, b.pos, 'despues')
                return true
              }
              return fijar(Selection.findFrom(view.state.doc.resolve(b.pos + 1), 1, true))
            }
            if (baja) {
              const s = fin < view.state.doc.content.size ? Selection.findFrom(view.state.doc.resolve(fin), 1, true) : null
              if (s && s.from >= fin) return fijar(s)
              quitarBorde(view)
              return pasarACara(editor, 1) || true
            }
            if (atom) {
              ponerBorde(view, b.pos, 'antes')
              return true
            }
            return fijar(Selection.findFrom(view.state.doc.resolve(fin - 1), -1, true))
          },
        },
        view: (v) => new AsasBordes(v),
      }),
    ]
  },
})

/**
 * Flechas que salen de un bloque: si al lado no hay una línea de texto (el bloque está al inicio o al
 * final de la cara, o pegado a otro bloque), el cursor se queda primero en el borde.
 */
function entrarAlBorde(view: EditorView, e: KeyboardEvent, editor: Editor): boolean {
  void editor
  if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false
  const arriba = e.key === 'ArrowUp'
  const abajo = e.key === 'ArrowDown'
  if (!arriba && !abajo) return false
  const { state } = view
  const sel = state.selection
  const b = bloqueDe(state, sel.from)
  if (!b) return false
  const doc = state.doc
  const $b = doc.resolve(b.pos)
  const idx = $b.index(0)
  const vecino = arriba ? (idx > 0 ? doc.child(idx - 1) : null) : idx < doc.childCount - 1 ? doc.child(idx + 1) : null
  if (vecino && vecino.isTextblock) return false
  // el bloque entero seleccionado (imagen, esquema…)
  if (sel instanceof NodeSelection && sel.from === b.pos) {
    ponerBorde(view, b.pos, arriba ? 'antes' : 'despues')
    return true
  }
  // el cursor está en la primera (o última) línea del bloque
  if (sel instanceof TextSelection && sel.empty) {
    if (!view.endOfTextblock(arriba ? 'up' : 'down')) return false
    const $c = sel.$from
    const borde = arriba ? $c.before() : $c.after()
    const otra = Selection.findFrom(doc.resolve(borde), arriba ? -1 : 1, false)
    const fuera = !otra || (arriba ? otra.from < b.pos + 1 : otra.to > b.pos + b.node.nodeSize - 1)
    if (!fuera) return false
    ponerBorde(view, b.pos, arriba ? 'antes' : 'despues')
    return true
  }
  return false
}

type AsaTam = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
const ASAS_TAM: AsaTam[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const TITULOS_TAM: Record<AsaTam, string> = {
  n: 'Arrastra hacia arriba o abajo: letra más grande o más chica en todo el bloque',
  s: 'Arrastra hacia arriba o abajo: letra más grande o más chica en todo el bloque',
  e: 'Arrastra a los lados: más ancho o más angosto',
  w: 'Arrastra a los lados: más ancho o más angosto',
  ne: 'Arrastra la esquina: todo más grande o más chico (ancho y letra)',
  nw: 'Arrastra la esquina: todo más grande o más chico (ancho y letra)',
  se: 'Arrastra la esquina: todo más grande o más chico (ancho y letra)',
  sw: 'Arrastra la esquina: todo más grande o más chico (ancho y letra)',
}

/** Las franjas de arriba y de abajo que aparecen al pasar el mouse por un bloque. */
class AsasBordes {
  private capa: HTMLElement
  private arriba: HTMLElement
  private abajo: HTMLElement
  /** pastilla «⇔ Ancho y lugar» (abajo a la izquierda del bloque) */
  private lugar: HTMLButtonElement
  /** asa para arrastrar el bloque a otro lugar de la cara */
  private mano: HTMLElement
  /** asas para estirar o achicar: 4 esquinas y 4 lados */
  private tams: Record<AsaTam, HTMLElement>
  /** cartel con la medida mientras se estira, y guía de dónde va a quedar el bloque al moverlo */
  private cartel: HTMLElement
  private guia: HTMLElement
  private pos: number | null = null
  private ocultar: ReturnType<typeof setTimeout> | null = null
  private cont: HTMLElement | null

  constructor(private view: EditorView) {
    this.capa = document.createElement('div')
    this.capa.className = 'cv-asas-bloque'
    this.capa.contentEditable = 'false'
    this.arriba = this.asa('antes', 'Borde de arriba: clic y Enter baja el bloque una línea; Supr lo borra')
    this.abajo = this.asa('despues', 'Borde de abajo: clic y Enter agrega una línea debajo; Supr borra el bloque')
    this.lugar = document.createElement('button')
    this.lugar.type = 'button'
    this.lugar.className = 'cv-asa-caja'
    this.lugar.textContent = '⇔'
    this.lugar.title = 'Ancho y lugar: todo, 1/2, 1/3, 1/4…; a la izquierda, al centro o a la derecha; texto u otro bloque al costado; nota debajo'
    this.lugar.setAttribute('aria-label', 'Ancho y lugar del bloque')
    this.lugar.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
    })
    this.lugar.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (this.pos != null && this.view.editable) abrirMenuCaja(this.view, this.pos, this.lugar)
    })
    this.mano = document.createElement('div')
    this.mano.className = 'cv-asa cv-asa-mano'
    this.mano.textContent = '⠿'
    this.mano.title = 'Arrastra para mover el bloque: encima o debajo de una línea o de otro bloque, o a su izquierda o derecha (quedan lado a lado)'
    this.mano.addEventListener('pointerdown', (e) => this.arrastrar(e))
    this.tams = {} as Record<AsaTam, HTMLElement>
    for (const a of ASAS_TAM) {
      const t = document.createElement('div')
      t.className = `cv-asa cv-asa-tam ${a}`
      t.title = TITULOS_TAM[a]
      t.addEventListener('pointerdown', (e) => this.estirar(e, a))
      this.tams[a] = t
    }
    this.cartel = document.createElement('div')
    this.cartel.className = 'cv-asa-cartel'
    this.guia = document.createElement('div')
    this.guia.className = 'cv-mover-guia'
    this.capa.append(this.arriba, this.abajo, ...ASAS_TAM.map((a) => this.tams[a]), this.lugar, this.mano, this.cartel, this.guia)
    // la capa va en la hoja (no en el área del texto, que recorta lo que sale de ella): así la mano y
    // la pastilla pueden ir en el margen, a la izquierda del bloque, sin tapar su contenido
    this.cont = (view.dom.closest('.cv-pagina') as HTMLElement | null) ?? view.dom.parentElement
    this.cont?.appendChild(this.capa)
    view.dom.addEventListener('mousemove', this.mover)
    this.capa.addEventListener('mouseenter', this.quedarse)
    this.capa.addEventListener('mouseleave', this.salir)
    view.dom.addEventListener('mouseleave', this.salir)
  }

  private asa(lado: Lado, titulo: string) {
    const a = document.createElement('div')
    a.className = `cv-asa cv-asa-borde ${lado}`
    a.title = titulo
    const s = document.createElement('span')
    s.textContent = lado === 'antes' ? '↵ arriba' : '↵ abajo'
    a.append(s)
    a.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (this.pos != null && this.view.editable) ponerBorde(this.view, this.pos, lado)
    })
    return a
  }

  private quedarse = () => {
    if (this.ocultar) clearTimeout(this.ocultar)
    this.ocultar = null
  }

  private salir = () => {
    if (this.ocultar) clearTimeout(this.ocultar)
    this.ocultar = setTimeout(() => {
      this.capa.classList.remove('visible')
      this.pos = null
    }, 350)
  }

  private mover = (e: MouseEvent) => {
    if (!this.view.editable || e.buttons) return
    let el = e.target as HTMLElement | null
    while (el && el.parentElement !== this.view.dom) el = el.parentElement
    if (!el) return
    let pos = -1
    this.view.state.doc.forEach((n, p) => {
      if (pos >= 0 || this.view.nodeDOM(p) !== el) return
      if (TIPOS_BLOQUE.has(n.type.name)) pos = p
      else if (n.type.name === 'filaCentro' && n.childCount === 3) {
        // fila con texto a los dos lados: las asas son del bloque del centro (si el mouse está en él)
        const q = p + 1 + n.child(0).nodeSize + 1
        const interior = this.view.nodeDOM(q)
        if (interior instanceof HTMLElement && interior.contains(e.target as Node)) {
          pos = q
          el = interior
        }
      }
    })
    if (pos < 0 || !el) {
      if (this.pos != null) this.salir()
      return
    }
    this.quedarse()
    this.pos = pos
    this.ubicar(el)
  }

  private ubicar(el: HTMLElement) {
    if (!this.cont) return
    const rc = this.cont.getBoundingClientRect()
    const esc = rc.width / (this.cont.offsetWidth || 1) || 1
    const r = el.getBoundingClientRect()
    const top = (r.top - rc.top) / esc
    const alto = r.height / esc
    const left = (r.left - rc.left) / esc
    const ancho = r.width / esc
    for (const a of [this.arriba, this.abajo]) {
      a.style.left = `${left}px`
      a.style.width = `${ancho}px`
    }
    this.arriba.style.top = `${top - 9}px`
    this.abajo.style.top = `${top + alto + 1}px`
    const n = this.pos != null ? this.view.state.doc.nodeAt(this.pos) : null
    const enFila = this.pos != null && this.view.state.doc.resolve(this.pos).depth > 0
    // (en un bloque partido, el cambio llega también a sus otras partes)
    this.lugar.hidden = !tieneCaja(n) || enFila
    this.arriba.hidden = enFila
    this.abajo.hidden = enFila
    // sobre el borde de arriba del bloque, a la izquierda; si el bloque es alto y su parte de arriba
    // no se ve, baja con la vista (siempre a la mano, sin ir hasta el borde)
    // la mano ⠿ y la pastilla ⇔ van a la izquierda del bloque, fuera de él (en el margen), una debajo
    // de la otra, para no tapar su contenido (antes la pastilla tapaba la primera celda de una tabla)
    const visibleArriba = (Math.max(r.top, 8) - rc.top) / esc
    const y = Math.max(top, Math.min(visibleArriba, top + alto - 48))
    this.mano.hidden = !tieneCaja(n) || !!n?.attrs.splitId
    this.mano.style.left = `${left - 30}px`
    this.mano.style.top = `${y}px`
    this.lugar.style.left = `${left - 30}px`
    this.lugar.style.top = `${this.mano.hidden ? y : y + 26}px`
    // asas de tamaño: en las esquinas y en el medio de cada lado (la imagen y la calculadora tienen las suyas)
    const conTam = !!n && TIPOS_ESTILO.includes(n.type.name) && n.type.name !== 'figura'
    const conLetra = conTam && !SIN_LETRA.has(n!.type.name)
    const xs = { w: left, e: left + ancho, c: left + ancho / 2 }
    const ys = { n: top, s: top + alto, c: top + alto / 2 }
    for (const a of ASAS_TAM) {
      const t = this.tams[a]
      t.hidden = !conTam || ((a === 'n' || a === 's') && !conLetra)
      const x = a.includes('w') ? xs.w : a.includes('e') ? xs.e : xs.c
      const yy = a.includes('n') ? ys.n : a.includes('s') ? ys.s : ys.c
      t.style.left = `${x}px`
      t.style.top = `${yy}px`
    }
    this.capa.classList.add('visible')
  }

  /** Coordenadas de pantalla → de la capa (la cara puede estar con zoom). */
  private aCapa(x: number, y: number) {
    const rc = this.cont!.getBoundingClientRect()
    const esc = rc.width / (this.cont!.offsetWidth || 1) || 1
    return { x: (x - rc.left) / esc, y: (y - rc.top) / esc, esc }
  }

  /**
   * Estirar o achicar desde una esquina o un lado. Los lados izquierdo y derecho cambian el ancho; arriba
   * y abajo, la letra de todo el bloque; las esquinas, las dos cosas en la misma proporción (como la
   * calculadora). Mientras se arrastra se ve la medida; al soltar se guarda (Ctrl+Z lo deshace).
   */
  private estirar(e: PointerEvent, asa: AsaTam) {
    if (this.pos == null || !this.view.editable || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const view = this.view
    const pos = this.pos
    const n = view.state.doc.nodeAt(pos)
    const el = view.nodeDOM(pos)
    if (!n || !(el instanceof HTMLElement)) return
    const dom = view.dom as HTMLElement
    const cs = getComputedStyle(dom)
    const rc = dom.getBoundingClientRect()
    const esc = rc.width / (dom.offsetWidth || 1) || 1
    const anchoCara = (dom.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) * esc
    const r0 = el.getBoundingClientRect()
    // el bloque del centro de una fila con texto a los dos lados: su ancho es el de la columna del medio
    const f = filaDe(view.state.doc, pos)
    const fila = f && f.bloque === pos ? f : null
    const elFila = fila ? view.nodeDOM(fila.fila) : null
    const c0 = fila ? { ancho: Number(fila.nodo.attrs.ancho) || 50, lugar: 'centro' as const, costado: false } : cajaDe(n)
    const l0 = estiloDe(n).letra ?? 100
    const conLetra = !SIN_LETRA.has(n.type.name)
    const centro = c0.lugar === 'centro' && c0.ancho < 100
    const min = fila ? ANCHO_CENTRO_MIN : anchoMinimo(n)
    const max = fila ? ANCHO_CENTRO_MAX : 100
    const x0 = e.clientX
    const y0 = e.clientY
    let ancho = c0.ancho
    let letra = l0
    const estAncho = el.style.width
    const estLetra = el.style.fontSize
    // tabla que se adapta a su marco: mientras se arrastra, sus columnas ya toman el ancho nuevo
    const tablaEl = n.type.name === 'table' && n.attrs.ajusteTabla !== 'cortar' ? (el.querySelector(':scope > table') as HTMLElement | null) : null
    const cols = tablaEl ? (Array.from(tablaEl.querySelectorAll(':scope > colgroup > col')) as HTMLElement[]) : []
    const anchos0 = tablaEl ? anchosColumnas(view, pos) : []
    const total0 = anchos0.reduce((a, b) => a + b, 0)
    const estCols = cols.map((c) => c.style.width)
    const estTabla = tablaEl ? [tablaEl.style.width, tablaEl.style.minWidth] : []
    const previaTabla = () => {
      if (!tablaEl || !total0) return
      const meta = (ancho / 100) * (anchoCara / esc) - (c0.costado ? 12 : 0)
      let suma = 0
      cols.forEach((c, i) => {
        const w = Math.max(36, Math.round((anchos0[i] || 100) * (meta / total0)))
        c.style.width = `${w}px`
        suma += w
      })
      tablaEl.style.width = `${suma}px`
      tablaEl.style.minWidth = ''
    }
    this.capa.classList.add('estirando')
    const mover = (ev: PointerEvent) => {
      const dx = ev.clientX - x0
      const dy = ev.clientY - y0
      const k = centro ? 2 : 1
      const w = asa.includes('e') ? r0.width + k * dx : asa.includes('w') ? r0.width - k * dx : r0.width
      const h = asa.includes('s') ? r0.height + dy : asa.includes('n') ? r0.height - dy : r0.height
      const rh = Math.max(0.1, w / r0.width)
      const rv = Math.max(0.1, h / r0.height)
      if (asa === 'e' || asa === 'w') {
        ancho = (w / anchoCara) * 100
      } else if (asa === 'n' || asa === 's') {
        letra = l0 * rv
      } else {
        const f = conLetra && Math.abs(rv - 1) > Math.abs(rh - 1) ? rv : rh
        ancho = c0.ancho * f
        if (conLetra) letra = l0 * f
      }
      ancho = Math.round(Math.max(min, Math.min(max, ancho)))
      letra = Math.round(Math.max(LETRA_MIN, Math.min(LETRA_MAX, letra)) / 5) * 5
      if (elFila instanceof HTMLElement) elFila.style.setProperty('--fila-centro', `${ancho}%`)
      else el.style.width = ancho < 100 ? `${ancho}%` : ''
      el.style.fontSize = conLetra && letra !== 100 ? `${letra}%` : ''
      previaTabla()
      const p = this.aCapa(ev.clientX, ev.clientY)
      this.cartel.textContent = conLetra && asa !== 'e' && asa !== 'w' ? `${ancho} % · letra ${letra} %` : `${ancho} % del ancho`
      this.cartel.style.left = `${p.x + 14}px`
      this.cartel.style.top = `${p.y + 14}px`
      this.cartel.classList.add('visible')
    }
    const soltar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      this.capa.classList.remove('estirando')
      this.cartel.classList.remove('visible')
      el.style.width = estAncho
      el.style.fontSize = estLetra
      cols.forEach((c, i) => (c.style.width = estCols[i]))
      if (tablaEl) [tablaEl.style.width, tablaEl.style.minWidth] = estTabla
      if (elFila instanceof HTMLElement) elFila.style.removeProperty('--fila-centro')
      if (view.state.doc.nodeAt(pos) !== n) return
      let nueva: number | null = pos
      // de todo el ancho a más angosto: se puede escribir al costado (por defecto, José 13 dic 2026)
      if (ancho !== c0.ancho) nueva = fila ? (anchoFila(view, pos, ancho), pos) : ponerCaja(view, pos, c0.ancho >= 100 && ancho < 100 ? { ancho, costado: true } : { ancho })
      if (conLetra && letra !== l0 && nueva != null) ponerEstilo(view, nueva, { letra })
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  }

  /**
   * Mover el bloque arrastrando la mano ⠿: una guía muestra dónde va a quedar (encima o debajo de una
   * línea o de un bloque, o a la izquierda o la derecha de otro bloque). Al soltar se mueve; Esc cancela.
   */
  private arrastrar(e: PointerEvent) {
    if (this.pos == null || !this.view.editable || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const view = this.view
    // en una fila con texto a los dos lados se mueve la fila entera
    const f = filaDe(view.state.doc, this.pos)
    const pos = f ? f.fila : this.pos
    const n = view.state.doc.nodeAt(pos)
    const el = view.nodeDOM(pos)
    if (!n || !(el instanceof HTMLElement)) return
    const espacio = (view.dom as HTMLElement).closest('.cv-espacio') as HTMLElement | null
    let destino: { pos: number; donde: Destino } | null = null
    let ultimo = { x: e.clientX, y: e.clientY }
    let rueda: ReturnType<typeof setInterval> | null = null
    el.classList.add('cv-moviendo')
    this.capa.classList.add('moviendo')
    const NOMBRE: Record<Destino, string> = { encima: 'Encima', debajo: 'Debajo', izquierda: 'A la izquierda', derecha: 'A la derecha' }
    const buscar = (x: number, y: number) => {
      destino = null
      this.guia.classList.remove('visible')
      let t = document.elementFromPoint(x, y) as HTMLElement | null
      if (!t || !view.dom.contains(t)) return
      while (t && t.parentElement !== view.dom) t = t.parentElement
      if (!t) return
      let p = -1
      let h: PMNode | null = null
      view.state.doc.forEach((c, q) => {
        if (p < 0 && view.nodeDOM(q) === t) {
          p = q
          h = c
        }
      })
      if (p < 0 || !h) return
      const hijo = h as PMNode
      if (p === pos) return
      // la nota del propio bloque no cuenta
      if (p === pos + n.nodeSize && hijo.type.name === 'paragraph' && hijo.attrs.nota) return
      const r = t.getBoundingClientRect()
      let donde: Destino
      if (!esLinea(hijo) && tieneCaja(hijo) && !hijo.attrs.splitId && x < r.left + r.width * 0.25) donde = 'izquierda'
      else if (!esLinea(hijo) && tieneCaja(hijo) && !hijo.attrs.splitId && x > r.right - r.width * 0.25) donde = 'derecha'
      else donde = y < r.top + r.height / 2 ? 'encima' : 'debajo'
      destino = { pos: p, donde }
      const a = this.aCapa(r.left, r.top)
      const z = this.aCapa(r.right, r.bottom)
      const g = this.guia.style
      if (donde === 'izquierda' || donde === 'derecha') {
        g.left = `${(donde === 'izquierda' ? a.x : z.x) - 2}px`
        g.top = `${a.y}px`
        g.width = '4px'
        g.height = `${z.y - a.y}px`
      } else {
        g.left = `${a.x}px`
        g.top = `${(donde === 'encima' ? a.y : z.y) - 2}px`
        g.width = `${z.x - a.x}px`
        g.height = '4px'
      }
      this.guia.dataset.texto = NOMBRE[donde]
      this.guia.classList.add('visible')
    }
    const mover = (ev: PointerEvent) => {
      ultimo = { x: ev.clientX, y: ev.clientY }
      buscar(ev.clientX, ev.clientY)
    }
    // cerca del borde de arriba o de abajo, la vista se desplaza sola
    if (espacio) {
      rueda = setInterval(() => {
        const r = espacio.getBoundingClientRect()
        const d = ultimo.y < r.top + 50 ? -14 : ultimo.y > r.bottom - 50 ? 14 : 0
        if (d) {
          espacio.scrollTop += d
          buscar(ultimo.x, ultimo.y)
        }
      }, 30)
    }
    const terminar = (hacer: boolean) => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('keydown', tecla, true)
      if (rueda) clearInterval(rueda)
      el.classList.remove('cv-moviendo')
      this.capa.classList.remove('moviendo')
      this.guia.classList.remove('visible')
      const d = destino as { pos: number; donde: Destino } | null
      if (hacer && d && view.state.doc.nodeAt(pos) === n) {
        llevarBloque(view, pos, d.pos, d.donde)
        view.focus()
      }
    }
    const soltar = () => terminar(true)
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        ev.stopPropagation()
        terminar(false)
      }
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('keydown', tecla, true)
  }

  update() {
    if (!this.view.editable) this.capa.classList.remove('visible')
  }

  destroy() {
    this.view.dom.removeEventListener('mousemove', this.mover)
    this.view.dom.removeEventListener('mouseleave', this.salir)
    if (this.ocultar) clearTimeout(this.ocultar)
    this.capa.remove()
  }
}

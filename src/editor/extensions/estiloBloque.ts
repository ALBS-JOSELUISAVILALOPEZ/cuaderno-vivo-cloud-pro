import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { todosLosEditores } from '../registro'
import { ponerAtributos } from '../atributosNodo'
import { FUENTES, pilaFuente } from '../../lib/paper'

/**
 * Estilo de un bloque (José, 2 dic 2026: «botón Estilo en protocolo, código, esquema, índice, plantillas»):
 * tamaño de la letra (A− / A+), fuente, color de la letra, fondo, borde, esquinas redondeadas y espacio
 * interior. Es un atributo más del bloque (`estilo`), así que se guarda, se copia, se exporta y Ctrl+Z
 * lo deshace. La calculadora tiene el suyo propio, con más detalle.
 */

export const TIPOS_ESTILO = ['codeBlock', 'table', 'esquema', 'figura', 'video', 'adjunto', 'protocolo', 'repregunta', 'blockquote', 'indiceCuaderno']

/** Bloques donde el tamaño de la letra no tiene sentido (son dibujos o archivos). */
export const SIN_LETRA = new Set(['esquema', 'figura', 'video', 'adjunto'])

export interface EstiloBloque {
  /** % del tamaño de la letra de la cara (60 a 250) */
  letra?: number
  fuente?: string
  color?: string
  fondo?: string
  borde?: string
  /** grosor del borde en px (0 = sin borde) */
  grosor?: number
  /** esquinas redondeadas en px */
  redondeo?: number
  /** espacio interior en px */
  relleno?: number
}

export const LETRA_MIN = 60
export const LETRA_MAX = 250
export const PASO_LETRA = 10

const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i
const color = (v: unknown) => (typeof v === 'string' && COLOR.test(v.trim()) ? v.trim() : undefined)
const numero = (v: unknown, min: number, max: number) => {
  const n = Number(v)
  return v == null || v === '' || !Number.isFinite(n) ? undefined : Math.max(min, Math.min(max, Math.round(n)))
}

/** Estilo válido o null (sin estilo propio). Ignora valores raros pegados de afuera. */
export function estiloSano(v: unknown): EstiloBloque | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const e: EstiloBloque = {}
  const letra = numero(o.letra, LETRA_MIN, LETRA_MAX)
  if (letra != null && letra !== 100) e.letra = letra
  if (typeof o.fuente === 'string' && FUENTES.includes(o.fuente)) e.fuente = o.fuente
  const c = color(o.color)
  if (c) e.color = c
  const f = color(o.fondo)
  if (f) e.fondo = f
  const b = color(o.borde)
  if (b) e.borde = b
  const g = numero(o.grosor, 0, 8)
  if (g != null) e.grosor = g
  const r = numero(o.redondeo, 0, 30)
  if (r != null) e.redondeo = r
  const p = numero(o.relleno, 0, 40)
  if (p != null) e.relleno = p
  return Object.keys(e).length ? e : null
}

export const estiloDe = (n: PMNode | null | undefined): EstiloBloque => (n && estiloSano(n.attrs.estilo)) || {}

export const tieneEstilo = (n: PMNode | null | undefined): n is PMNode => !!n && TIPOS_ESTILO.includes(n.type.name)

/** CSS del estilo (en el editor y al exportar). */
export function cssEstilo(e: EstiloBloque | null): string {
  if (!e) return ''
  const s: string[] = []
  if (e.letra) s.push(`--bloque-letra: ${e.letra / 100}`, `font-size: ${e.letra}%`)
  if (e.fuente) s.push(`--bloque-fuente: ${pilaFuente(e.fuente)}`, `font-family: ${pilaFuente(e.fuente)}`)
  if (e.color) s.push(`color: ${e.color}`)
  if (e.fondo) s.push(`background-color: ${e.fondo}`)
  if (e.grosor === 0) s.push('border: none')
  else if (e.grosor != null || e.borde) s.push(`border: ${e.grosor ?? 1}px solid ${e.borde ?? '#94a3b8'}`)
  if (e.redondeo != null) s.push(`border-radius: ${e.redondeo}px`)
  if (e.relleno != null) s.push(`padding: ${e.relleno}px`)
  return s.join('; ')
}

/** Cambia el estilo de un bloque (null = volver al de siempre), también en sus otras partes si está partido. */
export function ponerEstilo(view: EditorView, pos: number, cambio: Partial<EstiloBloque> | null): boolean {
  const n = view.state.doc.nodeAt(pos)
  if (!tieneEstilo(n) || !view.editable) return false
  const sig = cambio === null ? null : estiloSano({ ...estiloDe(n), ...cambio })
  const tr = ponerAtributos(view.state.tr, pos, { estilo: sig })
  if (!tr.docChanged) return false
  view.dispatch(tr)
  const split = n.attrs.splitId as string | null
  if (split) {
    for (const ed of todosLosEditores().values()) {
      if (ed.isDestroyed || ed.view === view) continue
      const t2 = ed.state.tr
      ed.state.doc.forEach((h, p) => {
        if (h.type.name === n.type.name && h.attrs.splitId === split) ponerAtributos(t2, p, { estilo: sig })
      })
      if (t2.docChanged) ed.view.dispatch(t2.setMeta('addToHistory', false))
    }
  }
  return true
}

/** A− / A+: cambia la letra del bloque en pasos de 10 %. */
export function cambiarLetra(view: EditorView, pos: number, paso: number): boolean {
  const n = view.state.doc.nodeAt(pos)
  if (!tieneEstilo(n) || SIN_LETRA.has(n.type.name)) return false
  const actual = estiloDe(n).letra ?? 100
  const letra = Math.max(LETRA_MIN, Math.min(LETRA_MAX, actual + paso))
  if (letra === actual) return false
  return ponerEstilo(view, pos, { letra })
}

const claveEstilo = new PluginKey<DecorationSet>('estiloBloque')

function decorar(state: EditorState): DecorationSet {
  const decos: Decoration[] = []
  const poner = (n: PMNode, pos: number) => {
    if (!tieneEstilo(n)) return
    const css = cssEstilo(estiloSano(n.attrs.estilo))
    if (css) decos.push(Decoration.node(pos, pos + n.nodeSize, { class: 'cv-con-estilo', style: css }))
  }
  state.doc.forEach((n, pos) => {
    poner(n, pos)
    // el bloque del centro de una fila con texto a los dos lados
    if (n.type.name === 'filaCentro' && n.childCount === 3 && n.child(1).firstChild) poner(n.child(1).firstChild!, pos + 1 + n.child(0).nodeSize + 1)
  })
  return DecorationSet.create(state.doc, decos)
}

export const EstiloDeBloque = Extension.create({
  name: 'estiloBloque',

  addGlobalAttributes() {
    return [
      {
        types: TIPOS_ESTILO,
        attributes: {
          estilo: {
            default: null,
            keepOnSplit: true,
            parseHTML: (el) => {
              const t = el.getAttribute('data-estilo')
              if (!t) return null
              try {
                return estiloSano(JSON.parse(t))
              } catch {
                return null
              }
            },
            renderHTML: (a) => {
              const e = estiloSano(a.estilo)
              return e ? { 'data-estilo': JSON.stringify(e), style: cssEstilo(e) } : {}
            },
          },
        },
      },
    ]
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: claveEstilo,
        state: {
          init: (_, state) => decorar(state),
          apply: (tr, v, _old, state) => (tr.docChanged ? decorar(state) : v),
        },
        props: { decorations: (state) => claveEstilo.getState(state) },
      }),
    ]
  },
})

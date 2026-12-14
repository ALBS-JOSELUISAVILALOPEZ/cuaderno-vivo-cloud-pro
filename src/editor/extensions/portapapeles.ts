import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model'
import { ATTRS_FORMATO_PARRAFO } from './atributos'
import { esMarcadorImagen, srcReal } from '../../lib/imagenVacia'

const LISTAS = new Set(['bulletList', 'orderedList', 'taskList'])
const FILAS = new Set(['tableRow'])
const CELDAS = new Set(['tableCell', 'tableHeader'])

/** Texto de un nodo en línea: saltos de línea donde haya saltos manuales. */
function enLinea(n: PMNode): string {
  if (n.isText) return n.text ?? ''
  if (n.type.name === 'hardBreak') return '\n'
  return n.type.spec.leafText?.(n) ?? ''
}

/** Todo el texto de un nodo en una sola línea (para las celdas de tabla). */
function plano(n: PMNode): string {
  if (n.isInline) return enLinea(n).replace(/\n/g, ' ')
  const partes: string[] = []
  n.forEach((c) => {
    const t = plano(c).trim()
    if (t) partes.push(t)
  })
  return partes.join(' ')
}

/**
 * Texto plano de lo copiado, compacto: una línea por párrafo o subtítulo (sin las
 * líneas en blanco dobles que salían entre las partes del protocolo), las filas de
 * tabla con tabuladores entre celdas (se pegan bien en Excel) y las listas con su viñeta.
 */
export function textoPlano(frag: Fragment): string {
  const lineas: string[] = []
  let linea: string | null = null
  const cerrar = () => {
    if (linea !== null) lineas.push(linea)
    linea = null
  }
  const bloque = (n: PMNode, sangria: string, marca: string) => {
    if (n.isInline) {
      linea = (linea ?? sangria + marca) + enLinea(n)
      return
    }
    cerrar()
    const t = n.type.name
    if (n.isTextblock) {
      let s = ''
      n.forEach((c) => (s += enLinea(c)))
      lineas.push(sangria + marca + s)
      return
    }
    if (FILAS.has(t)) {
      const celdas: string[] = []
      n.forEach((c) => celdas.push(plano(c)))
      lineas.push(sangria + celdas.join('\t'))
      return
    }
    if (CELDAS.has(t)) {
      lineas.push(sangria + plano(n))
      return
    }
    if (LISTAS.has(t)) {
      let i = Number(n.attrs.start ?? 1) || 1
      n.forEach((item) => {
        const m = t === 'orderedList' ? `${i++}. ` : t === 'taskList' ? (item.attrs.checked ? '[x] ' : '[ ] ') : '• '
        let primero = true
        item.forEach((c) => {
          bloque(c, LISTAS.has(c.type.name) ? sangria + '  ' : sangria, primero ? marca + m : marca ? ' '.repeat(marca.length + m.length) : ' '.repeat(m.length))
          primero = false
        })
      })
      return
    }
    if (t === 'figura') {
      const leyenda = String(n.attrs.leyenda || n.attrs.alt || '').trim()
      if (leyenda) lineas.push(sangria + leyenda)
      return
    }
    if (n.isLeaf) {
      const lt = n.type.spec.leafText?.(n)
      if (lt) lineas.push(sangria + lt)
      return
    }
    let primero = true
    n.forEach((c) => {
      bloque(c, sangria, primero ? marca : marca ? ' '.repeat(marca.length) : '')
      primero = false
    })
  }
  frag.forEach((n) => bloque(n, '', ''))
  cerrar()
  return lineas
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '')
}

// ───────────────────────── Pegar desde afuera ─────────────────────────

/** Atributos internos del paginado: un trozo pegado nunca es «la mitad de un bloque partido». */
const ATTRS_PAGINA = ['splitId', 'continuacion', 'flujo']

/** Quita las marcas del paginado de todo lo pegado (si no, el trozo pegado queda «unido» a otro bloque). */
export function sinMarcasDePagina(frag: Fragment): Fragment {
  let cambio = false
  const hijos: PMNode[] = []
  frag.forEach((n) => {
    if (n.isText) return void hijos.push(n)
    const contenido = sinMarcasDePagina(n.content)
    const sucio = ATTRS_PAGINA.some((k) => n.attrs[k] != null && n.attrs[k] !== false)
    if (!sucio && contenido === n.content) return void hijos.push(n)
    cambio = true
    const attrs = { ...n.attrs }
    for (const k of ATTRS_PAGINA) if (k in attrs) attrs[k] = null
    hijos.push(n.type.create(attrs, contenido, n.marks))
  })
  return cambio ? Fragment.fromArray(hijos) : frag
}

type RGBA = [number, number, number, number]
function leerColor(v: string): RGBA | null {
  const t = v.trim().toLowerCase()
  if (t === 'transparent') return [0, 0, 0, 0]
  if (t === 'black') return [0, 0, 0, 1]
  if (t === 'white') return [255, 255, 255, 1]
  let m = /^#([0-9a-f]{3,8})$/.exec(t)
  if (m) {
    let h = m[1]
    if (h.length <= 4) h = [...h].map((x) => x + x).join('')
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1]
  }
  m = /^rgba?\(([^)]+)\)$/.exec(t)
  if (!m) return null
  const partes = m[1].split(/[\s,/]+/).filter(Boolean)
  const canal = (x: string) => (x.endsWith('%') ? parseFloat(x) * 2.55 : parseFloat(x))
  const [r, g, b] = partes.slice(0, 3).map(canal)
  if (partes.length < 3 || ![r, g, b].every(Number.isFinite)) return null
  const a = partes[3] === undefined ? 1 : partes[3].endsWith('%') ? parseFloat(partes[3]) / 100 : parseFloat(partes[3])
  return [r, g, b, Number.isFinite(a) ? a : 1]
}
/** Color de letra «normal» de la página de origen (negro, gris oscuro o blanco): se deja el del cuaderno. */
const letraNeutra = (c: RGBA) => c[3] === 0 || Math.max(c[0], c[1], c[2]) < 90 || Math.min(c[0], c[1], c[2]) > 200
/** Fondo de la página de origen (blanco, crema, gris claro, oscuro o transparente): no se trae. */
const fondoNeutro = (c: RGBA) => c[3] < 0.2 || Math.min(c[0], c[1], c[2]) > 225 || Math.max(c[0], c[1], c[2]) < 60

/** De los estilos de lo pegado solo se queda con lo que es formato del texto. */
const ESTILOS_QUE_QUEDAN = ['font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'vertical-align', 'text-align', 'color', 'background-color', 'background']

/**
 * Limpia el HTML que viene de otra página, de Word o de un PDF antes de pegarlo. Las páginas traen
 * interlineados, márgenes negativos, posiciones, tamaños y fondos blancos pensados para su diseño:
 * en la hoja hacían líneas montadas o tapadas que luego no se podían seleccionar. Se queda solo el
 * formato del texto (negrita, cursiva, subrayado, colores de verdad, alineación); el resto lo pone el cuaderno.
 * Lo copiado dentro de la app (marcado por ProseMirror con data-pm-slice) se pega tal cual.
 */
export function limpiarHtmlPegado(html: string): string {
  if (/data-pm-slice/.test(html) || typeof DOMParser === 'undefined') return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const cuerpo = doc.body
  if (!cuerpo) return html
  // lo que no es texto: estilos, scripts, íconos, botones de la página («Copiar código»…), cosas ocultas
  cuerpo.querySelectorAll('script, style, meta, link, title, noscript, template, iframe, object, svg, button, input, select, textarea, [aria-hidden="true"], [hidden]').forEach((e) => e.remove())
  // imágenes de carga diferida: se toma la foto real; si solo hay un marcador vacío, no se pega (dejaba un espacio en blanco)
  for (const img of Array.from(cuerpo.querySelectorAll('img'))) {
    if (!esMarcadorImagen(img.getAttribute('src'))) continue
    const real = srcReal(img)
    if (real) img.setAttribute('src', real)
    else img.remove()
  }
  for (const el of Array.from(cuerpo.querySelectorAll<HTMLElement>('*'))) {
    const st = el.style
    if (st && (st.display === 'none' || st.visibility === 'hidden' || st.fontSize === '0px' || st.fontSize === '0')) {
      el.remove()
      continue
    }
    if (st && st.length) {
      const quedan: string[] = []
      for (const prop of ESTILOS_QUE_QUEDAN) {
        const v = st.getPropertyValue(prop).trim()
        if (!v) continue
        if (prop === 'background') {
          // solo si es un color simple (los fondos con imágenes o degradados no se traen)
          const c = leerColor(v)
          if (c && !fondoNeutro(c) && !st.getPropertyValue('background-color')) quedan.push(`background-color: ${v}`)
          continue
        }
        if (prop === 'color') {
          const c = leerColor(v)
          if (!c || letraNeutra(c)) continue
        }
        if (prop === 'background-color') {
          const c = leerColor(v)
          if (!c || fondoNeutro(c)) continue
        }
        if (prop === 'text-align' && !['left', 'center', 'right', 'justify'].includes(v)) continue
        if (prop === 'vertical-align' && !['sub', 'super'].includes(v)) continue
        quedan.push(`${prop}: ${v}`)
      }
      if (quedan.length) el.setAttribute('style', quedan.join('; '))
      else el.removeAttribute('style')
    }
    for (const a of ['contenteditable', 'draggable', 'data-split', 'data-continuacion', 'data-flujo', 'id', 'width', 'height']) el.removeAttribute(a)
  }
  return cuerpo.innerHTML
}

// ───────────────────────── Trozos de un protocolo ─────────────────────────

/** Recuadros que solo tienen sentido enteros: un trozo suyo se pega como texto suelto. */
const RECUADROS = new Set(['protocolo', 'protocoloParte', 'repregunta'])
/** Subtítulos de esos recuadros: sueltos pasan a ser párrafos con el mismo texto. */
const SUBTITULOS = new Set(['protocoloTitulo', 'protocoloGrupo', 'protocoloRotulo', 'repreguntaTitulo'])

function comoParrafo(n: PMNode): PMNode {
  const par = n.type.schema.nodes.paragraph
  return SUBTITULOS.has(n.type.name) && par ? par.create(null, n.content) : n
}

/** Pone el contenido de un recuadro en su lugar (los subtítulos como párrafos). */
function abrir(n: PMNode): PMNode[] {
  const hijos: PMNode[] = []
  n.forEach((h) => hijos.push(comoParrafo(h)))
  return hijos
}

/**
 * Al cortar o copiar un trozo de un protocolo (unas líneas de una parte, o de una parte a otra), lo copiado lleva
 * «abierto» el recuadro del protocolo y la parte. Al pegarlo, el editor rehacía ese recuadro y salía un protocolo
 * dentro de otro (José, 13 dic 2026). Aquí se quitan los recuadros de los bordes abiertos y las partes sueltas:
 * queda el texto. Un protocolo copiado entero (cerrado) se pega entero.
 */
export function aplanarRecuadros(slice: Slice): Slice {
  let frag = slice.content
  let { openStart, openEnd } = slice
  for (let vueltas = 0; vueltas < 8; vueltas++) {
    const hijos: PMNode[] = []
    frag.forEach((n) => hijos.push(n))
    if (!hijos.length) break
    const ultimo = hijos.length - 1
    let cambio = false
    const nuevos: PMNode[] = []
    hijos.forEach((n, i) => {
      const t = n.type.name
      const bordeIni = i === 0 && openStart > 0
      const bordeFin = i === ultimo && openEnd > 0
      if (RECUADROS.has(t) && (t === 'protocoloParte' || bordeIni || bordeFin)) {
        nuevos.push(...abrir(n))
        cambio = true
        if (i === 0 && openStart > 0) openStart--
        if (i === ultimo && openEnd > 0) openEnd--
      } else if (SUBTITULOS.has(t)) {
        nuevos.push(comoParrafo(n))
        cambio = true
      } else nuevos.push(n)
    })
    if (!cambio) break
    frag = Fragment.fromArray(nuevos)
  }
  return frag === slice.content ? slice : new Slice(frag, openStart, openEnd)
}

/** Pegar: limpia lo de afuera y quita las marcas del paginado. */
export const PegarLimpio = Extension.create({
  name: 'pegarLimpio',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('pegarLimpio'),
        props: {
          transformPastedHTML: (html) => limpiarHtmlPegado(html),
          // texto sin formato (Ctrl+Shift+V, o lo copiado de un bloc de notas): toma el formato del lugar donde
          // se pega (tamaño, interlineado, espacios de la celda o del párrafo), como «Mantener solo texto» de Word
          clipboardTextParser: (text, $context, _plano, view) => {
            if ($context.parent.type.spec.code) return undefined as unknown as Slice
            const schema = view.state.schema
            const par = schema.nodes.paragraph
            const tb = $context.parent
            const attrs: Record<string, unknown> = {}
            if (tb.isTextblock) for (const k of ATTRS_FORMATO_PARRAFO) if (k in tb.attrs && k in par.spec.attrs!) attrs[k] = tb.attrs[k]
            const marcas = (view.state.storedMarks ?? $context.marks()).filter((m) => m.type.name !== 'link')
            const lineas = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n')
            const nodos = lineas.map((l) => par.create(attrs, l ? schema.text(l, marcas) : null))
            return new Slice(Fragment.fromArray(nodos), 1, 1)
          },
          transformPasted: (slice) => {
            const c = sinMarcasDePagina(slice.content)
            return aplanarRecuadros(c === slice.content ? slice : new Slice(c, slice.openStart, slice.openEnd))
          },
        },
      }),
    ]
  },
})

/** Copiar como texto plano (al pegar en un chat, Bloc de notas o Excel). */
export const TextoPlanoCompacto = Extension.create({
  name: 'textoPlanoCompacto',
  // va antes que el serializador de TipTap, que separa cada bloque con una línea en blanco
  priority: 1000,
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('textoPlanoCompacto'),
        props: { clipboardTextSerializer: (slice) => textoPlano(slice.content) },
      }),
    ]
  },
})

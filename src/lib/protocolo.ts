import type { JSONContent } from '@tiptap/core'

/** Protocolo oficial de 6 partes (texto de José, sin agregar partes). */
export const PARTES_PROTOCOLO = [
  { num: '1.1', icono: '💡', titulo: 'Explicación sencilla + ejemplo cotidiano' },
  { num: '1.2', icono: '🍒', titulo: 'La cereza del pastel' },
  { num: '2', icono: '📐', titulo: 'Explicación técnica' },
  { num: '3', icono: '📝', titulo: 'Anotaciones y matices' },
  { num: '4', icono: '✏️', titulo: 'Subrayado (frase clave en tus palabras)' },
  { num: '5', icono: '🛠️', titulo: 'Matriz de Implementación' },
  { num: '6', icono: '❓', titulo: 'Pregunta de cierre' },
] as const

export type NumParte = (typeof PARTES_PROTOCOLO)[number]['num']

export const DIMENSIONES_MATRIZ = ['Excel', 'Oracle HCM / APEX', 'SQL', 'Power BI', 'Legislación', 'Soft Skills'] as const

export const PREGUNTA_CIERRE = 'Ahora bien: ¿Qué pasaría si…?'

export function infoParte(num: string) {
  return PARTES_PROTOCOLO.find((p) => p.num === num) ?? PARTES_PROTOCOLO[0]
}

const parrafo = (texto?: string): JSONContent => (texto ? { type: 'paragraph', content: [{ type: 'text', text: texto }] } : { type: 'paragraph' })

const celda = (tipo: 'tableCell' | 'tableHeader', texto: string, ancho: number): JSONContent => ({
  type: tipo,
  attrs: { colwidth: [ancho] },
  content: [parrafo(texto)],
})

/** Tabla vertical de la Matriz de Implementación: una fila por dimensión. */
export function tablaMatriz(valores: Partial<Record<string, string>> = {}, anchoPx = 560): JSONContent {
  const a1 = Math.round(anchoPx * 0.3)
  const a2 = Math.max(120, anchoPx - a1)
  return {
    type: 'table',
    attrs: { densidad: 'normal', borde: 'solido', alineacion: 'left' },
    content: [
      { type: 'tableRow', content: [celda('tableHeader', 'Dimensión', a1), celda('tableHeader', 'Aplicación y lineamiento', a2)] },
      ...DIMENSIONES_MATRIZ.map((d) => ({
        type: 'tableRow',
        content: [celda('tableCell', d, a1), celda('tableCell', valores[d] ?? '', a2)],
      })),
    ],
  }
}

export interface ContenidoProtocolo {
  titulo: string
  partes: Partial<Record<NumParte, string[]>>
  matriz?: Partial<Record<string, string>>
}

/** Nodo protocolo listo para insertar. Las partes vacías quedan con un párrafo vacío. */
export function nodoProtocolo(c: ContenidoProtocolo, anchoPx = 560): JSONContent {
  return {
    type: 'protocolo',
    content: [
      { type: 'protocoloTitulo', content: c.titulo ? [{ type: 'text', text: c.titulo }] : [] },
      ...PARTES_PROTOCOLO.map((p) => {
        const lineas = c.partes[p.num] ?? []
        let cuerpo: JSONContent[]
        if (p.num === '5') {
          cuerpo = [tablaMatriz(c.matriz, anchoPx - 40)]
          if (lineas.length) cuerpo.push(...lineas.map((l) => parrafo(l)))
        } else if (p.num === '6' && !lineas.length) {
          cuerpo = [parrafo(PREGUNTA_CIERRE)]
        } else {
          cuerpo = lineas.length ? lineas.map((l) => parrafo(l)) : [parrafo()]
        }
        return { type: 'protocoloParte', attrs: { parte: p.num }, content: cuerpo }
      }),
    ],
  }
}

export function nodoRepregunta(titulo = '', tipo: 'libre' | 'protocolo' = 'libre', anchoPx = 560): JSONContent {
  if (tipo === 'protocolo') {
    return {
      type: 'repregunta',
      attrs: { tipo },
      content: [{ type: 'repreguntaTitulo', content: titulo ? [{ type: 'text', text: titulo }] : [] }, nodoProtocolo({ titulo: '', partes: {} }, anchoPx - 30)],
    }
  }
  return {
    type: 'repregunta',
    attrs: { tipo },
    content: [{ type: 'repreguntaTitulo', content: titulo ? [{ type: 'text', text: titulo }] : [] }, parrafo()],
  }
}

// ───────────────────────── Pegar un protocolo ya hecho ─────────────────────────

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/** Reconoce el inicio de una parte por su número, su ícono o su nombre. */
function detectarParte(linea: string): { num: NumParte; resto: string } | null {
  const l = linea.trim().replace(/^[#>*\-\s]+/, '').replace(/\*\*/g, '')
  const n = normalizar(l)
  const reglas: [NumParte, RegExp][] = [
    ['1.1', /^(?:💡\s*)?(?:1\.1[.)]?\s*[-–:]?\s*)?(?:💡\s*)?explicacion sencilla[^:]*:?/],
    ['1.2', /^(?:🍒\s*)?(?:1\.2[.)]?\s*[-–:]?\s*)?(?:🍒\s*)?(?:la )?cereza del pastel[^:]*:?/],
    ['2', /^(?:📐\s*)?(?:2[.)]?\s*[-–:]?\s*)?(?:📐\s*)?explicacion tecnica[^:]*:?/],
    ['3', /^(?:📝\s*)?(?:3[.)]?\s*[-–:]?\s*)?(?:📝\s*)?anotaciones(?: y matices)?[^:]*:?/],
    ['4', /^(?:✏️?\s*)?(?:4[.)]?\s*[-–:]?\s*)?(?:✏️?\s*)?subrayado[^:]*:?/],
    ['5', /^(?:🛠️?\s*)?(?:5[.)]?\s*[-–:]?\s*)?(?:🛠️?\s*)?matriz(?: de implementacion)?[^:]*:?/],
    ['6', /^(?:❓\s*)?(?:6[.)]?\s*[-–:]?\s*)?(?:❓\s*)?(?:pregunta de cierre|ahora bien)[^:]*:?/],
  ]
  for (const [num, re] of reglas) {
    const m = n.match(re)
    if (m) {
      // El resto de la línea (después de los dos puntos) es contenido de la parte.
      const idx = l.indexOf(':')
      const resto = idx >= 0 && idx < l.length - 1 && m[0].includes(':') ? l.slice(idx + 1).trim() : ''
      if (num === '6' && n.startsWith('ahora bien')) return { num, resto: l }
      return { num, resto }
    }
  }
  return null
}

function detectarDimension(linea: string): { dim: string; valor: string } | null {
  let l = linea.trim().replace(/^[-*•\s]+/, '')
  // fila de tabla markdown: | Excel | texto |
  if (l.startsWith('|')) {
    const celdas = l
      .split('|')
      .map((x) => x.trim())
      .filter(Boolean)
    if (celdas.length >= 2) l = `${celdas[0]}: ${celdas.slice(1).join(' ')}`
  }
  const n = normalizar(l)
  const mapa: [string, RegExp][] = [
    ['Excel', /^\**excel\**\s*[:\-–|]/],
    ['Oracle HCM / APEX', /^\**(oracle|apex|hcm)[^:|]*[:\-–|]/],
    ['SQL', /^\**sql\**\s*[:\-–|]/],
    ['Power BI', /^\**power ?bi\**\s*[:\-–|]/],
    ['Legislación', /^\**legislacion[^:|]*[:\-–|]/],
    ['Soft Skills', /^\**soft ?skills?\**\s*[:\-–|]/],
  ]
  for (const [dim, re] of mapa) {
    const m = n.match(re)
    if (m) return { dim, valor: l.slice(m[0].length).replace(/^\**\s*/, '').trim() }
  }
  return null
}

/** Convierte un texto pegado (de Claude, Gemini o tus apuntes) en las 6 partes. */
export function parsearProtocolo(texto: string): ContenidoProtocolo {
  const lineas = texto.replace(/\r/g, '').split('\n')
  const out: ContenidoProtocolo = { titulo: '', partes: {}, matriz: {} }
  let actual: NumParte | null = null
  for (const bruta of lineas) {
    const linea = bruta.trimEnd()
    if (!linea.trim()) continue
    if (/^\s*\|?\s*:?-{3,}/.test(linea)) continue // separador de tabla markdown
    const p = detectarParte(linea)
    if (p) {
      actual = p.num
      out.partes[actual] = out.partes[actual] ?? []
      if (p.resto) out.partes[actual]!.push(p.resto)
      continue
    }
    if (!actual) {
      // Lo que viene antes de la primera parte es el título.
      const t = linea.replace(/^[#\s*]+/, '').replace(/\*\*/g, '').trim()
      if (!out.titulo && t) out.titulo = t
      else if (t) out.partes['1.1'] = [...(out.partes['1.1'] ?? []), t]
      continue
    }
    if (actual === '5') {
      const d = detectarDimension(linea)
      if (d) {
        out.matriz![d.dim] = d.valor
        continue
      }
      if (/^\s*\|?\s*dimension/i.test(normalizar(linea))) continue
    }
    out.partes[actual]!.push(linea.replace(/^\s*[-*•]\s+/, '• ').replace(/\*\*/g, ''))
  }
  return out
}

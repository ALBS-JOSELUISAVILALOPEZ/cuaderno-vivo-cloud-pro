/**
 * Imágenes «de mentira» que traen las páginas web al copiar (José, 2 dic 2026: «hay un espacio entre
 * Employee Protection y 21 de octubre de 2025 y no me deja seleccionar»).
 *
 * Muchas páginas cargan sus fotos recién al bajar con la rueda («carga diferida»). Mientras tanto, la
 * etiqueta <img> tiene un marcador: un SVG vacío del tamaño de la foto o un GIF transparente de 1 × 1, y la
 * foto real va aparte (data-src, data-lazy-src, srcset…). Al copiar, llega el marcador: en la hoja queda
 * un recuadro transparente del tamaño de la foto, que se ve como un espacio en blanco.
 */

const DIBUJO = /<(path|rect|circle|ellipse|line|polyline|polygon|text|image|use|foreignObject)\b/i

/** ¿Es un marcador vacío (o no hay imagen)? */
export function esMarcadorImagen(src: string | null | undefined): boolean {
  const s = (src ?? '').trim()
  if (!s || s === 'about:blank' || s === '#') return true
  const m = /^data:image\/([a-z+.-]+)(;base64)?,(.*)$/is.exec(s)
  if (!m) return false
  const tipo = m[1].toLowerCase()
  if (tipo === 'svg+xml') {
    let svg = m[3]
    try {
      svg = m[2] ? atob(svg) : decodeURIComponent(svg)
    } catch {
      return false
    }
    return !DIBUJO.test(svg)
  }
  // un GIF o PNG de 1 × 1 en base64 ocupa menos de 200 caracteres; una imagen de verdad, muchos más
  if (tipo === 'gif') return s.length < 300
  if (tipo === 'png') return s.length < 160
  return false
}

type ConAtributos = { getAttribute(nombre: string): string | null }

const DIFERIDA = ['data-src', 'data-lazy-src', 'data-original', 'data-orig-src', 'data-full-src', 'data-hi-res-src', 'data-url']
const DIFERIDA_SET = ['data-srcset', 'data-lazy-srcset', 'srcset']

/** De «a.jpg 300w, b.jpg 800w» se queda con la última (suele ser la más grande). */
function ultimaDeSrcset(v: string): string | null {
  const partes = v
    .split(/,\s+/)
    .map((p) => p.trim().split(/\s+/)[0])
    .filter((u) => u && !u.startsWith('data:'))
  return partes.length ? partes[partes.length - 1] : null
}

/** La dirección de la foto real que la página dejó aparte, si la dejó. */
export function srcReal(img: ConAtributos): string | null {
  for (const a of DIFERIDA) {
    const v = img.getAttribute(a)?.trim()
    if (v && !v.startsWith('data:')) return v
  }
  for (const a of DIFERIDA_SET) {
    const v = img.getAttribute(a)
    const u = v ? ultimaDeSrcset(v) : null
    if (u) return u
  }
  return null
}

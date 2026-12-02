/**
 * Colores escritos a mano en HEX, RGB o HSL (como en Word, PowerPoint o Figma). Se guardan siempre
 * como HEX de 6 cifras (#rrggbb), que es lo que entiende el selector de color del navegador.
 */
export type FormatoColor = 'hex' | 'rgb' | 'hsl'

const dos = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')

export function rgbAHex(r: number, g: number, b: number): string {
  return `#${dos(r)}${dos(g)}${dos(b)}`
}

export function hexARgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** h en grados (0-360), s y l en % (0-100). */
export function hslARgb(h: number, s: number, l: number): [number, number, number] {
  const S = Math.max(0, Math.min(100, s)) / 100
  const L = Math.max(0, Math.min(100, l)) / 100
  const H = (((h % 360) + 360) % 360) / 360
  if (S === 0) return [L * 255, L * 255, L * 255]
  const q = L < 0.5 ? L * (1 + S) : L + S - L * S
  const p = 2 * L - q
  const canal = (t: number) => {
    let x = t
    if (x < 0) x += 1
    if (x > 1) x -= 1
    if (x < 1 / 6) return p + (q - p) * 6 * x
    if (x < 1 / 2) return q
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
    return p
  }
  return [canal(H + 1 / 3) * 255, canal(H) * 255, canal(H - 1 / 3) * 255]
}

export function rgbAHsl(r: number, g: number, b: number): [number, number, number] {
  const R = r / 255
  const G = g / 255
  const B = b / 255
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  if (max === min) return [0, 0, Math.round(l * 100)]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  h *= 60
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)]
}

const numero = (t: string) => {
  const n = Number(t.trim().replace('%', '').replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
}

/**
 * Lee un color escrito a mano y lo devuelve en HEX (#rrggbb), o null si no se entiende.
 * Acepta: #c00, #cc0000, cc0000, rgb(204, 0, 0), 204 0 0, rgb(204 0 0), hsl(0, 100%, 40%), hsl(0 100% 40%).
 */
export function leerColor(texto: string): string | null {
  const t = texto.trim().toLowerCase()
  if (!t) return null
  let m = /^#?([0-9a-f]{3})$/.exec(t)
  if (m) return `#${m[1].split('').map((c) => c + c).join('')}`
  m = /^#?([0-9a-f]{6})$/.exec(t)
  if (m) return `#${m[1]}`
  const partes = (cuerpo: string) => cuerpo.split(/[\s,/]+/).filter(Boolean)
  m = /^hsla?\((.*)\)$/.exec(t)
  if (m) {
    const [h, s, l] = partes(m[1]).map((x) => numero(x.replace('deg', '')))
    if ([h, s, l].some((x) => Number.isNaN(x)) || s < 0 || s > 100 || l < 0 || l > 100) return null
    return rgbAHex(...hslARgb(h, s, l))
  }
  m = /^rgba?\((.*)\)$/.exec(t)
  const cuerpo = m ? m[1] : /^[\d\s,.]+$/.test(t) ? t : null
  if (cuerpo == null) return null
  const v = partes(cuerpo).slice(0, 3).map(numero)
  if (v.length < 3 || v.some((x) => Number.isNaN(x) || x < 0 || x > 255)) return null
  return rgbAHex(v[0], v[1], v[2])
}

/** El color (HEX) escrito en el formato pedido. */
export function escribirColor(hex: string, formato: FormatoColor): string {
  const rgb = hexARgb(hex)
  if (!rgb) return hex
  if (formato === 'rgb') return `rgb(${rgb.join(', ')})`
  if (formato === 'hsl') {
    const [h, s, l] = rgbAHsl(...rgb)
    return `hsl(${h}, ${s}%, ${l}%)`
  }
  return hex.toLowerCase()
}

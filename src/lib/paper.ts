import type { PropsCara, TamanoHoja } from '../types'

/** 1 mm en píxeles CSS (96 ppp). */
export const MM = 96 / 25.4

export const TAMANOS: Record<Exclude<TamanoHoja, 'custom'>, { w: number; h: number; nombre: string }> = {
  A4: { w: 210, h: 297, nombre: 'A4 (210 × 297 mm)' },
  A3: { w: 297, h: 420, nombre: 'A3 (297 × 420 mm)' },
  A5: { w: 148, h: 210, nombre: 'A5 (148 × 210 mm)' },
  Carta: { w: 215.9, h: 279.4, nombre: 'Carta (216 × 279 mm)' },
  Oficio: { w: 215.9, h: 330.2, nombre: 'Oficio (216 × 330 mm)' },
  Legal: { w: 215.9, h: 355.6, nombre: 'Legal (216 × 356 mm)' },
}

export const MARGENES_PRESET = {
  estrecho: 12.7,
  normal: 20,
  amplio: 28,
} as const

/** 1 punto tipográfico (el «11» de Word) en píxeles CSS: 96 / 72. */
export const PX_POR_PT = 96 / 72
export const ptAPx = (pt: number) => pt * PX_POR_PT
export const pxAPt = (px: number) => px / PX_POR_PT
/** Tamaño de un texto («14.67px», «11pt») en puntos, como lo muestra Word. */
export function tamanoEnPt(css: string): number {
  const n = parseFloat(css)
  if (!Number.isFinite(n)) return NaN
  return /pt\s*$/i.test(css) ? n : pxAPt(n)
}
/** Letra base que traían las caras hasta el 13 dic 2026 (15 px ≈ 11,25 pt). */
export const TAM_BASE_ANTERIOR_PX = 15

export const PROPS_DEFECTO: PropsCara = {
  tamano: 'A4',
  anchoMm: 210,
  altoMm: 297,
  orientacion: 'vertical',
  margenes: { top: 20, right: 20, bottom: 20, left: 20 },
  trama: 'liso',
  tramaMm: 7,
  tramaColor: '#94a3b8',
  regla: false,
  colorHoja: '#ffffff',
  fuenteBase: 'Inter',
  // 11 pt, el tamaño por defecto de Word (José, 13 dic 2026); antes 15 px
  tamanoBasePx: ptAPx(11),
  interlineado: 1.5,
}

/** Ancho y alto finales (mm) teniendo en cuenta tamaño y orientación. */
export function dimensionesMm(p: PropsCara): { w: number; h: number } {
  let w: number
  let h: number
  if (p.tamano === 'custom') {
    w = Math.max(50, p.anchoMm || 210)
    h = Math.max(50, p.altoMm || 297)
  } else {
    w = TAMANOS[p.tamano].w
    h = TAMANOS[p.tamano].h
  }
  // El tamaño custom ya viene con su ancho/alto; la orientación los intercambia igual.
  if (p.orientacion === 'horizontal') return { w: Math.max(w, h), h: Math.min(w, h) }
  if (p.tamano === 'custom') return { w, h }
  return { w: Math.min(w, h), h: Math.max(w, h) }
}

export const mmToPx = (mm: number) => mm * MM
export const pxToMm = (px: number) => px / MM

export const FUENTES = [
  'Inter',
  'Merriweather',
  'Fira Code',
  'Caveat',
  'Roboto',
  'Georgia',
  'Arial',
  'Times New Roman',
  'Playfair Display',
  'JetBrains Mono',
  'Verdana',
  'Courier New',
]

/** Pila CSS de una fuente con alternativas locales (la app funciona sin internet). */
export function pilaFuente(f: string): string {
  const mono = ['Fira Code', 'JetBrains Mono', 'Courier New']
  const serif = ['Merriweather', 'Georgia', 'Times New Roman', 'Playfair Display']
  const fallback = mono.includes(f)
    ? 'ui-monospace, "Cascadia Code", Consolas, monospace'
    : serif.includes(f)
      ? 'Georgia, "Times New Roman", serif'
      : f === 'Caveat'
        ? '"Segoe Print", "Comic Sans MS", cursive'
        : 'system-ui, "Segoe UI", Roboto, Arial, sans-serif'
  return `"${f}", ${fallback}`
}

export const COLORES_HOJA = ['#ffffff', '#fffdf5', '#fef9e7', '#f1f5f9', '#eef6ff', '#f0fdf4', '#fdf2f8', '#1e293b']

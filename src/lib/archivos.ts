/** Utilidades para archivos: leer, comprimir imágenes y descargar. */
import { getStore } from '../store/useStore'

export function leerComoDataURL(f: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result))
    r.onerror = () => mal(r.error)
    r.readAsDataURL(f)
  })
}

export function leerComoTexto(f: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result))
    r.onerror = () => mal(r.error)
    r.readAsText(f)
  })
}

export function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => mal(new Error('No se pudo leer la imagen'))
    img.src = src
  })
}

/** ¿La imagen tiene partes transparentes? (se mira una muestra de píxeles) */
function tieneTransparencia(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  try {
    const d = ctx.getImageData(0, 0, w, h).data
    const paso = Math.max(4, Math.floor(d.length / 4 / 40000) * 4)
    for (let i = 3; i < d.length; i += paso) if (d[i] < 250) return true
  } catch {
    /* lienzo protegido: se asume opaca */
  }
  return false
}

/**
 * Reduce las imágenes para que el cuaderno no pese demasiado: lado mayor 1800 px y formato WebP
 * (3 a 5 veces más liviano que PNG en capturas y diapositivas, conserva transparencias).
 * Si el navegador no sabe crear WebP, usa JPEG (o PNG si hay transparencia). Nunca devuelve algo más pesado.
 */
export async function comprimirImagen(f: Blob, maxLado = 1800, calidad = 0.82): Promise<{ src: string; ancho: number; alto: number }> {
  const original = await leerComoDataURL(f)
  const img = await cargarImagen(original)
  const w = img.naturalWidth || 400
  const h = img.naturalHeight || 300
  if (f.type === 'image/svg+xml' || f.type === 'image/gif') return { src: original, ancho: w, alto: h }
  const escala = Math.min(1, maxLado / Math.max(w, h))
  if (escala === 1 && f.size < 120_000) return { src: original, ancho: w, alto: h }
  const c = document.createElement('canvas')
  c.width = Math.round(w * escala)
  c.height = Math.round(h * escala)
  const ctx = c.getContext('2d')
  if (!ctx) return { src: original, ancho: w, alto: h }
  ctx.drawImage(img, 0, 0, c.width, c.height)
  let src = c.toDataURL('image/webp', calidad)
  if (!src.startsWith('data:image/webp')) src = f.type !== 'image/jpeg' && tieneTransparencia(ctx, c.width, c.height) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', calidad)
  return src.length < original.length ? { src, ancho: c.width, alto: c.height } : { src: original, ancho: w, alto: h }
}

/*
 * Dentro de la vista de Claude (la app publicada como artefacto) la página no puede descargar
 * con un enlace: el archivo se ofrece con la capacidad `downloads`, que pide confirmación.
 * Fuera de ella (archivo local, Vercel, etc.) se usa el enlace de descarga de siempre.
 */
interface CapacidadDescargas {
  save(r: { filename: string; data: Blob | string }): Promise<{ status: string }>
}
type ClaudeVentana = { use?: (nombre: string) => Promise<unknown> }

let capacidad: CapacidadDescargas | null | undefined
let pidiendo: Promise<CapacidadDescargas | null> | null = null

const claudeVentana = (): ClaudeVentana | undefined => (window as unknown as { claude?: ClaudeVentana }).claude

/** ¿La app corre dentro del visor de Claude? (allí no hay impresión ni descargas directas) */
export function dentroDeClaude(): boolean {
  try {
    return window.self !== window.top && typeof claudeVentana()?.use === 'function'
  } catch {
    return false
  }
}

/** Pide la capacidad de descargas una sola vez; resuelve null si no existe (lo normal fuera de Claude). */
export function prepararDescargas(): Promise<CapacidadDescargas | null> {
  if (pidiendo) return pidiendo
  const c = claudeVentana()
  pidiendo =
    typeof c?.use === 'function'
      ? (c.use('downloads') as Promise<CapacidadDescargas | null>).then(
          (d) => (capacidad = d ?? null),
          () => (capacidad = null),
        )
      : Promise.resolve((capacidad = null))
  return pidiendo
}

function mensajeError(codigo: string, nombre: string): string {
  const ext = nombre.split('.').pop()?.toLowerCase() ?? ''
  if (codigo === 'declined') return 'Descarga cancelada.'
  if (codigo === 'rate_limited') return 'Ya hay una descarga esperando tu respuesta. Inténtalo en unos segundos.'
  if (codigo === 'rejected_extension' || codigo === 'extension_not_enabled')
    return `La vista de Claude no deja guardar archivos .${ext}. Elige HTML (Word también lo abre) o usa el archivo cuaderno-vivo.html en tu navegador.`
  if (codigo === 'host_unavailable') return 'Esta app de Claude no puede guardar archivos. Abre la página en un navegador o en la computadora.'
  return 'No se pudo guardar el archivo aquí. Abre cuaderno-vivo.html en tu navegador para exportar.'
}

/** Guarda un archivo en el equipo. Devuelve true si se entregó (o se lanzó la descarga normal). */
export async function descargar(nombre: string, contenido: Blob | string, tipo = 'application/octet-stream'): Promise<boolean> {
  const cap = capacidad !== undefined ? capacidad : await prepararDescargas()
  if (cap) {
    try {
      await cap.save({ filename: nombre, data: contenido })
      return true
    } catch (e) {
      const codigo = String((e as { code?: string })?.code ?? 'unavailable')
      getStore().avisar(mensajeError(codigo, nombre), codigo === 'declined' ? 'info' : 'error')
      return false
    }
  }
  const blob = typeof contenido === 'string' ? new Blob([contenido], { type: tipo }) : contenido
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return true
}

/** Convierte un data: URL en Blob (para guardar adjuntos). */
export async function blobDeDataURL(datos: string): Promise<Blob> {
  return (await fetch(datos)).blob()
}

export function elegirArchivo(accept: string, multiple = false): Promise<File[]> {
  return new Promise((ok) => {
    const i = document.createElement('input')
    i.type = 'file'
    i.accept = accept
    i.multiple = multiple
    i.style.display = 'none'
    i.onchange = () => {
      ok(i.files ? Array.from(i.files) : [])
      i.remove()
    }
    document.body.appendChild(i)
    i.click()
  })
}

export function tamanoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function nombreSeguro(s: string): string {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w\- .]+/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'archivo'
  )
}

export async function copiarAlPortapapeles(texto: string, html?: string): Promise<boolean> {
  try {
    if (html && 'ClipboardItem' in window) {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([texto], { type: 'text/plain' }) }),
      ])
      return true
    }
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    try {
      const t = document.createElement('textarea')
      t.value = texto
      t.style.position = 'fixed'
      t.style.opacity = '0'
      document.body.appendChild(t)
      t.select()
      const ok = document.execCommand('copy')
      t.remove()
      return ok
    } catch {
      return false
    }
  }
}

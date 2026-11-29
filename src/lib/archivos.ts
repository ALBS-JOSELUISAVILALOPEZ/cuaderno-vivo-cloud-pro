/** Utilidades para archivos: leer, comprimir imágenes y descargar. */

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

/** Reduce imágenes grandes (lado mayor 1800 px) para que el cuaderno no pese demasiado. */
export async function comprimirImagen(f: File, maxLado = 1800, calidad = 0.86): Promise<{ src: string; ancho: number; alto: number }> {
  const original = await leerComoDataURL(f)
  if (f.type === 'image/svg+xml' || f.type === 'image/gif') {
    const img = await cargarImagen(original)
    return { src: original, ancho: img.naturalWidth || 400, alto: img.naturalHeight || 300 }
  }
  const img = await cargarImagen(original)
  const w = img.naturalWidth
  const h = img.naturalHeight
  const escala = Math.min(1, maxLado / Math.max(w, h))
  if (escala === 1 && f.size < 600_000) return { src: original, ancho: w, alto: h }
  const c = document.createElement('canvas')
  c.width = Math.round(w * escala)
  c.height = Math.round(h * escala)
  const ctx = c.getContext('2d')
  if (!ctx) return { src: original, ancho: w, alto: h }
  ctx.drawImage(img, 0, 0, c.width, c.height)
  const tipo = f.type === 'image/png' ? 'image/png' : 'image/jpeg'
  const src = c.toDataURL(tipo, calidad)
  return { src: src.length < original.length ? src : original, ancho: c.width, alto: c.height }
}

export function descargar(nombre: string, contenido: Blob | string, tipo = 'application/octet-stream') {
  const blob = typeof contenido === 'string' ? new Blob([contenido], { type: tipo }) : contenido
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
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

import { dentroDeClaude } from '../archivos'

/** Imprime (o guarda como PDF) un documento HTML usando un marco oculto, sin abrir ventanas.
 *  Devuelve false si aquí no se puede imprimir (p. ej. dentro de la vista de Claude). */
export async function imprimirHTML(html: string): Promise<boolean> {
  if (dentroDeClaude()) return false
  const marco = document.createElement('iframe')
  marco.setAttribute('aria-hidden', 'true')
  marco.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none'
  document.body.appendChild(marco)
  try {
    const doc = marco.contentDocument
    const win = marco.contentWindow
    if (!doc || !win) return false
    doc.open()
    doc.write(html)
    doc.close()
    // Espera a que carguen las imágenes para que salgan en el PDF.
    const imgs = Array.from(doc.images)
    await Promise.race([
      Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => ((i.onload = r), (i.onerror = r)))))),
      new Promise((r) => setTimeout(r, 4000)),
    ])
    await new Promise((r) => setTimeout(r, 150))
    win.focus()
    win.print()
    return true
  } catch {
    return false
  } finally {
    setTimeout(() => marco.remove(), 60_000)
  }
}

/** ¿Mac (o iPad/iPhone con teclado)? Allí los atajos usan ⌘ (Cmd) en lugar de Ctrl. */
export function esMac(): boolean {
  try {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
    const p = nav.userAgentData?.platform || nav.platform || nav.userAgent || ''
    return /mac|iphone|ipad|ipod/i.test(p)
  } catch {
    return false
  }
}

/** Escribe un atajo para Mac: Ctrl → ⌘, Alt → ⌥, Shift → ⇧. */
export function atajoMac(t: string): string {
  return t
    .replace(/\bCtrl\b/g, '⌘')
    .replace(/\bAlt\b/g, '⌥')
    .replace(/\bShift\b/g, '⇧')
    .replace(/Retroceso/g, 'Borrar (⌫)')
    .replace(/\bSupr\b/g, 'Supr (fn + ⌫)')
    .replace(/\bInicio\b/g, 'Inicio (fn + ←)')
    .replace(/\bFin\b/g, 'Fin (fn + →)')
}

/** El atajo como se escribe en este equipo. */
export function atajoLocal(t: string): string {
  return esMac() ? atajoMac(t) : t
}

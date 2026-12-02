/**
 * ¿Es la vista previa de un PR (la dirección de pruebas)? Allí la nube no se sincroniza sola, para que
 * las pruebas no lleguen a la biblioteca real de la dirección principal (las dos usan la misma nube).
 */
export function esVistaPrevia(): boolean {
  const entorno = typeof __ENTORNO__ === 'string' ? __ENTORNO__ : ''
  if (entorno === 'preview') return true
  if (entorno === 'production') return false
  try {
    const h = location.hostname
    return h.endsWith('.vercel.app') && h.includes('-git-')
  } catch {
    return false
  }
}

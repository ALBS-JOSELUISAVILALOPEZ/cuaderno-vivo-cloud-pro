import { MM } from '../lib/paper'
import type { Margenes } from '../types'

/** Reglas en mm arriba y a la izquierda de la cara (marcan los márgenes). */
export function Regla({ anchoMm, altoMm, zoom, margenes }: { anchoMm: number; altoMm: number; zoom: number; margenes: Margenes }) {
  const cmH = Math.floor(anchoMm / 10)
  const cmV = Math.floor(altoMm / 10)
  const paso = MM * zoom
  const marcas = `repeating-linear-gradient(to right, var(--regla-marca) 0 1px, transparent 1px ${paso}px)`
  const marcas5 = `repeating-linear-gradient(to right, var(--regla-marca) 0 1px, transparent 1px ${paso * 5}px)`
  const marcasV = `repeating-linear-gradient(to bottom, var(--regla-marca) 0 1px, transparent 1px ${paso}px)`
  const marcas5V = `repeating-linear-gradient(to bottom, var(--regla-marca) 0 1px, transparent 1px ${paso * 5}px)`
  return (
    <>
      <div className="cv-regla h no-imprimir" style={{ width: anchoMm * paso }} aria-hidden>
        <div className="cv-regla-marcas" style={{ backgroundImage: `${marcas5}, ${marcas}`, backgroundSize: `100% 8px, 100% 4px`, backgroundRepeat: 'repeat-x', backgroundPosition: 'bottom left, bottom left' }} />
        <div className="cv-regla-margen" style={{ left: 0, width: margenes.left * paso }} />
        <div className="cv-regla-margen" style={{ right: 0, width: margenes.right * paso }} />
        {Array.from({ length: cmH + 1 }, (_, i) => (
          <span key={i} style={{ left: i * 10 * paso }}>
            {i}
          </span>
        ))}
      </div>
      <div className="cv-regla v no-imprimir" style={{ height: altoMm * paso }} aria-hidden>
        <div className="cv-regla-marcas" style={{ backgroundImage: `${marcas5V}, ${marcasV}`, backgroundSize: `8px 100%, 4px 100%`, backgroundRepeat: 'repeat-y', backgroundPosition: 'top right, top right' }} />
        <div className="cv-regla-margen" style={{ top: 0, height: margenes.top * paso }} />
        <div className="cv-regla-margen" style={{ bottom: 0, height: margenes.bottom * paso }} />
        {Array.from({ length: cmV + 1 }, (_, i) => (
          <span key={i} style={{ top: i * 10 * paso }}>
            {i}
          </span>
        ))}
      </div>
    </>
  )
}

import { useEffect, useState } from 'react'
import { contarUso, LIMITES_DEFECTO, leerUso, suscribirUso, type LimitesUso } from '../lib/usoIA'

/** «Hoy 12 de 100 (quedan 88) · Semana… · Mes…», en naranja cerca del límite y en rojo al pasarlo. */
export function UsoIA({ limites, corto = false }: { limites?: LimitesUso; corto?: boolean }) {
  const [uso, setUso] = useState<LimitesUso | null>(null)
  useEffect(() => {
    const leer = () => void leerUso().then((r) => setUso(contarUso(r)))
    leer()
    return suscribirUso(leer)
  }, [])
  if (!uso) return null
  const lim = limites ?? LIMITES_DEFECTO
  const partes = (['dia', 'semana', 'mes'] as const).map((p) => {
    const l = lim[p]
    const u = uso[p]
    const clase = l > 0 && u > l ? 'pasado' : l > 0 && u >= l * 0.8 ? 'cerca' : ''
    const nombre = p === 'dia' ? 'Hoy' : p === 'semana' ? 'Semana' : 'Mes'
    return (
      <span key={p} className={`cv-uso ${clase}`} title={l > 0 ? `${nombre}: usaste ${u}, te quedan ${Math.max(0, l - u)} de ${l}` : `${nombre}: ${u} consultas (sin límite)`}>
        {nombre} {u}
        {l > 0 ? (corto ? `/${l}` : ` de ${l} (quedan ${Math.max(0, l - u)})`) : ''}
      </span>
    )
  })
  const quedanHoy = lim.dia > 0 ? Math.max(0, lim.dia - uso.dia) : null
  return (
    <span className="cv-usos">
      {partes}
      {corto && quedanHoy !== null && <span className="cv-uso">quedan {quedanHoy} hoy</span>}
    </span>
  )
}

import { BookMarked, Compass } from 'lucide-react'
import type { TipoCuaderno } from '../types'
import { getStore, useStore } from '../store/useStore'

const TIPOS: { id: TipoCuaderno; corto: string; largo: string; ayuda: string }[] = [
  { id: 'estructurado', corto: 'Estruct.', largo: 'Estructurado', ayuda: 'Estructurado: temas en secuencia (por ejemplo, artículo por artículo).' },
  { id: 'sesion', corto: 'Explor.', largo: 'Exploratorio', ayuda: 'Exploratorio: temas sueltos o libres, repreguntas.' },
]

/**
 * Estructurado y exploratorio por hoja: se puede marcar uno o ambos. Mientras no se toque, la hoja
 * muestra el tipo de su cuaderno (atenuado, «heredado»).
 */
export function TiposHoja({ hojaId, corto = false, resumen = false }: { hojaId: string; corto?: boolean; resumen?: boolean }) {
  const propios = useStore((s) => s.biblioteca.hojas[hojaId]?.tipos)
  const delCuaderno = useStore((s) => {
    const h = s.biblioteca.hojas[hojaId]
    return h ? s.biblioteca.cuadernos[h.cuadernoId]?.tipo : undefined
  })
  const activos = propios ?? (delCuaderno ? [delCuaderno] : [])
  const alternar = (t: TipoCuaderno) => {
    const st = getStore()
    const nuevos = activos.includes(t) ? activos.filter((x) => x !== t) : [...activos, t]
    if (!nuevos.length) return st.avisar('La hoja necesita al menos un tipo: estructurado, exploratorio o ambos.', 'info')
    st.setTiposHoja(hojaId, nuevos)
  }
  // En el árbol de la Biblioteca solo se ve lo que la hoja tiene marcado por su cuenta (sin ruido).
  if (resumen) {
    if (!propios) return null
    return (
      <span className="cv-tipos-hoja resumen" title="Tipo de esta hoja (se cambia en la etiqueta de la hoja, sobre la cara)">
        {TIPOS.filter((t) => propios.includes(t.id)).map((t) => (
          <span key={t.id} className={`cv-insignia tipo-${t.id} on`}>
            {t.corto}
          </span>
        ))}
      </span>
    )
  }
  return (
    <span className={`cv-tipos-hoja ${propios ? '' : 'heredado'}`} role="group" aria-label="Tipo de esta hoja">
      {TIPOS.map((t) => {
        const on = activos.includes(t.id)
        const Icono = t.id === 'estructurado' ? BookMarked : Compass
        return (
          <button
            key={t.id}
            type="button"
            className={`cv-insignia tipo-${t.id} ${on ? 'on' : 'off'}`}
            aria-pressed={on}
            title={`${t.ayuda}${propios ? '' : ' (por ahora, el tipo del cuaderno)'} Clic para ${on ? 'quitarlo de' : 'marcarlo en'} esta hoja; puedes marcar ambos.`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation()
              alternar(t.id)
            }}
          >
            <Icono size={11} /> {corto ? t.corto : t.largo}
          </button>
        )
      })}
    </span>
  )
}

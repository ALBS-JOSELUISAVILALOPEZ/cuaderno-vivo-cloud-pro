import { Library, ListTree, Search, StickyNote, MessageSquare, Hash, History, X } from 'lucide-react'
import { useStore, getStore, type Panel } from '../store/useStore'
import { PanelBiblioteca } from './panels/Biblioteca'
import { PanelIndice } from './panels/Indice'
import { PanelBuscar } from './panels/Buscar'
import { PanelNotas, PanelComentarios, PanelTags } from './panels/Anotaciones'
import { PanelVersiones } from './panels/Versiones'

const PESTANAS: { id: Panel; nombre: string; icono: React.ReactNode }[] = [
  { id: 'biblioteca', nombre: 'Biblioteca', icono: <Library size={17} /> },
  { id: 'indice', nombre: 'Índice temático', icono: <ListTree size={17} /> },
  { id: 'buscar', nombre: 'Buscar', icono: <Search size={17} /> },
  { id: 'notas', nombre: 'Notas al margen', icono: <StickyNote size={17} /> },
  { id: 'comentarios', nombre: 'Comentarios', icono: <MessageSquare size={17} /> },
  { id: 'tags', nombre: 'Tags', icono: <Hash size={17} /> },
  { id: 'versiones', nombre: 'Versiones', icono: <History size={17} /> },
]

/** Panel lateral: el buscador va siempre arriba; debajo, la pestaña elegida. */
export function Lateral() {
  const abierto = useStore((s) => s.ui.sidebarAbierto)
  const panel = useStore((s) => s.ui.panel)
  const busqueda = useStore((s) => s.ui.busqueda)
  if (!abierto) return null
  return (
    <aside className="cv-lateral no-imprimir" aria-label="Panel lateral">
      <div className="cv-lateral-buscar">
        <Search size={15} aria-hidden />
        <input
          type="search"
          placeholder="Buscar en toda la biblioteca…"
          value={busqueda}
          aria-label="Buscar en toda la biblioteca"
          onChange={(e) => getStore().setUI({ busqueda: e.target.value, panel: e.target.value ? 'buscar' : getStore().ui.panel })}
          onFocus={() => busqueda && getStore().setUI({ panel: 'buscar' })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') getStore().setUI({ panel: 'buscar' })
            if (e.key === 'Escape') getStore().setUI({ busqueda: '' })
          }}
          id="cv-busqueda-global"
        />
        {busqueda && (
          <button className="btn-icono" aria-label="Limpiar búsqueda" onClick={() => getStore().setUI({ busqueda: '' })}>
            <X size={14} />
          </button>
        )}
      </div>
      <nav className="cv-lateral-tabs" role="tablist" aria-label="Paneles">
        {PESTANAS.map((p) => (
          <button key={p.id} role="tab" aria-selected={panel === p.id} className={panel === p.id ? 'on' : ''} title={p.nombre} aria-label={p.nombre} onClick={() => getStore().setUI({ panel: p.id })}>
            {p.icono}
          </button>
        ))}
      </nav>
      <div className="cv-lateral-cuerpo" role="tabpanel" aria-label={PESTANAS.find((p) => p.id === panel)?.nombre}>
        {panel === 'biblioteca' && <PanelBiblioteca />}
        {panel === 'indice' && <PanelIndice />}
        {panel === 'buscar' && <PanelBuscar />}
        {panel === 'notas' && <PanelNotas />}
        {panel === 'comentarios' && <PanelComentarios />}
        {panel === 'tags' && <PanelTags />}
        {panel === 'versiones' && <PanelVersiones />}
      </div>
    </aside>
  )
}

import { useEffect, useState } from 'react'
import { History, Save, RotateCcw, Trash2, Pencil, Download, Check } from 'lucide-react'
import { getStore, useStore } from '../../store/useStore'
import { borrarSnapshot, crearSnapshot, guardarTodo, leerSnapshot, listarSnapshots, renombrarSnapshot, type MetaSnapshot } from '../../lib/storage'
import { guardarAhora } from '../../store/persistencia'
import { formatoFecha } from '../../lib/ids'
import { descargar, nombreSeguro } from '../../lib/archivos'
import { respaldoJSON } from '../../lib/export/exportar'

/** Versiones con nombre: guarda una foto completa y restaura cualquiera. */
export function PanelVersiones() {
  const [lista, setLista] = useState<MetaSnapshot[]>([])
  const [nombre, setNombre] = useState('')
  const [editando, setEditando] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const historial = useStore((s) => s.historial)
  const recargar = () => listarSnapshots().then(setLista)
  useEffect(() => {
    void recargar()
  }, [])

  const crear = async () => {
    await guardarAhora()
    const s = getStore()
    await crearSnapshot(nombre, s.biblioteca, s.contenidos, false)
    setNombre('')
    getStore().avisar('Versión guardada')
    void recargar()
  }
  const restaurar = async (id: string) => {
    const snap = await leerSnapshot(id)
    if (!snap) return
    await guardarAhora()
    const s = getStore()
    await crearSnapshot(`Antes de restaurar «${snap.nombre}»`, s.biblioteca, s.contenidos, true)
    s.cargar(snap.biblioteca, snap.contenidos, { cuadernoId: s.ui.cuadernoId })
    await guardarTodo(snap.biblioteca, snap.contenidos)
    setConfirmar(null)
    getStore().avisar(`Restaurada: ${snap.nombre}`)
    void recargar()
  }
  const bajar = async (id: string) => {
    const snap = await leerSnapshot(id)
    if (!snap) return
    await descargar(`cuaderno-vivo_${nombreSeguro(snap.nombre)}.json`, JSON.stringify(respaldoJSON(snap.biblioteca, snap.contenidos), null, 2), 'application/json')
  }

  return (
    <div className="cv-panel">
      <div className="cv-panel-cab">
        <h3>
          <History size={16} /> Versiones
        </h3>
      </div>
      <div className="cv-panel-filtros">
        <div className="cv-fila-botones">
          <input className="cv-filtro" placeholder="Nombre de la versión (ej. Antes del examen)" value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && crear()} aria-label="Nombre de la versión" />
          <button className="btn primario btn-sm" onClick={crear}>
            <Save size={14} /> Guardar
          </button>
        </div>
        <p className="cv-ayuda-panel">Se guarda también una versión automática cada 10 minutos de trabajo. Restaurar crea antes una copia del estado actual.</p>
      </div>
      {lista.length === 0 && <p className="cv-vacio">Aún no hay versiones guardadas.</p>}
      <ul className="cv-lista-tarjetas">
        {lista.map((v) => (
          <li key={v.id} className={`cv-tarjeta ${v.auto ? 'auto' : ''}`}>
            {editando === v.id ? (
              <input
                className="cv-filtro"
                autoFocus
                defaultValue={v.nombre}
                aria-label="Nuevo nombre"
                onBlur={async (e) => {
                  await renombrarSnapshot(v.id, e.target.value.trim() || v.nombre)
                  setEditando(null)
                  void recargar()
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            ) : (
              <strong>{v.nombre}</strong>
            )}
            <small>
              {formatoFecha(v.fecha)} · {v.caras} caras {v.auto ? '· automática' : ''}
            </small>
            <div className="cv-tarjeta-pie">
              {confirmar === v.id ? (
                <>
                  <span className="cv-etq">¿Restaurar esta versión?</span>
                  <button className="btn btn-sm" onClick={() => setConfirmar(null)}>
                    Cancelar
                  </button>
                  <button className="btn primario btn-sm" onClick={() => restaurar(v.id)}>
                    <Check size={14} /> Sí
                  </button>
                </>
              ) : (
                <>
                  <button className="btn btn-sm" onClick={() => setConfirmar(v.id)}>
                    <RotateCcw size={14} /> Restaurar
                  </button>
                  <button className="btn-icono" title="Renombrar" onClick={() => setEditando(v.id)}>
                    <Pencil size={14} />
                  </button>
                  <button className="btn-icono" title="Descargar como JSON" onClick={() => bajar(v.id)}>
                    <Download size={14} />
                  </button>
                  <button
                    className="btn-icono peligro"
                    title="Borrar versión"
                    onClick={async () => {
                      await borrarSnapshot(v.id)
                      void recargar()
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {historial.length > 0 && (
        <>
          <h4 className="cv-subtitulo-panel">Cambios de estructura recientes (Ctrl+Z fuera del texto)</h4>
          <ol className="cv-historial">
            {[...historial].reverse().slice(0, 15).map((h, i) => (
              <li key={i}>{h.etiqueta}</li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}

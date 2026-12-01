import { useEffect, useMemo, useState } from 'react'
import { generateHTML, type AnyExtension } from '@tiptap/core'
import { LayoutTemplate, Search } from 'lucide-react'
import { Modal } from './Modal'
import { anchoUtilPx, caraDestino, editorDestino } from './util'
import { getStore } from '../../store/useStore'
import { crearExtensiones } from '../../editor/extensiones'
import { armarPlantilla, buscarPlantillas, GRUPOS_PLANTILLA, PLANTILLAS_APUNTES } from '../../lib/plantillasApuntes'
import { leerClave, escribirClave } from '../../lib/storage'

let extensiones: AnyExtension[] | null = null
const ext = () => (extensiones ??= crearExtensiones())

/** Galería de plantillas de apuntes (Cornell, SQ3R, Feynman…) para insertar donde está el cursor. */
export function DialogoPlantillasApuntes() {
  const [q, setQ] = useState('')
  const [id, setId] = useState(PLANTILLAS_APUNTES[0].id)
  const [ejemplo, setEjemplo] = useState(true)
  const [nota, setNota] = useState(true)
  const lista = useMemo(() => buscarPlantillas(q), [q])
  const pl = PLANTILLAS_APUNTES.find((x) => x.id === id) ?? PLANTILLAS_APUNTES[0]
  const vista = useMemo(() => {
    try {
      return generateHTML({ type: 'doc', content: armarPlantilla(pl, { ejemplo, nota, ancho: 560 }) }, ext())
    } catch {
      return '<p>No se pudo mostrar la vista previa.</p>'
    }
  }, [pl, ejemplo, nota])

  // recuerda las últimas opciones (con ejemplo / con nota) en este equipo
  useEffect(() => {
    void leerClave<{ ejemplo?: boolean; nota?: boolean }>('plantillas:opciones')
      .then((g) => {
        if (typeof g?.ejemplo === 'boolean') setEjemplo(g.ejemplo)
        if (typeof g?.nota === 'boolean') setNota(g.nota)
      })
      .catch(() => undefined)
  }, [])

  const insertar = (elegida = pl) => {
    const ed = editorDestino()
    if (!ed) {
      getStore().avisar('Haz clic primero dentro de una hoja para elegir dónde va la plantilla.', 'info')
      return getStore().cerrarDialogo()
    }
    const contenido = armarPlantilla(elegida, { ejemplo, nota, ancho: anchoUtilPx(caraDestino()) })
    const ok = ed.chain().focus().insertContent(contenido).run()
    void escribirClave('plantillas:opciones', { ejemplo, nota }).catch(() => undefined)
    getStore().cerrarDialogo()
    getStore().avisar(ok ? `Plantilla «${elegida.nombre}» insertada. Todo se puede editar; si es larga, sigue en la cara siguiente.` : 'No se pudo insertar aquí. Prueba en una línea vacía.', ok ? 'ok' : 'error')
  }

  return (
    <Modal
      titulo="Plantillas de apuntes"
      icono={<LayoutTemplate size={18} />}
      ancho={980}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cancelar
          </button>
          <button className="btn primario" onClick={() => insertar()}>
            Insertar «{pl.nombre}»
          </button>
        </>
      }
    >
      <div className="cv-plantillas">
        <div className="cv-plantillas-lista">
          <label className="cv-plantillas-buscar">
            <Search size={14} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar: Cornell, Feynman, Kanban…" aria-label="Buscar plantilla" />
          </label>
          {GRUPOS_PLANTILLA.map((g) => {
            const del = lista.filter((x) => x.grupo === g.id)
            if (!del.length) return null
            return (
              <div key={g.id} role="group" aria-label={g.nombre}>
                <div className="cv-plantillas-grupo">{g.nombre}</div>
                {del.map((x) => (
                  <button key={x.id} className={`cv-plantillas-item ${x.id === pl.id ? 'on' : ''}`} aria-pressed={x.id === pl.id} onClick={() => setId(x.id)} onDoubleClick={() => insertar(x)}>
                    {x.nombre}
                  </button>
                ))}
              </div>
            )
          })}
          {!lista.length && <p className="cv-ayuda">No hay plantillas con «{q}».</p>}
        </div>
        <div className="cv-plantillas-detalle">
          <h3>{pl.nombre}</h3>
          <p>
            <strong>Para qué sirve:</strong> {pl.paraQue}
          </p>
          <p className="cv-ayuda">
            <strong>Cómo se usa:</strong> {pl.comoSeUsa}
          </p>
          <div className="cv-fila-botones">
            <label className="cv-check">
              <input type="checkbox" checked={ejemplo} onChange={(e) => setEjemplo(e.target.checked)} /> Con ejemplo de RR. HH.
            </label>
            <label className="cv-check">
              <input type="checkbox" checked={nota} onChange={(e) => setNota(e.target.checked)} /> Con la nota de cómo se usa
            </label>
          </div>
          <div className="cv-plantillas-vista" aria-label="Vista previa">
            <div className="cv-pm" dangerouslySetInnerHTML={{ __html: vista }} />
          </div>
          <p className="cv-ayuda">Se inserta donde está el cursor, como texto y tablas normales: puedes editar, borrar, dar formato y cambiar el ancho de las columnas.</p>
        </div>
      </div>
    </Modal>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import type { CalculoGuardado } from '../../types'
import { calculadora, soles, type Entradas } from '../../lib/calc/laboral'
import { borrarCalculo, diaLargo, existeCalculadora, guardarCalculo, horaCorta, migrarHistorialLocal, nombrePropuesto, renombrarCalculo } from '../../lib/calc/historial'

const VACIO: CalculoGuardado[] = []

/**
 * Historial de cálculos: guardar el cálculo de ahora con un nombre y ver los guardados por fecha y
 * hora (de esta calculadora o de todas), buscarlos, usarlos, renombrarlos o borrarlos.
 */
export function HistorialCalc({
  tipo,
  entradas,
  onUsar,
  onInsertar,
  textoUsar = 'Usar estos datos',
}: {
  /** Calculadora que está abierta. */
  tipo: string
  /** Datos de ahora (lo que se guarda). */
  entradas: Entradas
  /** Pone los datos guardados en la calculadora abierta (solo si es la misma calculadora). */
  onUsar: (h: CalculoGuardado) => void
  /** Inserta el cálculo guardado como una calculadora nueva en la hoja. */
  onInsertar?: (h: CalculoGuardado) => void
  textoUsar?: string
}) {
  const lista = useStore((s) => s.biblioteca.meta.historialCalc) ?? VACIO
  const [nombre, setNombre] = useState('')
  const [buscar, setBuscar] = useState('')
  const [todas, setTodas] = useState(false)
  const [editando, setEditando] = useState<string | null>(null)
  const [borrando, setBorrando] = useState<string | null>(null)
  const temporizador = useRef<number>(0)

  useEffect(() => {
    void migrarHistorialLocal()
    return () => window.clearTimeout(temporizador.current)
  }, [])

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    return lista.filter((h) => (todas || h.tipo === tipo) && (!q || `${h.nombre} ${calculadora(h.tipo).nombre} ${diaLargo(h.fecha)}`.toLowerCase().includes(q)))
  }, [lista, buscar, todas, tipo])

  // agrupados por día (los más nuevos primero)
  const dias = useMemo(() => {
    const out: { dia: string; items: CalculoGuardado[] }[] = []
    for (const h of [...visibles].sort((a, z) => z.fecha - a.fecha)) {
      const dia = diaLargo(h.fecha)
      const ult = out[out.length - 1]
      if (ult?.dia === dia) ult.items.push(h)
      else out.push({ dia, items: [h] })
    }
    return out
  }, [visibles])

  const guardar = () => {
    const h = guardarCalculo(tipo, entradas, nombre)
    setNombre('')
    useStore.getState().avisar(`Guardado: «${h.nombre}», ${horaCorta(h.fecha)}`)
  }

  const pedirBorrar = (id: string) => {
    if (borrando !== id) {
      setBorrando(id)
      window.clearTimeout(temporizador.current)
      temporizador.current = window.setTimeout(() => setBorrando(null), 3500)
      return
    }
    borrarCalculo(id)
    setBorrando(null)
  }

  const deEsta = lista.filter((h) => h.tipo === tipo).length

  return (
    <div className="cv-hcalc">
      <form
        className="cv-hcalc-guardar"
        onSubmit={(e) => {
          e.preventDefault()
          guardar()
        }}
      >
        <label>
          <span>Nombre del cálculo</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={`${nombrePropuesto(tipo)} (p. ej. «${calculadora(tipo).corto} mayo Transensa obras»)`} maxLength={120} />
        </label>
        <button type="submit" className="btn primario btn-sm" title="Guardar los datos de ahora con este nombre, la fecha y la hora">
          Guardar cálculo
        </button>
      </form>

      <div className="cv-hcalc-filtros">
        <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar por nombre o fecha…" aria-label="Buscar en el historial" />
        <label title="Ver también los cálculos de las otras calculadoras">
          <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Todas las calculadoras
        </label>
      </div>

      {!visibles.length && (
        <p className="cv-vacio">
          {lista.length && !todas && !buscar ? `Aún no guardaste cálculos de ${calculadora(tipo).corto} (hay ${lista.length} de otras calculadoras).` : buscar ? 'Nada coincide con lo que buscas.' : 'Aún no guardaste cálculos. Ponle un nombre y pulsa «Guardar cálculo».'}
        </p>
      )}

      {dias.map((d) => (
        <section key={d.dia} className="cv-hcalc-dia">
          <h5>{d.dia}</h5>
          <ul>
            {d.items.map((h) => {
              const existe = existeCalculadora(h.tipo)
              const misma = h.tipo === tipo
              return (
                <li key={h.id} className="cv-hcalc-item">
                  <div className="cv-hcalc-linea">
                    <time dateTime={new Date(h.fecha).toISOString()}>{horaCorta(h.fecha)}</time>
                    {editando === h.id ? (
                      <input
                        className="cv-hcalc-renombrar"
                        defaultValue={h.nombre}
                        autoFocus
                        maxLength={120}
                        aria-label="Nuevo nombre"
                        onBlur={(e) => {
                          renombrarCalculo(h.id, e.target.value)
                          setEditando(null)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                          if (e.key === 'Escape') {
                            e.preventDefault()
                            setEditando(null)
                          }
                        }}
                      />
                    ) : (
                      <strong className="cv-hcalc-nombre" title="Doble clic para cambiar el nombre" onDoubleClick={() => setEditando(h.id)}>
                        {h.nombre}
                      </strong>
                    )}
                    {typeof h.total === 'number' && <span className="cv-hcalc-total">{soles(h.total)}</span>}
                  </div>
                  {(todas || !misma) && <small className="cv-hcalc-tipo">{existe ? calculadora(h.tipo).nombre : `${h.tipo} (ya no existe)`}</small>}
                  <div className="cv-hcalc-acciones">
                    {misma && (
                      <button type="button" className="btn btn-sm" onClick={() => onUsar(h)} title="Poner estos datos en la calculadora (Ctrl+Z lo deshace)">
                        {textoUsar}
                      </button>
                    )}
                    {onInsertar && existe && (
                      <button type="button" className="btn btn-sm" onClick={() => onInsertar(h)} title="Insertar este cálculo como una calculadora nueva">
                        Insertar como nueva
                      </button>
                    )}
                    <button type="button" className="btn btn-sm" onClick={() => setEditando(h.id)} title="Cambiar el nombre">
                      Renombrar
                    </button>
                    <button type="button" className={`btn btn-sm${borrando === h.id ? ' peligro' : ''}`} onClick={() => pedirBorrar(h.id)} title="Borrar del historial">
                      {borrando === h.id ? '¿Borrar? Pulsa otra vez' : 'Borrar'}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {!todas && deEsta < lista.length && visibles.length > 0 && <p className="cv-ayuda">Hay {lista.length - deEsta} cálculos de otras calculadoras: marca «Todas las calculadoras» para verlos.</p>}
    </div>
  )
}

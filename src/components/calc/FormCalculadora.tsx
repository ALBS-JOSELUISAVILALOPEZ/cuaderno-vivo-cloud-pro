import { calculadora, calcularSeguro, formatear, soles, type DefCalculadora, type Entradas, type Resultado } from '../../lib/calc/laboral'

export { calcularSeguro }

interface Props {
  def: DefCalculadora
  entradas: Entradas
  onChange: (e: Entradas) => void
  soloLectura?: boolean
  compacto?: boolean
}

/** Formulario en vivo: cada cambio recalcula al instante. */
export function FormCalculadora({ def, entradas, onChange, soloLectura, compacto }: Props) {
  const res = calcularSeguro(def, entradas)
  const cambiar = (id: string, v: Entradas[string]) => {
    let e = { ...entradas, [id]: v }
    if (def.alCambiar) e = def.alCambiar(id, e)
    onChange(e)
  }
  return (
    <div className={`cv-calc ${compacto ? 'compacto' : ''}`}>
      <div className="cv-calc-campos">
        {def.campos
          .filter((c) => !c.visible || c.visible(entradas))
          .map((c) => {
            const id = `calc-${def.id}-${c.id}`
            const v = entradas[c.id] ?? c.defecto
            return (
              <div key={c.id} className={`cv-calc-campo tipo-${c.tipo}`}>
                {c.tipo === 'check' ? (
                  <label htmlFor={id} className="cv-check">
                    <input id={id} type="checkbox" checked={v === true} disabled={soloLectura} onChange={(e) => cambiar(c.id, e.target.checked)} />
                    <span>{c.etiqueta}</span>
                  </label>
                ) : (
                  <>
                    <label htmlFor={id}>{c.etiqueta}</label>
                    {c.tipo === 'select' ? (
                      <select id={id} value={String(v)} disabled={soloLectura} onChange={(e) => cambiar(c.id, e.target.value)}>
                        {c.opciones!.map((o) => (
                          <option key={o.valor} value={o.valor}>
                            {o.etiqueta}
                          </option>
                        ))}
                      </select>
                    ) : c.tipo === 'area' ? (
                      <textarea id={id} value={String(v)} rows={4} readOnly={soloLectura} onChange={(e) => cambiar(c.id, e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
                    ) : (
                      <input
                        id={id}
                        type={c.tipo === 'numero' ? 'number' : 'text'}
                        value={typeof v === 'boolean' ? '' : String(v)}
                        step={c.paso ?? 'any'}
                        min={c.min}
                        max={c.max}
                        readOnly={soloLectura}
                        onChange={(e) => cambiar(c.id, c.tipo === 'numero' ? (e.target.value === '' ? 0 : Number(e.target.value)) : e.target.value)}
                        onKeyDown={(e) => e.stopPropagation()}
                      />
                    )}
                  </>
                )}
                {c.ayuda && !compacto && <small className="ayuda">{c.ayuda}</small>}
              </div>
            )
          })}
      </div>
      <ResultadoCalc res={res} />
      <p className="cv-calc-base">Base: {def.base}</p>
    </div>
  )
}

export function ResultadoCalc({ res }: { res: Resultado }) {
  if (res.error) return <div className="cv-calc-error">⚠ {res.error}</div>
  return (
    <div className="cv-calc-res">
      <table>
        <tbody>
          {res.filas.map((f, i) =>
            f.tipo === 'seccion' ? (
              <tr key={i} className="seccion">
                <td colSpan={2}>{f.etiqueta}</td>
              </tr>
            ) : (
              <tr key={i} className={f.destacado ? 'dest' : ''}>
                <td>{f.etiqueta}</td>
                <td className="num">{formatear(f)}</td>
              </tr>
            ),
          )}
        </tbody>
        {res.total && (
          <tfoot>
            <tr>
              <td>{res.total.etiqueta}</td>
              <td className="num">{soles(res.total.valor)}</td>
            </tr>
          </tfoot>
        )}
      </table>
      {!!res.avisos?.length && (
        <ul className="cv-calc-avisos">
          {res.avisos.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      {res.notas.length > 0 && (
        <ul className="cv-calc-notas">
          {res.notas.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Texto plano del resultado (historial, copiar, exportar). */
export function resumenTexto(defId: string, e: Entradas): string {
  const def = calculadora(defId)
  const r = calcularSeguro(def, e)
  if (r.error) return `${def.corto}: error — ${r.error}`
  const filas = r.filas.map((f) => (f.tipo === 'seccion' ? `— ${f.etiqueta} —` : `${f.etiqueta}: ${formatear(f)}`)).join('\n')
  return `${def.nombre}\n${filas}${r.total ? `\n${r.total.etiqueta}: ${soles(r.total.valor)}` : ''}`
}

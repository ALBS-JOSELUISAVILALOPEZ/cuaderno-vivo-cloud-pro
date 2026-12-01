import { useEffect, useState } from 'react'
import { Calculator, Copy, History, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Modal } from './Modal'
import { editorDestino } from './util'
import { getStore } from '../../store/useStore'
import { CALCULADORAS, calculadora, entradasPorDefecto, GRUPOS_CALC, PARAMETROS, type Entradas } from '../../lib/calc/laboral'
import { FormCalculadora, resumenTexto } from '../calc/FormCalculadora'
import { leerClave, escribirClave } from '../../lib/storage'
import { copiarAlPortapapeles } from '../../lib/archivos'
import { ahora, formatoFecha, uid } from '../../lib/ids'

interface EntradaHist {
  id: string
  tipo: string
  entradas: Entradas
  resumen: string
  fecha: number
}

const CLAVE_ENTRADAS = 'calc:entradas'
const CLAVE_HIST = 'calc:historial'

/** Calculadoras laborales (Perú). Los valores escritos se recuerdan y hay historial. */
export function DialogoCalculadoras({ tipo: tipoInicial }: { tipo?: string }) {
  const [tipo, setTipo] = useState(tipoInicial ?? CALCULADORAS[0].id)
  const [todas, setTodas] = useState<Record<string, Entradas>>({})
  const [hist, setHist] = useState<EntradaHist[]>([])
  const [verHist, setVerHist] = useState(false)
  const def = calculadora(tipo)
  const entradas = todas[tipo] ?? entradasPorDefecto(def)

  useEffect(() => {
    void leerClave<Record<string, Entradas>>(CLAVE_ENTRADAS).then((v) => v && setTodas(v))
    void leerClave<EntradaHist[]>(CLAVE_HIST).then((v) => v && setHist(v))
  }, [])

  const cambiar = (e: Entradas) => {
    const n = { ...todas, [tipo]: e }
    setTodas(n)
    void escribirClave(CLAVE_ENTRADAS, n)
  }
  const reiniciar = () => cambiar(entradasPorDefecto(def))
  const guardarHist = () => {
    const h = [{ id: uid('calc'), tipo, entradas, resumen: resumenTexto(tipo, entradas), fecha: ahora() }, ...hist].slice(0, 60)
    setHist(h)
    void escribirClave(CLAVE_HIST, h)
    getStore().avisar('Guardado en el historial')
  }
  const borrarHist = (id: string) => {
    const h = hist.filter((x) => x.id !== id)
    setHist(h)
    void escribirClave(CLAVE_HIST, h)
  }
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) {
      getStore().avisar('Haz clic primero dentro de una hoja para elegir dónde insertar.', 'info')
      return
    }
    ed.chain().focus().insertarCalculadora(tipo, entradas).run()
    getStore().cerrarDialogo()
    getStore().avisar('Calculadora insertada: sigue calculando en vivo dentro de la hoja')
  }
  const copiar = async () => {
    const ok = await copiarAlPortapapeles(resumenTexto(tipo, entradas))
    getStore().avisar(ok ? 'Resultado copiado' : 'No se pudo copiar', ok ? 'ok' : 'error')
  }

  return (
    <Modal
      titulo="Calculadoras laborales"
      icono={<Calculator size={18} />}
      ancho={860}
      pie={
        <>
          <button className="btn" onClick={() => setVerHist(!verHist)}>
            <History size={14} /> Historial ({hist.length})
          </button>
          <span className="cv-espaciador" />
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cerrar
          </button>
          <button className="btn" onClick={copiar}>
            <Copy size={14} /> Copiar
          </button>
          <button className="btn" onClick={guardarHist}>
            <History size={14} /> Guardar
          </button>
          <button className="btn primario" onClick={insertar}>
            <Plus size={14} /> Insertar en la hoja
          </button>
        </>
      }
    >
      <div className="cv-calc-dialogo">
        <nav className="cv-calc-tabs" aria-label="Calculadoras">
          {GRUPOS_CALC.map((g) => {
            const lista = CALCULADORAS.filter((c) => (c.grupo ?? 'Tuya') === g)
            if (!lista.length) return null
            return (
              <div key={g} className="cv-calc-grupo" role="group" aria-label={g}>
                <span className="cv-calc-grupo-tit">{g}</span>
                {lista.map((c) => (
                  <button key={c.id} className={c.id === tipo ? 'on' : ''} aria-current={c.id === tipo} onClick={() => setTipo(c.id)} title={c.nombre}>
                    {c.corto}
                  </button>
                ))}
              </div>
            )
          })}
          <p className="cv-calc-param">
            UIT 2026: S/ {PARAMETROS.uit.toLocaleString('es-PE')}
            <br />
            RMV: S/ {PARAMETROS.rmv.toLocaleString('es-PE')}
          </p>
        </nav>
        <div className="cv-calc-cuerpo">
          <div className="cv-calc-cab">
            <h3>{def.nombre}</h3>
            <button className="btn btn-sm" onClick={reiniciar} title="Volver a los valores de ejemplo">
              <RotateCcw size={14} /> Reiniciar
            </button>
          </div>
          <FormCalculadora def={def} entradas={entradas} onChange={cambiar} />
          {verHist && (
            <section className="cv-calc-hist" aria-label="Historial de cálculos">
              <h4>Historial</h4>
              {!hist.length && <p className="cv-vacio">Aún no guardaste cálculos.</p>}
              <ul>
                {hist.map((h) => (
                  <li key={h.id}>
                    <button
                      className="cv-calc-hist-item"
                      title="Cargar estos valores"
                      onClick={() => {
                        if (!CALCULADORAS.some((c) => c.id === h.tipo)) return getStore().avisar('Esa calculadora ya no existe', 'error')
                        setTipo(h.tipo)
                        setTodas((t) => ({ ...t, [h.tipo]: h.entradas }))
                      }}
                    >
                      <small>{formatoFecha(h.fecha)}</small>
                      <pre>{h.resumen}</pre>
                    </button>
                    <button className="btn-icono peligro" title="Borrar del historial" onClick={() => borrarHist(h.id)}>
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </Modal>
  )
}

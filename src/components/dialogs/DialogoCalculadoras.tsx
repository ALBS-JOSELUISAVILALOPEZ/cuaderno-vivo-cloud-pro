import { useEffect, useState } from 'react'
import { Calculator, Copy, History, Plus, RotateCcw } from 'lucide-react'
import { Modal } from './Modal'
import { editorDestino } from './util'
import { getStore, useStore } from '../../store/useStore'
import { CALCULADORAS, calculadora, entradasPorDefecto, GRUPOS_CALC, PARAMETROS, type Entradas } from '../../lib/calc/laboral'
import { FormCalculadora, resumenTexto } from '../calc/FormCalculadora'
import { HistorialCalc } from '../calc/HistorialCalc'
import { leerClave, escribirClave } from '../../lib/storage'
import { copiarAlPortapapeles } from '../../lib/archivos'
import { guardarCalculo } from '../../lib/calc/historial'

const CLAVE_ENTRADAS = 'calc:entradas'

/**
 * Calculadoras laborales (Perú). Los valores escritos se recuerdan. Cada calculadora insertada queda
 * en el historial (con nombre, fecha y hora), y también puedes guardar un cálculo sin insertarlo.
 */
export function DialogoCalculadoras({ tipo: tipoInicial }: { tipo?: string }) {
  const [tipo, setTipo] = useState(tipoInicial ?? CALCULADORAS[0].id)
  const [todas, setTodas] = useState<Record<string, Entradas>>({})
  const [verHist, setVerHist] = useState(false)
  const nHist = useStore((s) => s.biblioteca.meta.historialCalc?.length ?? 0)
  const def = calculadora(tipo)
  const entradas = todas[tipo] ?? entradasPorDefecto(def)

  useEffect(() => {
    void leerClave<Record<string, Entradas>>(CLAVE_ENTRADAS).then((v) => v && setTodas(v))
  }, [])

  const cambiar = (e: Entradas) => {
    const n = { ...todas, [tipo]: e }
    setTodas(n)
    void escribirClave(CLAVE_ENTRADAS, n)
  }
  const reiniciar = () => cambiar(entradasPorDefecto(def))
  const insertar = () => {
    const ed = editorDestino()
    if (!ed) {
      getStore().avisar('Haz clic primero dentro de una hoja para elegir dónde insertar.', 'info')
      return
    }
    ed.chain().focus().insertarCalculadora(tipo, entradas).run()
    const h = guardarCalculo(tipo, entradas)
    getStore().cerrarDialogo()
    getStore().avisar(`Calculadora insertada y guardada en el historial como «${h.nombre}» (cámbiale el nombre en 🕘 Historial)`)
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
          <button className="btn" onClick={() => setVerHist(!verHist)} aria-expanded={verHist}>
            <History size={14} /> Historial ({nHist})
          </button>
          <span className="cv-espaciador" />
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cerrar
          </button>
          <button className="btn" onClick={copiar}>
            <Copy size={14} /> Copiar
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
              <h4>Historial de cálculos</h4>
              <HistorialCalc
                tipo={tipo}
                entradas={entradas}
                textoUsar="Cargar estos datos"
                onUsar={(h) => setTodas((t) => ({ ...t, [h.tipo]: { ...entradasPorDefecto(calculadora(h.tipo)), ...h.entradas } }))}
              />
            </section>
          )}
        </div>
      </div>
    </Modal>
  )
}

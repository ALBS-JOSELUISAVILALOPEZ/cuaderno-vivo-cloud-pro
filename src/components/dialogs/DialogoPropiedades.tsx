import { useState } from 'react'
import { Settings2, Check } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { getStore, useStore, numeracion } from '../../store/useStore'
import { COLORES_HOJA, dimensionesMm, FUENTES, MARGENES_PRESET, PROPS_DEFECTO, ptAPx, pxAPt, TAMANOS } from '../../lib/paper'
import type { Alcance, Margenes, PropsCara, TamanoHoja, Trama } from '../../types'
import { cambiarModo } from '../Pagina'

const ALCANCES: [Alcance, string][] = [
  ['cara', 'Solo esta cara'],
  ['hoja', 'Esta hoja (todas sus caras)'],
  ['cuaderno', 'Todo el cuaderno'],
  ['libro', 'Todo el libro'],
  ['tomo', 'Todo el tomo'],
  ['global', 'Toda la biblioteca'],
]

function SelectorAlcance({ valor, onChange, id }: { valor: Alcance; onChange: (a: Alcance) => void; id: string }) {
  return (
    <select id={id} className="cv-alcance" value={valor} onChange={(e) => onChange(e.target.value as Alcance)} aria-label="Aplicar a">
      {ALCANCES.map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </select>
  )
}

function Grupo({ titulo, numero, children, onAplicar }: { titulo: string; numero: number; children: React.ReactNode; onAplicar: (a: Alcance) => void }) {
  const [alcance, setAlcance] = useState<Alcance>('cara')
  const id = `alc-${numero}`
  return (
    <section className="cv-grupo-props" aria-labelledby={`g-${numero}`}>
      <h3 id={`g-${numero}`}>
        <span className="cv-num-grupo">{numero}</span> {titulo}
      </h3>
      <div className="cv-grupo-cuerpo">{children}</div>
      <div className="cv-grupo-pie">
        <label htmlFor={id}>Aplicar a</label>
        <SelectorAlcance id={id} valor={alcance} onChange={setAlcance} />
        <button className="btn primario btn-sm" onClick={() => onAplicar(alcance)}>
          <Check size={14} /> Aplicar
        </button>
      </div>
    </section>
  )
}

/** Propiedades de la cara en 3 grupos (+ letra base), cada uno con su alcance. */
export function DialogoPropiedades({ caraId: idProp }: { caraId?: string }) {
  const caraId = idProp ?? getStore().ui.caraActivaId ?? ''
  const cara = useStore((s) => s.biblioteca.caras[caraId])
  const numHoja = useStore((s) => numeracion(s.biblioteca, caraId).hoja)
  const [p, setP] = useState<PropsCara>(() => ({ ...PROPS_DEFECTO, ...(cara?.props ?? {}), margenes: { ...(cara?.props.margenes ?? PROPS_DEFECTO.margenes) } }))
  const [titulo, setTitulo] = useState(cara?.titulo ?? '')
  if (!cara) {
    return (
      <Modal titulo="Propiedades">
        <p className="cv-vacio">Selecciona primero una cara.</p>
      </Modal>
    )
  }
  const set = (patch: Partial<PropsCara>) => setP((x) => ({ ...x, ...patch }))
  const setM = (k: keyof Margenes, v: number) => setP((x) => ({ ...x, margenes: { ...x.margenes, [k]: Math.max(0, Math.min(80, v)) } }))
  const d = dimensionesMm(p)
  const aplicar = (valores: Partial<PropsCara>, alcance: Alcance, nombre: string) => {
    const n = getStore().aplicarProps(caraId, valores, alcance)
    getStore().avisar(`${nombre}: aplicado a ${n} cara${n === 1 ? '' : 's'}`)
  }
  const presetMargen = (Object.entries(MARGENES_PRESET) as [string, number][]).find(([, v]) => Object.values(p.margenes).every((m) => m === v))?.[0] ?? 'personalizado'

  return (
    <Modal
      titulo={`Propiedades · Hoja ${numHoja} · ${cara.titulo}`}
      icono={<Settings2 size={18} />}
      ancho={760}
      pie={
        <button className="btn" onClick={() => getStore().cerrarDialogo()}>
          Cerrar
        </button>
      }
    >
      <div className="cv-props-cara">
        <Campo etiqueta="Nombre de la cara" id="pc-titulo">
          <input
            id="pc-titulo"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            onBlur={() => titulo.trim() && titulo !== cara.titulo && getStore().renombrar('cara', caraId, titulo.trim())}
          />
        </Campo>
        <Campo etiqueta="Modo de esta cara" id="pc-modo" ayuda={cara.modo === 'paginado' ? 'Lo que no quepa pasa a la cara siguiente (o a una hoja nueva).' : 'La cara crece hacia abajo mientras escribes.'}>
          <div className="cv-segmentado" id="pc-modo" role="radiogroup">
            <button role="radio" aria-checked={cara.modo === 'paginado'} className={cara.modo === 'paginado' ? 'on' : ''} onClick={() => cara.modo !== 'paginado' && cambiarModo(caraId)}>
              Paginado
            </button>
            <button role="radio" aria-checked={cara.modo === 'expandible'} className={cara.modo === 'expandible' ? 'on' : ''} onClick={() => cara.modo !== 'expandible' && cambiarModo(caraId)}>
              Expandible
            </button>
          </div>
        </Campo>
      </div>

      <Grupo numero={1} titulo="Tamaño, orientación y márgenes" onAplicar={(a) => aplicar({ tamano: p.tamano, anchoMm: p.anchoMm, altoMm: p.altoMm, orientacion: p.orientacion, margenes: p.margenes }, a, 'Tamaño y márgenes')}>
        <div className="cv-fila-campos">
          <Campo etiqueta="Tamaño" id="pr-tam">
            <select
              id="pr-tam"
              value={p.tamano}
              onChange={(e) => {
                const t = e.target.value as TamanoHoja
                if (t === 'custom') set({ tamano: t, anchoMm: Math.round(d.w), altoMm: Math.round(d.h) })
                else set({ tamano: t, anchoMm: TAMANOS[t].w, altoMm: TAMANOS[t].h })
              }}
            >
              {(Object.keys(TAMANOS) as Exclude<TamanoHoja, 'custom'>[]).map((t) => (
                <option key={t} value={t}>
                  {TAMANOS[t].nombre}
                </option>
              ))}
              <option value="custom">Personalizado…</option>
            </select>
          </Campo>
          <Campo etiqueta="Orientación" id="pr-ori">
            <div className="cv-segmentado" id="pr-ori" role="radiogroup">
              <button role="radio" aria-checked={p.orientacion === 'vertical'} className={p.orientacion === 'vertical' ? 'on' : ''} onClick={() => set({ orientacion: 'vertical' })}>
                ▯ Vertical
              </button>
              <button role="radio" aria-checked={p.orientacion === 'horizontal'} className={p.orientacion === 'horizontal' ? 'on' : ''} onClick={() => set({ orientacion: 'horizontal' })}>
                ▭ Horizontal
              </button>
            </div>
          </Campo>
        </div>
        {p.tamano === 'custom' && (
          <div className="cv-fila-campos">
            <Campo etiqueta="Ancho (mm)" id="pr-w">
              <input id="pr-w" type="number" min={50} max={1200} value={p.anchoMm} onChange={(e) => set({ anchoMm: Number(e.target.value) || 210 })} />
            </Campo>
            <Campo etiqueta="Alto (mm)" id="pr-h">
              <input id="pr-h" type="number" min={50} max={2000} value={p.altoMm} onChange={(e) => set({ altoMm: Number(e.target.value) || 297 })} />
            </Campo>
          </div>
        )}
        <p className="cv-ayuda">
          Resultado: {Math.round(d.w)} × {Math.round(d.h)} mm
        </p>
        <div className="cv-fila-campos">
          <Campo etiqueta="Márgenes" id="pr-mpre">
            <select
              id="pr-mpre"
              value={presetMargen}
              onChange={(e) => {
                const v = MARGENES_PRESET[e.target.value as keyof typeof MARGENES_PRESET]
                if (v) set({ margenes: { top: v, right: v, bottom: v, left: v } })
              }}
            >
              <option value="estrecho">Estrechos (12,7 mm)</option>
              <option value="normal">Normales (20 mm)</option>
              <option value="amplio">Amplios (28 mm)</option>
              <option value="personalizado" disabled>
                Personalizados
              </option>
            </select>
          </Campo>
          {(['top', 'right', 'bottom', 'left'] as (keyof Margenes)[]).map((k) => (
            <Campo key={k} etiqueta={{ top: 'Superior', right: 'Derecho', bottom: 'Inferior', left: 'Izquierdo' }[k]} id={`pr-m-${k}`}>
              <input id={`pr-m-${k}`} type="number" min={0} max={80} step={0.5} value={p.margenes[k]} onChange={(e) => setM(k, Number(e.target.value))} />
            </Campo>
          ))}
        </div>
      </Grupo>

      <Grupo numero={2} titulo="Trama y regla" onAplicar={(a) => aplicar({ trama: p.trama, tramaMm: p.tramaMm, tramaColor: p.tramaColor, regla: p.regla }, a, 'Trama y regla')}>
        <div className="cv-fila-campos">
          <Campo etiqueta="Trama" id="pr-trama">
            <select id="pr-trama" value={p.trama} onChange={(e) => set({ trama: e.target.value as Trama })}>
              <option value="liso">Liso</option>
              <option value="rayado">Rayado</option>
              <option value="cuadriculado">Cuadriculado</option>
              <option value="punteado">Punteado</option>
            </select>
          </Campo>
          <Campo etiqueta="Separación (mm)" id="pr-tmm">
            <input id="pr-tmm" type="number" min={3} max={20} step={0.5} value={p.tramaMm} onChange={(e) => set({ tramaMm: Number(e.target.value) || 7 })} />
          </Campo>
          <Campo etiqueta="Color de la trama" id="pr-tcol">
            <input id="pr-tcol" type="color" value={p.tramaColor} onChange={(e) => set({ tramaColor: e.target.value })} />
          </Campo>
        </div>
        <label className="cv-check">
          <input type="checkbox" checked={p.regla} onChange={(e) => set({ regla: e.target.checked })} />
          <span>Mostrar regla en milímetros (arriba e izquierda, con los márgenes sombreados)</span>
        </label>
      </Grupo>

      <Grupo numero={3} titulo="Color de la hoja" onAplicar={(a) => aplicar({ colorHoja: p.colorHoja }, a, 'Color de hoja')}>
        <div className="cv-colores" role="radiogroup" aria-label="Color de la hoja">
          {COLORES_HOJA.map((c) => (
            <button key={c} role="radio" aria-checked={c === p.colorHoja} aria-label={c} className={`cv-color grande ${c === p.colorHoja ? 'on' : ''}`} style={{ background: c }} onClick={() => set({ colorHoja: c })} />
          ))}
          <input type="color" value={p.colorHoja} onChange={(e) => set({ colorHoja: e.target.value })} aria-label="Otro color" />
        </div>
      </Grupo>

      <Grupo numero={4} titulo="Letra base de la cara" onAplicar={(a) => aplicar({ fuenteBase: p.fuenteBase, tamanoBasePx: p.tamanoBasePx, interlineado: p.interlineado }, a, 'Letra base')}>
        <p className="cv-ayuda">Es la letra de todo lo que no tenga un formato propio. Para cambiar solo una palabra, selecciónala y usa la barra de formato.</p>
        <div className="cv-fila-campos">
          <Campo etiqueta="Fuente" id="pr-f">
            <select id="pr-f" value={p.fuenteBase} onChange={(e) => set({ fuenteBase: e.target.value })}>
              {FUENTES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Tamaño (pt, como Word)" id="pr-fs">
            <input id="pr-fs" type="number" min={6} max={54} step={0.5} value={Math.round(pxAPt(p.tamanoBasePx) * 10) / 10} onChange={(e) => set({ tamanoBasePx: ptAPx(Math.max(6, Math.min(54, Number(e.target.value) || 11))) })} />
          </Campo>
          <Campo etiqueta="Interlineado" id="pr-il">
            <select id="pr-il" value={String(p.interlineado)} onChange={(e) => set({ interlineado: Number(e.target.value) })}>
              {[1, 1.15, 1.3, 1.5, 1.75, 2, 2.5].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Campo>
        </div>
      </Grupo>
    </Modal>
  )
}

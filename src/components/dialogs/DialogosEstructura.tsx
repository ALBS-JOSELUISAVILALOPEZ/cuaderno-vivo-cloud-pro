import { useMemo, useState } from 'react'
import { AlertTriangle, FilePlus2, FolderInput, Info, LibraryBig, Trash2 } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { useStore, getStore, carasDeCuaderno } from '../../store/useStore'
import { contenidoDe } from '../panels/Biblioteca'
import { faltantesPlantilla, PLANTILLA_BIBLIOTECA, tomosDeEjemplo } from '../../lib/plantillaBiblioteca'
import { crearSnapshot } from '../../lib/storage'
import { guardarAhora } from '../../store/persistencia'
import type { ModoCara, NivelNodo, Orientacion, TipoCuaderno } from '../../types'

const NOMBRE: Record<NivelNodo, string> = { tomo: 'tomo', libro: 'libro', cuaderno: 'cuaderno', hoja: 'hoja', cara: 'cara' }

export function DialogoNuevoNodo({ nivel, padreId }: { nivel: 'tomo' | 'libro' | 'cuaderno'; padreId?: string }) {
  const b = useStore((s) => s.biblioteca)
  const [titulo, setTitulo] = useState('')
  const [tipo, setTipo] = useState<TipoCuaderno>('sesion')
  const tomoInicial = padreId && nivel === 'libro' ? padreId : padreId && nivel === 'cuaderno' ? b.libros[padreId]?.tomoId : b.tomoIds[0]
  const [tomoId, setTomoId] = useState(tomoInicial ?? '')
  const [libroId, setLibroId] = useState(nivel === 'cuaderno' ? (padreId ?? b.tomos[tomoInicial ?? '']?.libroIds[0] ?? '') : '')
  const libros = b.tomos[tomoId]?.libroIds ?? []
  const valido = nivel === 'tomo' || (nivel === 'libro' && tomoId) || (nivel === 'cuaderno' && libroId)
  const crear = () => {
    const st = getStore()
    if (nivel === 'tomo') st.crearTomo(titulo.trim())
    if (nivel === 'libro' && tomoId) st.crearLibro(tomoId, titulo.trim())
    if (nivel === 'cuaderno' && libroId) {
      const id = st.crearCuaderno(libroId, titulo.trim(), tipo)
      st.abrirCuaderno(id)
    }
    st.cerrarDialogo()
    st.avisar(`${NOMBRE[nivel][0].toUpperCase() + NOMBRE[nivel].slice(1)} creado`)
  }
  return (
    <Modal
      titulo={`Nuevo ${NOMBRE[nivel]}`}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cancelar
          </button>
          <button className="btn primario" disabled={!valido} onClick={crear}>
            Crear
          </button>
        </>
      }
    >
      <Campo etiqueta="Nombre" id="nn-titulo">
        <input id="nn-titulo" value={titulo} placeholder={nivel === 'tomo' ? 'Ej. Legislación laboral y nóminas' : nivel === 'libro' ? 'Ej. Beneficios sociales' : 'Ej. CTS'} onChange={(e) => setTitulo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && valido && crear()} />
      </Campo>
      {nivel !== 'tomo' && (
        <Campo etiqueta="Tomo" id="nn-tomo">
          <select
            id="nn-tomo"
            value={tomoId}
            onChange={(e) => {
              setTomoId(e.target.value)
              setLibroId(b.tomos[e.target.value]?.libroIds[0] ?? '')
            }}
          >
            {b.tomoIds.map((t) => (
              <option key={t} value={t}>
                {b.tomos[t].titulo}
              </option>
            ))}
          </select>
        </Campo>
      )}
      {nivel === 'cuaderno' && (
        <>
          <Campo etiqueta="Libro" id="nn-libro">
            <select id="nn-libro" value={libroId} onChange={(e) => setLibroId(e.target.value)}>
              {libros.map((l) => (
                <option key={l} value={l}>
                  {b.libros[l].titulo}
                </option>
              ))}
            </select>
          </Campo>
          {!libros.length && <p className="cv-aviso">Este tomo no tiene libros. Crea primero un libro.</p>}
          <fieldset className="cv-opciones">
            <legend>Tipo de cuaderno</legend>
            <label className="cv-check">
              <input type="radio" name="tipo" checked={tipo === 'sesion'} onChange={() => setTipo('sesion')} />
              <span>
                <strong>Exploratorio</strong>: temas independientes dentro de un mismo curso o programa (por ejemplo, Oracle)
              </span>
            </label>
            <label className="cv-check">
              <input type="radio" name="tipo" checked={tipo === 'estructurado'} onChange={() => setTipo('estructurado')} />
              <span>
                <strong>Estructurado</strong>: temas en secuencia, uno tras otro (por ejemplo, una ley artículo por artículo)
              </span>
            </label>
          </fieldset>
        </>
      )}
    </Modal>
  )
}

function caraAnterior(hojaId?: string, despuesDeCaraId?: string, cuadernoId?: string): string | null {
  const b = getStore().biblioteca
  if (despuesDeCaraId) return despuesDeCaraId
  if (hojaId) {
    const h = b.hojas[hojaId]
    return h?.caraIds[h.caraIds.length - 1] ?? null
  }
  if (cuadernoId) {
    const caras = carasDeCuaderno(b, cuadernoId)
    return caras[caras.length - 1]?.id ?? null
  }
  return getStore().ui.caraActivaId
}

/** Cuántas crear de una vez, con − y + (empieza en 1). */
function Cantidad({ id, valor, onCambiar, unidad }: { id: string; valor: number; onCambiar: (n: number) => void; unidad: [string, string] }) {
  const fijar = (n: number) => onCambiar(Math.max(1, Math.min(50, Math.round(n) || 1)))
  return (
    <Campo etiqueta="¿Cuántas?" id={id}>
      <div className="cv-cantidad">
        <button type="button" className="btn btn-sm" aria-label="Una menos" disabled={valor <= 1} onClick={() => fijar(valor - 1)}>
          −
        </button>
        <input id={id} type="number" inputMode="numeric" min={1} max={50} value={valor} onChange={(e) => fijar(Number(e.target.value))} />
        <button type="button" className="btn btn-sm" aria-label="Una más" disabled={valor >= 50} onClick={() => fijar(valor + 1)}>
          +
        </button>
        <span>{valor === 1 ? unidad[0] : unidad[1]} después de esta</span>
      </div>
    </Campo>
  )
}

export function DialogoNuevaHoja({ cuadernoId: cid, despuesDeCaraId }: { cuadernoId?: string; despuesDeCaraId?: string }) {
  const b = useStore((s) => s.biblioteca)
  const uiCuaderno = useStore((s) => s.ui.cuadernoId)
  const cuadernoId = cid ?? (despuesDeCaraId ? b.hojas[b.caras[despuesDeCaraId]?.hojaId]?.cuadernoId : uiCuaderno) ?? ''
  const base = caraAnterior(undefined, despuesDeCaraId, cuadernoId)
  const caraBase = base ? b.caras[base] : undefined
  const [titulo, setTitulo] = useState('')
  const [modoA, setModoA] = useState<ModoCara>('paginado')
  const [modoB, setModoB] = useState<ModoCara>('paginado')
  const [orientacion, setOrientacion] = useState<Orientacion>(caraBase?.props.orientacion ?? 'vertical')
  const [ambas, setAmbas] = useState(true)
  const [cuantas, setCuantas] = useState(1)
  const crear = () => {
    const st = getStore()
    let despuesDeHojaId = despuesDeCaraId ? st.biblioteca.caras[despuesDeCaraId]?.hojaId : null
    let primera: string | undefined
    for (let i = 0; i < cuantas; i++) {
      const { hojaId, caraIds } = st.crearHoja({ cuadernoId, despuesDeHojaId, modoA, modoB, ambasCaras: ambas, orientacion, heredarDeCaraId: base, titulo: titulo.trim() })
      primera ??= caraIds[0]
      despuesDeHojaId = hojaId
    }
    st.cerrarDialogo()
    if (primera) st.irA(primera, { pos: 0 })
    st.avisar(cuantas === 1 ? 'Hoja creada' : `${cuantas} hojas creadas`)
  }
  return (
    <Modal
      titulo="Nueva hoja"
      icono={<FilePlus2 size={18} />}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cancelar
          </button>
          <button className="btn primario" disabled={!cuadernoId} onClick={crear}>
            Crear hoja
          </button>
        </>
      }
    >
      {despuesDeCaraId && <Cantidad id="nh-cuantas" valor={cuantas} onCambiar={setCuantas} unidad={['hoja', 'hojas']} />}
      <Campo etiqueta="Título de la hoja (opcional)" id="nh-titulo">
        <input id="nh-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && crear()} />
      </Campo>
      <div className="cv-dos-col">
        <Campo etiqueta="Cara A" id="nh-a">
          <select id="nh-a" value={modoA} onChange={(e) => setModoA(e.target.value as ModoCara)}>
            <option value="paginado">Paginado (recomendado)</option>
            <option value="expandible">Expandible</option>
          </select>
        </Campo>
        <Campo etiqueta="Cara B" id="nh-b">
          <select id="nh-b" value={modoB} disabled={!ambas} onChange={(e) => setModoB(e.target.value as ModoCara)}>
            <option value="paginado">Paginado (recomendado)</option>
            <option value="expandible">Expandible</option>
          </select>
        </Campo>
      </div>
      <Campo etiqueta="Orientación" id="nh-or" ayuda={caraBase ? `Por defecto la de la cara anterior (${caraBase.props.orientacion}). Tamaño, márgenes, trama, color y letra se heredan.` : undefined}>
        <select id="nh-or" value={orientacion} onChange={(e) => setOrientacion(e.target.value as Orientacion)}>
          <option value="vertical">Vertical</option>
          <option value="horizontal">Horizontal</option>
        </select>
      </Campo>
      <label className="cv-check">
        <input type="checkbox" checked={ambas} onChange={(e) => setAmbas(e.target.checked)} />
        <span>Crear con Cara A y Cara B</span>
      </label>
      <p className="cv-ayuda-panel">Paginado: lo que no cabe pasa a la cara siguiente. Expandible: la cara crece hacia abajo.</p>
    </Modal>
  )
}

export function DialogoNuevaCara({ hojaId, despuesDeCaraId }: { hojaId: string; despuesDeCaraId?: string }) {
  const b = useStore((s) => s.biblioteca)
  const base = caraAnterior(hojaId, despuesDeCaraId)
  const caraBase = base ? b.caras[base] : undefined
  const [modo, setModo] = useState<ModoCara>('paginado')
  const [orientacion, setOrientacion] = useState<Orientacion>(caraBase?.props.orientacion ?? 'vertical')
  const [cuantas, setCuantas] = useState(1)
  const crear = () => {
    const st = getStore()
    let despues = despuesDeCaraId ?? null
    let primera: string | undefined
    for (let i = 0; i < cuantas; i++) {
      const id = st.crearCara({ hojaId, despuesDeCaraId: despues, modo, orientacion, heredarDeCaraId: base })
      if (!id) break
      primera ??= id
      despues = id
    }
    st.cerrarDialogo()
    if (primera) st.irA(primera, { pos: 0 })
    st.avisar(cuantas === 1 ? 'Cara creada' : `${cuantas} caras creadas`)
  }
  return (
    <Modal
      titulo="Nueva cara"
      icono={<FilePlus2 size={18} />}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cancelar
          </button>
          <button className="btn primario" onClick={crear}>
            Crear cara
          </button>
        </>
      }
    >
      <Cantidad id="nc-cuantas" valor={cuantas} onCambiar={setCuantas} unidad={['cara', 'caras']} />
      <p className="cv-ayuda-panel">Se agrega a la hoja {b.hojas[hojaId]?.titulo || ''} y hereda tamaño, márgenes, trama, color y letra de la cara anterior.</p>
      <Campo etiqueta="Modo" id="nc-modo">
        <select id="nc-modo" value={modo} onChange={(e) => setModo(e.target.value as ModoCara)}>
          <option value="paginado">Paginado (recomendado)</option>
          <option value="expandible">Expandible</option>
        </select>
      </Campo>
      <Campo etiqueta="Orientación" id="nc-or" ayuda={caraBase ? `Por defecto la de la cara anterior (${caraBase.props.orientacion}).` : undefined}>
        <select id="nc-or" value={orientacion} onChange={(e) => setOrientacion(e.target.value as Orientacion)}>
          <option value="vertical">Vertical</option>
          <option value="horizontal">Horizontal</option>
        </select>
      </Campo>
    </Modal>
  )
}

/** Eliminar con doble confirmación cuando hay contenido (escribir ELIMINAR). */
export function DialogoEliminar({ nivel, id }: { nivel: NivelNodo; id: string }) {
  const b = useStore((s) => s.biblioteca)
  const [paso, setPaso] = useState(1)
  const [texto, setTexto] = useState('')
  const info = useMemo(() => contenidoDe(nivel, id), [nivel, id])
  const nodo = nivel === 'tomo' ? b.tomos[id] : nivel === 'libro' ? b.libros[id] : nivel === 'cuaderno' ? b.cuadernos[id] : nivel === 'hoja' ? b.hojas[id] : b.caras[id]
  const conContenido = info.conTexto > 0
  const eliminar = () => {
    getStore().eliminar(nivel, id)
    getStore().cerrarDialogo()
    getStore().avisar(`${NOMBRE[nivel]} eliminado. Puedes deshacerlo desde la Biblioteca.`, 'info')
  }
  return (
    <Modal
      titulo={`Eliminar ${NOMBRE[nivel]}`}
      icono={<Trash2 size={18} />}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cancelar
          </button>
          {conContenido && paso === 1 ? (
            <button className="btn peligro" onClick={() => setPaso(2)}>
              Continuar
            </button>
          ) : (
            <button className="btn peligro" disabled={conContenido && texto.trim().toUpperCase() !== 'ELIMINAR'} onClick={eliminar}>
              Eliminar definitivamente
            </button>
          )}
        </>
      }
    >
      <p>
        Vas a eliminar <strong>{nodo?.titulo || NOMBRE[nivel]}</strong>
        {nivel !== 'cara' ? ` con ${info.caras} cara(s)` : ''}.
      </p>
      {conContenido ? (
        paso === 1 ? (
          <p className="cv-aviso">
            <AlertTriangle size={16} /> Tiene contenido en {info.conTexto} cara(s). Esta acción borra el texto, las notas y los dibujos.
          </p>
        ) : (
          <Campo etiqueta="Para confirmar, escribe ELIMINAR" id="el-conf">
            <input id="el-conf" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" onKeyDown={(e) => e.key === 'Enter' && texto.trim().toUpperCase() === 'ELIMINAR' && eliminar()} />
          </Campo>
        )
      ) : (
        <p>Está vacío.</p>
      )}
    </Modal>
  )
}

export function DialogoMoverA({ nivel, id }: { nivel: NivelNodo; id: string }) {
  const b = useStore((s) => s.biblioteca)
  const opciones: { id: string; etiqueta: string }[] = []
  if (nivel === 'libro') b.tomoIds.forEach((t) => opciones.push({ id: t, etiqueta: b.tomos[t].titulo }))
  if (nivel === 'cuaderno') b.tomoIds.forEach((t) => b.tomos[t].libroIds.forEach((l) => opciones.push({ id: l, etiqueta: `${b.tomos[t].titulo} › ${b.libros[l].titulo}` })))
  if (nivel === 'hoja')
    b.tomoIds.forEach((t) => b.tomos[t].libroIds.forEach((l) => b.libros[l].cuadernoIds.forEach((c) => opciones.push({ id: c, etiqueta: `${b.libros[l].titulo} › ${b.cuadernos[c].titulo}` }))))
  if (nivel === 'cara')
    b.tomoIds.forEach((t) =>
      b.tomos[t].libroIds.forEach((l) =>
        b.libros[l].cuadernoIds.forEach((c) => b.cuadernos[c].hojaIds.forEach((h, i) => opciones.push({ id: h, etiqueta: `${b.cuadernos[c].titulo} › Hoja ${i + 1}${b.hojas[h].titulo ? ' · ' + b.hojas[h].titulo : ''}` }))),
      ),
    )
  const [destino, setDestino] = useState(opciones[0]?.id ?? '')
  const mover = () => {
    getStore().moverA(nivel, id, destino)
    getStore().cerrarDialogo()
    getStore().avisar('Movido')
  }
  return (
    <Modal
      titulo={`Mover ${NOMBRE[nivel]}`}
      icono={<FolderInput size={18} />}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cancelar
          </button>
          <button className="btn primario" disabled={!destino} onClick={mover}>
            Mover
          </button>
        </>
      }
    >
      <Campo etiqueta="Destino" id="mv-dest">
        <select id="mv-dest" value={destino} onChange={(e) => setDestino(e.target.value)} size={Math.min(12, Math.max(4, opciones.length))}>
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              {o.etiqueta}
            </option>
          ))}
        </select>
      </Campo>
    </Modal>
  )
}

/**
 * Aplica la plantilla de la Biblioteca: añade los tomos, libros y cuadernos que faltan y, si se marca,
 * quita los tomos de ejemplo de la versión anterior. Antes guarda una versión; se deshace en un paso.
 */
export function DialogoPlantilla() {
  const b = useStore((s) => s.biblioteca)
  const falta = useMemo(() => faltantesPlantilla(b, PLANTILLA_BIBLIOTECA), [b])
  const ejemplos = useMemo(() => tomosDeEjemplo(b).map((id) => ({ id, titulo: b.tomos[id].titulo, ...contenidoDe('tomo', id) })), [b])
  const [quitar, setQuitar] = useState<Record<string, boolean>>(() => Object.fromEntries(tomosDeEjemplo(getStore().biblioteca).map((id) => [id, true])))
  const [trabajando, setTrabajando] = useState(false)
  const aQuitar = ejemplos.filter((e) => quitar[e.id]).map((e) => e.id)
  const nada = falta.tomos + falta.libros + falta.cuadernos === 0 && aQuitar.length === 0
  const conTexto = ejemplos.filter((e) => quitar[e.id]).reduce((n, e) => n + e.conTexto, 0)
  const aplicar = async () => {
    setTrabajando(true)
    try {
      await guardarAhora()
      const s = getStore()
      await crearSnapshot('Antes de la plantilla de la Biblioteca', s.biblioteca, s.contenidos, true)
      const r = getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA, aQuitar)
      getStore().cerrarDialogo()
      getStore().avisar(
        `Plantilla aplicada: ${r.tomos} tomo(s), ${r.libros} libro(s) y ${r.cuadernos} cuaderno(s) nuevos${r.quitados ? `; ${r.quitados} tomo(s) de ejemplo quitados` : ''}. Hay una versión de antes en Versiones.`,
      )
    } catch (e) {
      setTrabajando(false)
      getStore().avisar(`No se pudo aplicar la plantilla: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
  }
  return (
    <Modal
      titulo="Plantilla de la Biblioteca"
      icono={<LibraryBig size={18} />}
      ancho={580}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            {nada ? 'Cerrar' : 'Cancelar'}
          </button>
          {!nada && (
            <button className="btn primario" disabled={trabajando} onClick={() => void aplicar()}>
              Aplicar plantilla
            </button>
          )}
        </>
      }
    >
      {nada ? (
        <p>Tu Biblioteca ya tiene todos los tomos, libros y cuadernos de la plantilla. No hay nada que hacer.</p>
      ) : (
        <>
          {falta.tomos + falta.libros + falta.cuadernos > 0 && (
            <>
              <p>
                Se añadirán <strong>{falta.tomos} tomo(s)</strong>, <strong>{falta.libros} libro(s)</strong> y <strong>{falta.cuadernos} cuaderno(s)</strong>. Cada cuaderno nuevo trae una hoja vacía (Cara A y Cara B).
              </p>
              <ol className="cv-lista-plantilla">
                {PLANTILLA_BIBLIOTECA.map((t) => (
                  <li key={t.titulo}>{t.titulo}</li>
                ))}
              </ol>
            </>
          )}
          {ejemplos.length > 0 && (
            <fieldset className="cv-plantilla-ejemplos">
              <legend>Tomos de ejemplo de la versión anterior</legend>
              {ejemplos.map((e) => (
                <label key={e.id} className="cv-check">
                  <input type="checkbox" checked={!!quitar[e.id]} onChange={(ev) => setQuitar({ ...quitar, [e.id]: ev.target.checked })} />
                  <span>
                    Quitar «{e.titulo}» <small>({e.conTexto ? `con contenido en ${e.conTexto} cara(s)` : 'sin contenido'})</small>
                  </span>
                </label>
              ))}
              {conTexto > 0 && (
                <p className="cv-aviso">
                  <AlertTriangle size={16} /> Lo que tengan escrito se guarda antes en Versiones y se puede deshacer desde la Biblioteca.
                </p>
              )}
            </fieldset>
          )}
          <p className="cv-ayuda">
            Solo añade lo que falta: si ya hay un tomo, libro o cuaderno con el mismo nombre, no se repite. Fuera de los tomos de ejemplo que marques, no borra, no renombra y no mueve nada tuyo. Antes se guarda una versión en Versiones y todo se deshace en un paso desde la Biblioteca.
          </p>
        </>
      )}
    </Modal>
  )
}

/** Prólogo de un tomo, libro o cuaderno: de qué trata, para distinguirlo de los demás. */
export function DialogoDescripcion({ nivel, id }: { nivel: 'tomo' | 'libro' | 'cuaderno'; id: string }) {
  const b = getStore().biblioteca
  const nodo = nivel === 'tomo' ? b.tomos[id] : nivel === 'libro' ? b.libros[id] : b.cuadernos[id]
  const [texto, setTexto] = useState(nodo?.descripcion ?? '')
  const guardar = () => {
    getStore().setDescripcion(nivel, id, texto)
    getStore().cerrarDialogo()
  }
  return (
    <Modal
      titulo={`Descripción del ${NOMBRE[nivel]}`}
      icono={<Info size={18} />}
      pie={
        <>
          <button className="btn" onClick={() => getStore().cerrarDialogo()}>
            Cancelar
          </button>
          <button className="btn primario" onClick={guardar}>
            Guardar
          </button>
        </>
      }
    >
      <p>
        <strong>{nodo?.titulo}</strong>
      </p>
      <Campo etiqueta="De qué trata (prólogo). Se ve en la Biblioteca." id="desc-texto">
        <textarea id="desc-texto" rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Por ejemplo: qué abarca, en qué se diferencia de los otros tomos…" />
      </Campo>
    </Modal>
  )
}

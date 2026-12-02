import { memo, useState } from 'react'
import {
  ChevronRight, ChevronDown, Library, BookOpen, NotebookPen, FileText, File, Plus, ArrowUp, ArrowDown, Copy, Pencil, Trash2, FolderInput, Undo2, Redo2, BookMarked, ArrowLeftRight, MoreHorizontal, Info, Compass,
} from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { useStore, getStore } from '../../store/useStore'
import { Menu } from '../Menu'
import type { NivelNodo } from '../../types'
import { TiposHoja } from '../TiposHoja'

const ICONOS: Record<NivelNodo, typeof Library> = { tomo: Library, libro: BookOpen, cuaderno: NotebookPen, hoja: FileText, cara: File }
const HIJO: Record<NivelNodo, NivelNodo | null> = { tomo: 'libro', libro: 'cuaderno', cuaderno: 'hoja', hoja: 'cara', cara: null }
const PADRE: Record<NivelNodo, NivelNodo | null> = { tomo: null, libro: 'tomo', cuaderno: 'libro', hoja: 'cuaderno', cara: 'hoja' }
const NOMBRE: Record<NivelNodo, string> = { tomo: 'tomo', libro: 'libro', cuaderno: 'cuaderno', hoja: 'hoja', cara: 'cara' }

interface Arrastre {
  nivel: NivelNodo
  id: string
}
let arrastrando: Arrastre | null = null

/** Biblioteca: árbol físico Tomo › Libro › Cuaderno › Hoja › Cara, con crear, renombrar, mover y eliminar. */
export function PanelBiblioteca() {
  const b = useStore((s) => s.biblioteca)
  const puedeDeshacer = useStore((s) => s.historial.length > 0)
  const puedeRehacer = useStore((s) => s.rehacerPila.length > 0)
  const ultimo = useStore((s) => s.historial[s.historial.length - 1]?.etiqueta)
  return (
    <div className="cv-panel cv-biblioteca">
      <div className="cv-panel-cab">
        <h3>Biblioteca</h3>
        <span className="flex" />
        <button className="btn-icono" title={puedeDeshacer ? `Deshacer: ${ultimo}` : 'Nada que deshacer'} disabled={!puedeDeshacer} onClick={() => getStore().deshacerEstructura()}>
          <Undo2 size={15} />
        </button>
        <button className="btn-icono" title="Rehacer" disabled={!puedeRehacer} onClick={() => getStore().rehacerEstructura()}>
          <Redo2 size={15} />
        </button>
        <button className="btn primario btn-sm" onClick={() => getStore().abrirDialogo('nuevoNodo', { nivel: 'tomo' })}>
          <Plus size={14} /> Tomo
        </button>
      </div>
      <p className="cv-ayuda-panel">Clic para abrir · doble clic para renombrar · arrastra para mover.</p>
      <ul className="cv-arbol" role="tree" aria-label="Biblioteca">
        {b.tomoIds.map((id, i) => (
          <Nodo key={id} nivel="tomo" id={id} indice={i} total={b.tomoIds.length} profundidad={0} />
        ))}
      </ul>
      {b.tomoIds.length === 0 && <p className="cv-vacio">La biblioteca está vacía. Crea tu primer tomo.</p>}
    </div>
  )
}

function useNodo(nivel: NivelNodo, id: string) {
  return useStore(useShallow((s) => {
    const b = s.biblioteca
    switch (nivel) {
      case 'tomo':
        return b.tomos[id] ? { titulo: b.tomos[id].titulo, hijos: b.tomos[id].libroIds, descripcion: b.tomos[id].descripcion } : null
      case 'libro':
        return b.libros[id] ? { titulo: b.libros[id].titulo, hijos: b.libros[id].cuadernoIds, descripcion: b.libros[id].descripcion } : null
      case 'cuaderno':
        return b.cuadernos[id] ? { titulo: b.cuadernos[id].titulo, hijos: b.cuadernos[id].hojaIds, descripcion: b.cuadernos[id].descripcion } : null
      case 'hoja':
        return b.hojas[id] ? { titulo: b.hojas[id].titulo, hijos: b.hojas[id].caraIds } : null
      case 'cara':
        return b.caras[id] ? { titulo: b.caras[id].titulo, hijos: SIN_HIJOS } : null
    }
  }))
}
const SIN_HIJOS: string[] = []

/**
 * Un nodo del árbol. Va con memo y cada uno solo escucha si él está activo (un sí o un no): al hacer clic en
 * otra cara (o en una imagen de otra cara) cambia la cara activa, y antes se volvía a dibujar el árbol entero,
 * con todos sus íconos. Eso era lo que hacía lento el clic (aviso INP de Vercel, 2 dic 2026).
 */
const Nodo = memo(function Nodo({ nivel, id, indice, total, profundidad }: { nivel: NivelNodo; id: string; indice: number; total: number; profundidad: number }) {
  const nodo = useNodo(nivel, id)
  const esActivo = useStore((s) => {
    if (nivel === 'cuaderno') return s.ui.cuadernoId === id
    if (nivel === 'cara') return s.ui.caraActivaId === id
    if (nivel === 'hoja') return !!s.ui.caraActivaId && s.biblioteca.caras[s.ui.caraActivaId]?.hojaId === id
    return false
  })
  const tipoCuaderno = useStore((s) => (nivel === 'cuaderno' ? s.biblioteca.cuadernos[id]?.tipo : undefined))
  const numerarTomos = useStore((s) => s.biblioteca.meta.numerarTomos !== false)
  const [abierto, setAbierto] = useState(nivel === 'tomo' || nivel === 'libro')
  const [editando, setEditando] = useState(false)
  const [dropAqui, setDropAqui] = useState<'antes' | 'dentro' | 'despues' | null>(null)
  if (!nodo) return null
  const Icono = ICONOS[nivel]
  const hijo = HIJO[nivel]
  const titulo = nodo.titulo || (nivel === 'hoja' ? `Hoja ${indice + 1}` : 'Sin título')
  // El número del tomo sale de su lugar en la Biblioteca: si se mueve, se renumera solo.
  const rotulo = nivel === 'tomo' && numerarTomos ? `Tomo ${indice + 1} · ${titulo}` : titulo
  const descripcion = 'descripcion' in nodo ? nodo.descripcion : undefined
  const conDescripcion = nivel === 'tomo' || nivel === 'libro' || nivel === 'cuaderno'
  const st = getStore()

  const abrir = () => {
    if (nivel === 'cuaderno') st.abrirCuaderno(id)
    else if (nivel === 'hoja') {
      const c = st.biblioteca.hojas[id]?.caraIds[0]
      if (c) st.irA(c)
    } else if (nivel === 'cara') st.irA(id)
    if (hijo) setAbierto(true)
  }
  const crearHijo = () => {
    if (nivel === 'cuaderno') st.abrirDialogo('nuevaHoja', { cuadernoId: id })
    else if (nivel === 'hoja') st.abrirDialogo('nuevaCara', { hojaId: id })
    else if (hijo) st.abrirDialogo('nuevoNodo', { nivel: hijo, padreId: id })
    setAbierto(true)
  }

  const alSoltar = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const a = arrastrando
    setDropAqui(null)
    arrastrando = null
    if (!a || a.id === id) return
    if (a.nivel === nivel) {
      // mismo nivel: reordenar (o mover a otro padre en esa posición)
      const padreNivel = PADRE[nivel]
      const padreId = padreDe(nivel, id)
      if (padreNivel === null) {
        const arr = st.biblioteca.tomoIds.filter((x) => x !== a.id)
        const i = arr.indexOf(id) + (dropAqui === 'despues' ? 1 : 0)
        st.moverA('tomo', a.id, '', i)
        return
      }
      const hermanos = hijosDe(padreNivel, padreId).filter((x) => x !== a.id)
      const i = hermanos.indexOf(id) + (dropAqui === 'despues' ? 1 : 0)
      st.moverA(nivel, a.id, padreId, i)
    } else if (PADRE[a.nivel] === nivel) {
      st.moverA(a.nivel, a.id, id)
      setAbierto(true)
    }
  }
  const alArrastrarSobre = (e: React.DragEvent) => {
    const a = arrastrando
    if (!a || a.id === id) return
    if (a.nivel === nivel || PADRE[a.nivel] === nivel) {
      e.preventDefault()
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
      if (PADRE[a.nivel] === nivel) setDropAqui('dentro')
      else setDropAqui(e.clientY < r.top + r.height / 2 ? 'antes' : 'despues')
    }
  }

  return (
    <li role="treeitem" aria-expanded={hijo ? abierto : undefined} aria-selected={esActivo} className={`cv-nodo nivel-${nivel}`}>
      <div
        className={`cv-fila ${esActivo ? 'activa' : ''} ${dropAqui ? 'drop-' + dropAqui : ''}`}
        style={{ paddingLeft: 6 + profundidad * 14 }}
        draggable={!editando}
        onDragStart={(e) => {
          arrastrando = { nivel, id }
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', titulo)
        }}
        onDragEnd={() => {
          arrastrando = null
          setDropAqui(null)
        }}
        onDragOver={alArrastrarSobre}
        onDragLeave={() => setDropAqui(null)}
        onDrop={alSoltar}
      >
        {hijo && nivel !== 'hoja' ? (
          <button className="cv-plegar" aria-label={abierto ? 'Plegar' : 'Desplegar'} onClick={() => setAbierto(!abierto)}>
            {abierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ) : nivel === 'hoja' ? (
          <button className="cv-plegar" aria-label={abierto ? 'Plegar' : 'Desplegar'} onClick={() => setAbierto(!abierto)}>
            {abierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ) : (
          <span className="cv-plegar" />
        )}
        <Icono size={15} className="cv-nodo-icono" />
        {editando ? (
          <input
            className="cv-renombrar"
            autoFocus
            defaultValue={nodo.titulo}
            aria-label={`Nuevo nombre del ${NOMBRE[nivel]}`}
            onBlur={(e) => {
              const v = e.target.value.trim()
              if (v !== nodo.titulo) st.renombrar(nivel, id, v)
              setEditando(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              if (e.key === 'Escape') setEditando(false)
            }}
          />
        ) : (
          <button className="cv-nodo-titulo" onClick={abrir} onDoubleClick={() => setEditando(true)} title={descripcion ? `${rotulo}\n\n${descripcion}` : rotulo}>
            {rotulo}
          </button>
        )}
        {nivel === 'cuaderno' && tipoCuaderno && (
          <button
            className={`cv-insignia tipo-${tipoCuaderno}`}
            title={
              tipoCuaderno === 'estructurado'
                ? 'Estructurado: temas en secuencia, uno tras otro (por ejemplo, una ley artículo por artículo). Clic para cambiar a exploratorio.'
                : 'Exploratorio: temas independientes dentro de un mismo curso o programa (por ejemplo, Oracle). Clic para cambiar a estructurado.'
            }
            onClick={() => st.setTipoCuaderno(id, tipoCuaderno === 'estructurado' ? 'sesion' : 'estructurado')}
          >
            {tipoCuaderno === 'estructurado' ? <BookMarked size={11} /> : <Compass size={11} />}
            {tipoCuaderno === 'estructurado' ? 'Estruct.' : 'Explor.'}
          </button>
        )}
        {nivel === 'hoja' && <TiposHoja hojaId={id} resumen />}
        <span className="cv-acciones">
          {hijo && (
            <button className="btn-icono" title={`Nuevo ${NOMBRE[hijo]} dentro`} aria-label={`Nuevo ${NOMBRE[hijo]} dentro`} onClick={crearHijo}>
              <Plus size={14} />
            </button>
          )}
          <Menu
            fijo
            alinear="derecha"
            claseBoton="btn-icono"
            tituloBoton={`Acciones del ${NOMBRE[nivel]}`}
            icono={<MoreHorizontal size={15} />}
            items={[
              { etiqueta: 'Abrir', icono: <Icono size={14} />, accion: abrir },
              { etiqueta: 'Renombrar', icono: <Pencil size={14} />, atajo: 'doble clic', accion: () => setEditando(true) },
              ...(conDescripcion ? [{ etiqueta: 'Descripción…', icono: <Info size={14} />, accion: () => st.abrirDialogo('descripcion', { nivel, id }) }] : []),
              ...(hijo ? [{ etiqueta: `Nuevo ${NOMBRE[hijo]} dentro`, icono: <Plus size={14} />, accion: crearHijo }] : []),
              { separador: true },
              { etiqueta: 'Subir', icono: <ArrowUp size={14} />, deshabilitado: indice === 0, accion: () => st.mover(nivel, id, -1) },
              { etiqueta: 'Bajar', icono: <ArrowDown size={14} />, deshabilitado: indice >= total - 1, accion: () => st.mover(nivel, id, 1) },
              ...(nivel === 'hoja' && nodo.hijos.length >= 2 ? [{ etiqueta: 'Intercambiar Cara A ↔ Cara B', icono: <ArrowLeftRight size={14} />, accion: () => st.intercambiarCaras(id) }] : []),
              ...(nivel !== 'tomo' ? [{ etiqueta: `Mover a otro ${PADRE[nivel]}…`, icono: <FolderInput size={14} />, accion: () => st.abrirDialogo('moverA', { nivel, id }) }] : []),
              { etiqueta: 'Duplicar', icono: <Copy size={14} />, accion: () => st.duplicar(nivel, id) },
              { separador: true },
              { etiqueta: 'Eliminar…', icono: <Trash2 size={14} />, accion: () => st.abrirDialogo('eliminar', { nivel, id }) },
            ]}
          />
        </span>
      </div>
      {nivel === 'tomo' && abierto && descripcion && (
        <p className="cv-nodo-desc" style={{ paddingLeft: 6 + profundidad * 14 + 40 }}>
          {descripcion}
        </p>
      )}
      {hijo && abierto && nodo.hijos.length > 0 && (
        <ul role="group">
          {nodo.hijos.map((h, i) => (
            <Nodo key={h} nivel={hijo} id={h} indice={i} total={nodo.hijos.length} profundidad={profundidad + 1} />
          ))}
        </ul>
      )}
    </li>
  )
})

function padreDe(nivel: NivelNodo, id: string): string {
  const b = getStore().biblioteca
  if (nivel === 'libro') return b.libros[id]?.tomoId ?? ''
  if (nivel === 'cuaderno') return b.cuadernos[id]?.libroId ?? ''
  if (nivel === 'hoja') return b.hojas[id]?.cuadernoId ?? ''
  if (nivel === 'cara') return b.caras[id]?.hojaId ?? ''
  return ''
}
function hijosDe(nivel: NivelNodo, id: string): string[] {
  const b = getStore().biblioteca
  if (nivel === 'tomo') return b.tomos[id]?.libroIds ?? []
  if (nivel === 'libro') return b.libros[id]?.cuadernoIds ?? []
  if (nivel === 'cuaderno') return b.cuadernos[id]?.hojaIds ?? []
  if (nivel === 'hoja') return b.hojas[id]?.caraIds ?? []
  return []
}

/** Cuenta lo que contiene un nodo (para la doble confirmación al eliminar). */
export function contenidoDe(nivel: NivelNodo, id: string): { caras: number; conTexto: number } {
  const b = getStore().biblioteca
  const c = getStore().contenidos
  const caras: string[] = []
  const rec = (n: NivelNodo, i: string) => {
    if (n === 'cara') {
      caras.push(i)
      return
    }
    hijosDe(n, i).forEach((h) => rec(HIJO[n]!, h))
  }
  rec(nivel, id)
  const conTexto = caras.filter((x) => {
    const j = c[x]
    const cara = b.caras[x]
    const vacio = !j?.content || (j.content.length === 1 && j.content[0].type === 'paragraph' && !j.content[0].content)
    return !vacio || (cara && (cara.tinta.length || Object.keys(cara.notas).length || cara.temas.length))
  }).length
  return { caras: caras.length, conTexto }
}

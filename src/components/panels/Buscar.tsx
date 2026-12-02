import { useEffect, useMemo, useState } from 'react'
import { Search, ChevronUp, ChevronDown, Replace } from 'lucide-react'
import { useStore, getStore, rutaDeCara, numeracion } from '../../store/useStore'
import { docDesdeJSON } from '../../lib/indice'
import { buscarEnDoc } from '../../editor/extensions/marcas'
import { todosLosEditores, editorDe } from '../../editor/registro'

export interface Resultado {
  caraId: string
  desde: number
  hasta: number
  contexto: string
  ruta: string
}

export function buscarEnBiblioteca(termino: string, soloCuadernoId?: string | null): Resultado[] {
  const st = getStore()
  const b = st.biblioteca
  const out: Resultado[] = []
  if (termino.trim().length < 2) return out
  const orden: string[] = []
  for (const tid of b.tomoIds)
    for (const lid of b.tomos[tid]?.libroIds ?? [])
      for (const cid of b.libros[lid]?.cuadernoIds ?? []) {
        if (soloCuadernoId && cid !== soloCuadernoId) continue
        for (const hid of b.cuadernos[cid]?.hojaIds ?? []) for (const caraId of b.hojas[hid]?.caraIds ?? []) orden.push(caraId)
      }
  for (const caraId of orden) {
    const ed = editorDe(caraId)
    const doc = ed && !ed.isDestroyed ? ed.state.doc : st.contenidos[caraId] ? docDesdeJSON(st.contenidos[caraId]) : null
    const cara = b.caras[caraId]
    const { tomo, libro, cuaderno } = rutaDeCara(b, caraId)
    const num = numeracion(b, caraId)
    const ruta = `${[tomo?.titulo, libro?.titulo, cuaderno?.titulo].filter(Boolean).join(' › ')} · Hoja ${num.hoja} · ${cara?.titulo}`
    // temas del encabezado
    cara?.temas.forEach((t) => {
      if (t.toLowerCase().includes(termino.toLowerCase())) out.push({ caraId, desde: -1, hasta: -1, contexto: `Tema: ${t}`, ruta })
    })
    if (!doc) continue
    for (const r of buscarEnDoc(doc, termino)) {
      const a = Math.max(0, r.from - 40)
      const z = Math.min(doc.content.size, r.to + 50)
      const contexto = doc.textBetween(a, z, ' ', ' ')
      out.push({ caraId, desde: r.from, hasta: r.to, contexto, ruta })
    }
  }
  return out
}

/** Búsqueda en toda la biblioteca: resultados con contexto, anterior/siguiente y reemplazar. */
export function PanelBuscar() {
  const termino = useStore((s) => s.ui.busqueda)
  const setUI = useStore((s) => s.setUI)
  const cuadernoId = useStore((s) => s.ui.cuadernoId)
  const contenidos = useStore((s) => s.contenidos)
  const [soloCuaderno, setSoloCuaderno] = useState(false)
  const [actual, setActual] = useState(-1)
  const [reemplazo, setReemplazo] = useState('')
  // Al cambiar lo que se busca, se vuelve a empezar desde el primer resultado.
  useEffect(() => setActual(-1), [termino, soloCuaderno])
  // `contenidos` no se usa dentro, pero cada cambio del texto debe rehacer la búsqueda.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const resultados = useMemo(() => buscarEnBiblioteca(termino, soloCuaderno ? cuadernoId : null), [termino, soloCuaderno, cuadernoId, contenidos])

  // resaltar en las caras abiertas
  useEffect(() => {
    todosLosEditores().forEach((ed) => {
      if (!ed.isDestroyed) ed.commands.setBusqueda(termino.trim().length >= 2 ? termino : '')
    })
  }, [termino, contenidos])
  useEffect(
    () => () => {
      todosLosEditores().forEach((ed) => !ed.isDestroyed && ed.commands.setBusqueda(''))
    },
    [],
  )

  const ir = (i: number) => {
    if (!resultados.length) return
    const k = ((i % resultados.length) + resultados.length) % resultados.length
    setActual(k)
    const r = resultados[k]
    if (r.desde >= 0) getStore().irA(r.caraId, { desde: r.desde, hasta: r.hasta })
    else getStore().irA(r.caraId)
  }

  const reemplazar = (todos: boolean) => {
    if (!termino.trim()) return
    let n = 0
    const lista = todos ? resultados : actual >= 0 ? [resultados[actual]] : resultados.slice(0, 1)
    // de atrás hacia adelante para no mover posiciones
    const porCara = new Map<string, Resultado[]>()
    lista.filter((r) => r.desde >= 0).forEach((r) => porCara.set(r.caraId, [...(porCara.get(r.caraId) ?? []), r]))
    porCara.forEach((rs, caraId) => {
      const ed = editorDe(caraId)
      if (!ed) return
      const tr = ed.state.tr
      ;[...rs].sort((a, b) => b.desde - a.desde).forEach((r) => {
        if (reemplazo) tr.insertText(reemplazo, r.desde, r.hasta)
        else tr.delete(r.desde, r.hasta)
        n++
      })
      ed.view.dispatch(tr)
    })
    getStore().avisar(n ? `${n} reemplazo(s) hechos` : 'Abre el cuaderno de los resultados para reemplazar', n ? 'ok' : 'info')
  }

  return (
    <div className="cv-panel">
      <div className="cv-panel-cab">
        <h2>
          <Search size={16} /> Buscar
        </h2>
      </div>
      <div className="cv-panel-filtros">
        <input
          className="cv-filtro"
          autoFocus
          placeholder="Buscar en todo…"
          value={termino}
          aria-label="Texto a buscar"
          onChange={(e) => {
            setUI({ busqueda: e.target.value })
            setActual(-1)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') ir(e.shiftKey ? actual - 1 : actual + 1)
          }}
        />
        <div className="cv-fila-botones">
          <span className="cv-contador">{termino.trim().length < 2 ? 'Escribe 2 letras o más' : actual >= 0 && actual < resultados.length ? `${actual + 1} de ${resultados.length}` : resultados.length ? `${resultados.length} resultado${resultados.length === 1 ? '' : 's'} · Enter para ir` : 'Sin resultados'}</span>
          <button className="btn-icono" title="Anterior (Shift+Enter)" onClick={() => ir(actual - 1)} disabled={!resultados.length}>
            <ChevronUp size={15} />
          </button>
          <button className="btn-icono" title="Siguiente (Enter)" onClick={() => ir(actual + 1)} disabled={!resultados.length}>
            <ChevronDown size={15} />
          </button>
        </div>
        <label className="cv-check">
          <input type="checkbox" checked={soloCuaderno} onChange={(e) => setSoloCuaderno(e.target.checked)} />
          <span>Solo en el cuaderno abierto</span>
        </label>
        <div className="cv-fila-botones">
          <input className="cv-filtro" placeholder="Reemplazar por…" value={reemplazo} onChange={(e) => setReemplazo(e.target.value)} aria-label="Reemplazar por" />
          <button className="btn btn-sm" title="Reemplazar el resultado actual" onClick={() => reemplazar(false)} disabled={!resultados.length}>
            <Replace size={14} />
          </button>
          <button className="btn btn-sm" title="Reemplazar todos" onClick={() => reemplazar(true)} disabled={!resultados.length}>
            Todos
          </button>
        </div>
      </div>
      <ol className="cv-resultados">
        {resultados.slice(0, 300).map((r, i) => (
          <li key={i} className={i === actual ? 'actual' : ''}>
            <button onClick={() => ir(i)}>
              <small>{r.ruta}</small>
              <span>{resaltar(r.contexto, termino)}</span>
            </button>
          </li>
        ))}
      </ol>
      {resultados.length > 300 && <p className="cv-vacio">Se muestran los primeros 300 resultados.</p>}
    </div>
  )
}

function resaltar(texto: string, termino: string) {
  const t = termino.trim()
  if (!t) return texto
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const i = norm(texto).indexOf(norm(t))
  if (i < 0) return texto
  return (
    <>
      {texto.slice(0, i)}
      <mark>{texto.slice(i, i + t.length)}</mark>
      {texto.slice(i + t.length)}
    </>
  )
}

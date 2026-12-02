import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, EyeOff, MessageSquare } from 'lucide-react'
import { getStore, useStore } from '../store/useStore'
import { editorDe } from '../editor/registro'
import { Hilo } from './panels/Anotaciones'

const SEP = 8

/**
 * Comentarios al margen, fuera de la cara (como en Word): cada tarjeta se alinea con su texto y no se
 * enciman. La franja va a la derecha o a la izquierda (botón ⇆) o se oculta; en vista doble va por fuera.
 * Las notas siguen dentro de la cara.
 */
export function FranjaComentarios({ caraId, envoltura, zoom }: { caraId: string; envoltura: React.RefObject<HTMLDivElement | null>; zoom: number }) {
  const comentarios = useStore((s) => s.biblioteca.caras[caraId]?.comentarios)
  const ladoUI = useStore((s) => s.ui.comentariosLado)
  const vista = useStore((s) => s.ui.vista)
  // (selectores de valores simples: un objeto nuevo en cada lectura haría un bucle de renderizado)
  const iEnHoja = useStore((s) => {
    const c = s.biblioteca.caras[caraId]
    return c ? (s.biblioteca.hojas[c.hojaId]?.caraIds.indexOf(caraId) ?? 0) : 0
  })
  const nEnHoja = useStore((s) => {
    const c = s.biblioteca.caras[caraId]
    return c ? (s.biblioteca.hojas[c.hojaId]?.caraIds.length ?? 1) : 1
  })
  const posEnHoja = { i: iEnHoja, n: nEnHoja }
  const contenido = useStore((s) => s.contenidos[caraId])
  const abiertos = useMemo(() => Object.values(comentarios ?? {}).filter((h) => !h.resuelto), [comentarios])
  const lista = useRef<HTMLDivElement>(null)
  const [tops, setTops] = useState<Record<string, number>>({})
  const [orden, setOrden] = useState<string[]>([])
  const [tic, setTic] = useState(0)
  const [foco, setFoco] = useState<string | null>(null)

  // En vista doble la franja va por fuera: la primera cara a la izquierda, la última a la derecha.
  const lado = ladoUI === 'ocultos' ? null : vista === 'doble' && posEnHoja.n > 1 ? (posEnHoja.i === 0 ? 'izquierda' : posEnHoja.i === posEnHoja.n - 1 ? 'derecha' : ladoUI) : ladoUI

  // Recolocar cuando cambie el texto, el tamaño de la cara o el zoom (y una vez montado el editor).
  useEffect(() => {
    const env = envoltura.current
    if (!env || !abiertos.length || !lado) return
    let raf = 0
    const pedir = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setTic((x) => x + 1))
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(pedir) : null
    ro?.observe(env)
    const t = setTimeout(pedir, 250)
    const alFoco = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (!abiertos.some((h) => h.id === id)) return
      setFoco(id)
      setTimeout(() => setFoco((f) => (f === id ? null : f)), 1600)
    }
    window.addEventListener('cv-hilo-foco', alFoco)
    return () => {
      ro?.disconnect()
      clearTimeout(t)
      cancelAnimationFrame(raf)
      window.removeEventListener('cv-hilo-foco', alFoco)
    }
  }, [envoltura, abiertos, lado])

  useLayoutEffect(() => {
    const env = envoltura.current
    const ul = lista.current
    if (!env || !ul || !lado) return
    const base = env.getBoundingClientRect().top
    const dom = editorDe(caraId)?.view.dom
    const deseado = abiertos.map((h, i) => {
      const el = dom?.querySelector(`[data-hilo="${CSS.escape(h.id)}"]`)
      return { id: h.id, y: el ? el.getBoundingClientRect().top - base : 40 + i * 60 }
    })
    deseado.sort((a, b) => a.y - b.y)
    const nuevos: Record<string, number> = {}
    let fin = 0
    for (const d of deseado) {
      const alto = (ul.querySelector(`[data-hilo-tarjeta="${CSS.escape(d.id)}"]`) as HTMLElement | null)?.offsetHeight ?? 80
      const y = Math.max(d.y, fin)
      nuevos[d.id] = Math.round(y)
      fin = y + alto + SEP
    }
    const nuevoOrden = deseado.map((d) => d.id)
    setTops((v) => (JSON.stringify(v) === JSON.stringify(nuevos) ? v : nuevos))
    setOrden((v) => (v.join() === nuevoOrden.join() ? v : nuevoOrden))
  }, [abiertos, contenido, zoom, tic, caraId, envoltura, lado])

  if (!lado || !abiertos.length) return null
  const porId = new Map(abiertos.map((h) => [h.id, h]))
  const ids = orden.filter((id) => porId.has(id)).concat(abiertos.map((h) => h.id).filter((id) => !orden.includes(id)))
  const alturaMin = Math.max(0, ...Object.values(tops)) + 140

  return (
    <aside className={`cv-franja-com ${lado} no-imprimir`} aria-label="Comentarios de esta cara" style={{ minHeight: alturaMin }}>
      <div className="cv-franja-cab">
        <MessageSquare size={13} /> {abiertos.length} {abiertos.length === 1 ? 'comentario' : 'comentarios'}
        <span className="flex" />
        <button className="btn-icono" title={`Pasar los comentarios a la ${ladoUI === 'izquierda' ? 'derecha' : 'izquierda'}`} aria-label="Cambiar de lado" onClick={() => getStore().setUI({ comentariosLado: ladoUI === 'izquierda' ? 'derecha' : 'izquierda' })}>
          <ArrowLeftRight size={13} />
        </button>
        <button
          className="btn-icono"
          title="Ocultar la franja (los comentarios siguen en el panel Comentarios y en Ver)"
          aria-label="Ocultar comentarios al margen"
          onClick={() => {
            getStore().setUI({ comentariosLado: 'ocultos' })
            getStore().avisar('Comentarios al margen ocultos. Vuelven desde Ver › Comentarios al margen.', 'info')
          }}
        >
          <EyeOff size={13} />
        </button>
      </div>
      <div className="cv-franja-lista" ref={lista}>
        {ids.map((id) => (
          <ul
            key={id}
            className={`cv-lista-tarjetas cv-franja-item ${foco === id ? 'foco' : ''}`}
            style={{ top: tops[id] ?? 0 }}
            onMouseEnter={() => marcarAncla(caraId, id, true)}
            onMouseLeave={() => marcarAncla(caraId, id, false)}
          >
            <Hilo hilo={porId.get(id)!} caraId={caraId} compacto />
          </ul>
        ))}
      </div>
    </aside>
  )
}

function marcarAncla(caraId: string, hiloId: string, on: boolean) {
  editorDe(caraId)
    ?.view.dom.querySelectorAll(`[data-hilo="${CSS.escape(hiloId)}"]`)
    .forEach((el) => el.classList.toggle('cv-comentario-vivo', on))
}

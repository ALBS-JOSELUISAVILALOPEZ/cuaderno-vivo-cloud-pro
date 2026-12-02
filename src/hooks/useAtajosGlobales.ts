import { useEffect } from 'react'
import { getStore, carasDeCuaderno } from '../store/useStore'
import { guardarAhora } from '../store/persistencia'
import { editorActivo, ultimaEdicionTexto } from '../editor/registro'

const enCampo = (el: Element | null) => !!el && (el.closest('input, textarea, select, [contenteditable="true"]') !== null)
const enEditor = (el: Element | null) => !!el?.closest('.ProseMirror')

let ultimoDeshecho: 'texto' | 'estructura' = 'texto'

/** Atajos de toda la app (los del texto los maneja el editor). */
export function useAtajosGlobales() {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const st = getStore()
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      const activo = document.activeElement

      if (st.ui.presentacion) {
        if (e.key === 'Escape') return st.setUI({ presentacion: false })
        if (['arrowdown', 'arrowright', 'pagedown', ' '].includes(k) || ['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) {
          e.preventDefault()
          return moverCara(1)
        }
        if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) {
          e.preventDefault()
          return moverCara(-1)
        }
        return
      }
      if (!mod || st.ui.dialogo) return
      if (e.key === 'F1') {
        // Como en Word: Ctrl+F1 oculta o muestra las barras de arriba.
        e.preventDefault()
        return st.setUI({ barrasOcultas: !st.ui.barrasOcultas })
      }
      if (k === 's') {
        e.preventDefault()
        void guardarAhora().then(() => getStore().avisar('Guardado'))
      } else if (k === 'k' && enEditor(activo)) {
        e.preventDefault()
        st.abrirDialogo('enlace')
      } else if (k === 'f' && !e.shiftKey) {
        e.preventDefault()
        const ed = editorActivo()
        const sel = ed && !ed.state.selection.empty && enEditor(activo) ? ed.state.doc.textBetween(ed.state.selection.from, ed.state.selection.to, ' ').slice(0, 80) : ''
        st.setUI({ panel: 'buscar', sidebarAbierto: true, ...(sel ? { busqueda: sel } : {}) })
        setTimeout(() => (document.getElementById('cv-busqueda-global') as HTMLInputElement | null)?.select(), 30)
      } else if (k === 'p') {
        e.preventDefault()
        st.abrirDialogo('exportar', { formato: 'pdf' })
      } else if (!enCampo(activo) && !enEditor(activo)) {
        // Fuera del texto (por ejemplo, tras pulsar un botón de la barra): se deshace lo último que
        // hiciste, sea texto de la cara activa o un cambio de la biblioteca.
        const ed = editorActivo()
        const texto = ed && !ed.isDestroyed ? ed : null
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault()
          const estr = st.historial[st.historial.length - 1]
          const textoPrimero = texto?.can().undo() && (!estr || ultimaEdicionTexto() >= (estr.hora ?? 0))
          if (textoPrimero) {
            texto!.chain().undo().scrollIntoView().run()
            ultimoDeshecho = 'texto'
          } else if (st.deshacerEstructura()) ultimoDeshecho = 'estructura'
          else if (texto?.can().undo()) texto.chain().undo().scrollIntoView().run()
        } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
          e.preventDefault()
          const puedeTexto = !!texto?.can().redo()
          if (puedeTexto && (ultimoDeshecho === 'texto' || !st.rehacerPila.length)) texto!.chain().redo().scrollIntoView().run()
          else if (!st.rehacerEstructura() && puedeTexto) texto!.chain().redo().scrollIntoView().run()
        }
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])
}

/** En presentación: pasa a la cara siguiente o anterior. */
export function moverCara(delta: 1 | -1) {
  const st = getStore()
  const cid = st.ui.cuadernoId
  if (!cid) return
  const caras = carasDeCuaderno(st.biblioteca, cid)
  const i = Math.max(0, caras.findIndex((c) => c.id === st.ui.caraActivaId))
  const n = caras[Math.max(0, Math.min(caras.length - 1, i + delta))]
  if (n) {
    st.setUI({ caraActivaId: n.id })
    document.getElementById(`cara-${n.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

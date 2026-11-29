import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useStore, getStore, pantallaAngosta } from './store/useStore'
import { Topbar } from './components/Topbar'
import { BarraFormato } from './components/BarraFormato'
import { Lateral } from './components/Lateral'
import { Espacio } from './components/Espacio'
import { Dialogos } from './components/Dialogos'
import { Toast, TooltipNota } from './components/Avisos'
import { useAtajosGlobales, moverCara } from './hooks/useAtajosGlobales'

export default function App() {
  const tema = useStore((s) => s.ui.tema)
  const cargado = useStore((s) => s.cargado)
  const presentacion = useStore((s) => s.ui.presentacion)
  const lectura = useStore((s) => s.ui.lectura)
  const barraMovil = useStore((s) => s.ui.barraMovil)
  useAtajosGlobales()

  // Celular o ventana angosta: al abrir, la hoja ocupa la pantalla (panel cerrado y zoom al ancho).
  useEffect(() => {
    if (!cargado || !pantallaAngosta()) return
    const st = getStore()
    const z = Math.max(0.3, Math.min(1, Math.floor(((window.innerWidth - 24) / 800) * 20) / 20))
    st.setUI({ sidebarAbierto: false, ...(st.ui.zoom === 1 ? { zoom: z } : {}) })
  }, [cargado])

  useEffect(() => {
    document.documentElement.dataset.theme = tema === 'oscuro' ? 'dark' : 'light'
    document.documentElement.style.colorScheme = tema === 'oscuro' ? 'dark' : 'light'
  }, [tema])

  // Presentación: pantalla completa y solo lectura mientras dura.
  useEffect(() => {
    if (!presentacion) return
    const lecturaAntes = getStore().ui.lectura
    getStore().setUI({ lectura: true })
    document.documentElement.requestFullscreen?.().catch(() => undefined)
    const salirFS = () => !document.fullscreenElement && getStore().setUI({ presentacion: false })
    document.addEventListener('fullscreenchange', salirFS)
    return () => {
      document.removeEventListener('fullscreenchange', salirFS)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
      getStore().setUI({ lectura: lecturaAntes })
    }
  }, [presentacion])

  // Clic en un texto comentado: abre su hilo en el panel.
  useEffect(() => {
    const clic = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest?.('.cv-comentario[data-hilo]') as HTMLElement | null
      if (!el) return
      getStore().setUI({ panel: 'comentarios', sidebarAbierto: true })
      window.dispatchEvent(new CustomEvent('cv-hilo-foco', { detail: el.dataset.hilo }))
    }
    document.addEventListener('click', clic)
    return () => document.removeEventListener('click', clic)
  }, [])

  if (!cargado) {
    return (
      <div className="cv-cargando" role="status">
        <span className="cv-logo-marca">CV</span> Abriendo tu biblioteca…
      </div>
    )
  }

  return (
    <div className={`cv-app ${presentacion ? 'presentacion' : ''} ${lectura ? 'lectura' : ''} ${barraMovil ? 'barra-movil' : ''}`}>
      {!presentacion && <Topbar />}
      {!presentacion && !lectura && <BarraFormato />}
      <div className="cv-cuerpo">
        {!presentacion && <Lateral />}
        <Espacio />
      </div>
      {presentacion && (
        <div className="cv-presentacion-mandos no-imprimir">
          <button className="btn" onClick={() => moverCara(-1)}>
            ← Anterior
          </button>
          <button className="btn" onClick={() => moverCara(1)}>
            Siguiente →
          </button>
          <button className="btn" onClick={() => getStore().setUI({ presentacion: false })}>
            <X size={14} /> Salir (Esc)
          </button>
        </div>
      )}
      <Dialogos />
      <Toast />
      <TooltipNota />
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useStore, getStore, pantallaAngosta } from './store/useStore'
import { Topbar } from './components/Topbar'
import { BarraFormato } from './components/BarraFormato'
import { Lateral } from './components/Lateral'
import { Espacio } from './components/Espacio'
import { Dialogos } from './components/Dialogos'
import { Toast, TooltipNota } from './components/Avisos'
import { useAtajosGlobales, moverCara } from './hooks/useAtajosGlobales'
import { instalarSeleccionCaras } from './editor/seleccionCaras'
import { PanelesCalc } from './components/calc/PanelesCalc'
import { Lector } from './components/Lector'
import { ConversacionPerezosa } from './components/ConversacionPerezosa'

export default function App() {
  const tema = useStore((s) => s.ui.tema)
  const cargado = useStore((s) => s.cargado)
  const presentacion = useStore((s) => s.ui.presentacion)
  const lectura = useStore((s) => s.ui.lectura)
  const barraMovil = useStore((s) => s.ui.barraMovil)
  const barrasOcultas = useStore((s) => s.ui.barrasOcultas)
  const [asomadas, setAsomadas] = useState(false)
  const barras = useRef<HTMLElement>(null)
  useAtajosGlobales()

  // Barras ocultas: se asoman al llevar el mouse (o tocar) el borde de arriba y se esconden al salir,
  // salvo mientras haya un menú, una lista o un campo de la barra en uso.
  useEffect(() => {
    if (!barrasOcultas) return setAsomadas(false)
    const el = barras.current
    if (!el) return
    let t: number | undefined
    const mostrar = () => {
      clearTimeout(t)
      setAsomadas(true)
    }
    const esconder = () => {
      clearTimeout(t)
      t = window.setTimeout(() => {
        if (!el.matches(':hover') && !el.contains(document.activeElement)) setAsomadas(false)
      }, 350)
    }
    const fuera = (e: PointerEvent) => {
      if (!el.contains(e.target as Node)) {
        clearTimeout(t)
        setAsomadas(false)
      }
    }
    el.addEventListener('mouseenter', mostrar)
    el.addEventListener('mouseleave', esconder)
    el.addEventListener('pointerdown', mostrar)
    el.addEventListener('focusin', mostrar)
    el.addEventListener('focusout', esconder)
    document.addEventListener('pointerdown', fuera)
    return () => {
      clearTimeout(t)
      el.removeEventListener('mouseenter', mostrar)
      el.removeEventListener('mouseleave', esconder)
      el.removeEventListener('pointerdown', mostrar)
      el.removeEventListener('focusin', mostrar)
      el.removeEventListener('focusout', esconder)
      document.removeEventListener('pointerdown', fuera)
    }
  }, [barrasOcultas])

  // Celular o ventana angosta: al abrir, la hoja ocupa la pantalla (panel cerrado y zoom al ancho).
  useEffect(() => {
    if (!cargado || !pantallaAngosta()) return
    const st = getStore()
    const z = Math.max(0.3, Math.min(1, Math.floor(((window.innerWidth - 24) / 800) * 20) / 20))
    st.setUI({ sidebarAbierto: false, ...(st.ui.zoom === 1 ? { zoom: z } : {}) })
  }, [cargado])

  // Tablet y celular (13 dic 2026): al girar la pantalla o abrir y cerrar el panel, la hoja se ajusta al ancho que
  // queda (en el iPad acostado, con el panel abierto, la cara se cortaba por la derecha). Solo mientras el zoom sea
  // el que puso la app: si lo cambias tú, se respeta.
  const sidebarAbierto = useStore((s) => s.ui.sidebarAbierto)
  const zoomAuto = useRef<number | null>(null)
  useEffect(() => {
    if (!cargado) return
    const tactil = window.matchMedia?.('(pointer: coarse)').matches === true
    if (!tactil && !pantallaAngosta()) return
    const ajustar = () => {
      const st = getStore()
      const ultimoAuto = zoomAuto.current
      if (ultimoAuto != null && Math.abs(st.ui.zoom - ultimoAuto) > 0.001) return
      if (ultimoAuto == null && st.ui.zoom !== 1 && !pantallaAngosta()) return
      const area = document.querySelector<HTMLElement>('.cv-espacio')
      const ancho = (area?.clientWidth ?? window.innerWidth) - 24
      const z = Math.max(0.3, Math.min(1, Math.floor((ancho / 800) * 20) / 20))
      zoomAuto.current = z
      if (Math.abs(st.ui.zoom - z) > 0.001) st.setUI({ zoom: z })
    }
    const t = setTimeout(ajustar, 60)
    window.addEventListener('resize', ajustar)
    window.addEventListener('orientationchange', ajustar)
    return () => {
      clearTimeout(t)
      window.removeEventListener('resize', ajustar)
      window.removeEventListener('orientationchange', ajustar)
    }
  }, [cargado, sidebarAbierto])

  // seleccionar arrastrando de una cara a otra (y Shift+clic, Ctrl+A dos veces)
  useEffect(() => instalarSeleccionCaras(), [])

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
      // Con la franja al margen visible (pantalla ancha) basta con resaltar su tarjeta; si no, se abre el panel.
      const enFranja = getStore().ui.comentariosLado !== 'ocultos' && window.innerWidth > 900
      if (!enFranja) getStore().setUI({ panel: 'comentarios', sidebarAbierto: true })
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
      {!presentacion && (
        // Las dos barras van en el encabezado de la página (landmark «banner»), con un título h1 que solo
        // leen los lectores de pantalla (revisión de accesibilidad de Vercel, 2 dic 2026).
        <header ref={barras} className={`cv-barras ${barrasOcultas ? 'ocultas' : ''} ${asomadas ? 'asomadas' : ''}`}>
          <h1 className="cv-solo-lector">Cuaderno Vivo</h1>
          <Topbar />
          {!lectura && <BarraFormato />}
        </header>
      )}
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
      <PanelesCalc />
      <Lector />
      <ConversacionPerezosa />
      <Toast />
      <TooltipNota />
    </div>
  )
}

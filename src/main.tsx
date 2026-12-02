import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { Resguardo } from './components/Resguardo'
import './styles/app.css'
import { getStore, bibliotecaVacia, type UIState } from './store/useStore'
import { cargarTodo, iniciarAlmacen, leerClave } from './lib/storage'
import { guardarAhora, iniciarAutoguardado, registrarVolcado } from './store/persistencia'
import { volcarPendientes, editorActivo, todosLosEditores } from './editor/registro'
import { iniciarNube } from './lib/supabase'
import { sembrarBiblioteca } from './lib/semilla'
import { prepararDescargas } from './lib/archivos'
import { iniciarSincronizacion } from './lib/autosync'
import { iniciarPestanas } from './lib/pestanas'

/**
 * Tras publicar una versión nueva, una pestaña abierta desde antes ya no encuentra las partes que se cargan
 * aparte (el revisor de código, la IA). No se recarga sola (se perdería lo último que escribiste): se avisa.
 */
let avisoVersion = false
window.addEventListener('vite:preloadError', () => {
  if (avisoVersion) return
  avisoVersion = true
  getStore().avisar('Hay una versión nueva de la app. Espera a que diga «Guardado» y recarga la página (F5) para usar esta función.', 'info')
})

async function arrancar() {
  void prepararDescargas() // dentro de la vista de Claude, las descargas pasan por su permiso
  const motor = await iniciarAlmacen()
  const leido = Date.now()
  const [carga, ui] = await Promise.all([
    cargarTodo().then(
      (datos) => ({ datos, fallo: null }),
      (fallo: unknown) => ({ datos: null, fallo }),
    ),
    leerClave<Partial<UIState>>('ui').catch(() => undefined),
  ])
  const { datos, fallo } = carga
  const st = getStore()
  if (fallo) {
    // El navegador no dejó leer lo guardado: no se siembra ni se guarda nada (así no se pisa tu biblioteca).
    st.cargar(bibliotecaVacia(), {}, ui ?? {})
    avisoBloqueante(
      'No se pudo leer tu biblioteca guardada en este navegador',
      `No se cambió ni se borró nada. Cierra esta pestaña (y las otras de la app) y vuelve a abrirla. Si sigue igual, reinicia el navegador. Detalle: ${fallo instanceof Error ? fallo.message : String(fallo)}`,
    )
    return
  }
  if (datos && Object.keys(datos.biblioteca.tomos).length) {
    st.cargar(datos.biblioteca, datos.contenidos, ui ?? {})
  } else {
    st.cargar(bibliotecaVacia(), {}, ui ?? {})
    sembrarBiblioteca()
  }
  if (motor === 'memoria') {
    // p. ej. vista previa o navegador que bloquea el almacenamiento: se avisa para no perder trabajo
    setTimeout(() => getStore().avisar('Este navegador no deja guardar aquí: lo que escribas se perderá al cerrar. Usa Archivo › Exportar › Respaldo JSON o abre la app como archivo.', 'error'), 1500)
  }
  registrarVolcado(volcarPendientes)
  iniciarAutoguardado()
  iniciarPestanas(leido)
  if (!datos) void guardarAhora()
  void iniciarNube()
    .catch(() => null)
    .then(() => iniciarSincronizacion())
    .catch(() => null)
}

/** Aviso a pantalla completa, fuera de React (sirve aunque la app no se pueda dibujar). */
function avisoBloqueante(titulo: string, texto: string) {
  const caja = document.createElement('div')
  caja.className = 'cv-aviso-bloqueante'
  caja.setAttribute('role', 'alertdialog')
  const t = document.createElement('h2')
  t.textContent = titulo
  const p = document.createElement('p')
  p.textContent = texto
  const b = document.createElement('button')
  b.className = 'btn primario'
  b.textContent = 'Volver a intentar'
  b.onclick = () => location.reload()
  const dentro = document.createElement('div')
  dentro.append(t, p, b)
  caja.append(dentro)
  document.body.append(caja)
}

// Solo en desarrollo: acceso desde la consola y las pruebas automáticas.
if (import.meta.env.DEV) Object.assign(window, { __cv: { getStore, editorActivo, todosLosEditores, guardarAhora } })

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Resguardo tipo="app">
      <App />
    </Resguardo>
  </React.StrictMode>,
)
void arrancar()

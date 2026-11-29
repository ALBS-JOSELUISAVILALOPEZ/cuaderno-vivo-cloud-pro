import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles/app.css'
import { getStore, bibliotecaVacia, type UIState } from './store/useStore'
import { cargarTodo, iniciarAlmacen, leerClave } from './lib/storage'
import { guardarAhora, iniciarAutoguardado, registrarVolcado } from './store/persistencia'
import { volcarPendientes, editorActivo, todosLosEditores } from './editor/registro'
import { iniciarNube } from './lib/supabase'
import { sembrarBiblioteca } from './lib/semilla'
import { prepararDescargas } from './lib/archivos'
import { iniciarSincronizacion } from './lib/autosync'

async function arrancar() {
  void prepararDescargas() // dentro de la vista de Claude, las descargas pasan por su permiso
  const motor = await iniciarAlmacen()
  const [datos, ui] = await Promise.all([cargarTodo().catch(() => null), leerClave<Partial<UIState>>('ui').catch(() => undefined)])
  const st = getStore()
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
  if (!datos) void guardarAhora()
  void iniciarNube()
    .catch(() => null)
    .then(() => iniciarSincronizacion())
    .catch(() => null)
}

// Solo en desarrollo: acceso desde la consola y las pruebas automáticas.
if (import.meta.env.DEV) Object.assign(window, { __cv: { getStore, editorActivo, todosLosEditores, guardarAhora } })

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
void arrancar()

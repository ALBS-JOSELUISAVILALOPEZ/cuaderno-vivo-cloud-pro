import { useEffect, useState } from 'react'
import { Cloud, CloudDownload, CloudUpload, Keyboard, LogIn, LogOut, RefreshCw, Settings } from 'lucide-react'
import { Modal, Campo } from './Modal'
import { getStore, useStore } from '../../store/useStore'
import { ajustesNube, configurar, nube } from '../../lib/supabase'
import { bajar, decidir, subir, usuarioActual, type DecisionSync } from '../../lib/sync'
import { leerClave, crearSnapshot, guardarTodo, motorActual } from '../../lib/storage'
import { guardarAhora } from '../../store/persistencia'
import { guardarAjustesIA, leerAjustesIA } from '../../lib/ia'

type Pestana = 'general' | 'nube' | 'ia'

export function DialogoAjustes({ pestana: pInicial }: { pestana?: Pestana }) {
  const [pestana, setPestana] = useState<Pestana>(pInicial ?? 'general')
  return (
    <Modal titulo="Ajustes" icono={<Settings size={18} />} ancho={620} pie={<button className="btn" onClick={() => getStore().cerrarDialogo()}>Cerrar</button>}>
      <div className="cv-pestanas" role="tablist">
        {(
          [
            ['general', 'General'],
            ['nube', 'Nube (Supabase)'],
            ['ia', 'IA (experimental)'],
          ] as [Pestana, string][]
        ).map(([id, t]) => (
          <button key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? 'on' : ''} onClick={() => setPestana(id)}>
            {t}
          </button>
        ))}
      </div>
      {pestana === 'general' && <General />}
      {pestana === 'nube' && <Nube />}
      {pestana === 'ia' && <IA />}
    </Modal>
  )
}

function General() {
  const autor = useStore((s) => s.biblioteca.meta.autor)
  const tema = useStore((s) => s.ui.tema)
  const [a, setA] = useState(autor)
  return (
    <>
      <Campo etiqueta="Autor (aparece en comentarios y exportaciones)" id="aj-autor">
        <input id="aj-autor" value={a} onChange={(e) => setA(e.target.value)} onBlur={() => a.trim() && a !== autor && getStore().setMeta({ autor: a.trim() })} />
      </Campo>
      <Campo etiqueta="Tema de colores" id="aj-tema">
        <div className="cv-segmentado" id="aj-tema" role="radiogroup">
          <button role="radio" aria-checked={tema === 'oscuro'} className={tema === 'oscuro' ? 'on' : ''} onClick={() => getStore().setUI({ tema: 'oscuro' })}>
            Oscuro azul
          </button>
          <button role="radio" aria-checked={tema === 'claro'} className={tema === 'claro' ? 'on' : ''} onClick={() => getStore().setUI({ tema: 'claro' })}>
            Claro rojo/naranja
          </button>
        </div>
      </Campo>
      <p className="cv-ayuda">
        Guardado local: {motorActual() === 'indexeddb' ? 'base de datos del navegador (IndexedDB)' : motorActual() === 'localstorage' ? 'almacenamiento local del navegador' : 'solo en memoria: este navegador no deja guardar, exporta un respaldo JSON antes de cerrar'}. Todo se guarda solo mientras escribes y funciona sin internet.
      </p>
    </>
  )
}

function Nube() {
  const actual = ajustesNube()
  const [url, setUrl] = useState(actual?.url ?? '')
  const [clave, setClave] = useState(actual?.clave ?? '')
  const [conectado, setConectado] = useState(!!nube())
  const [usuario, setUsuario] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [estado, setEstado] = useState('')
  const [conflicto, setConflicto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [ultima, setUltima] = useState<string | null>(null)

  const refrescar = async () => {
    setConectado(!!nube())
    const u = await usuarioActual().catch(() => null)
    setUsuario(u?.email ?? (u ? u.id : null))
    const est = await leerClave<{ ultimaRemota: string | null }>('sync:estado')
    setUltima(est?.ultimaRemota ?? null)
  }
  useEffect(() => {
    void leerClave<{ url: string; clave: string }>('ajustes:nube').then((g) => {
      if (g && !url) {
        setUrl(g.url)
        setClave(g.clave)
      }
    })
    void refrescar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tarea = async (f: () => Promise<void>) => {
    setOcupado(true)
    setEstado('')
    try {
      await f()
    } catch (e) {
      setEstado(`⚠ ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setOcupado(false)
      void refrescar()
    }
  }
  const conectar = () =>
    tarea(async () => {
      const sb = await configurar(url, clave, true)
      setEstado(sb ? 'Conectado a Supabase. Ahora inicia sesión.' : 'Datos borrados: la app queda solo en este equipo.')
    })
  const entrar = (modo: 'entrar' | 'crear' | 'enlace') =>
    tarea(async () => {
      const sb = nube()
      if (!sb) throw new Error('Primero guarda la URL y la clave pública.')
      if (modo === 'enlace') {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href.split('#')[0] } })
        if (error) throw error
        setEstado('Te envié un enlace al correo. Ábrelo en este mismo navegador.')
        return
      }
      const r = modo === 'crear' ? await sb.auth.signUp({ email, password: pass, options: { emailRedirectTo: location.href.split('#')[0] } }) : await sb.auth.signInWithPassword({ email, password: pass })
      if (r.error) throw r.error
      setEstado(modo === 'crear' && !r.data.session ? 'Cuenta creada. Revisa tu correo para confirmarla.' : 'Sesión iniciada.')
    })
  const salir = () => tarea(async () => void (await nube()?.auth.signOut()))

  const hacerSubir = () =>
    tarea(async () => {
      await guardarAhora()
      const s = getStore()
      const n = await subir(s.biblioteca, s.contenidos)
      setConflicto(false)
      setEstado(`Subido: ${n} elementos.`)
    })
  const hacerBajar = () =>
    tarea(async () => {
      await guardarAhora()
      const s = getStore()
      await crearSnapshot('Antes de bajar de la nube', s.biblioteca, s.contenidos, true)
      const r = await bajar()
      s.cargar(r.biblioteca, r.contenidos, { cuadernoId: s.ui.cuadernoId })
      await guardarTodo(r.biblioteca, r.contenidos)
      setConflicto(false)
      setEstado(`Bajado de la nube: ${Object.keys(r.biblioteca.caras).length} caras. Lo anterior quedó en Versiones.`)
    })
  const sincronizar = () =>
    tarea(async () => {
      await guardarAhora()
      const d: DecisionSync = await decidir(getStore().biblioteca)
      if (d === 'nada') setEstado('Todo al día.')
      if (d === 'subir') await hacerSubir()
      if (d === 'bajar') await hacerBajar()
      if (d === 'conflicto') {
        setConflicto(true)
        setEstado('Hay cambios aquí y en la nube. Elige cuál conservar (lo otro queda guardado como versión).')
      }
    })

  return (
    <>
      <p className="cv-ayuda">La app funciona completa sin nube. Con Supabase puedes tener la misma biblioteca en varios equipos. Necesitas un proyecto Supabase con las tablas del repositorio (carpeta supabase/migrations) ya aplicadas.</p>
      <Campo etiqueta="URL del proyecto" id="sb-url">
        <input id="sb-url" value={url} placeholder="https://xxxx.supabase.co" onChange={(e) => setUrl(e.target.value)} />
      </Campo>
      <Campo etiqueta="Clave pública (anon / publishable)" id="sb-key" ayuda="Nunca pegues aquí la clave secreta (service_role).">
        <input id="sb-key" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="off" />
      </Campo>
      <div className="cv-fila-botones">
        <button className="btn primario" disabled={ocupado} onClick={conectar}>
          <Cloud size={14} /> Guardar y conectar
        </button>
        <span className={`cv-etq ${conectado ? 'ok' : ''}`}>{conectado ? 'Conectado' : 'Sin conexión configurada'}</span>
      </div>
      {conectado && !usuario && (
        <div className="cv-caja">
          <Campo etiqueta="Correo" id="sb-mail">
            <input id="sb-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </Campo>
          <Campo etiqueta="Contraseña" id="sb-pass">
            <input id="sb-pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" />
          </Campo>
          <div className="cv-fila-botones">
            <button className="btn primario" disabled={ocupado || !email || !pass} onClick={() => entrar('entrar')}>
              <LogIn size={14} /> Entrar
            </button>
            <button className="btn" disabled={ocupado || !email || pass.length < 6} onClick={() => entrar('crear')}>
              Crear cuenta
            </button>
            <button className="btn" disabled={ocupado || !email} onClick={() => entrar('enlace')}>
              Enviarme un enlace
            </button>
          </div>
        </div>
      )}
      {conectado && usuario && (
        <div className="cv-caja">
          <p>
            Sesión: <strong>{usuario}</strong>{' '}
            <button className="btn btn-sm" onClick={salir} disabled={ocupado}>
              <LogOut size={14} /> Salir
            </button>
          </p>
          <p className="cv-ayuda">Última sincronización: {ultima ? new Date(ultima).toLocaleString('es-PE') : 'nunca'}</p>
          <div className="cv-fila-botones">
            <button className="btn primario" disabled={ocupado} onClick={sincronizar}>
              <RefreshCw size={14} /> Sincronizar
            </button>
            <button className="btn" disabled={ocupado} onClick={hacerSubir}>
              <CloudUpload size={14} /> {conflicto ? 'Conservar lo de este equipo' : 'Subir'}
            </button>
            <button className="btn" disabled={ocupado} onClick={hacerBajar}>
              <CloudDownload size={14} /> {conflicto ? 'Conservar lo de la nube' : 'Bajar'}
            </button>
          </div>
        </div>
      )}
      {ocupado && <p className="cv-ayuda">Trabajando…</p>}
      {estado && <p className={estado.startsWith('⚠') ? 'cv-aviso' : 'cv-ok'}>{estado}</p>}
    </>
  )
}

function IA() {
  const [clave, setClave] = useState('')
  const [guardada, setGuardada] = useState(false)
  useEffect(() => {
    void leerAjustesIA().then((a) => {
      if (a?.clave) {
        setClave(a.clave)
        setGuardada(true)
      }
    })
  }, [])
  return (
    <>
      <p className="cv-ayuda">Sin clave, el asistente copia la instrucción para que la pegues en Claude y luego pegues la respuesta. Con una clave de API de Anthropic, la app pide la respuesta sola (cada uso se cobra en tu cuenta de la API).</p>
      <p className="cv-aviso">La clave se guarda solo en este navegador. Úsala únicamente en tu equipo personal y créala con un límite de gasto.</p>
      <Campo etiqueta="Clave de API (sk-ant-…)" id="ia-key">
        <input id="ia-key" type="password" value={clave} onChange={(e) => { setClave(e.target.value); setGuardada(false) }} autoComplete="off" />
      </Campo>
      <div className="cv-fila-botones">
        <button
          className="btn primario"
          onClick={async () => {
            await guardarAjustesIA({ clave: clave.trim() })
            setGuardada(true)
            getStore().avisar(clave.trim() ? 'Clave guardada' : 'Clave borrada')
          }}
        >
          Guardar
        </button>
        <button
          className="btn"
          onClick={async () => {
            setClave('')
            await guardarAjustesIA({ clave: '' })
            setGuardada(false)
            getStore().avisar('Clave borrada')
          }}
        >
          Borrar clave
        </button>
        {guardada && clave && <span className="cv-etq ok">Guardada</span>}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ Atajos */

export const ATAJOS: [string, string][] = [
  ['Ctrl + B / I / U', 'Negrita, cursiva, subrayado'],
  ['Ctrl + Shift + S', 'Tachado'],
  ['Ctrl + Shift + H', 'Resaltar'],
  ['Ctrl + , / Ctrl + .', 'Subíndice / superíndice'],
  ['Ctrl + Z', 'Deshacer (en el texto; fuera del texto deshace cambios de la biblioteca)'],
  ['Ctrl + Y  ·  Ctrl + Shift + Z', 'Rehacer'],
  ['Ctrl + K', 'Insertar o editar enlace'],
  ['Ctrl + clic', 'Abrir un enlace web'],
  ['Ctrl + Alt + 1…4', 'Título 1 a 4'],
  ['Ctrl + Alt + 0', 'Texto normal'],
  ['Ctrl + Shift + 7 / 8 / 9', 'Lista numerada / viñetas / tareas'],
  ['Tab / Shift + Tab', 'Bajar o subir nivel de lista (1 → 1.1 → 1.1.1) o sangría'],
  ['Ctrl + Shift + L / E / R / J', 'Alinear izquierda / centro / derecha / justificar'],
  ['Ctrl + E', 'Código en línea'],
  ['Ctrl + Alt + C', 'Bloque de código'],
  ['Ctrl + Shift + B', 'Cita'],
  ['Ctrl + Enter', 'Salto a la cara siguiente'],
  ['Ctrl + S', 'Guardar ahora'],
  ['Ctrl + F', 'Buscar en la biblioteca'],
  ['Ctrl + P', 'Imprimir / PDF'],
  ['Ctrl + rueda del ratón', 'Zoom'],
  ['Arrastrar el fondo', 'Mover la vista (paneo)'],
  ['Esc', 'Cerrar ventana'],
]

export function DialogoAtajos() {
  return (
    <Modal titulo="Atajos de teclado" icono={<Keyboard size={18} />} ancho={560} pie={<button className="btn" onClick={() => getStore().cerrarDialogo()}>Cerrar</button>}>
      <table className="cv-tabla-atajos">
        <tbody>
          {ATAJOS.map(([k, d]) => (
            <tr key={k}>
              <td>
                <kbd>{k}</kbd>
              </td>
              <td>{d}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="cv-ayuda">En Mac usa Cmd en lugar de Ctrl.</p>
    </Modal>
  )
}

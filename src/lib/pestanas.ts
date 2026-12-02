import { getStore } from '../store/useStore'
import { guardarAhora, ultimoGuardadoEn } from '../store/persistencia'
import { estaPausada, pausar } from './pausa'

/**
 * Una sola pestaña activa por navegador (como WhatsApp Web).
 *
 * Cada pestaña guarda la biblioteca entera en el mismo almacén. Si quedan dos abiertas, la más vieja guarda
 * su copia encima de lo que hiciste en la nueva (así se perdió el avance de los ejercicios el 2 dic 2026).
 * Al abrirse, la pestaña nueva avisa; la vieja guarda lo pendiente, se pone en pausa y ofrece volver a usarse
 * (recargando, para leer lo último).
 */
/** «leido»: cuándo leyó la pestaña nueva lo guardado; si la vieja guardó después, la nueva lee de nuevo. */
type Mensaje = { tipo: 'hola'; id: string; leido: number } | { tipo: 'listo'; id: string; para: string; guardo: boolean }

const ID = Math.random().toString(36).slice(2) + Date.now().toString(36)
let canal: BroadcastChannel | null = null

export function iniciarPestanas(leido: number) {
  if (canal || typeof BroadcastChannel === 'undefined') return
  canal = new BroadcastChannel('cuaderno-vivo:pestanas')
  const desde = Date.now()
  // ¿Ya escribiste o hiciste clic aquí? (al abrir, la app misma puede marcar cambios, como al paginar)
  let usada = false
  const marcar = () => {
    usada = true
  }
  window.addEventListener('keydown', marcar, { capture: true, once: true })
  window.addEventListener('pointerdown', marcar, { capture: true, once: true })
  canal.onmessage = (ev: MessageEvent<Mensaje>) => {
    const m = ev.data
    if (!m || m.id === ID) return
    if (m.tipo === 'hola' && !estaPausada()) void cederA(m.id, m.leido)
    // La pestaña vieja tenía algo sin guardar y lo guardó recién: si aquí no escribiste nada, se lee de nuevo.
    if (m.tipo === 'listo' && m.para === ID && m.guardo && Date.now() - desde < 15_000) {
      if (!usada) location.reload()
      else getStore().avisar('La otra pestaña guardó cambios justo ahora. Para verlos aquí, espera a «Guardado» y recarga (F5).', 'info')
    }
  }
  canal.postMessage({ tipo: 'hola', id: ID, leido } satisfies Mensaje)
}

async function cederA(otra: string, leido: number) {
  await guardarAhora().catch(() => undefined)
  pausar()
  canal?.postMessage({ tipo: 'listo', id: ID, para: otra, guardo: ultimoGuardadoEn() >= leido } satisfies Mensaje)
  mostrarPausa()
}

function mostrarPausa() {
  if (document.querySelector('.cv-aviso-pestana')) return
  const caja = document.createElement('div')
  caja.className = 'cv-aviso-bloqueante cv-aviso-pestana'
  caja.setAttribute('role', 'alertdialog')
  caja.setAttribute('aria-modal', 'true')
  const t = document.createElement('h2')
  t.textContent = 'La app está abierta en otra pestaña'
  const p = document.createElement('p')
  p.textContent = 'Esta pestaña quedó en pausa para no guardar encima de lo que hagas en la otra. Lo que tenías aquí ya se guardó. Si quieres seguir aquí, la otra quedará en pausa.'
  const b = document.createElement('button')
  b.className = 'btn primario'
  b.textContent = 'Usar esta pestaña'
  b.onclick = () => location.reload()
  const dentro = document.createElement('div')
  dentro.append(t, p, b)
  caja.append(dentro)
  document.body.append(caja)
  b.focus()
}

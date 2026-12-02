import type { EditorView } from '@tiptap/pm/view'
import { FRACCIONES, agregarNota, anchoMinimo, cajaDe, escribirAlCostado, ponerCaja, tieneCaja, type Lugar } from './disposicion'
import { ponerFilaCentro, TIPOS_CENTRO } from '../nodos/FilaCentro'

/**
 * Menú «Ancho y lugar» de un bloque: se abre desde la pastilla ⇔ que aparece al pasar el mouse por
 * el bloque. Todo se hace con botones (también con Tab y Enter); Esc lo cierra.
 */

let abierto: { cerrar: () => void } | null = null

export function cerrarMenuCaja() {
  abierto?.cerrar()
}

export const NOMBRES: Record<string, string> = {
  calcHoja: 'Calculadora',
  codeBlock: 'Bloque de código',
  table: 'Tabla',
  esquema: 'Esquema',
  figura: 'Imagen',
  video: 'Video',
  adjunto: 'Archivo',
  protocolo: 'Protocolo',
  repregunta: 'Repregunta',
  blockquote: 'Cita',
  indiceCuaderno: 'Índice',
  taskList: 'Lista de tareas',
  bulletList: 'Lista',
  orderedList: 'Lista numerada',
}

export function abrirMenuCaja(view: EditorView, pos0: number, ancla: HTMLElement) {
  cerrarMenuCaja()
  const menu = document.createElement('div')
  menu.className = 'cv-menu-caja'
  menu.setAttribute('role', 'dialog')
  menu.setAttribute('aria-label', 'Ancho y lugar del bloque')

  let pos = pos0
  const tipo = view.state.doc.nodeAt(pos0)?.type.name
  const nodo = () => {
    const n = view.state.doc.nodeAt(pos)
    return tieneCaja(n) && n.type.name === tipo ? { pos, n } : null
  }

  const boton = (texto: string, titulo: string, accion: () => void, clase = '') => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = `btn btn-sm ${clase}`.trim()
    b.textContent = texto
    b.title = titulo
    b.addEventListener('mousedown', (e) => e.preventDefault())
    b.addEventListener('click', (e) => {
      e.preventDefault()
      accion()
    })
    return b
  }

  const cambiar = (c: Parameters<typeof ponerCaja>[2]) => {
    const x = nodo()
    if (!x) return cerrar()
    const np = ponerCaja(view, x.pos, c)
    if (np != null) pos = np
    pintar()
  }

  const cuerpo = document.createElement('div')
  menu.append(cuerpo)

  function pintar() {
    const x = nodo()
    if (!x) return cerrar()
    const lista = [...cuerpo.querySelectorAll('button, input')]
    const i = lista.indexOf(document.activeElement as Element)
    const enfocado = i >= 0 ? i : null
    const c = cajaDe(x.n)
    const min = anchoMinimo(x.n)
    cuerpo.replaceChildren()

    const cab = document.createElement('div')
    cab.className = 'cv-menu-caja-cab'
    const t = document.createElement('strong')
    t.textContent = `${NOMBRES[x.n.type.name] ?? 'Bloque'}: ancho y lugar`
    const cerrarB = boton('✕', 'Cerrar (Esc)', cerrar, 'btn-icono')
    cab.append(t, cerrarB)
    cuerpo.append(cab)

    // ancho
    const filaA = document.createElement('div')
    filaA.className = 'cv-menu-caja-fila'
    const etA = document.createElement('span')
    etA.textContent = 'Ancho'
    filaA.append(etA)
    const fr = document.createElement('div')
    fr.className = 'cv-menu-caja-botones'
    for (const f of FRACCIONES) {
      const b = boton(f.et, `${f.titulo} (${Math.round(f.v)} %)`, () => cambiar(f.v >= 100 ? { ancho: 100 } : { ancho: f.v, costado: c.ancho >= 100 ? true : c.costado }))
      if (Math.abs(c.ancho - f.v) < 0.6) b.classList.add('on')
      if (f.v < min) {
        b.disabled = true
        b.title = `Demasiado angosto para este bloque (mínimo ${min} %)`
      }
      fr.append(b)
    }
    filaA.append(fr)
    cuerpo.append(filaA)

    const filaP = document.createElement('label')
    filaP.className = 'cv-menu-caja-fila'
    const etP = document.createElement('span')
    etP.textContent = 'Otro'
    const num = document.createElement('input')
    num.type = 'number'
    num.min = String(min)
    num.max = '100'
    num.step = '1'
    num.value = String(Math.round(c.ancho))
    num.setAttribute('aria-label', 'Ancho en % de la cara')
    num.addEventListener('change', () => {
      const v = Number(num.value)
      if (Number.isFinite(v)) cambiar({ ancho: v, costado: c.ancho >= 100 && v < 100 ? true : c.costado })
    })
    const pct = document.createElement('small')
    pct.textContent = '% de la cara'
    filaP.append(etP, num, pct)
    cuerpo.append(filaP)

    // lugar
    const filaL = document.createElement('div')
    filaL.className = 'cv-menu-caja-fila'
    const etL = document.createElement('span')
    etL.textContent = 'Lugar'
    filaL.append(etL)
    const lg = document.createElement('div')
    lg.className = 'cv-menu-caja-botones'
    const lugares: [Lugar, string, string][] = [
      ['izquierda', '◧ Izquierda', 'Mover a la izquierda'],
      ['centro', '▣ Centro', 'Centrar (sin nada al costado)'],
      ['derecha', '◨ Derecha', 'Mover a la derecha'],
    ]
    for (const [v, et, ti] of lugares) {
      const b = boton(et, c.ancho >= 100 ? 'Primero hazlo más angosto' : ti, () => cambiar({ lugar: v, costado: v === 'centro' ? false : c.costado }))
      if (c.lugar === v && c.ancho < 100) b.classList.add('on')
      b.disabled = c.ancho >= 100
      lg.append(b)
    }
    filaL.append(lg)
    cuerpo.append(filaL)

    // al costado
    const lado = document.createElement('label')
    lado.className = 'cv-menu-caja-check'
    const ch = document.createElement('input')
    ch.type = 'checkbox'
    ch.checked = c.costado
    ch.disabled = c.ancho >= 100 || c.lugar === 'centro'
    ch.addEventListener('change', () => cambiar({ costado: ch.checked }))
    const txt = document.createElement('span')
    txt.innerHTML = 'Usar el espacio de al lado<small>Texto u otro bloque al costado. Al centro, usa «Centro con texto a los dos lados».</small>'
    lado.append(ch, txt)
    cuerpo.append(lado)

    // acciones
    const acc = document.createElement('div')
    acc.className = 'cv-menu-caja-acciones'
    acc.append(
      boton('✎ Escribir al costado', 'Pone el cursor en la línea de al lado (la crea si no hay)', () => {
        const y = nodo()
        if (!y) return cerrar()
        const cy = cajaDe(y.n)
        if (!cy.costado) {
          const np = ponerCaja(view, y.pos, { ancho: cy.ancho >= 100 ? 50 : cy.ancho, costado: true, lugar: cy.lugar === 'centro' ? 'izquierda' : cy.lugar })
          if (np != null) pos = np
        }
        const z = nodo()
        cerrar()
        if (z) escribirAlCostado(view, z.pos)
      }),
      ...(tipo && TIPOS_CENTRO.includes(tipo) && view.state.doc.resolve(pos).depth === 0
        ? [
            boton('▥ Centro con texto a los dos lados', 'Tres columnas: texto a la izquierda, el bloque y texto a la derecha', () => {
              const y = nodo()
              cerrar()
              if (y) ponerFilaCentro(view, y.pos, cajaDe(y.n).ancho)
            }),
          ]
        : []),
      boton('＋ Nota debajo', 'Nota como en los artículos: «Nota. Extraído de…»', () => {
        const y = nodo()
        cerrar()
        if (y) agregarNota(view, y.pos)
      }),
    )
    cuerpo.append(acc)

    const ayuda = document.createElement('p')
    ayuda.className = 'cv-ayuda'
    ayuda.textContent =
      'Para poner dos o tres bloques uno al lado del otro: dale a cada uno 1/2 (o 1/3) con «Usar el espacio de al lado». Ctrl+Z deshace cualquier cambio.'
    cuerpo.append(ayuda)
    // el botón que tenía el foco se rehízo: el foco vuelve al mismo lugar del menú
    if (enfocado != null) (cuerpo.querySelectorAll('button, input')[enfocado] as HTMLElement | undefined)?.focus()
  }

  function ubicar() {
    if (!ancla.isConnected) return cerrar()
    const r = ancla.getBoundingClientRect()
    const w = menu.offsetWidth || 360
    const h = menu.offsetHeight || 260
    let left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8)
    let top = r.bottom + 6
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6)
    left = Math.max(8, left)
    menu.style.left = `${left}px`
    menu.style.top = `${top}px`
  }

  // al desplazar la cara el menú se cierra (no se queda flotando lejos de su bloque)
  const alDesplazar = (e: Event) => {
    if (!menu.contains(e.target as Node)) cerrar()
  }
  const fuera = (e: PointerEvent) => {
    if (!menu.contains(e.target as Node) && e.target !== ancla) cerrar()
  }
  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      cerrar()
      view.focus()
    }
  }
  function cerrar() {
    document.removeEventListener('pointerdown', fuera, true)
    document.removeEventListener('keydown', tecla, true)
    window.removeEventListener('scroll', alDesplazar, true)
    window.removeEventListener('resize', ubicar)
    menu.remove()
    if (abierto?.cerrar === cerrar) abierto = null
  }

  pintar()
  document.body.append(menu)
  ubicar()
  document.addEventListener('pointerdown', fuera, true)
  document.addEventListener('keydown', tecla, true)
  window.addEventListener('scroll', alDesplazar, true)
  window.addEventListener('resize', ubicar)
  abierto = { cerrar }
  ;(menu.querySelector('button.on, button:not([disabled])') as HTMLButtonElement | null)?.focus()
}

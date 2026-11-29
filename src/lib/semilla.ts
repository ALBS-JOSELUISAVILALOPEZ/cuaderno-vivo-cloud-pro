import type { JSONContent } from '@tiptap/core'
import { getStore, useStore } from '../store/useStore'
import { nodoProtocolo } from './protocolo'

const p = (texto: string, marcas?: JSONContent['marks']): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text: texto, ...(marcas ? { marks: marcas } : {}) }] })
const li = (texto: string): JSONContent => ({ type: 'listItem', content: [p(texto)] })

/** Estructura inicial (primera vez): los 3 tomos de la espec, sin contenido de estudio inventado. */
export function sembrarBiblioteca() {
  const st = getStore()
  const t1 = st.crearTomo('Legislación laboral y nóminas')
  const l1 = st.crearLibro(t1, 'Beneficios sociales')
  const c1 = st.crearCuaderno(l1, 'CTS', 'sesion')
  const t2 = st.crearTomo('Oracle Fusion HCM')
  const l2 = st.crearLibro(t2, 'Fundamentos')
  st.crearCuaderno(l2, 'Sesión 1', 'sesion')
  const t3 = st.crearTomo('Análisis de datos RR. HH.')
  const l3 = st.crearLibro(t3, 'SQL y Power BI')
  st.crearCuaderno(l3, 'Sesión 1', 'sesion')

  const b = getStore().biblioteca
  const hoja = b.hojas[b.cuadernos[c1].hojaIds[0]]
  const [caraA, caraB] = hoja.caraIds
  getStore().actualizarCara(caraA, { temas: ['Cómo usar el cuaderno'] })
  getStore().reemplazarContenido(caraA, {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Bienvenido a tu Cuaderno Vivo' }] },
      p('Escribe en cualquier parte de la hoja. Lo que no quepa en esta cara pasa solo a la Cara B y, si hace falta, a una hoja nueva. Si borras texto, lo de la cara siguiente vuelve a subir.'),
      {
        type: 'bulletList',
        content: [
          li('Insertar › Protocolo de 6 partes: solo pide el nombre del tema.'),
          li('Herramientas › Calculadoras laborales: CTS, gratificación, vacaciones, 5ta categoría, BUC y horas extra.'),
          li('En la tira de arriba de cada cara cambias Paginado/Expandible y la trama.'),
          li('Biblioteca (panel izquierdo) para tomos, libros y cuadernos; Índice para los temas de cada cara.'),
          li('Ayuda › Guía rápida y Atajos de teclado.'),
        ],
      },
      p('En la Cara B tienes un protocolo vacío de ejemplo. Borra esta guía cuando quieras.'),
      { type: 'paragraph' },
    ],
  })
  if (caraB) {
    getStore().actualizarCara(caraB, { temas: ['Ejemplo de protocolo'] })
    getStore().reemplazarContenido(caraB, {
      type: 'doc',
      content: [nodoProtocolo({ titulo: 'Compensación por Tiempo de Servicios (CTS)', partes: {}, matriz: {} }, 640), { type: 'paragraph' }],
    })
  }
  useStore.setState({ historial: [], rehacerPila: [] })
  getStore().abrirCuaderno(c1)
}

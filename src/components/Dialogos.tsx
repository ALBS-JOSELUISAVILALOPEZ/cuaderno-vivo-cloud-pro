import { Suspense, type ReactNode } from 'react'
import { cargaPerezosa } from './cargaPerezosa'
import { BookOpen, FilePlus2 } from 'lucide-react'
import { desbordeSinElegir, programarRevision } from '../editor/paginacion'
import { useStore, getStore } from '../store/useStore'
import { Modal } from './dialogs/Modal'
import { DialogoEliminar, DialogoMoverA, DialogoNuevaCara, DialogoNuevaHoja, DialogoNuevoNodo, DialogoPlantilla, DialogoDescripcion } from './dialogs/DialogosEstructura'
import { DialogoAdjunto, DialogoComentario, DialogoEnlace, DialogoImagen, DialogoIndiceHoja, DialogoNota, DialogoProtocolo, DialogoRepregunta, DialogoTabla, DialogoVideo } from './dialogs/DialogosInsertar'
import { DialogoCalculadoras } from './dialogs/DialogoCalculadoras'
import { DialogoPropiedades } from './dialogs/DialogoPropiedades'
import { DialogoExportar, DialogoImportar } from './dialogs/DialogosArchivo'
import { DialogoAjustes, DialogoAtajos } from './dialogs/DialogosAjustes'
import { DialogoIA, DialogoRepaso } from './dialogs/DialogosEstudio'
import { DialogoVoz } from './dialogs/DialogoVoz'
import type { NivelNodo } from '../types'
import type { AccionIA } from '../lib/ia'

// Ventanas grandes que se descargan solo al abrirlas (la página inicial pesa menos)
const DialogoCuestionario = cargaPerezosa(() => import('./dialogs/DialogoCuestionario').then((m) => m.DialogoCuestionario))
const DialogoPlantillasApuntes = cargaPerezosa(() => import('./dialogs/DialogoPlantillasApuntes').then((m) => m.DialogoPlantillasApuntes))
const DialogoMisNiveles = cargaPerezosa(() => import('./dialogs/DialogoMisNiveles').then((m) => m.DialogoMisNiveles))
const Perezoso = ({ children }: { children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>

/** Muestra la ventana que pida el estado (ui.dialogo). */
export function Dialogos() {
  const d = useStore((s) => s.ui.dialogo)
  if (!d) return null
  const x = (d.datos ?? {}) as Record<string, string | undefined>
  // La clave hace que cada apertura empiece limpia.
  const k = `${d.tipo}-${JSON.stringify(d.datos ?? {})}`
  switch (d.tipo) {
    case 'nuevoNodo':
      return <DialogoNuevoNodo key={k} nivel={(x.nivel as 'tomo' | 'libro' | 'cuaderno') ?? 'tomo'} padreId={x.padreId} />
    case 'nuevaHoja':
      return <DialogoNuevaHoja key={k} cuadernoId={x.cuadernoId} despuesDeCaraId={x.despuesDeCaraId} />
    case 'nuevaCara':
      return <DialogoNuevaCara key={k} hojaId={x.hojaId ?? ''} despuesDeCaraId={x.despuesDeCaraId} />
    case 'eliminar':
      return <DialogoEliminar key={k} nivel={x.nivel as NivelNodo} id={x.id ?? ''} />
    case 'plantilla':
      return <DialogoPlantilla key={k} />
    case 'descripcion':
      return <DialogoDescripcion key={k} nivel={(x.nivel as 'tomo' | 'libro' | 'cuaderno') ?? 'tomo'} id={x.id ?? ''} />
    case 'moverA':
      return <DialogoMoverA key={k} nivel={x.nivel as NivelNodo} id={x.id ?? ''} />
    case 'tabla':
      return <DialogoTabla key={k} />
    case 'imagen':
      return <DialogoImagen key={k} />
    case 'video':
      return <DialogoVideo key={k} />
    case 'adjunto':
      return <DialogoAdjunto key={k} />
    case 'protocolo':
      return <DialogoProtocolo key={k} />
    case 'plantillasApuntes':
      return (
        <Perezoso key={k}>
          <DialogoPlantillasApuntes />
        </Perezoso>
      )
    case 'repregunta':
      return <DialogoRepregunta key={k} />
    case 'enlace':
      return <DialogoEnlace key={k} />
    case 'nota':
      return <DialogoNota key={k} id={x.id} caraId={x.caraId} />
    case 'comentario':
      return <DialogoComentario key={k} />
    case 'indiceHoja':
      return <DialogoIndiceHoja key={k} />
    case 'calculadoras':
      return <DialogoCalculadoras key={k} tipo={x.tipo} />
    case 'propiedades':
      return <DialogoPropiedades key={k} caraId={x.caraId} />
    case 'exportar':
      return <DialogoExportar key={k} formato={x.formato as never} />
    case 'importar':
      return <DialogoImportar key={k} />
    case 'ajustes':
      return <DialogoAjustes key={k} pestana={x.pestana as never} />
    case 'atajos':
      return <DialogoAtajos key={k} />
    case 'repaso':
      return <DialogoRepaso key={k} />
    case 'ia':
      return <DialogoIA key={k} accion={x.accion as AccionIA | undefined} />
    case 'cuestionario':
      return (
        <Perezoso key={k}>
          <DialogoCuestionario caraId={x.caraId} alcance={x.alcance} />
        </Perezoso>
      )
    case 'misNiveles':
      return (
        <Perezoso key={k}>
          <DialogoMisNiveles pestana={x.pestana as never} />
        </Perezoso>
      )
    case 'voz':
      return <DialogoVoz key={k} />
    case 'guia':
      return <DialogoGuia key={k} />
    case 'desborde':
      return <DialogoDesborde key={k} hojaId={x.hojaId ?? ''} caraId={x.caraId ?? ''} />
    default:
      return null
  }
}

/** La última cara de la hoja se llenó: más caras en esta hoja o pasar a la siguiente (José, 13 dic 2026). */
function DialogoDesborde({ hojaId, caraId }: { hojaId: string; caraId: string }) {
  const hoja = useStore((s) => s.biblioteca.hojas[hojaId])
  const elegir = (v: 'caras' | 'hoja') => {
    const st = getStore()
    st.setDesbordeHoja(hojaId, v)
    st.cerrarDialogo()
    programarRevision(caraId)
  }
  const sinElegir = () => {
    getStore().cerrarDialogo()
    desbordeSinElegir(hojaId, caraId)
  }
  const nombre = hoja?.titulo ? `«${hoja.titulo}»` : 'esta hoja'
  return (
    <Modal
      titulo="Se llenó la última cara de la hoja"
      icono={<FilePlus2 size={18} />}
      ancho={520}
      onCerrar={sinElegir}
      pie={
        <>
          <button className="btn" onClick={() => elegir('hoja')}>
            Pasar a la hoja siguiente
          </button>
          <button className="btn primario" onClick={() => elegir('caras')}>
            Agregar caras en esta hoja
          </button>
        </>
      }
    >
      <p>Lo que no cabe, ¿sigue en {nombre} con caras nuevas, o pasa a la hoja siguiente?</p>
      <p className="cv-ayuda">
        Si cada hoja es un tema distinto, elige agregar caras: así lo que sigue no se mezcla con el tema de la otra hoja. La respuesta queda para {nombre}; para cambiarla, usa «Al llenarse la hoja» en el menú de la cara.
      </p>
    </Modal>
  )
}

function DialogoGuia() {
  return (
    <Modal titulo="Guía rápida" icono={<BookOpen size={18} />} ancho={640} pie={<button className="btn primario" onClick={() => getStore().cerrarDialogo()}>Entendido</button>}>
      <div className="cv-guia">
        <h3>Cómo está organizado</h3>
        <p>
          <strong>Tomo › Libro › Cuaderno › Hoja › Cara.</strong> Cada hoja tiene una Cara A y una Cara B (y puedes agregar más). Cada cara tiene su propio tamaño, orientación, trama y modo.
        </p>
        <h3>Paginado o expandible</h3>
        <p>
          En <strong>paginado</strong> (lo normal) lo que no cabe pasa solo a la cara siguiente. Cuando se llena la última cara de una hoja, la app pregunta una vez si esa hoja crece con caras nuevas o si pasa a la hoja siguiente. En <strong>expandible</strong> la cara crece hacia abajo. Cambia el modo en la tira sobre cada cara. Al volver a paginado la cara conserva el alto que alcanzó.
        </p>
        <h3>Escribir</h3>
        <p>Haz clic en cualquier parte de la hoja para escribir allí; un clic en otra parte de una línea vacía la mueve ahí (al borde izquierdo, si tocas el borde). En una línea vacía, la flecha derecha corre el inicio un espacio a la derecha y la flecha izquierda o Retroceso un espacio a la izquierda; Supr borra lo que está a la derecha y las flechas arriba y abajo cambian de línea. El tamaño de letra se escribe en la casilla (Enter) o se elige de la lista; el tamaño y el tipo de letra se aplican solo a lo seleccionado o a lo que escribas a continuación. Tab y Shift+Tab cambian el nivel de las listas (1 → 1.1 → 1.1.1).</p>
        <h3>Estudiar</h3>
        <p>Inserta un Protocolo de 6 partes en la versión que elijas (con íconos y Oracle HCM u otras ERP, con íconos y Oracle HCM, o la original con la implementación larga), con o sin el punto 6 de preguntas y respuestas, o pega un contenido ya listo para repartirlo. Con el cursor dentro de un protocolo, la barra «Protocolo» agrega una pregunta o quita una parte. Las repreguntas, notas al margen y comentarios se anclan al texto. Repaso convierte tus protocolos y repreguntas en tarjetas (y, con una IA, corrige lo que respondes con tus palabras). En Insertar › Plantilla de apuntes tienes Cornell, SQ3R, Feynman, Eisenhower, Glosario y 26 más. En Herramientas: Cuestionario con IA (examen o simulacro con nota, historial y «Qué domino»), Conversar con la IA (en un panel o escrito en la cara) y Mis niveles (fichas por herramienta y bloque, prueba de nivel con cronómetro y una constancia de autoevaluación con evidencias).</p>
        <h3>Biblioteca e Índice</h3>
        <p>La Biblioteca organiza (crear, renombrar, mover, duplicar, eliminar). El Índice temático reúne los temas del encabezado de cada cara, títulos, protocolos, tablas y figuras, y lleva a cada uno con un clic.</p>
        <h3>Tus datos</h3>
        <p>Todo se guarda solo en este navegador y funciona sin internet. Guarda versiones con nombre, exporta un respaldo JSON o ZIP, y si quieres, sincroniza con Supabase desde Ajustes.</p>
      </div>
    </Modal>
  )
}

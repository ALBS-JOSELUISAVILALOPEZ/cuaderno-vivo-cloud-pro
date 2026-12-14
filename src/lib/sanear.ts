import type { JSONContent } from '@tiptap/core'
import type { Schema } from '@tiptap/pm/model'

/**
 * Versión del formato de las caras. Súbela cuando el editor gane un tipo de nodo, marca o atributo
 * nuevo: una pestaña con la app anterior verá que la nube trae algo más nuevo y pedirá recargar en
 * vez de abrir caras a medias y, peor, subirlas así.
 *   1 = hasta el 29 nov 2026
 *   2 = subtítulos del protocolo editables (protocoloGrupo, protocoloRotulo, atributo «rotulo»)
 *       y cuadrícula del esquema (atributo «cuadricula»)
 *   3 = calculadora en partes (calcHoja, calcTexto, calcDato, calcFila, calcAviso)
 *   4 = calculadora estirable y con estilo (atributos «ancho», «alinear», «ajuste» y «estilo» de
 *       calcHoja) e historial de cálculos en su propia fila de la nube
 *   5 = historial de cuestionarios con IA en su propia fila de la nube (historial-cuest)
 *   6 = Mis niveles en su propia fila de la nube (mis-niveles): una app anterior la daría por
 *       borrada al subir con «reemplazar»
 *   7 = ancho y lugar de los bloques (atributo «caja»: 1/2, 1/3…, izquierda/centro/derecha, al
 *       costado) y nota debajo de un bloque (atributo «nota» del párrafo)
 *   8 = avance de los ejercicios de Mis niveles en su propia fila de la nube (ejercicios)
 *   9 = estilo de los bloques (atributo «estilo»: letra, fuente, colores, borde) y bloque al centro
 *       con texto a los dos lados (filaCentro, ladoTexto, centroFila)
 *  10 = tamaño de letra del párrafo (atributo «tamLetra»: una celda vacía guarda su tamaño) y regla de
 *       desborde de la hoja (desborde: caras u hoja)
 *  11 = candado por lado del bloque al centro (atributo «bloqueado» de ladoTexto) y tabla que se
 *       adapta a su marco o lo corta (atributo «ajusteTabla»)
 */
export const ESQUEMA_APP = 11

export const MENSAJE_APP_ANTIGUA = 'La nube tiene datos de una versión más nueva de la app. Recarga la página (Ctrl + F5) para usarla; no se subió ni se bajó nada.'

export class AppAntigua extends Error {
  constructor() {
    super(MENSAJE_APP_ANTIGUA)
  }
}

const textoDe = (n: JSONContent): string => (n.text ?? '') + (n.content ?? []).map(textoDe).join(n.content && n.content.some((h) => h.content) ? '\n' : '')

/**
 * Abre un documento con este esquema sin perder el texto. TipTap, si un documento trae algo que no
 * conoce (un nodo, una marca o un atributo de una versión más nueva), lo abre VACÍO sin avisar, y
 * luego el paginado o una edición podían guardar esa cara vacía encima de la buena. Aquí:
 * - si el documento se puede abrir tal cual, se devuelve el mismo (sin tocar nada);
 * - si no, los nodos desconocidos pasan a párrafos con su texto, y se quitan las marcas y atributos
 *   desconocidos. «reparado» avisa para guardar una copia de rescate del original.
 */
export function abrirSeguro(json: JSONContent, schema: Schema): { doc: JSONContent; reparado: boolean } {
  try {
    schema.nodeFromJSON(json)
    return { doc: json, reparado: false }
  } catch {
    /* se repara abajo */
  }
  const atributos = (attrs: Record<string, unknown> | undefined, permitidos: Record<string, unknown>) =>
    attrs ? Object.fromEntries(Object.entries(attrs).filter(([k]) => k in permitidos)) : attrs
  const reparar = (n: JSONContent, enLinea: boolean): JSONContent[] => {
    const tipo = n.type ? schema.nodes[n.type] : undefined
    if (!tipo) {
      const t = textoDe(n)
      if (!t.trim()) return []
      return enLinea ? [{ type: 'text', text: t }] : t.split('\n').map((l) => ({ type: 'paragraph', content: l ? [{ type: 'text', text: l }] : [] }))
    }
    const out: JSONContent = { ...n, type: tipo.name }
    if (n.attrs) out.attrs = atributos(n.attrs, tipo.spec.attrs ?? {})
    if (n.marks)
      out.marks = n.marks
        .filter((m) => schema.marks[m.type])
        .map((m) => ({ ...m, ...(m.attrs ? { attrs: atributos(m.attrs, schema.marks[m.type].spec.attrs ?? {}) } : {}) }))
    if (n.content) out.content = n.content.flatMap((h) => reparar(h, tipo.inlineContent))
    return [out]
  }
  const [reparado] = reparar(json, false)
  try {
    if (reparado) {
      schema.nodeFromJSON(reparado)
      return { doc: reparado, reparado: true }
    }
  } catch {
    /* último recurso: solo el texto */
  }
  const lineas = textoDe(json).split('\n')
  return { doc: { type: 'doc', content: lineas.map((l) => ({ type: 'paragraph', content: l ? [{ type: 'text', text: l }] : [] })) }, reparado: true }
}

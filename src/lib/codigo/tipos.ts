/** Un problema encontrado en un bloque de código, explicado en cuatro partes. */
export interface Diagnostico {
  /** Posiciones dentro del texto del bloque (desde incluida, hasta excluida). */
  desde: number
  hasta: number
  severidad: 'error' | 'aviso'
  /** Qué está mal. */
  que: string
  /** Por qué está mal. */
  porque: string
  /** Cómo funciona bien (con un ejemplo). */
  como: string
  /** Qué tienes que hacer para corregirlo. */
  hacer: string
}

export interface Verificacion {
  /** false si el lenguaje no se revisa (texto, Markdown…). */
  revisado: boolean
  /** Qué se revisó, en palabras simples. */
  alcance: string
  diagnosticos: Diagnostico[]
}

export interface Sugerencia {
  /** Lo que se inserta. */
  texto: string
  /** Nombre en el otro idioma (Excel: SUMA ↔ SUM). */
  alterno?: string
  /** Sintaxis, p. ej. SUMA(número1; [número2]; …) */
  sintaxis?: string
  descripcion?: string
  /** Si al aceptar se abre un paréntesis. */
  funcion?: boolean
}

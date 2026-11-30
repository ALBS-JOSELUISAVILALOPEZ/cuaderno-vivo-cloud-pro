import type { JSONContent } from '@tiptap/core'
import { calculadora, entradasPorDefecto, formatear, soles, type Campo, type Entradas, type Valor } from './laboral'

const texto = (t: string, marcas?: string[]): JSONContent => ({ type: 'text', text: t, ...(marcas?.length ? { marks: marcas.map((m) => ({ type: m })) } : {}) })
const parrafo = (...partes: JSONContent[]): JSONContent => ({ type: 'paragraph', content: partes.filter((p) => p.text) })
const celda = (t: string, cabecera = false, negrita = false): JSONContent => ({
  type: cabecera ? 'tableHeader' : 'tableCell',
  content: [parrafo(texto(t, negrita ? ['bold'] : undefined))],
})
const fila = (...celdas: JSONContent[]): JSONContent => ({ type: 'tableRow', content: celdas })

function valorDeCampo(c: Campo, v: Valor): string {
  if (c.tipo === 'check') return v ? 'Sí' : 'No'
  if (c.tipo === 'select') return c.opciones?.find((o) => o.valor === String(v))?.etiqueta ?? String(v)
  return String(v ?? '')
}

/**
 * La calculadora como texto normal de la hoja: título, datos usados, tabla de resultados, notas y
 * base legal. Todo queda editable (tamaño, formato, borrar filas), pero ya no se recalcula.
 */
export function calculadoraATexto(tipo: string, guardadas?: Entradas | null): JSONContent[] {
  const def = calculadora(tipo)
  const e: Entradas = { ...entradasPorDefecto(def), ...(guardadas || {}) }
  let r: ReturnType<typeof def.calcular>
  try {
    r = def.calcular(e)
  } catch (err) {
    r = { filas: [], notas: [], error: err instanceof Error ? err.message : String(err) }
  }
  const out: JSONContent[] = [{ type: 'heading', attrs: { level: 3 }, content: [texto(`🧮 ${def.nombre}`)] }]

  const datos = def.campos.filter((c) => (c.visible ? c.visible(e) : true) && c.tipo !== 'area' && String(e[c.id] ?? '') !== '')
  if (datos.length) {
    out.push(parrafo(texto('Datos usados', ['bold'])))
    out.push({ type: 'table', content: [fila(celda('Dato', true), celda('Valor', true)), ...datos.map((c) => fila(celda(c.etiqueta), celda(valorDeCampo(c, e[c.id]))))] })
  }

  if (r.error) out.push(parrafo(texto('No se pudo calcular: ', ['bold']), texto(r.error)))
  if (r.filas.length || r.total) {
    out.push(parrafo(texto('Resultado', ['bold'])))
    const filas = r.filas.map((f) => fila(celda(f.etiqueta, false, !!f.destacado), celda(formatear(f), false, !!f.destacado)))
    if (r.total) filas.push(fila(celda(r.total.etiqueta, false, true), celda(soles(r.total.valor), false, true)))
    out.push({ type: 'table', content: [fila(celda('Concepto', true), celda('Monto', true)), ...filas] })
  }
  for (const n of r.notas) out.push(parrafo(texto(n, ['italic'])))
  out.push(parrafo(texto('Base: ', ['bold']), texto(def.base)))
  return out
}

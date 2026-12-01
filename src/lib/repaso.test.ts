import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { esquemaCV } from '../editor/extensiones'
import { nodoProtocolo, nodoRepregunta } from './protocolo'
import { anotarEnDia, calificarConPuntaje, claveDia, inicioDeManana, instruccionRepaso, parsearRepaso, partesRepregunta, preguntasDelPunto6 } from './repaso'

const nodo = (j: JSONContent) => esquemaCV().nodeFromJSON(j)
const p = (...partes: [string, boolean?][]): JSONContent => ({
  type: 'paragraph',
  content: partes.map(([text, negrita]) => ({ type: 'text', text, ...(negrita ? { marks: [{ type: 'bold' }] } : {}) })),
})

describe('repaso: repreguntas', () => {
  it('la pregunta va al frente (aunque tenga varios párrafos) y la respuesta al dorso', () => {
    const r = nodoRepregunta('¿Y si renuncia antes de mayo?')
    r.content!.splice(1, 0, p(['Considera el depósito de noviembre.']))
    r.content![2] = p(['Respuesta: ', true], ['Se paga la CTS trunca.'])
    r.content!.push(p(['Con liquidación en 48 horas.']))
    expect(partesRepregunta(nodo(r))).toEqual({
      frente: '¿Y si renuncia antes de mayo?\nConsidera el depósito de noviembre.',
      dorso: 'Se paga la CTS trunca.\nCon liquidación en 48 horas.',
    })
  })

  it('las repreguntas antiguas (con título aparte) siguen funcionando', () => {
    const r = nodo({ type: 'repregunta', content: [{ type: 'repreguntaTitulo', content: [{ type: 'text', text: '¿Y las gratificaciones?' }] }, p(['Dos al año.'])] })
    expect(partesRepregunta(r)).toEqual({ frente: '¿Y las gratificaciones?', dorso: 'Dos al año.' })
  })
})

describe('repaso: punto 6', () => {
  it('cada «Pregunta n» es una tarjeta con su «Mi respuesta»; las vacías no cuentan', () => {
    const prot = nodo(nodoProtocolo({ titulo: 'CTS', partes: {}, preguntas: 3 }))
    let parte6: PMNode | null = null
    prot.forEach((h) => {
      if (h.type.name === 'protocoloParte' && h.attrs.parte === '6') parte6 = h
    })
    expect(parte6).not.toBeNull()
    const json = (parte6 as unknown as PMNode).toJSON() as JSONContent
    const sinRotulo = json.content!.filter((c) => c.type === 'paragraph')
    sinRotulo[0].content = [{ type: 'text', text: 'Pregunta 1: ', marks: [{ type: 'bold' }] }, { type: 'text', text: '¿Base de cálculo?' }]
    sinRotulo[1].content = [{ type: 'text', text: 'Mi respuesta: ', marks: [{ type: 'bold' }] }, { type: 'text', text: 'Sueldo + 1/6 de gratificación.' }]
    sinRotulo[2].content = [{ type: 'text', text: 'Pregunta 2: ', marks: [{ type: 'bold' }] }, { type: 'text', text: '¿Plazo de depósito?' }]
    const pares = preguntasDelPunto6(esquemaCV().nodeFromJSON(json))
    expect(pares).toEqual([
      { pregunta: '¿Base de cálculo?', respuesta: 'Sueldo + 1/6 de gratificación.' },
      { pregunta: '¿Plazo de depósito?', respuesta: '' },
    ])
  })
})

describe('repaso corregido por la IA', () => {
  const ahora = new Date(2026, 11, 1, 16, 51).getTime()
  const manana = new Date(2026, 11, 2, 0, 0).getTime()

  it('lo fallado vuelve mañana temprano; lo bien sube de caja', () => {
    expect(inicioDeManana(ahora)).toBe(manana)
    expect(calificarConPuntaje({ caja: 4, proxima: 0, vistas: 3 }, 1, ahora)).toEqual({ caja: 5, vistas: 4, proxima: ahora + 14 * 86_400_000 })
    expect(calificarConPuntaje({ caja: 4, proxima: 0, vistas: 3 }, 0.5, ahora)).toEqual({ caja: 3, vistas: 4, proxima: manana })
    expect(calificarConPuntaje({ caja: 4, proxima: 0, vistas: 3 }, 0, ahora)).toEqual({ caja: 1, vistas: 4, proxima: manana })
    expect(calificarConPuntaje(undefined, 0.5, ahora)).toEqual({ caja: 1, vistas: 1, proxima: manana })
  })

  it('la instrucción lleva la tarjeta, el cuaderno y su respuesta', () => {
    const t = instruccionRepaso('¿Cuándo se deposita la CTS?', 'Mayo y noviembre', 'en mayo')
    expect(t).toContain('¿Cuándo se deposita la CTS?')
    expect(t).toContain('Mayo y noviembre')
    expect(t).toContain('en mayo')
    expect(t).toContain('No agregues datos')
    // sin respuesta en el cuaderno, pide verificar
    expect(instruccionRepaso('x', '(sin respuesta escrita todavía)', '')).toContain('verifica')
  })

  it('lee la corrección y redondea el puntaje a 0, 0,5 o 1', () => {
    expect(parsearRepaso('```json\n{"puntaje":0.5,"comentario":"Falta noviembre.","explicacion":"Son dos depósitos.",}\n```')).toEqual({ puntaje: 0.5, comentario: 'Falta noviembre.', explicacion: 'Son dos depósitos.' })
    expect(parsearRepaso('{"puntaje":90,"comentario":"Bien","explicacion":"no hace falta"}')).toEqual({ puntaje: 1, comentario: 'Bien', explicacion: '' })
    expect(parsearRepaso('{"puntaje":0.1}')?.puntaje).toBe(0)
    expect(parsearRepaso('no entendí')).toBeNull()
    expect(parsearRepaso('{"puntaje":"x"}')).toBeNull()
  })

  it('el resumen del día guarda la última respuesta de cada tarjeta y se reinicia al cambiar de día', () => {
    let d = { dia: claveDia(ahora), items: [] as { id: string; frente: string; puntaje: number; hora: number }[] }
    d = anotarEnDia(d, { id: 'a', frente: 'A', puntaje: 0, hora: ahora }, ahora)
    d = anotarEnDia(d, { id: 'a', frente: 'A', puntaje: 1, hora: ahora + 1 }, ahora)
    d = anotarEnDia(d, { id: 'b', frente: 'B'.repeat(300), puntaje: 0.5, hora: ahora + 2 }, ahora)
    expect(d.items.map((x) => [x.id, x.puntaje])).toEqual([['a', 1], ['b', 0.5]])
    expect(d.items[1].frente.length).toBe(200)
    const otro = anotarEnDia(d, { id: 'c', frente: 'C', puntaje: 1, hora: manana + 5 }, manana + 5)
    expect(otro.dia).toBe('2026-12-02')
    expect(otro.items.map((x) => x.id)).toEqual(['c'])
  })
})

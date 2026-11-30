import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { esquemaCV } from '../editor/extensiones'
import { nodoProtocolo, nodoRepregunta } from './protocolo'
import { partesRepregunta, preguntasDelPunto6 } from './repaso'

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

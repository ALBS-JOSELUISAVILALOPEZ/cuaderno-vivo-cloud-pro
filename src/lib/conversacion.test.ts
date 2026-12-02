import { describe, expect, it, beforeEach } from 'vitest'
import { escribirClave, leerClave } from './storage'
import {
  _reiniciarConversaciones,
  borrarConversacion,
  cambiarConversacion,
  cargarConversaciones,
  conversacionActual,
  conversaciones,
  instruccionConversacion,
  LIMITE_CHARLA,
  nuevaConversacion,
  sanearHtml,
  tituloDe,
  type Mensaje,
} from './conversacion'
import { textoConFuentes } from './ia'

const m = (rol: 'yo' | 'ia', texto: string, extra: Partial<Mensaje> = {}): Mensaje => ({ id: Math.random().toString(36), rol, texto, hora: 0, ...extra })

describe('conversación: instrucción para la IA', () => {
  it('lleva el modo, los apuntes, lo citado y la conversación en orden', () => {
    const t = instruccionConversacion({
      modo: 'preguntame',
      material: '[C1] CTS\nSe deposita en mayo',
      mensajes: [m('yo', 'Excel: BUSCARV', { citado: { texto: 'BUSCARV busca en la primera columna', caraId: 'c1' } }), m('ia', '[Nivel: básico] Explícame BUSCARV'), m('yo', 'Busca un valor')],
    })
    expect(t).toContain('Pregúntame primero')
    expect(t).toContain('APUNTES:')
    expect(t).toContain('[C1] CTS')
    expect(t).toContain('Citó de sus apuntes: «BUSCARV busca en la primera columna»')
    expect(t.indexOf('Alumno: Excel: BUSCARV')).toBeLessThan(t.indexOf('Tutor: [Nivel: básico]'))
    expect(t.indexOf('Tutor: [Nivel: básico]')).toBeLessThan(t.indexOf('Alumno: Busca un valor'))
    expect(t).not.toContain('internet')
  })

  it('el modo 6 partes usa el protocolo y pide una pregunta de control', () => {
    const t = instruccionConversacion({ modo: 'protocolo', mensajes: [m('yo', 'Explícame la CTS')] })
    expect(t).toMatch(/1\.1 /)
    expect(t).toContain('Pregunta de control')
  })

  it('con internet pide fuentes; si la charla es muy larga, conserva lo último', () => {
    const largo = 'x'.repeat(LIMITE_CHARLA / 2)
    const t = instruccionConversacion({ modo: 'libre', internet: true, mensajes: [m('yo', 'PRIMERMSG ' + largo), m('ia', 'segundo ' + largo), m('yo', 'último')] })
    expect(t).toContain('buscar en internet')
    expect(t).toContain('(mensajes anteriores omitidos por largo)')
    expect(t).not.toContain('PRIMERMSG')
    expect(t).toContain('Alumno: último')
  })

  it('título: la primera pregunta, corta', () => {
    expect(tituloDe([m('yo', '¿Qué es la CTS?')])).toBe('¿Qué es la CTS?')
    expect(tituloDe([m('yo', 'a'.repeat(100))]).length).toBe(60)
    expect(tituloDe([])).toBe('Conversación nueva')
  })
})

describe('conversación: HTML seguro y fuentes', () => {
  it('sin navegador, deja solo el texto', () => {
    expect(sanearHtml('<p>Hola <script>alert(1)</script><b>mundo</b></p>')).toBe('Hola alert(1)mundo')
  })
  it('agrega las fuentes de internet sin repetir', () => {
    const t = textoConFuentes([
      { type: 'server_tool_use' },
      { type: 'text', text: 'La RMV es S/ 1 130', citations: [{ type: 'web_search_result_location', url: 'https://www.gob.pe/rmv', title: 'RMV [gob.pe]' }] },
      { type: 'text', text: ' (verifica).', citations: [{ type: 'web_search_result_location', url: 'https://www.gob.pe/rmv', title: 'otra' }, { type: 'web_search_result_location', url: 'javascript:alert(1)', title: 'x' }] },
    ])
    expect(t).toBe('La RMV es S/ 1 130 (verifica).\n\n**Fuentes (internet):**\n- [RMV gob.pe](https://www.gob.pe/rmv)')
    expect(textoConFuentes([{ type: 'text', text: ' sola ' }])).toBe('sola')
  })
})

describe('conversación: lista guardada', () => {
  beforeEach(() => _reiniciarConversaciones())
  it('crea, titula con la primera pregunta, no recorta nada solo y borra', () => {
    const c = nuevaConversacion('libre', 'c1')
    expect(conversacionActual()?.id).toBe('c1')
    cambiarConversacion(c.id, (x) => ({ ...x, mensajes: [m('yo', '¿Qué es la CTS?')] }))
    expect(conversacionActual()?.titulo).toBe('¿Qué es la CTS?')
    cambiarConversacion(c.id, (x) => ({ ...x, mensajes: [...x.mensajes, ...Array.from({ length: 400 }, (_, i) => m('yo', `n${i}`))] }))
    expect(conversacionActual()?.mensajes.length).toBe(401)
    expect(conversacionActual()?.mensajes[0].texto).toBe('¿Qué es la CTS?')
    for (let i = 0; i < 70; i++) {
      const x = nuevaConversacion('libre', `k${i}`)
      cambiarConversacion(x.id, (y) => ({ ...y, mensajes: [m('yo', `p${i}`)] }))
    }
    expect(conversaciones().length).toBe(71)
    expect(conversaciones().some((x) => x.id === 'c1')).toBe(true)
    for (let i = 0; i < 70; i++) borrarConversacion(`k${i}`)
    // una nueva vacía reemplaza a otra vacía, no a las que tienen mensajes
    nuevaConversacion('libre', 'c2')
    nuevaConversacion('libre', 'c3')
    expect(conversaciones().map((x) => x.id)).toEqual(['c3', 'c1'])
    borrarConversacion('c1')
    expect(conversaciones().map((x) => x.id)).toEqual(['c3'])
  })
})

describe('conversación: carga sin perder nada', () => {
  it('si escribes antes de que termine de cargar, se juntan las nuevas con las guardadas', async () => {
    const vieja = { id: 'vieja', titulo: 'CTS', creada: 1, modo: 'libre' as const, mensajes: [m('yo', 'CTS')] }
    await escribirClave('ia:conversaciones', { actual: 'vieja', lista: [vieja] })
    _reiniciarConversaciones(false)
    const c = nuevaConversacion('libre', 'nueva')
    cambiarConversacion(c.id, (x) => ({ ...x, mensajes: [m('yo', 'Hola')] }))
    // todavía no se escribió nada encima de lo guardado
    expect((await leerClave<{ lista: { id: string }[] }>('ia:conversaciones'))?.lista.map((x) => x.id)).toEqual(['vieja'])
    await cargarConversaciones()
    expect(conversaciones().map((x) => x.id)).toEqual(['nueva', 'vieja'])
    expect(conversacionActual()?.id).toBe('nueva')
    await new Promise((r) => setTimeout(r, 350))
    expect((await leerClave<{ lista: { id: string }[] }>('ia:conversaciones'))?.lista.map((x) => x.id)).toEqual(['nueva', 'vieja'])
  })
})

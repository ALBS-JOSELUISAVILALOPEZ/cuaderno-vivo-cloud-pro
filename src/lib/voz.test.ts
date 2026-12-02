import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Voces de ejemplo como las que dan Edge y Chrome (los nombres reales varían por equipo). */
const VOCES = [
  { name: 'Microsoft Ava Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'ava', localService: false },
  { name: 'Microsoft Andrew Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'andrew', localService: false },
  { name: 'Microsoft Sonia Online (Natural) - English (United Kingdom)', lang: 'en-GB', voiceURI: 'sonia', localService: false },
  { name: 'Microsoft Ryan Online (Natural) - English (United Kingdom)', lang: 'en-GB', voiceURI: 'ryan', localService: false },
  { name: 'Google español de Estados Unidos', lang: 'es-US', voiceURI: 'g-es', localService: false },
  { name: 'Microsoft Camila Online (Natural) - Spanish (Peru)', lang: 'es-PE', voiceURI: 'camila', localService: false },
]

let almacen: Record<string, string> = {}
beforeEach(() => {
  almacen = {}
  vi.stubGlobal('window', { speechSynthesis: {} })
  vi.stubGlobal('speechSynthesis', { getVoices: () => VOCES, cancel: () => undefined, speak: () => undefined })
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => almacen[k] ?? null,
    setItem: (k: string, v: string) => void (almacen[k] = v),
    removeItem: (k: string) => void delete almacen[k],
  })
  vi.resetModules()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('acento y voz por idioma', () => {
  it('el inglés, sin elegir nada, se lee con acento de Estados Unidos', async () => {
    const v = await import('./voz')
    expect(v.mejorVozPara('en')?.lang).toBe('en-US')
  })
  it('lista los acentos que hay con su nombre', async () => {
    const v = await import('./voz')
    expect(v.acentosDe('en').map((a) => a.nombre)).toEqual(['Estados Unidos', 'Reino Unido'])
  })
  it('respeta el acento y la voz de hombre elegidos', async () => {
    const v = await import('./voz')
    v.fijarPrefVoz({ acento: { en: 'en-US' }, generoPorIdioma: { en: 'hombre' } })
    expect(v.mejorVozPara('en')?.voiceURI).toBe('andrew')
    v.fijarPrefVoz({ acento: { en: 'en-GB' }, generoPorIdioma: { en: 'mujer' } })
    expect(v.mejorVozPara('en')?.voiceURI).toBe('sonia')
    expect(v.cumpleEleccion('en', v.mejorVozPara('en'))).toEqual({ acento: true, genero: true })
  })
  it('una voz exacta elegida manda sobre el acento', async () => {
    const v = await import('./voz')
    v.fijarPrefVoz({ acento: { en: 'en-US' }, vozPorIdioma: { en: 'ryan' } })
    expect(v.mejorVozPara('en')?.voiceURI).toBe('ryan')
  })
  it('avisa cuando no hay voz con el acento pedido', async () => {
    const v = await import('./voz')
    v.fijarPrefVoz({ acento: { en: 'en-AU' } })
    expect(v.cumpleEleccion('en', v.mejorVozPara('en')).acento).toBe(false)
  })
})

describe('dónde se quedó la lectura', () => {
  it('muestra un pedacito desde la palabra', async () => {
    const v = await import('./voz')
    const t = 'La compensación por tiempo de servicios se deposita en mayo y noviembre de cada año.'
    expect(v.fragmentoEn(t, t.indexOf('tiempo') + 2, 30)).toBe('tiempo de servicios se…')
  })
  it('se recuerda al cerrar la app y se retoma en la misma palabra', async () => {
    vi.useFakeTimers()
    const v = await import('./voz')
    const t = 'Primera frase del texto. Segunda frase del texto. Tercera frase.'
    v.cargarTexto(t, 'es')
    v.irA(t.indexOf('Segunda') + 3)
    v.pararVoz()
    vi.advanceTimersByTime(1000)
    expect(v.lecturaGuardada()?.pos).toBe(t.indexOf('Segunda'))
    // «se abre de nuevo la app»
    vi.resetModules()
    const w = await import('./voz')
    expect(w.lecturaActual().texto).toBe('')
    expect(w.retomarGuardada()).toBe(true)
    expect(w.lecturaActual().pos).toBe(t.indexOf('Segunda'))
  })
  it('si terminó de leer, no queda nada pendiente', async () => {
    vi.useFakeTimers()
    const v = await import('./voz')
    v.cargarTexto('Hola mundo', 'es')
    vi.advanceTimersByTime(1000)
    expect(v.lecturaGuardada()).toBeNull()
  })
})

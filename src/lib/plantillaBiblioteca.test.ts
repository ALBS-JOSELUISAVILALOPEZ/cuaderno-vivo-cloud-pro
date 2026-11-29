import { describe, expect, it } from 'vitest'
import { bibliotecaVacia, getStore } from '../store/useStore'
import { faltantesPlantilla, normalizarNombre, PLANTILLA_8_TOMOS, TITULO_CARA_A, TITULO_CARA_B } from './plantillaBiblioteca'
import { sembrarBiblioteca } from './semilla'

const total = (k: 'libros' | 'cuadernos') =>
  k === 'libros' ? PLANTILLA_8_TOMOS.reduce((n, t) => n + t.libros.length, 0) : PLANTILLA_8_TOMOS.reduce((n, t) => n + t.libros.reduce((m, l) => m + l.cuadernos.length, 0), 0)

describe('plantilla de 8 tomos', () => {
  it('tiene 8 tomos, 30 libros y 78 cuadernos sin nombres repetidos dentro de un mismo libro', () => {
    expect(PLANTILLA_8_TOMOS.length).toBe(8)
    expect(total('libros')).toBe(30)
    expect(total('cuadernos')).toBe(78)
    for (const t of PLANTILLA_8_TOMOS) {
      expect(new Set(t.libros.map((l) => normalizarNombre(l.titulo))).size).toBe(t.libros.length)
      for (const l of t.libros) expect(new Set(l.cuadernos.map(normalizarNombre)).size).toBe(l.cuadernos.length)
    }
  })

  it('en una biblioteca vacía crea todo, con hoja de Cara A · Teoría y Cara B · Práctica', () => {
    getStore().cargar(bibliotecaVacia(), {})
    const r = getStore().aplicarPlantilla(PLANTILLA_8_TOMOS)
    expect(r).toEqual({ tomos: 8, libros: 30, cuadernos: 78 })
    const b = getStore().biblioteca
    expect(b.tomoIds.map((id) => b.tomos[id].titulo)).toEqual(PLANTILLA_8_TOMOS.map((t) => t.titulo))
    expect(Object.keys(b.hojas).length).toBe(78)
    expect(Object.keys(b.caras).length).toBe(156)
    for (const h of Object.values(b.hojas)) {
      expect(h.caraIds.map((c) => b.caras[c].titulo)).toEqual([TITULO_CARA_A, TITULO_CARA_B])
      expect(h.titulo).toBe('')
    }
    for (const id of Object.keys(b.caras)) expect(getStore().contenidos[id]).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
    expect(faltantesPlantilla(b)).toEqual({ tomos: 0, libros: 0, cuadernos: 0 })
  })

  it('aplicarla otra vez no duplica nada ni apila un deshacer', () => {
    getStore().cargar(bibliotecaVacia(), {})
    getStore().aplicarPlantilla(PLANTILLA_8_TOMOS)
    const antes = JSON.stringify(getStore().biblioteca)
    const pasos = getStore().historial.length
    expect(getStore().aplicarPlantilla(PLANTILLA_8_TOMOS)).toEqual({ tomos: 0, libros: 0, cuadernos: 0 })
    expect(JSON.stringify(getStore().biblioteca)).toBe(antes)
    expect(getStore().historial.length).toBe(pasos)
  })

  it('no toca lo que ya existe y completa un tomo con el mismo nombre', () => {
    getStore().cargar(bibliotecaVacia(), {})
    const st = getStore()
    const viejo = st.crearTomo('Legislación laboral y nóminas')
    const lv = st.crearLibro(viejo, 'Beneficios sociales')
    const cv = st.crearCuaderno(lv, 'CTS', 'sesion')
    const caraVieja = getStore().biblioteca.hojas[getStore().biblioteca.cuadernos[cv].hojaIds[0]].caraIds[0]
    getStore().setContenido(caraVieja, { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'mis apuntes' }] }] })
    // mismo nombre que el Tomo 2, escrito distinto, con un libro propio
    const t2 = st.crearTomo('  erps GRANDES ')
    const propio = st.crearLibro(t2, 'Mi libro')
    const libroOracle = st.crearLibro(t2, 'Oracle Fusion HCM + APEX')
    st.crearCuaderno(libroOracle, 'Oracle APEX', 'estructurado')
    const fotoVieja = JSON.stringify({ t: getStore().biblioteca.tomos[viejo], l: getStore().biblioteca.libros[lv], c: getStore().biblioteca.cuadernos[cv] })

    const r = getStore().aplicarPlantilla(PLANTILLA_8_TOMOS)
    expect(r).toEqual({ tomos: 7, libros: 29, cuadernos: 77 })
    const b = getStore().biblioteca
    expect(JSON.stringify({ t: b.tomos[viejo], l: b.libros[lv], c: b.cuadernos[cv] })).toBe(fotoVieja)
    expect(getStore().contenidos[caraVieja]).toEqual({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'mis apuntes' }] }] })
    expect(b.tomos[t2].titulo).toBe('  erps GRANDES ')
    expect(b.tomos[t2].libroIds[0]).toBe(propio)
    expect(b.libros[libroOracle].cuadernoIds.map((id) => b.cuadernos[id].titulo)).toEqual(['Oracle APEX', 'Oracle Fusion HCM'])
    // el tomo viejo sigue primero; los nuevos van al final
    expect(b.tomoIds[0]).toBe(viejo)
    expect(b.tomoIds.length).toBe(2 + 7)
  })

  it('se deshace en un solo paso', () => {
    getStore().cargar(bibliotecaVacia(), {})
    getStore().crearTomo('Mío')
    const antes = JSON.stringify(getStore().biblioteca.tomoIds)
    getStore().aplicarPlantilla(PLANTILLA_8_TOMOS)
    expect(getStore().historial.at(-1)?.etiqueta).toBe('Plantilla de 8 tomos')
    getStore().deshacerEstructura()
    expect(JSON.stringify(getStore().biblioteca.tomoIds)).toBe(antes)
    expect(Object.keys(getStore().biblioteca.caras).length).toBe(0)
  })

  it('al intercambiar caras cambia la letra y conserva el nombre', () => {
    getStore().cargar(bibliotecaVacia(), {})
    getStore().aplicarPlantilla(PLANTILLA_8_TOMOS)
    const b = getStore().biblioteca
    const hoja = Object.values(b.hojas)[0]
    getStore().intercambiarCaras(hoja.id)
    const h = getStore().biblioteca.hojas[hoja.id]
    expect(h.caraIds.map((c) => getStore().biblioteca.caras[c].titulo)).toEqual(['Cara A · Práctica', 'Cara B · Teoría'])
  })

  it('la siembra inicial usa la plantilla y abre el primer cuaderno', () => {
    getStore().cargar(bibliotecaVacia(), {})
    sembrarBiblioteca()
    const s = getStore()
    expect(s.biblioteca.tomoIds.length).toBe(8)
    expect(s.historial.length).toBe(0)
    expect(s.biblioteca.cuadernos[s.ui.cuadernoId ?? '']?.titulo).toBe('CTS')
  })
})

import { describe, expect, it } from 'vitest'
import { bibliotecaVacia, getStore } from '../store/useStore'
import { cuadernoDe, faltantesPlantilla, normalizarNombre, PLANTILLA_BIBLIOTECA, tomosDeEjemplo } from './plantillaBiblioteca'
import { sembrarBiblioteca } from './semilla'
import { aFilas, deFilas } from './sync'

const DOC_VACIO = { type: 'doc', content: [{ type: 'paragraph' }] }
const nLibros = PLANTILLA_BIBLIOTECA.reduce((n, t) => n + t.libros.length, 0)
const nCuadernos = PLANTILLA_BIBLIOTECA.reduce((n, t) => n + t.libros.reduce((m, l) => m + l.cuadernos.length, 0), 0)

/** La Biblioteca de ejemplo que sembraba la versión anterior, con algo escrito en CTS. */
function bibliotecaDeEjemplo() {
  getStore().cargar(bibliotecaVacia(), {})
  const s = getStore()
  const t1 = s.crearTomo('Legislación laboral y nóminas')
  const c1 = s.crearCuaderno(s.crearLibro(t1, 'Beneficios sociales'), 'CTS', 'sesion')
  s.crearCuaderno(s.crearLibro(s.crearTomo('Oracle Fusion HCM'), 'Fundamentos'), 'Sesión 1', 'sesion')
  s.crearCuaderno(s.crearLibro(s.crearTomo('Análisis de datos RR. HH.'), 'SQL y Power BI'), 'Sesión 1', 'sesion')
  const b = getStore().biblioteca
  const cara = b.hojas[b.cuadernos[c1].hojaIds[0]].caraIds[0]
  getStore().setContenido(cara, { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'apunte de prueba' }] }] })
  return { cara }
}

describe('plantilla de la Biblioteca', () => {
  it('tiene 10 tomos, 36 libros y 107 cuadernos, sin nombres repetidos dentro de un mismo padre', () => {
    expect(PLANTILLA_BIBLIOTECA.length).toBe(10)
    expect(nLibros).toBe(36)
    expect(nCuadernos).toBe(107)
    expect(new Set(PLANTILLA_BIBLIOTECA.map((t) => normalizarNombre(t.titulo))).size).toBe(10)
    for (const t of PLANTILLA_BIBLIOTECA) {
      expect(new Set(t.libros.map((l) => normalizarNombre(l.titulo))).size).toBe(t.libros.length)
      for (const l of t.libros) expect(new Set(l.cuadernos.map((c) => normalizarNombre(cuadernoDe(c).titulo))).size).toBe(l.cuadernos.length)
    }
  })

  it('en una biblioteca vacía crea todo con hojas vacías de Cara A y Cara B, tipo y descripciones', () => {
    getStore().cargar(bibliotecaVacia(), {})
    const r = getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA)
    expect(r).toEqual({ tomos: 10, libros: 36, cuadernos: 107, quitados: 0 })
    const b = getStore().biblioteca
    expect(b.tomoIds.map((id) => b.tomos[id].titulo)).toEqual(PLANTILLA_BIBLIOTECA.map((t) => t.titulo))
    expect(Object.keys(b.hojas).length).toBe(107)
    expect(Object.keys(b.caras).length).toBe(214)
    for (const h of Object.values(b.hojas)) {
      expect(h.caraIds.map((c) => b.caras[c].titulo)).toEqual(['Cara A', 'Cara B'])
      expect(h.caraIds.every((c) => b.caras[c].temas.length === 0)).toBe(true)
    }
    for (const id of Object.keys(b.caras)) expect(getStore().contenidos[id]).toEqual(DOC_VACIO)
    const t1 = b.tomos[b.tomoIds[0]]
    expect(t1.descripcion).toBeTruthy()
    const cuadernosT1 = t1.libroIds.flatMap((l) => b.libros[l].cuadernoIds)
    expect(cuadernosT1.every((c) => b.cuadernos[c].tipo === 'estructurado')).toBe(true)
    const otros = b.tomoIds.slice(1).flatMap((t) => b.tomos[t].libroIds.flatMap((l) => b.libros[l].cuadernoIds))
    expect(otros.every((c) => b.cuadernos[c].tipo === 'sesion')).toBe(true)
    const buc = Object.values(b.cuadernos).find((c) => c.titulo === 'BUC')!
    expect(b.libros[buc.libroId].titulo).toBe('Contratación, jornada y regímenes especiales')
    expect(buc.descripcion).toContain('Bonificación Unificada de Construcción')
    expect(faltantesPlantilla(b)).toEqual({ tomos: 0, libros: 0, cuadernos: 0 })
  })

  it('aplicarla otra vez no duplica nada ni apila un deshacer', () => {
    getStore().cargar(bibliotecaVacia(), {})
    getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA)
    const antes = JSON.stringify(getStore().biblioteca)
    const pasos = getStore().historial.length
    expect(getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA)).toEqual({ tomos: 0, libros: 0, cuadernos: 0, quitados: 0 })
    expect(JSON.stringify(getStore().biblioteca)).toBe(antes)
    expect(getStore().historial.length).toBe(pasos)
  })

  it('completa un tomo propio con el mismo nombre sin tocar lo que tiene', () => {
    getStore().cargar(bibliotecaVacia(), {})
    const st = getStore()
    const t2 = st.crearTomo('  erps GRANDES ')
    const propio = st.crearLibro(t2, 'Mi libro')
    const oracle = st.crearLibro(t2, 'Oracle Fusion')
    st.crearCuaderno(oracle, 'Clientes', 'estructurado')
    const r = getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA)
    expect(r).toEqual({ tomos: 9, libros: 35, cuadernos: 106, quitados: 0 })
    const b = getStore().biblioteca
    expect(b.tomos[t2].titulo).toBe('  erps GRANDES ')
    expect(b.tomos[t2].descripcion).toBeUndefined()
    expect(b.tomos[t2].libroIds[0]).toBe(propio)
    const nombres = b.libros[oracle].cuadernoIds.map((id) => b.cuadernos[id].titulo)
    expect(nombres[0]).toBe('Clientes')
    expect(nombres.filter((n) => n === 'Clientes').length).toBe(1)
    expect(b.cuadernos[b.libros[oracle].cuadernoIds[0]].tipo).toBe('estructurado')
    expect(b.tomoIds[0]).toBe(t2)
  })

  it('en una biblioteca con la plantilla anterior solo agrega los temas nuevos del Tomo 1, sin tocar lo escrito', () => {
    getStore().cargar(bibliotecaVacia(), {})
    const LIBROS_NUEVOS = ['Terminación del vínculo y despido', 'Derecho colectivo del trabajo', 'Seguridad y salud en el trabajo', 'Inspección y proceso laboral', 'Cumplimiento laboral']
    const AGREGADOS = ['Igualdad salarial', 'Intermediación y tercerización', 'Teletrabajo', 'Facultades del empleador y régimen disciplinario']
    const anterior = PLANTILLA_BIBLIOTECA.map((t, i) =>
      i > 0
        ? t
        : {
            ...t,
            libros: t.libros
              .filter((l) => !LIBROS_NUEVOS.includes(l.titulo))
              .map((l) => ({ ...l, cuadernos: l.cuadernos.filter((c) => !AGREGADOS.includes(cuadernoDe(c).titulo)) })),
          },
    )
    expect(getStore().aplicarPlantilla(anterior)).toEqual({ tomos: 10, libros: 31, cuadernos: 90, quitados: 0 })
    const b0 = getStore().biblioteca
    const t1 = b0.tomoIds[0]
    const cts = Object.values(b0.cuadernos).find((c) => c.titulo === 'CTS' && b0.libros[c.libroId].tomoId === t1)!
    const cara = b0.hojas[cts.hojaIds[0]].caraIds[0]
    const apunte = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'apunte de CTS' }] }] }
    getStore().setContenido(cara, apunte)
    const librosAntes = [...b0.tomos[t1].libroIds]
    const cuadernosAntes = librosAntes.map((l) => [...b0.libros[l].cuadernoIds])
    expect(faltantesPlantilla(getStore().biblioteca)).toEqual({ tomos: 0, libros: 5, cuadernos: 17 })
    expect(getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA)).toEqual({ tomos: 0, libros: 5, cuadernos: 17, quitados: 0 })
    const b = getStore().biblioteca
    expect(b.tomoIds.length).toBe(10)
    expect(b.tomos[t1].libroIds.slice(0, 3)).toEqual(librosAntes)
    expect(b.tomos[t1].libroIds.slice(3).map((l) => b.libros[l].titulo)).toEqual(LIBROS_NUEVOS)
    librosAntes.forEach((l, k) => expect(b.libros[l].cuadernoIds.slice(0, cuadernosAntes[k].length)).toEqual(cuadernosAntes[k]))
    const cuadernosT1 = b.tomos[t1].libroIds.flatMap((l) => b.libros[l].cuadernoIds)
    expect(cuadernosT1.length).toBe(34)
    expect(cuadernosT1.every((c) => b.cuadernos[c].tipo === 'estructurado')).toBe(true)
    expect(getStore().contenidos[cara]).toEqual(apunte)
    expect(faltantesPlantilla(b)).toEqual({ tomos: 0, libros: 0, cuadernos: 0 })
  })

  it('quita los tomos de ejemplo marcados y se deshace en un solo paso', () => {
    const { cara } = bibliotecaDeEjemplo()
    const ejemplos = tomosDeEjemplo(getStore().biblioteca)
    expect(ejemplos.length).toBe(3)
    const antes = JSON.stringify(getStore().biblioteca.tomoIds)
    const r = getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA, ejemplos)
    expect(r.quitados).toBe(3)
    const b = getStore().biblioteca
    expect(b.tomoIds.map((id) => b.tomos[id].titulo)).toEqual(PLANTILLA_BIBLIOTECA.map((t) => t.titulo))
    expect(b.caras[cara]).toBeUndefined()
    expect(b.cuadernos[getStore().ui.cuadernoId ?? '']).toBeTruthy()
    expect(getStore().historial.at(-1)?.etiqueta).toBe('Plantilla de la Biblioteca')
    getStore().deshacerEstructura()
    expect(JSON.stringify(getStore().biblioteca.tomoIds)).toBe(antes)
    expect(getStore().contenidos[cara]).toEqual({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'apunte de prueba' }] }] })
  })

  it('sin marcar, los tomos de ejemplo quedan intactos', () => {
    bibliotecaDeEjemplo()
    const r = getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA, [])
    expect(r.quitados).toBe(0)
    expect(getStore().biblioteca.tomoIds.length).toBe(3 + 10)
  })

  it('la descripción y el número de tomo viajan a la nube y vuelven', () => {
    getStore().cargar(bibliotecaVacia(), {})
    getStore().aplicarPlantilla(PLANTILLA_BIBLIOTECA)
    const tomo = getStore().biblioteca.tomoIds[2]
    getStore().setDescripcion('tomo', tomo, '  Plataformas que se usan en Perú y Chile  ')
    getStore().setMeta({ numerarTomos: false })
    const s = getStore()
    const r = deFilas(aFilas(s.biblioteca, s.contenidos))
    expect(r.biblioteca.tomos[tomo].descripcion).toBe('Plataformas que se usan en Perú y Chile')
    expect(r.biblioteca.meta.numerarTomos).toBe(false)
    const cu = Object.values(s.biblioteca.cuadernos).find((c) => c.titulo === 'Paso 6 · Payroll México 2026')!
    expect(r.biblioteca.cuadernos[cu.id].descripcion).toBe(cu.descripcion)
    expect(r.biblioteca.cuadernos[cu.id].tipo).toBe('sesion')
    getStore().setDescripcion('tomo', tomo, '')
    expect(getStore().biblioteca.tomos[tomo].descripcion).toBeUndefined()
  })

  it('la siembra inicial usa la plantilla y abre el primer cuaderno', () => {
    getStore().cargar(bibliotecaVacia(), {})
    sembrarBiblioteca()
    const s = getStore()
    expect(s.biblioteca.tomoIds.length).toBe(10)
    expect(s.historial.length).toBe(0)
    expect(s.biblioteca.cuadernos[s.ui.cuadernoId ?? '']?.titulo).toBe('CTS')
  })
})

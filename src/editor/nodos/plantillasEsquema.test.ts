import { describe, expect, it } from 'vitest'
import { PLANTILLAS_ESQUEMA, aplicarPlantilla } from './plantillasEsquema'
import { partirTexto, resolverConectores, svgEsquemaTexto, textoDeForma, type Forma } from './Esquema'

const esLinea = (f: Forma) => f.tipo === 'flecha' || f.tipo === 'linea'

describe('plantillas de esquema', () => {
  it('hay plantillas de procesos, mejora continua, proyectos, ágil y RR. HH.', () => {
    const grupos = new Set(PLANTILLAS_ESQUEMA.map((p) => p.grupo))
    expect([...grupos]).toEqual(['Procesos', 'Mejora continua', 'Proyectos', 'Ágil', 'Estrategia y RR. HH.'])
    expect(new Set(PLANTILLAS_ESQUEMA.map((p) => p.id)).size).toBe(PLANTILLAS_ESQUEMA.length)
  })

  for (const p of PLANTILLAS_ESQUEMA)
    it(`${p.nombre}: todo cabe en el lienzo y las flechas están enganchadas`, () => {
      const crudas = p.formas()
      const ids = new Set(crudas.map((f) => f.id))
      expect(ids.size).toBe(crudas.length)
      for (const f of crudas.filter(esLinea)) {
        if (f.desde) expect(ids.has(f.desde.id)).toBe(true)
        if (f.hasta) expect(ids.has(f.hasta.id)).toBe(true)
      }
      const formas = resolverConectores(crudas)
      for (const f of formas) {
        const x1 = Math.min(f.x, f.x + f.w)
        const x2 = Math.max(f.x, f.x + f.w)
        const y1 = Math.min(f.y, f.y + f.h)
        const y2 = Math.max(f.y, f.y + f.h)
        expect(x1, `${f.tipo} «${f.texto}»`).toBeGreaterThanOrEqual(0)
        expect(y1, `${f.tipo} «${f.texto}»`).toBeGreaterThanOrEqual(0)
        expect(x2, `${f.tipo} «${f.texto}»`).toBeLessThanOrEqual(p.ancho)
        expect(y2, `${f.tipo} «${f.texto}»`).toBeLessThanOrEqual(p.alto)
        if (!f.texto || esLinea(f)) continue
        const t = textoDeForma(f)
        if (f.tipo.startsWith('evento') || f.tipo.startsWith('compuerta')) {
          // el nombre va debajo de la figura y también debe caber
          expect(t.y + t.alto).toBeLessThanOrEqual(p.alto)
        } else if (f.tipo === 'columna') {
          expect(t.lineas.length, `título «${f.texto}»`).toBeLessThanOrEqual(2)
        } else if (f.tipo !== 'carril' && f.tipo !== 'texto') {
          // el texto entra a lo alto de la forma
          expect(t.alto, `«${f.texto}» en ${f.tipo} de ${f.h} de alto`).toBeLessThanOrEqual(Math.abs(f.h) + 2)
        }
      }
      // se puede exportar a SVG
      expect(svgEsquemaTexto(crudas, p.ancho, p.alto)).toContain('<svg')
    })

  it('reemplaza el ejemplo inicial sin tocar', () => {
    const ejemplo: Forma[] = [
      { id: 'a', tipo: 'rect', x: 40, y: 110, w: 150, h: 70, texto: 'Idea', color: '#000', relleno: '#fff' },
      { id: 'b', tipo: 'rombo', x: 310, y: 95, w: 170, h: 100, texto: '¿Decisión?', color: '#000', relleno: '#fff' },
    ]
    const p = PLANTILLAS_ESQUEMA.find((x) => x.id === 'kanban')!
    const r = aplicarPlantilla(ejemplo, 600, 300, p)
    expect(r.formas.some((f) => f.texto === 'Idea')).toBe(false)
    expect([r.ancho, r.alto]).toEqual([p.ancho, p.alto])
  })

  it('si ya hay trabajo, la plantilla va debajo y no se borra nada', () => {
    const mio: Forma[] = [{ id: 'm', tipo: 'rect', x: 10, y: 10, w: 100, h: 200, texto: 'Mi idea', color: '#000', relleno: '#fff' }]
    const p = PLANTILLAS_ESQUEMA.find((x) => x.id === 'pdca')!
    const r = aplicarPlantilla(mio, 600, 300, p)
    expect(r.formas[0]).toEqual(mio[0])
    const nuevas = r.formas.slice(1)
    expect(Math.min(...nuevas.filter((f) => !esLinea(f)).map((f) => f.y))).toBeGreaterThanOrEqual(240)
    expect(r.alto).toBe(240 + p.alto)
  })
})

describe('texto de las formas', () => {
  it('parte en líneas por ancho y respeta los saltos de línea', () => {
    expect(partirTexto('Como analista\nquiero importar', 400)).toEqual(['Como analista', 'quiero importar'])
    expect(partirTexto('Registrar en la planilla de diciembre', 100).length).toBeGreaterThan(1)
  })
  it('el título de un carril va de costado y el nombre de un evento BPMN va debajo', () => {
    const carril: Forma = { id: 'c', tipo: 'carril', x: 10, y: 10, w: 700, h: 120, texto: 'RR. HH.', color: '#000', relleno: '#fff' }
    expect(textoDeForma(carril).giro).toBe(-90)
    const fin: Forma = { id: 'e', tipo: 'eventoFin', x: 0, y: 0, w: 40, h: 40, texto: 'Fin', color: '#000', relleno: '#fff' }
    expect(textoDeForma(fin).y).toBeGreaterThan(40)
  })
})

import { describe, expect, it } from 'vitest'
import { avisoDeUso, contarUso, sumarUso } from './usoIA'

// miércoles 3 de diciembre de 2026, 10:00 (hora local)
const ahora = new Date(2026, 11, 3, 10, 0).getTime()

describe('contador de consultas a la IA', () => {
  it('cuenta hoy, la semana desde el lunes y el mes desde el día 1', () => {
    const r = { dias: { '2026-12-03': 4, '2026-12-01': 3, '2026-11-30': 2, '2026-11-29': 7, '2026-12-04': 9 } }
    // el lunes es 30 nov: semana = 4 + 3 + 2; el mes = 4 + 3; el 4 dic (futuro) no cuenta
    expect(contarUso(r, ahora)).toEqual({ dia: 4, semana: 9, mes: 7 })
    expect(contarUso(undefined, ahora)).toEqual({ dia: 0, semana: 0, mes: 0 })
  })

  it('suma una consulta y borra los días viejos', () => {
    const r = sumarUso({ dias: { '2026-12-03': 1, '2026-09-01': 50 } }, ahora)
    expect(r.dias).toEqual({ '2026-12-03': 2 })
  })

  it('avisa al llegar al 80 %, al pasar el límite y cada 10 más; si no, nada', () => {
    const lim = { dia: 10, semana: 100, mes: 1000 }
    expect(avisoDeUso({ dia: 7, semana: 7, mes: 7 }, { dia: 8, semana: 8, mes: 8 }, lim)).toBe('Llevas 8 de 10 consultas hoy: te quedan 2.')
    expect(avisoDeUso({ dia: 8, semana: 8, mes: 8 }, { dia: 9, semana: 9, mes: 9 }, lim)).toBeNull()
    expect(avisoDeUso({ dia: 10, semana: 10, mes: 10 }, { dia: 11, semana: 11, mes: 11 }, lim)).toMatch(/Pasaste tu límite de 10 consultas hoy \(llevas 11\)/)
    expect(avisoDeUso({ dia: 11, semana: 11, mes: 11 }, { dia: 12, semana: 12, mes: 12 }, lim)).toBeNull()
    expect(avisoDeUso({ dia: 19, semana: 19, mes: 19 }, { dia: 20, semana: 20, mes: 20 }, lim)).toMatch(/llevas 20/)
    expect(avisoDeUso({ dia: 20, semana: 20, mes: 20 }, { dia: 21, semana: 21, mes: 21 }, lim)).toBeNull()
    // límite 0 = sin aviso
    expect(avisoDeUso({ dia: 0, semana: 0, mes: 0 }, { dia: 1, semana: 1, mes: 1 }, { dia: 0, semana: 0, mes: 0 })).toBeNull()
  })
})

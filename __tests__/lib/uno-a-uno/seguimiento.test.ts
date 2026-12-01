/**
 * T13d-1 (odd/tasks/uno-a-uno.md, S13.23) — pure view helpers of «Mis 1 a 1»
 * over the rows of mis_uno_a_uno(): the time since the last realizado 1:1
 * with each person («hace N días» / «nunca», in Caracas days), the leader's
 * own status (atrasado after N days without any; never = atrasado), the
 * people ordered by the longest time first, the agenda per day and the days
 * of a month with a 1:1 for the mini calendar (S13.8).
 */

import {
  agendaPorDia,
  diasConUnoAUnoDelMes,
  diasDesde,
  estadoPropioLider,
  textoHace,
  textoSinUnoAUnoCon,
  tiempoSinUnoAUno,
} from '@/lib/uno-a-uno/seguimiento'
import type { PersonaUnoAUno, UnoAUno } from '@/lib/uno-a-uno/vista'

const ANA: PersonaUnoAUno = { id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }
const LUIS: PersonaUnoAUno = { id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }
const MARIA: PersonaUnoAUno = { id: 'd-2', nombre: 'María', apellido: 'Gómez' }
const PEDRO: PersonaUnoAUno = { id: 'd-3', nombre: 'Pedro', apellido: 'Ruiz' }
const BETO: PersonaUnoAUno = { id: 'd-4', nombre: 'Beto', apellido: 'Rojas' }

function uno(over: Partial<UnoAUno>): UnoAUno {
  return {
    id: 'u-1',
    estado: 'realizado',
    fechaHora: '2026-11-20T14:00:00Z',
    lugar: null,
    miLado: 'lider',
    lideres: [ANA],
    dirigidos: [LUIS],
    resumen: null,
    notaPrivada: null,
    motivoCancelacion: null,
    celebracion: null,
    ...over,
  }
}

// Caracas is UTC-04:00 all year: its midnight is 04:00Z.
describe('diasDesde (Caracas days)', () => {
  it('is 0 the same Caracas day, up to its last minute', () => {
    expect(diasDesde('2026-11-30T04:00:00Z', new Date('2026-12-01T03:59:00Z'))).toBe(0)
  })

  it('is 1 right after Caracas midnight', () => {
    expect(diasDesde('2026-11-30T04:00:00Z', new Date('2026-12-01T04:00:00Z'))).toBe(1)
  })

  it('counts Caracas days, not UTC days', () => {
    // Both instants are 30 Nov in UTC, but 29 and 30 Nov in Caracas.
    expect(diasDesde('2026-11-30T03:59:00Z', new Date('2026-11-30T04:00:00Z'))).toBe(1)
  })

  it('is null for garbage', () => {
    expect(diasDesde('no es fecha', new Date('2026-12-01T12:00:00Z'))).toBeNull()
  })
})

describe('textoHace', () => {
  it.each([
    [null, 'nunca'],
    [0, 'hoy'],
    [1, 'hace 1 día'],
    [43, 'hace 43 días'],
  ] as const)('%p → %s', (dias, texto) => {
    expect(textoHace(dias)).toBe(texto)
  })
})

describe('textoSinUnoAUnoCon (T13e D4)', () => {
  it.each([
    [null, 'nunca han tenido 1 a 1'],
    [0, 'último 1 a 1 hoy'],
    [1, 'hace 1 día sin 1 a 1'],
    [43, 'hace 43 días sin 1 a 1'],
  ] as const)('%p → %s', (dias, texto) => {
    expect(textoSinUnoAUnoCon(dias)).toBe(texto)
  })
})

describe('tiempoSinUnoAUno', () => {
  const ahora = new Date('2026-12-01T16:00:00Z')
  const lista = [
    uno({ id: 'luis-viejo', dirigidos: [LUIS], fechaHora: '2026-10-01T14:00:00Z' }),
    uno({ id: 'luis-nuevo', dirigidos: [LUIS], fechaHora: '2026-11-28T14:00:00Z' }),
    uno({ id: 'maria', dirigidos: [MARIA, LUIS], fechaHora: '2026-11-01T14:00:00Z' }),
    uno({ id: 'pedro-agendado', estado: 'agendado', dirigidos: [PEDRO], fechaHora: '2026-12-05T14:00:00Z' }),
    uno({ id: 'pedro-cancelado', estado: 'cancelado', dirigidos: [PEDRO], fechaHora: '2026-11-25T14:00:00Z' }),
  ]

  it('gives each person their last realizado 1:1 with the caller and the Caracas days since', () => {
    const resultado = tiempoSinUnoAUno([LUIS, MARIA], lista, ahora)
    expect(resultado).toEqual([
      { persona: MARIA, ultimo: '2026-11-01T14:00:00Z', dias: 30 },
      { persona: LUIS, ultimo: '2026-11-28T14:00:00Z', dias: 3 },
    ])
  })

  it('is «nunca» (null) for a person with only agendados or cancelados, and for one with nothing', () => {
    const resultado = tiempoSinUnoAUno([PEDRO, BETO], lista, ahora)
    expect(resultado.map((r) => [r.persona.id, r.ultimo, r.dias])).toEqual([
      ['d-4', null, null],
      ['d-3', null, null],
    ])
  })

  it('orders nunca first, then the longest time first, ties by name', () => {
    const resultado = tiempoSinUnoAUno(
      [LUIS, PEDRO, MARIA, BETO],
      [...lista, uno({ id: 'beto', dirigidos: [BETO], fechaHora: '2026-11-01T15:00:00Z' })],
      ahora,
    )
    expect(resultado.map((r) => r.persona.nombre)).toEqual(['Pedro', 'Beto', 'María', 'Luis'])
  })

  it('counts a 1:1 only when the person is on the other side (the member sees their leaders)', () => {
    const comoDirigido = [
      uno({ id: 'me-lideran', miLado: 'dirigido', lideres: [ANA], dirigidos: [LUIS], fechaHora: '2026-11-21T14:00:00Z' }),
      uno({ id: 'yo-lidero-a-ana', miLado: 'lider', lideres: [LUIS], dirigidos: [ANA], fechaHora: '2026-11-30T14:00:00Z' }),
    ]
    expect(tiempoSinUnoAUno([ANA], comoDirigido.slice(0, 1), ahora)).toEqual([
      { persona: ANA, ultimo: '2026-11-21T14:00:00Z', dias: 10 },
    ])
    expect(tiempoSinUnoAUno([ANA], comoDirigido, ahora)[0].dias).toBe(1)
    expect(tiempoSinUnoAUno([LUIS], comoDirigido.slice(0, 1), ahora)[0].dias).toBeNull()
  })
})

describe('estadoPropioLider', () => {
  const ultimo = '2026-11-01T14:00:00Z' // 1 Nov in Caracas

  it('is on time exactly N days after the last realizado as leader', () => {
    expect(estadoPropioLider([uno({ fechaHora: ultimo })], 30, new Date('2026-12-01T16:00:00Z'))).toEqual({
      ultimo,
      dias: 30,
      diasEsperados: 30,
      atrasado: false,
    })
  })

  it('is atrasado at N days + 1', () => {
    expect(estadoPropioLider([uno({ fechaHora: ultimo })], 30, new Date('2026-12-02T16:00:00Z'))).toMatchObject({
      dias: 31,
      atrasado: true,
    })
  })

  it('is atrasado when the leader never had one (only agendados, cancelados or as dirigido)', () => {
    const lista = [
      uno({ estado: 'agendado', fechaHora: '2026-11-30T14:00:00Z' }),
      uno({ estado: 'cancelado', fechaHora: '2026-11-29T14:00:00Z' }),
      uno({ miLado: 'dirigido', fechaHora: '2026-11-28T14:00:00Z' }),
    ]
    expect(estadoPropioLider(lista, 14, new Date('2026-12-01T16:00:00Z'))).toEqual({
      ultimo: null,
      dias: null,
      diasEsperados: 14,
      atrasado: true,
    })
  })

  it('takes the latest realizado as leader', () => {
    const lista = [uno({ id: 'a', fechaHora: '2026-10-01T14:00:00Z' }), uno({ id: 'b', fechaHora: '2026-11-25T14:00:00Z' })]
    expect(estadoPropioLider(lista, 30, new Date('2026-12-01T16:00:00Z'))).toMatchObject({
      ultimo: '2026-11-25T14:00:00Z',
      dias: 6,
      atrasado: false,
    })
  })
})

describe('agendaPorDia', () => {
  it('groups by Caracas day, days and times ascending', () => {
    const lista = [
      uno({ id: 'tarde', fechaHora: '2026-12-03T22:00:00Z' }),
      uno({ id: 'noche-caracas', fechaHora: '2026-12-02T02:00:00Z' }), // 1 Dec 22:00 in Caracas
      uno({ id: 'manana', fechaHora: '2026-12-03T13:00:00Z' }),
    ]
    expect(agendaPorDia(lista).map((d) => [d.fecha, d.unoAUnos.map((u) => u.id)])).toEqual([
      ['2026-12-01', ['noche-caracas']],
      ['2026-12-03', ['manana', 'tarde']],
    ])
  })

  it('is empty for no 1:1s', () => {
    expect(agendaPorDia([])).toEqual([])
  })
})

describe('diasConUnoAUnoDelMes', () => {
  it('marks the Caracas days of that month with a 1:1 and the side: leading, being led or both', () => {
    const lista = [
      uno({ id: 'nov', fechaHora: '2026-12-01T03:00:00Z' }), // 30 Nov in Caracas
      uno({ id: 'lidero', fechaHora: '2026-12-05T14:00:00Z', miLado: 'lider' }),
      uno({ id: 'me-lideran', fechaHora: '2026-12-10T14:00:00Z', miLado: 'dirigido' }),
      uno({ id: 'ambos-1', fechaHora: '2026-12-15T13:00:00Z', miLado: 'lider' }),
      uno({ id: 'ambos-2', fechaHora: '2026-12-15T20:00:00Z', miLado: 'dirigido' }),
      uno({ id: 'ene', fechaHora: '2027-01-01T05:00:00Z' }),
    ]
    expect(diasConUnoAUnoDelMes(lista, '2026-12')).toEqual([
      { fecha: '2026-12-05', dia: 5, lidero: true, meLideran: false },
      { fecha: '2026-12-10', dia: 10, lidero: false, meLideran: true },
      { fecha: '2026-12-15', dia: 15, lidero: true, meLideran: true },
    ])
    expect(diasConUnoAUnoDelMes(lista, '2026-11')).toEqual([
      { fecha: '2026-11-30', dia: 30, lidero: true, meLideran: false },
    ])
  })
})

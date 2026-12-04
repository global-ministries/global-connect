/**
 * T13j (odd/tasks/uno-a-uno.md, S13.26) — the data of one leader panel of
 * «Supervisión» from uno_a_uno_supervision_lider
 * (20261202100000_uno_a_uno_supervision_personas.sql): who leads the row,
 * the people of its first line (a couple as one entry) with their last 1:1
 * and acuerdos, and the acuerdos cumplidos of the period. No row = a leader
 * the caller may not read.
 */

import { parsearPanelLider } from '@/lib/uno-a-uno/panel-lider'

const FILA = {
  lideres: [{ id: 'l-mar', nombre: 'María Laura', apellido: 'Navas' }],
  personas: [
    {
      personas: [{ id: 'p-mig', nombre: 'Miguel', apellido: 'Robles' }],
      contextos: ['Dream Team: Global Music'],
      ultimo_realizado: null,
      acuerdos_pendientes: 0,
      acuerdos_vencidos: 0,
    },
    {
      personas: [
        { id: 'p-car', nombre: 'Carla', apellido: 'Díaz' },
        { id: 'p-jos', nombre: 'José', apellido: 'Díaz' },
      ],
      contextos: ['Dream Team: Bienvenida'],
      ultimo_realizado: '2026-11-12T23:30:00+00:00',
      acuerdos_pendientes: 3,
      acuerdos_vencidos: 1,
    },
  ],
  acuerdos_cumplidos: 41,
  acuerdos_vencian: 63,
}

describe('parsearPanelLider (S13.26)', () => {
  it.each([
    ['no rows', []],
    ['null', null],
    ['undefined', undefined],
  ])('gives nothing for %s: the server returned no row for this leader', (_caso, filas) => {
    expect(parsearPanelLider(filas as never)).toBeNull()
  })

  it('types the row: who leads it, each entry of the first line in the server order, and the period', () => {
    expect(parsearPanelLider([FILA])).toEqual({
      lideres: [{ id: 'l-mar', nombre: 'María Laura', apellido: 'Navas' }],
      acompana: [
        {
          personas: [{ id: 'p-mig', nombre: 'Miguel', apellido: 'Robles' }],
          contextos: ['Dream Team: Global Music'],
          ultimoRealizado: null,
          acuerdosPendientes: 0,
          acuerdosVencidos: 0,
        },
        {
          personas: [
            { id: 'p-car', nombre: 'Carla', apellido: 'Díaz' },
            { id: 'p-jos', nombre: 'José', apellido: 'Díaz' },
          ],
          contextos: ['Dream Team: Bienvenida'],
          ultimoRealizado: '2026-11-12T23:30:00+00:00',
          acuerdosPendientes: 3,
          acuerdosVencidos: 1,
        },
      ],
      acuerdosCumplidos: 41,
      acuerdosVencian: 63,
    })
  })

  it('drops an entry without a well-formed person, and reads a missing or bad number as 0 and a bad list as empty', () => {
    const panel = parsearPanelLider([
      {
        lideres: 'x',
        personas: [
          { personas: [{ id: 5, nombre: 'Sin id' }], acuerdos_pendientes: 2 },
          'x',
          { personas: [{ id: 'p-1', nombre: 'Ana' }], contextos: [3, 'GDV: Norte'], acuerdos_pendientes: '2' },
        ],
        acuerdos_cumplidos: null,
      },
    ])
    expect(panel).toEqual({
      lideres: [],
      acompana: [
        {
          personas: [{ id: 'p-1', nombre: 'Ana', apellido: null }],
          contextos: ['GDV: Norte'],
          ultimoRealizado: null,
          acuerdosPendientes: 0,
          acuerdosVencidos: 0,
        },
      ],
      acuerdosCumplidos: 0,
      acuerdosVencian: 0,
    })
  })

  it('keeps an empty first line as a row with no people', () => {
    expect(parsearPanelLider([{ lideres: [], personas: [], acuerdos_cumplidos: 0, acuerdos_vencian: 0 }])).toEqual({
      lideres: [],
      acompana: [],
      acuerdosCumplidos: 0,
      acuerdosVencian: 0,
    })
  })
})

// T13l B2: the ids of the 1:1s the fila counts, so the panel lists exactly those.
describe('parsearPanelLider — uno_a_uno_ids (T13l)', () => {
  it('reads the ids of the 1:1s of the fila, dropping anything that is not a string', () => {
    expect(parsearPanelLider([{ ...FILA, uno_a_uno_ids: ['u-1', 7, null, 'u-2'] }])?.unoAUnoIds).toEqual(['u-1', 'u-2'])
    expect(parsearPanelLider([{ ...FILA, uno_a_uno_ids: [] }])?.unoAUnoIds).toEqual([])
  })

  it('leaves a row without the column (or with a bad one) without ids, as before', () => {
    expect(parsearPanelLider([FILA])).not.toHaveProperty('unoAUnoIds')
    expect(parsearPanelLider([{ ...FILA, uno_a_uno_ids: 'u-1' }])).not.toHaveProperty('unoAUnoIds')
  })
})

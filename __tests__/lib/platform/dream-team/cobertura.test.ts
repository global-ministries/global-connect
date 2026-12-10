/**
 * Coverage of the Dream Team áreas (odd/tasks/dream-team-asistencia.md, T5,
 * S6, S7): the typed loader over dream_team_cobertura_resumen() (L6). It maps
 * the jsonb to camelCase, drops malformed entries and fails closed to the
 * empty coverage.
 */
import { COBERTURA_VACIA, fetchCobertura, mapCobertura, ordenarPorSubarea } from '@/lib/platform/dream-team/cobertura'

const PAYLOAD = {
  turnos_sin_cubrir: [
    {
      area_id: 'eq-prod',
      area: 'Producción',
      subarea_id: 'eq-sonido',
      subarea: 'Sonido',
      turno_id: 't-1',
      turno: 'Primer servicio',
      hora: '09:00:00',
      fecha: '2026-12-13',
      esperados: 1,
      minimo: 3,
      faltan: 2,
    },
  ],
  faltas_ultimo_turno: [
    {
      area_id: 'eq-prod',
      area: 'Producción',
      turno_id: 't-1',
      turno: 'Primer servicio',
      hora: '09:00:00',
      fecha: '2026-12-06',
      ausentes: 2,
      personas: [
        { persona_id: 'p-ana', nombre: 'Ana', apellido: 'Pérez', subarea_id: 'eq-luces', subarea: 'Luces' },
        { persona_id: 'p-luis', nombre: 'Luis', apellido: null, subarea_id: 'eq-sonido', subarea: 'Sonido' },
      ],
    },
  ],
  por_subarea: [
    { area_id: 'eq-prod', area: 'Producción', subarea_id: 'eq-sonido', subarea: 'Sonido', turnos_sin_cubrir: 1, faltas: 1 },
  ],
  urgentes_turnos: 1,
}

describe('mapCobertura', () => {
  it('maps the RPC answer to camelCase', () => {
    expect(mapCobertura(PAYLOAD)).toEqual({
      turnosSinCubrir: [
        {
          areaId: 'eq-prod',
          area: 'Producción',
          subareaId: 'eq-sonido',
          subarea: 'Sonido',
          turnoId: 't-1',
          turno: 'Primer servicio',
          hora: '09:00:00',
          fecha: '2026-12-13',
          esperados: 1,
          minimo: 3,
          faltan: 2,
        },
      ],
      faltasUltimoTurno: [
        {
          areaId: 'eq-prod',
          area: 'Producción',
          turnoId: 't-1',
          turno: 'Primer servicio',
          hora: '09:00:00',
          fecha: '2026-12-06',
          ausentes: 2,
          personas: [
            { personaId: 'p-ana', nombre: 'Ana Pérez', subareaId: 'eq-luces', subarea: 'Luces' },
            { personaId: 'p-luis', nombre: 'Luis', subareaId: 'eq-sonido', subarea: 'Sonido' },
          ],
        },
      ],
      porSubarea: [{ areaId: 'eq-prod', area: 'Producción', subareaId: 'eq-sonido', subarea: 'Sonido', turnosSinCubrir: 1, faltas: 1 }],
      urgentesTurnos: 1,
    })
  })

  it('is the empty coverage without scope ({}) or with a non-object answer', () => {
    expect(mapCobertura({})).toEqual(COBERTURA_VACIA)
    expect(mapCobertura(null)).toEqual(COBERTURA_VACIA)
    expect(mapCobertura([PAYLOAD])).toEqual(COBERTURA_VACIA)
    expect(COBERTURA_VACIA).toEqual({ turnosSinCubrir: [], faltasUltimoTurno: [], porSubarea: [], urgentesTurnos: 0 })
  })

  it('drops malformed entries and people, counting the people kept, and turns a bad count into 0', () => {
    const [turno] = PAYLOAD.turnos_sin_cubrir
    const [falta] = PAYLOAD.faltas_ultimo_turno
    const c = mapCobertura({
      turnos_sin_cubrir: [null, { ...turno, turno_id: null }, { ...turno, fecha: 3 }, { ...turno, faltan: 0 }, { ...turno, turno_id: 't-2' }],
      faltas_ultimo_turno: [
        { ...falta, area_id: null },
        { ...falta, personas: [{ persona_id: null, nombre: 'X' }] },
        { ...falta, personas: [null, ...falta.personas.slice(1)] },
      ],
      por_subarea: [{ subarea_id: null }],
      urgentes_turnos: -2,
    })
    expect(c.turnosSinCubrir.map((t) => t.turnoId)).toEqual(['t-2'])
    expect(c.faltasUltimoTurno).toHaveLength(1)
    expect(c.faltasUltimoTurno[0]).toMatchObject({ ausentes: 1, personas: [{ personaId: 'p-luis' }] })
    expect(c.porSubarea).toEqual([])
    expect(c.urgentesTurnos).toBe(0)
  })
})

describe('ordenarPorSubarea', () => {
  it('groups by área and sub-área, keeping the order inside each group', () => {
    const lista = [
      { area: 'Producción', subarea: 'Sonido', n: 1 },
      { area: 'Bienvenida', subarea: 'Puertas', n: 2 },
      { area: 'Producción', subarea: 'Luces', n: 3 },
      { area: 'Producción', subarea: 'Sonido', n: 4 },
    ]
    expect(ordenarPorSubarea(lista).map((x) => x.n)).toEqual([2, 3, 1, 4])
    expect(lista.map((x) => x.n)).toEqual([1, 2, 3, 4])
  })
})

describe('fetchCobertura', () => {
  it('calls the RPC as the caller', async () => {
    const rpc = jest.fn(async () => ({ data: PAYLOAD, error: null }))
    expect((await fetchCobertura({ rpc })).urgentesTurnos).toBe(1)
    expect(rpc).toHaveBeenCalledWith('dream_team_cobertura_resumen')
  })

  it('fails closed: an error, a throw or no rpc is the empty coverage', async () => {
    const lanza = jest.fn(async () => {
      throw new Error('red')
    })
    expect(await fetchCobertura({ rpc: async () => ({ data: PAYLOAD, error: { code: '42883' } }) })).toEqual(COBERTURA_VACIA)
    expect(await fetchCobertura({ rpc: lanza })).toEqual(COBERTURA_VACIA)
    expect(await fetchCobertura({})).toEqual(COBERTURA_VACIA)
  })
})

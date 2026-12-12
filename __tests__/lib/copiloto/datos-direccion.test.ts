/**
 * The readers of the directors' copiloto RPCs (odd/tasks/copiloto.md T5,
 * S4; payloads of supabase/migrations/20261208420000_copiloto_direcciones.sql
 * and 20261208430000_copiloto_direcciones_2.sql): counts and fixed labels
 * only. A payload without the counts its block needs reads as null (error
 * state); a person's name in a payload never reaches the screen (S3).
 */
import {
  areasVisibles,
  coberturaDelAlcance,
  leerAreasDreamTeam,
  leerCoberturaNinos,
  leerProgramasNinos,
  leerProximoPaso,
  leerSegmentosGdv,
  leerTalleresPorTaller,
  leerUnoAUnoSegmentos,
} from '@/lib/copiloto/datos-direccion'

const area = (equipo_id: string, padre_id: string | null, equipo: string, nivel: number, extra: Record<string, unknown> = {}) => ({
  equipo_id,
  padre_id,
  equipo,
  nivel,
  servidores_activos: 10,
  personas: 12,
  personas_en_orden: 9,
  porcentaje_en_orden: 75,
  sin_cuenta: 1,
  por_activar: 2,
  por_activar_sin_proximo_paso: 1,
  turnos_sin_cubrir: 1,
  puestos: 10,
  puestos_cubiertos: 9,
  porcentaje_cobertura: 90,
  ...extra,
})

describe('leerAreasDreamTeam', () => {
  it('lee cada equipo con sus conteos; la cobertura queda null donde no aplica (Niños)', () => {
    const areas = leerAreasDreamTeam({
      alcance: 'dream_team',
      equipos: [
        area('eq-exp', null, 'Dirección de Experiencia', 0),
        area('eq-ninos', 'eq-exp', 'Dirección de Niños', 1, { turnos_sin_cubrir: null, puestos: null, puestos_cubiertos: null, porcentaje_cobertura: null }),
      ],
    })
    expect(areas).toEqual([
      {
        equipoId: 'eq-exp',
        padreId: null,
        equipo: 'Dirección de Experiencia',
        nivel: 0,
        servidoresActivos: 10,
        personas: 12,
        personasEnOrden: 9,
        porcentajeEnOrden: 75,
        sinCuenta: 1,
        porActivar: 2,
        porActivarSinProximoPaso: 1,
        turnosSinCubrir: 1,
        puestos: 10,
        puestosCubiertos: 9,
        porcentajeCobertura: 90,
      },
      expect.objectContaining({ equipoId: 'eq-ninos', padreId: 'eq-exp', turnosSinCubrir: null, puestos: null, porcentajeCobertura: null }),
    ])
  })

  it('un equipo sin sus conteos se deja fuera; sin lista es null', () => {
    expect(leerAreasDreamTeam({ alcance: 'dream_team', equipos: [{ equipo_id: 'x', equipo: 'X', nivel: 0 }] })).toEqual([])
    expect(leerAreasDreamTeam({ alcance: 'dream_team' })).toBeNull()
  })

  it('con una sola cabeza se ven sus hijos (06: las áreas de Experiencia); con varias, las cabezas', () => {
    const una = leerAreasDreamTeam({
      equipos: [area('eq-exp', null, 'Dirección de Experiencia', 0), area('eq-dps', 'eq-exp', 'DPS', 1), area('eq-cam', 'eq-dps', 'Cámaras', 2)],
    })
    expect(areasVisibles(una ?? []).map((a) => a.equipo)).toEqual(['DPS'])
    const varias = leerAreasDreamTeam({ equipos: [area('eq-a', null, 'Bienvenida', 0), area('eq-b', null, 'Talleres', 0), area('eq-c', 'eq-b', 'Logística', 1)] })
    expect(areasVisibles(varias ?? []).map((a) => a.equipo)).toEqual(['Bienvenida', 'Talleres'])
  })

  // S6: an área row already counts its sub-áreas; the total is the top's own row, never a sum of rows.
  it('cobertura del alcance: la fila de la única cabeza aunque sus hijos sumen otra cosa; con varias cabezas, null', () => {
    const una = leerAreasDreamTeam({
      equipos: [
        area('eq-exp', null, 'Experiencia', 0, { puestos: 84, puestos_cubiertos: 78, porcentaje_cobertura: 93 }),
        area('eq-dps', 'eq-exp', 'DPS', 1, { puestos: 84, puestos_cubiertos: 78 }),
        area('eq-cam', 'eq-dps', 'Cámaras', 2, { puestos: 10, puestos_cubiertos: 9 }),
      ],
    })
    expect(coberturaDelAlcance(una ?? [])).toEqual({ puestos: 84, cubiertos: 78, porcentaje: 93 })
    const varias = leerAreasDreamTeam({
      equipos: [area('eq-a', null, 'A', 0, { puestos: 20, puestos_cubiertos: 19 }), area('eq-b', null, 'B', 0, { puestos: 8, puestos_cubiertos: 7 })],
    })
    expect(coberturaDelAlcance(varias ?? [])).toBeNull()
    const sinTurnos = leerAreasDreamTeam({ equipos: [area('eq-n', null, 'Niños', 0, { puestos: null, puestos_cubiertos: null, porcentaje_cobertura: null })] })
    expect(coberturaDelAlcance(sinTurnos ?? [])).toBeNull()
  })
})

describe('leerProximoPaso', () => {
  it('lee ediciones abiertas, terminados en 30 días y voluntarios sin la marca', () => {
    expect(
      leerProximoPaso({
        alcance: 'dream_team',
        ediciones: [
          { edicion_id: 'ed-2', fecha_inicio: '2026-12-20', inscritos: 4 },
          { edicion_id: 'ed-1', fecha_inicio: '2026-12-13', inscritos: 27 },
        ],
        terminados_30_dias: 34,
        voluntarios_sin_marca: 5,
      }),
    ).toEqual({
      ediciones: [
        { edicionId: 'ed-1', fechaInicio: '2026-12-13', inscritos: 27 },
        { edicionId: 'ed-2', fechaInicio: '2026-12-20', inscritos: 4 },
      ],
      terminados30Dias: 34,
      voluntariosSinMarca: 5,
    })
  })

  it('el taller no es suyo: ediciones y terminados null, la marca sigue', () => {
    expect(leerProximoPaso({ alcance: 'dream_team', ediciones: null, terminados_30_dias: null, voluntarios_sin_marca: 3 })).toEqual({
      ediciones: null,
      terminados30Dias: null,
      voluntariosSinMarca: 3,
    })
  })

  it('sin voluntarios sin marca es null', () => {
    expect(leerProximoPaso({ alcance: 'dream_team', ediciones: [] })).toBeNull()
  })
})

describe('leerProgramasNinos', () => {
  it('por domingo, del más antiguo al más reciente: niños por programa y primera vez; solo conteos', () => {
    const serie = leerProgramasNinos({
      alcance: 'dream_team',
      domingos: [
        {
          fecha: '2026-12-06',
          primera_vez: 6,
          por_programa: [
            { programa: 'waumba', ninos: 112, checkins: 115, primera_vez: 4, nombre: 'Sofía Lugo' },
            { programa: 'upstreet', ninos: 50, checkins: 50, primera_vez: 2 },
          ],
        },
        { fecha: '2026-11-29', primera_vez: 0, por_programa: [{ programa: 'waumba', ninos: 100, checkins: 100, primera_vez: 0 }] },
      ],
    })
    expect(serie).toEqual([
      { fecha: '2026-11-29', primeraVez: 0, waumba: 100, upstreet: 0 },
      { fecha: '2026-12-06', primeraVez: 6, waumba: 112, upstreet: 50 },
    ])
    expect(JSON.stringify(serie)).not.toContain('Sofía')
  })

  it('sin domingos es null', () => {
    expect(leerProgramasNinos({ alcance: 'dream_team' })).toBeNull()
  })

  // S6: the day's primera_vez is the RPC's own total, never the sum of the programs.
  it('primera vez del día: el total del RPC aunque los programas sumen otra cosa', () => {
    const serie = leerProgramasNinos({
      domingos: [{ fecha: '2026-12-06', primera_vez: 6, por_programa: [{ programa: 'waumba', ninos: 112, primera_vez: 4 }, { programa: 'upstreet', ninos: 50, primera_vez: 3 }] }],
    })
    expect(serie?.[0].primeraVez).toBe(6)
  })
})

describe('leerCoberturaNinos (L20, S6)', () => {
  const fila = (tipo: 'area' | 'salon', area_id: string, turno_id: string, minimo: number, esperados: number, salon?: string) => ({
    tipo,
    area_id,
    area: area_id === 'eq-w' ? 'Waumba Land' : 'UpStreet',
    salon_id: salon ? `s-${salon}` : null,
    salon: salon ?? null,
    turno_id,
    turno: 'Primer servicio',
    hora: '09:00',
    minimo,
    esperados,
    faltan: Math.max(minimo - esperados, 0),
    nombre: 'Ana Pérez',
  })

  it('los totales son los del RPC aunque las filas de salón sumen más; los salones quedan bajo su área y turno', () => {
    const c = leerCoberturaNinos({
      alcance: 'ninos',
      fecha: '2026-12-13',
      puestos: 28,
      puestos_cubiertos: 26,
      porcentaje_cobertura: 93,
      turnos_sin_cubrir: 1,
      filas: [
        fila('area', 'eq-w', 't1', 20, 18),
        fila('salon', 'eq-w', 't1', 12, 11, 'Bebés'),
        fila('salon', 'eq-w', 't1', 15, 14, 'Caminantes'),
        fila('area', 'eq-u', 't1', 8, 9),
      ],
    })
    expect(c).toMatchObject({ fecha: '2026-12-13', puestos: 28, puestosCubiertos: 26, porcentaje: 93, turnosSinCubrir: 1 })
    expect(c?.areas.map((a) => [a.area, a.minimo, a.salones.length])).toEqual([
      ['Waumba Land', 20, 2],
      ['UpStreet', 8, 0],
    ])
    expect(JSON.stringify(c)).not.toContain('Ana')
  })

  it('sin mínimos: cero puestos y porcentaje null; sin totales es null', () => {
    expect(leerCoberturaNinos({ fecha: '2026-12-13', puestos: 0, puestos_cubiertos: 0, porcentaje_cobertura: null, turnos_sin_cubrir: 0, filas: [] })).toEqual({
      fecha: '2026-12-13',
      puestos: 0,
      puestosCubiertos: 0,
      porcentaje: null,
      turnosSinCubrir: 0,
      areas: [],
    })
    expect(leerCoberturaNinos({ fecha: '2026-12-13', filas: [] })).toBeNull()
  })
})

describe('Grupos de Vida por segmento', () => {
  it('asistencia por segmento, en el orden del RPC', () => {
    expect(
      leerSegmentosGdv({
        alcance: 'direccion_gdv',
        segmentos: [
          { segmento_id: 's-1', segmento: 'Matrimonios', grupos: 18, porcentaje: 83 },
          { segmento_id: 's-2', segmento: 'Mixtos', grupos: 8, porcentaje: null },
        ],
      }),
    ).toEqual([
      { segmentoId: 's-1', segmento: 'Matrimonios', grupos: 18, porcentaje: 83 },
      { segmentoId: 's-2', segmento: 'Mixtos', grupos: 8, porcentaje: null },
    ])
    expect(leerSegmentosGdv({ alcance: 'iglesia' })).toBeNull()
  })

  it('1 a 1 por segmento: totales y segmentos, solo conteos (S3)', () => {
    const unoAUno = leerUnoAUnoSegmentos({
      alcance: 'direccion_gdv',
      totales: { lideres: 52, al_dia: 48, atrasados: 4 },
      segmentos: [{ segmento_id: 's-1', segmento: 'Matrimonios', lideres: 20, al_dia: 18, atrasados: 2, lideres_atrasados: ['Pedro Pérez'] }],
    })
    expect(unoAUno).toEqual({
      totales: { lideres: 52, alDia: 48, atrasados: 4 },
      segmentos: [{ segmentoId: 's-1', segmento: 'Matrimonios', lideres: 20, alDia: 18, atrasados: 2 }],
    })
    expect(JSON.stringify(unoAUno)).not.toContain('Pedro')
    // S6: a leader in two segmentos is in both rows; the totals are the RPC's, never their sum.
    const enDos = leerUnoAUnoSegmentos({
      totales: { lideres: 3, al_dia: 1, atrasados: 2 },
      segmentos: [
        { segmento_id: 's-1', segmento: 'Matrimonios', lideres: 2, al_dia: 0, atrasados: 2 },
        { segmento_id: 's-2', segmento: 'Jóvenes', lideres: 2, al_dia: 1, atrasados: 1 },
      ],
    })
    expect(enDos?.totales).toEqual({ lideres: 3, alDia: 1, atrasados: 2 })
    expect(leerUnoAUnoSegmentos({ alcance: 'direccion_gdv', segmentos: [] })).toBeNull()
  })
})

describe('leerTalleresPorTaller', () => {
  it('asistencia promedio y cada taller con grupos, participantes y asistencia', () => {
    expect(
      leerTalleresPorTaller({
        alcance: 'dream_team',
        asistencia: 82,
        talleres: [{ taller_id: 't-1', taller: 'Mujer de Hoy', grupos: 5, participantes: 71, asistencia: 81 }],
      }),
    ).toEqual({ asistencia: 82, talleres: [{ tallerId: 't-1', taller: 'Mujer de Hoy', grupos: 5, participantes: 71, asistencia: 81 }] })
    expect(leerTalleresPorTaller({ alcance: 'dream_team', asistencia: null, talleres: [] })).toEqual({ asistencia: null, talleres: [] })
    expect(leerTalleresPorTaller({ alcance: 'dream_team' })).toBeNull()
  })
})

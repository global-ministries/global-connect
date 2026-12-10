/**
 * Mi servicio de Dream Team (odd/tasks/mi-servicio-dream-team.md, T1, S2):
 * the mapper of dream_team_mi_servicio() and the next service dates of the
 * caller's turnos.
 */
import { mapMiServicio, proximasFechas, rutaAsistencia, type TurnoMiServicio } from '@/lib/platform/dream-team/mi-servicio'

const S1 = '00000000-0000-4000-8000-000000000001'
const S2 = '00000000-0000-4000-8000-000000000002'
const E1 = '00000000-0000-4000-8000-0000000000e1'
const T1 = '00000000-0000-4000-8000-0000000000a1'
const T2 = '00000000-0000-4000-8000-0000000000a2'
const P1 = '00000000-0000-4000-8000-0000000000b1'
const P2 = '00000000-0000-4000-8000-0000000000b2'

const FILA = {
  servicio_id: S1,
  equipo: { id: E1, nombre: 'Cámaras', ruta: ['Experiencia', 'Técnica', 'Cámaras'] },
  rol: { nombre: 'Operador de cámara', nivel: 'voluntario' },
  turnos: [
    { id: T1, nombre: 'Domingo 9:00', dia_semana: 0, hora: '09:00', tipo: 'semanal', frecuencia: 'quincenal', fecha_ancla: '2026-12-06', fechas: [] },
    {
      id: T2,
      nombre: 'The Living Room',
      dia_semana: 0,
      hora: '19:00',
      tipo: 'fechas',
      frecuencia: 'semanal',
      fecha_ancla: null,
      fechas: [{ fecha: '2026-12-12', hora: '18:30' }],
    },
  ],
  companeros: [{ persona_id: P1, nombre: 'Ana', apellido: 'Pérez', rol: 'Coordinador' }],
}

describe('mapMiServicio', () => {
  it('maps each servicio with its equipo, route, rol, turnos and teammates', () => {
    expect(mapMiServicio([FILA])).toEqual([
      {
        servicioId: S1,
        equipo: { id: E1, nombre: 'Cámaras', ruta: ['Experiencia', 'Técnica', 'Cámaras'] },
        rol: { nombre: 'Operador de cámara', nivel: 'voluntario' },
        turnos: [
          {
            id: T1,
            nombre: 'Domingo 9:00',
            diaSemana: 0,
            hora: '09:00',
            tipo: 'semanal',
            frecuencia: { frecuencia: 'quincenal', fechaAncla: '2026-12-06' },
            fechas: [],
          },
          {
            id: T2,
            nombre: 'The Living Room',
            diaSemana: 0,
            hora: '19:00',
            tipo: 'fechas',
            frecuencia: { frecuencia: 'semanal', fechaAncla: null },
            fechas: [{ fecha: '2026-12-12', hora: '18:30' }],
          },
        ],
        companeros: [{ personaId: P1, nombre: 'Ana', apellido: 'Pérez', rol: 'Coordinador' }],
      },
    ])
  })

  it('reads anything but a list as no servicios', () => {
    expect(mapMiServicio(null)).toEqual([])
    expect(mapMiServicio({ servicios: [FILA] })).toEqual([])
    expect(mapMiServicio([])).toEqual([])
  })

  it('drops a servicio without a valid id, equipo or rol', () => {
    const filas = [
      { ...FILA, servicio_id: 'no-uuid' },
      { ...FILA, equipo: { ...FILA.equipo, id: null } },
      { ...FILA, rol: null },
      { ...FILA, rol: { nombre: '', nivel: 'voluntario' } },
      'basura',
      { ...FILA, servicio_id: S2 },
    ]
    expect(mapMiServicio(filas).map((s) => s.servicioId)).toEqual([S2])
  })

  it('drops malformed turnos, dates and teammates, keeping the valid ones', () => {
    const [servicio] = mapMiServicio([
      {
        ...FILA,
        turnos: [
          { ...FILA.turnos[0], id: 'x' },
          { ...FILA.turnos[0], dia_semana: 7 },
          { ...FILA.turnos[0], hora: '9h' },
          { ...FILA.turnos[1], fechas: [{ fecha: '2026-02-30', hora: '18:30' }, { fecha: '2026-12-19', hora: 'x' }, { fecha: '2026-12-26', hora: '19:00' }] },
        ],
        companeros: [{ persona_id: 'x', nombre: 'Sin id' }, null, { persona_id: P2, nombre: 'Luis', apellido: null, rol: null }],
      },
    ])
    expect(servicio.turnos.map((t) => t.id)).toEqual([T2])
    expect(servicio.turnos[0].fechas).toEqual([{ fecha: '2026-12-26', hora: '19:00' }])
    expect(servicio.companeros).toEqual([{ personaId: P2, nombre: 'Luis', apellido: '', rol: '' }])
  })

  it('reads an unknown tipo as semanal, an unknown nivel as voluntario and a bad frequency as weekly', () => {
    const [servicio] = mapMiServicio([
      {
        ...FILA,
        rol: { nombre: 'Rol', nivel: 'jefe' },
        turnos: [{ ...FILA.turnos[0], tipo: 'otro', frecuencia: 'quincenal', fecha_ancla: '2026-12-07' }],
      },
    ])
    expect(servicio.rol.nivel).toBe('voluntario')
    expect(servicio.turnos[0].tipo).toBe('semanal')
    expect(servicio.turnos[0].frecuencia).toEqual({ frecuencia: 'semanal', fechaAncla: null })
  })

  it('never carries contact fields of a teammate', () => {
    const [servicio] = mapMiServicio([
      { ...FILA, companeros: [{ persona_id: P1, nombre: 'Ana', apellido: 'Pérez', rol: 'Líder', telefono: '0414', email: 'a@b.c', cedula: 'V1' }] },
    ])
    expect(Object.keys(servicio.companeros[0]).sort()).toEqual(['apellido', 'nombre', 'personaId', 'rol'])
  })
})

function turno(parcial: Partial<TurnoMiServicio> & Pick<TurnoMiServicio, 'id'>): TurnoMiServicio {
  return {
    nombre: parcial.id,
    diaSemana: 0,
    hora: '09:00',
    tipo: 'semanal',
    frecuencia: { frecuencia: 'semanal', fechaAncla: null },
    fechas: [],
    ...parcial,
  }
}

describe('proximasFechas', () => {
  // 2026-12-08 is a Tuesday.
  const HOY = '2026-12-08'

  it('lists a weekly turno every week on its weekday, from today', () => {
    expect(proximasFechas([turno({ id: 'dom' })], HOY, 3)).toEqual([
      { turnoId: 'dom', turnoNombre: 'dom', fecha: '2026-12-13', hora: '09:00' },
      { turnoId: 'dom', turnoNombre: 'dom', fecha: '2026-12-20', hora: '09:00' },
      { turnoId: 'dom', turnoNombre: 'dom', fecha: '2026-12-27', hora: '09:00' },
    ])
  })

  it('includes today when the weekly turno falls on it', () => {
    expect(proximasFechas([turno({ id: 'mar', diaSemana: 2 })], HOY, 1).map((f) => f.fecha)).toEqual(['2026-12-08'])
  })

  it('lists a biweekly turno only on the weeks of its anchor', () => {
    const anclaA = turno({ id: 'a', frecuencia: { frecuencia: 'quincenal', fechaAncla: '2026-12-06' } })
    const anclaB = turno({ id: 'b', frecuencia: { frecuencia: 'quincenal', fechaAncla: '2026-12-13' } })
    expect(proximasFechas([anclaA], HOY, 3).map((f) => f.fecha)).toEqual(['2026-12-20', '2027-01-03', '2027-01-17'])
    expect(proximasFechas([anclaB], HOY, 3).map((f) => f.fecha)).toEqual(['2026-12-13', '2026-12-27', '2027-01-10'])
  })

  it('lists a dated turno only on its assigned dates from today, with each date hour', () => {
    const fechas = turno({
      id: 'tlr',
      tipo: 'fechas',
      hora: '19:00',
      fechas: [
        { fecha: '2026-12-01', hora: '19:00' },
        { fecha: '2026-12-08', hora: '18:00' },
        { fecha: '2027-01-10', hora: '19:00' },
      ],
    })
    expect(proximasFechas([fechas], HOY, 5)).toEqual([
      { turnoId: 'tlr', turnoNombre: 'tlr', fecha: '2026-12-08', hora: '18:00' },
      { turnoId: 'tlr', turnoNombre: 'tlr', fecha: '2027-01-10', hora: '19:00' },
    ])
  })

  it('merges every turno by date and hour and keeps the first n, across the year change', () => {
    const resultado = proximasFechas(
      [
        turno({ id: 'dom11', hora: '11:00' }),
        turno({ id: 'dom9', hora: '09:00' }),
        turno({ id: 'tlr', tipo: 'fechas', fechas: [{ fecha: '2026-12-31', hora: '20:00' }] }),
      ],
      '2026-12-26',
      5,
    )
    expect(resultado.map((f) => `${f.fecha} ${f.turnoId}`)).toEqual([
      '2026-12-27 dom9',
      '2026-12-27 dom11',
      '2026-12-31 tlr',
      '2027-01-03 dom9',
      '2027-01-03 dom11',
    ])
  })

  it('returns nothing without turnos, with n below 1 or with an invalid today', () => {
    expect(proximasFechas([], HOY, 3)).toEqual([])
    expect(proximasFechas([turno({ id: 'dom' })], HOY, 0)).toEqual([])
    expect(proximasFechas([turno({ id: 'dom' })], '2026-13-01', 3)).toEqual([])
  })
})

// odd/tasks/feedback-engels.md, S3: a date reached opens its attendance planilla for who directs or coordinates.
describe('rutaAsistencia', () => {
  const servicio = (nivel: string) => mapMiServicio([{ ...FILA, rol: { nombre: 'Director', nivel } }])[0]
  const fecha = (dia: string) => ({ turnoId: T1, fecha: dia })

  it('links today and past dates for a director or coordinador', () => {
    for (const nivel of ['director', 'coordinador']) {
      expect(rutaAsistencia(servicio(nivel), fecha('2026-12-08'), '2026-12-08')).toBe(`/dream-team/asistencia?area=${E1}&turno=${T1}&fecha=2026-12-08`)
      expect(rutaAsistencia(servicio(nivel), fecha('2026-12-06'), '2026-12-08')).toBe(`/dream-team/asistencia?area=${E1}&turno=${T1}&fecha=2026-12-06`)
    }
  })

  it('has none for a future date, or for a líder or voluntario', () => {
    expect(rutaAsistencia(servicio('director'), fecha('2026-12-09'), '2026-12-08')).toBeNull()
    expect(rutaAsistencia(servicio('lider'), fecha('2026-12-08'), '2026-12-08')).toBeNull()
    expect(rutaAsistencia(servicio('voluntario'), fecha('2026-12-08'), '2026-12-08')).toBeNull()
  })
})

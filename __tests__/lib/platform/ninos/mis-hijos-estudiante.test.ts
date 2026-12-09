/**
 * The teen's group for the parent (odd/tasks/mis-hijos-unificado.md T4, S4):
 * mis_hijos_estudiante(p_hijo) (20261208240000) — group, sub-área, schedule,
 * leaders and the teen's own attendance; never notes nor 1 a 1.
 */
import type { HijoResumen } from '@/lib/platform/ninos/mis-hijos-resumen'
import {
  leerEstudiantesHijos,
  parseGruposEstudiante,
  textoHorarioGrupo,
} from '@/lib/platform/ninos/mis-hijos-estudiante'

const GRUPO = {
  id: 'g-1',
  nombre: 'Chicos TLR',
  subarea: 'Grupos de Chicos',
  horario: [{ nombre: null, dia_semana: 5, hora: '19:00:00' }],
  lideres: [{ nombre: 'Ana', apellido: 'Ruiz' }],
  asistencia: [
    { fecha: '2026-12-04', estado: 'presente' },
    { fecha: '2026-11-27', estado: 'ausente' },
    { fecha: '2026-11-20', estado: 'otro' },
  ],
}

const hijo = (id: string, enEstudiantes: boolean): HijoResumen => ({ id, nombre: id, apellido: 'Pérez', enNinos: !enEstudiantes, enEstudiantes })

describe('parseGruposEstudiante', () => {
  it('lee cada grupo con horario, líderes y asistencia; descarta marcas desconocidas', () => {
    expect(parseGruposEstudiante({ grupos: [GRUPO] })).toEqual([
      {
        id: 'g-1',
        nombre: 'Chicos TLR',
        subarea: 'Grupos de Chicos',
        horario: [{ nombre: null, diaSemana: 5, hora: '19:00:00' }],
        lideres: [{ nombre: 'Ana', apellido: 'Ruiz' }],
        asistencia: [
          { fecha: '2026-12-04', estado: 'presente' },
          { fecha: '2026-11-27', estado: 'ausente' },
        ],
      },
    ])
  })

  it('sin grupos es una lista vacía; lo que no es el contrato es null', () => {
    expect(parseGruposEstudiante({ grupos: [] })).toEqual([])
    expect(parseGruposEstudiante({ grupos: [{ nombre: 'sin id' }] })).toEqual([])
    expect(parseGruposEstudiante(null)).toBeNull()
    expect(parseGruposEstudiante([])).toBeNull()
  })
})

describe('textoHorarioGrupo', () => {
  it('día y hora; con el nombre del turno cuando lo hay', () => {
    expect(textoHorarioGrupo({ nombre: null, diaSemana: 5, hora: '19:00:00' })).toBe('Viernes · 19:00')
    expect(textoHorarioGrupo({ nombre: 'Primer servicio', diaSemana: 0, hora: '09:00:00' })).toBe('Domingo · 09:00 (Primer servicio)')
    expect(textoHorarioGrupo({ nombre: 'Especial', diaSemana: null, hora: null })).toBe('Especial')
  })
})

describe('leerEstudiantesHijos', () => {
  let consola: jest.SpyInstance
  beforeEach(() => {
    consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => consola.mockRestore())

  it('lee solo los hijos de Estudiantes, uno por uno, con su nombre', async () => {
    const rpc = jest.fn(() => Promise.resolve({ data: { grupos: [GRUPO] }, error: null }))
    const r = await leerEstudiantesHijos({ rpc } as never, [hijo('t-1', true), hijo('k-1', false)])
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('mis_hijos_estudiante', { p_hijo: 't-1' })
    expect(r).toHaveLength(1)
    expect(r[0].hijo).toEqual({ id: 't-1', nombre: 't-1', apellido: 'Pérez' })
    expect(r[0].grupos[0].nombre).toBe('Chicos TLR')
  })

  it('un hijo que falla se omite; solo los errores distintos de 42501 se registran', async () => {
    const rpc = jest.fn((_: string, args: { p_hijo: string }) =>
      Promise.resolve(
        args.p_hijo === 't-1'
          ? { data: null, error: { code: '42501', message: 'sin_autoridad' } }
          : args.p_hijo === 't-2'
            ? { data: null, error: { code: '42883', message: 'no existe' } }
            : { data: { grupos: [] }, error: null },
      ),
    )
    const r = await leerEstudiantesHijos({ rpc } as never, [hijo('t-1', true), hijo('t-2', true), hijo('t-3', true)])
    expect(r.map((e) => e.hijo.id)).toEqual(['t-3'])
    expect(consola).toHaveBeenCalledTimes(1)
  })
})

/**
 * Estudiantes on the home (odd/tasks/ninos-estudiantes-rol.md T4, S5): the
 * typed reads of estudiantes_mi_grupo and estudiantes_inicio_resumen (T2, L3).
 * Counts, group names and the adult leaders' names only; any error is empty.
 */
import {
  leerMiGrupoEstudiantes,
  leerResumenEstudiantesInicio,
  parseMiGrupoEstudiantes,
  parseResumenEstudiantesInicio,
} from '@/lib/platform/estudiantes/inicio'

const cliente = (respuesta: { data: unknown; error: unknown } | Error) => ({
  rpc: jest.fn(() => (respuesta instanceof Error ? Promise.reject(respuesta) : Promise.resolve(respuesta))),
})

describe('parseMiGrupoEstudiantes («Tu grupo»)', () => {
  it('lee nombre, sub-área, lugar, horario y líderes adultos', () => {
    expect(
      parseMiGrupoEstudiantes({
        grupos: [
          {
            id: 'g-1',
            nombre: 'Chicas 2do año',
            subarea: 'Inside Out',
            zona: 'Salón 3',
            horario: [{ nombre: 'Primer servicio', dia_semana: 0, hora: '09:00' }],
            lideres: [{ nombre: 'Ana', apellido: 'Rojas' }],
          },
          { id: 'g-2', nombre: 'TLR', subarea: 'The Living Room', zona: null, horario: [{ nombre: null, dia_semana: 5, hora: '19:00' }], lideres: [] },
        ],
      }),
    ).toEqual([
      {
        id: 'g-1',
        nombre: 'Chicas 2do año',
        subarea: 'Inside Out',
        zona: 'Salón 3',
        horario: [{ nombre: 'Primer servicio', diaSemana: 0, hora: '09:00' }],
        lideres: [{ nombre: 'Ana', apellido: 'Rojas' }],
      },
      { id: 'g-2', nombre: 'TLR', subarea: 'The Living Room', zona: null, horario: [{ nombre: null, diaSemana: 5, hora: '19:00' }], lideres: [] },
    ])
  })

  it('sin grupos o con otra forma devuelve una lista vacía', () => {
    expect(parseMiGrupoEstudiantes({ grupos: [] })).toEqual([])
    expect(parseMiGrupoEstudiantes(null)).toEqual([])
    expect(parseMiGrupoEstudiantes({ grupos: [{ nombre: 'sin id' }] })).toEqual([])
  })
})

describe('parseResumenEstudiantesInicio', () => {
  const RESUMEN = {
    lidera: [
      {
        grupo_id: 'g-1',
        nombre: 'Varones 1er año',
        horario: [{ nombre: 'Primer servicio', dia_semana: 0, hora: '09:00' }],
        miembros: 14,
        visitantes: 3,
        visitantes_por_confirmar: 2,
        // Not in the contract: a student's name must never get through.
        estudiante: 'Mateo Díaz',
      },
    ],
    subarea: {
      en_vivo: [
        { ambito_id: 'a-1', ambito: 'Transit', campus_id: 'c-1', campus: 'Centro', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00', fecha: '2026-12-06', grupos: 6, presentes: 40, ausentes: 8, visitantes: 4, sin_marcar: 2 },
      ],
      voluntarios: [{ turno_id: 't-1', turno: 'Primer servicio', campus_id: 'c-1', hora: '09:00', fecha: '2026-12-06', esperados: 9, presentes: 7 }],
      totales: [{ subarea_id: 's-1', subarea: 'Transit 1', ambito: 'Transit', campus_id: 'c-1', campus: 'Centro', grupos: 6, miembros: 80, visitantes: 10 }],
    },
    coordinacion: { grupos_sin_lider: 2, promocion_pendiente: 1 },
  }

  it('lee cada rol con solo sus conteos', () => {
    const resumen = parseResumenEstudiantesInicio(RESUMEN)
    expect(resumen).toEqual({
      lidera: [
        { grupoId: 'g-1', nombre: 'Varones 1er año', horario: [{ nombre: 'Primer servicio', diaSemana: 0, hora: '09:00' }], miembros: 14, visitantes: 3, visitantesPorConfirmar: 2 },
      ],
      subarea: {
        enVivo: [
          { ambitoId: 'a-1', ambito: 'Transit', campusId: 'c-1', campus: 'Centro', turnoId: 't-1', turno: 'Primer servicio', hora: '09:00', fecha: '2026-12-06', grupos: 6, presentes: 40, ausentes: 8, visitantes: 4, sinMarcar: 2 },
        ],
        voluntarios: [{ turnoId: 't-1', turno: 'Primer servicio', campusId: 'c-1', hora: '09:00', fecha: '2026-12-06', esperados: 9, presentes: 7 }],
        totales: [{ subareaId: 's-1', subarea: 'Transit 1', ambito: 'Transit', campusId: 'c-1', campus: 'Centro', grupos: 6, miembros: 80, visitantes: 10 }],
      },
      coordinacion: { gruposSinLider: 2, promocionPendiente: 1 },
    })
    expect(JSON.stringify(resumen)).not.toContain('Mateo')
  })

  it('solo trae las claves del rol que vinieron; el objeto vacío es sin rol', () => {
    expect(parseResumenEstudiantesInicio({})).toEqual({})
    expect(parseResumenEstudiantesInicio(null)).toEqual({})
    expect(parseResumenEstudiantesInicio({ coordinacion: { grupos_sin_lider: 0, promocion_pendiente: 0 } })).toEqual({
      coordinacion: { gruposSinLider: 0, promocionPendiente: 0 },
    })
  })
})

describe('leer… (cualquier error es vacío, nunca rompe el inicio)', () => {
  let consoleError: jest.SpyInstance
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => consoleError.mockRestore())

  it('llama a cada RPC sin argumentos', async () => {
    const grupo = cliente({ data: { grupos: [] }, error: null })
    await expect(leerMiGrupoEstudiantes(grupo)).resolves.toEqual([])
    expect(grupo.rpc).toHaveBeenCalledWith('estudiantes_mi_grupo')

    const resumen = cliente({ data: { coordinacion: { grupos_sin_lider: 1, promocion_pendiente: 0 } }, error: null })
    await expect(leerResumenEstudiantesInicio(resumen)).resolves.toEqual({ coordinacion: { gruposSinLider: 1, promocionPendiente: 0 } })
    expect(resumen.rpc).toHaveBeenCalledWith('estudiantes_inicio_resumen')
  })

  it('un 42501 (sin persona) es vacío sin registrar; otro error o una excepción se registran', async () => {
    await expect(leerMiGrupoEstudiantes(cliente({ data: null, error: { code: '42501', message: 'sin_autoridad' } }))).resolves.toEqual([])
    expect(consoleError).not.toHaveBeenCalled()
    await expect(leerMiGrupoEstudiantes(cliente(new Error('red')))).resolves.toEqual([])
    await expect(leerResumenEstudiantesInicio(cliente({ data: null, error: { message: 'boom' } }))).resolves.toEqual({})
    await expect(leerResumenEstudiantesInicio(cliente(new Error('red')))).resolves.toEqual({})
    expect(consoleError).toHaveBeenCalledTimes(3)
  })
})

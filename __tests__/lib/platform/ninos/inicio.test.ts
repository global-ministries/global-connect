/**
 * Niños on the home (odd/tasks/ninos-estudiantes-rol.md T4, S1-S4): the
 * typed reads of ninos_mi_servicio_hoy and ninos_inicio_resumen (T1, L4).
 * Only counts and room / turno names survive the parse; any error is empty.
 */
import {
  leerMiServicioNinosHoy,
  leerResumenNinosInicio,
  parseMiServicioNinosHoy,
  parseResumenNinosInicio,
} from '@/lib/platform/ninos/inicio'

const cliente = (respuesta: { data: unknown; error: unknown } | Error) => ({
  rpc: jest.fn(() => (respuesta instanceof Error ? Promise.reject(respuesta) : Promise.resolve(respuesta))),
})

describe('parseMiServicioNinosHoy (S1)', () => {
  it('lee el turno, la hora, el salón y el rol; sin salón es la mesa de anfitriones', () => {
    expect(
      parseMiServicioNinosHoy([
        { turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', salon_id: 's-1', salon: 'Bebés', rol: 'Maestro' },
        { turno_id: 't-2', turno: 'Segundo servicio', hora: '11:30:00', salon_id: null, salon: null, rol: null },
      ]),
    ).toEqual([
      { turnoId: 't-1', turno: 'Primer servicio', hora: '09:00:00', salonId: 's-1', salon: 'Bebés', rol: 'Maestro' },
      { turnoId: 't-2', turno: 'Segundo servicio', hora: '11:30:00', salonId: null, salon: null, rol: null },
    ])
  })

  it('descarta filas sin turno y respuestas que no son una lista', () => {
    expect(parseMiServicioNinosHoy([{ turno: 'Sin id' }, null, 'x'])).toEqual([])
    expect(parseMiServicioNinosHoy(null)).toEqual([])
    expect(parseMiServicioNinosHoy({ turno_id: 't-1' })).toEqual([])
  })
})

describe('parseResumenNinosInicio (S2-S4)', () => {
  const RESUMEN = {
    fecha: '2026-12-06',
    salones: [
      {
        salon_id: 's-1',
        salon: 'Exploradores',
        campus_id: 'c-1',
        turno_id: 't-1',
        turno: 'Primer servicio',
        hora: '09:00:00',
        ninos_dentro: 12,
        con_alertas: 2,
        precheck_llegando: 3,
        voluntarios_esperados: 5,
        voluntarios_presentes: 4,
        // Not in the contract: a name must never get through.
        nino: 'Sofía Pérez',
      },
    ],
    operador: { prechecks: [{ campus_id: 'c-1', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', pendientes: 6 }] },
    coordinador: {
      en_vivo: [
        { campus_id: 'c-1', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', adentro: 40, salieron: 5, esperados: 7, voluntarios_faltantes: 2 },
      ],
      turnos_sin_cubrir: 3,
    },
  }

  it('lee cada rol con solo sus conteos', () => {
    const resumen = parseResumenNinosInicio(RESUMEN)
    expect(resumen).toEqual({
      salones: [
        {
          salonId: 's-1',
          salon: 'Exploradores',
          campusId: 'c-1',
          turnoId: 't-1',
          turno: 'Primer servicio',
          hora: '09:00:00',
          ninosDentro: 12,
          conAlertas: 2,
          precheckLlegando: 3,
          voluntariosEsperados: 5,
          voluntariosPresentes: 4,
        },
      ],
      operador: { prechecks: [{ campusId: 'c-1', turnoId: 't-1', turno: 'Primer servicio', hora: '09:00:00', pendientes: 6 }] },
      coordinador: {
        enVivo: [{ campusId: 'c-1', turnoId: 't-1', turno: 'Primer servicio', hora: '09:00:00', adentro: 40, salieron: 5, esperados: 7, voluntariosFaltantes: 2 }],
        turnosSinCubrir: 3,
      },
    })
    expect(JSON.stringify(resumen)).not.toContain('Sofía')
  })

  it('solo trae las claves del rol que vinieron; el objeto vacío es sin rol', () => {
    expect(parseResumenNinosInicio({})).toEqual({})
    expect(parseResumenNinosInicio({ fecha: '2026-12-06', operador: { prechecks: [] } })).toEqual({ operador: { prechecks: [] } })
    expect(parseResumenNinosInicio(null)).toEqual({})
    expect(parseResumenNinosInicio([])).toEqual({})
  })

  it('un conteo que no es número queda en 0', () => {
    const [salon] = parseResumenNinosInicio({ salones: [{ ...RESUMEN.salones[0], ninos_dentro: 'muchos', con_alertas: -1 }] }).salones ?? []
    expect(salon).toMatchObject({ ninosDentro: 0, conAlertas: 0 })
  })
})

describe('leer… (cualquier error es vacío, nunca rompe el inicio)', () => {
  let consoleError: jest.SpyInstance
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => consoleError.mockRestore())

  it('llama a cada RPC sin argumentos y devuelve lo leído', async () => {
    const servicio = cliente({ data: [{ turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', salon_id: null, salon: null, rol: null }], error: null })
    await expect(leerMiServicioNinosHoy(servicio)).resolves.toHaveLength(1)
    expect(servicio.rpc).toHaveBeenCalledWith('ninos_mi_servicio_hoy')

    const resumen = cliente({ data: { operador: { prechecks: [] } }, error: null })
    await expect(leerResumenNinosInicio(resumen)).resolves.toEqual({ operador: { prechecks: [] } })
    expect(resumen.rpc).toHaveBeenCalledWith('ninos_inicio_resumen')
  })

  it('un error de la RPC o una excepción devuelven vacío', async () => {
    await expect(leerMiServicioNinosHoy(cliente({ data: null, error: { message: 'boom' } }))).resolves.toEqual([])
    await expect(leerMiServicioNinosHoy(cliente(new Error('red')))).resolves.toEqual([])
    await expect(leerResumenNinosInicio(cliente({ data: null, error: { code: '42883', message: 'no existe' } }))).resolves.toEqual({})
    await expect(leerResumenNinosInicio(cliente(new Error('red')))).resolves.toEqual({})
    expect(consoleError).toHaveBeenCalledTimes(4)
  })
})

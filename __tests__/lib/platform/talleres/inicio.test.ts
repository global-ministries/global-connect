/**
 * Talleres on the home (odd/tasks/talleres-rol.md T3, S1-S4): the typed reads
 * of talleres_mis_talleres_inicio (T2, L4), talleres_mi_liderazgo_resumen and
 * talleres_pendientes_resumen (T1, L5), and the per-request count of the
 * person's taller groups for «Mis grupos». Only names of talleres, ediciones
 * and grupos, dates and counts survive the parse; any error is empty.
 */
const loadMisGruposCount = jest.fn()
const createSupabaseServerClientOrNull = jest.fn()

jest.mock('@/lib/platform/talleres/catalogo', () => ({ loadMisGruposCount: (...a: unknown[]) => loadMisGruposCount(...a) }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClientOrNull: () => createSupabaseServerClientOrNull() }))

import {
  contarMisGruposTalleres,
  leerLiderazgoTalleres,
  leerMisTalleresInicio,
  leerPendientesTalleres,
  parseLiderazgoTalleres,
  parseMisTalleresInicio,
  parsePendientesTalleres,
} from '@/lib/platform/talleres/inicio'

const cliente = (respuesta: { data: unknown; error: unknown } | Error) => ({
  rpc: jest.fn(() => (respuesta instanceof Error ? Promise.reject(respuesta) : Promise.resolve(respuesta))),
})

describe('parseMisTalleresInicio (S1)', () => {
  it('lee los talleres en curso y los certificados nuevos', () => {
    expect(
      parseMisTalleresInicio({
        talleres: [
          { inscripcion_id: 'i-1', taller: 'Matrimonios', edicion: 'Ene 2027', estado: 'aprobado', grupo: 'Grupo A', proxima_clase: '2026-12-10', hora: '19:30' },
          { inscripcion_id: 'i-2', taller: 'Finanzas', edicion: 'Feb 2027', estado: 'pendiente', grupo: null, proxima_clase: null, hora: null },
        ],
        certificados: [{ id: 'c-1', taller: 'Próximo Paso', fecha: '2026-12-01T00:00:00+00:00' }],
      }),
    ).toEqual({
      talleres: [
        { inscripcionId: 'i-1', taller: 'Matrimonios', edicion: 'Ene 2027', estado: 'aprobado', grupo: 'Grupo A', proximaClase: '2026-12-10', hora: '19:30' },
        { inscripcionId: 'i-2', taller: 'Finanzas', edicion: 'Feb 2027', estado: 'pendiente', grupo: null, proximaClase: null, hora: null },
      ],
      certificados: [{ id: 'c-1', taller: 'Próximo Paso', fecha: '2026-12-01' }],
    })
  })

  it('descarta filas sin id y respuestas que no son el objeto', () => {
    expect(parseMisTalleresInicio({ talleres: [{ taller: 'Sin id' }, null], certificados: [{ taller: 'Sin id' }] })).toEqual({ talleres: [], certificados: [] })
    expect(parseMisTalleresInicio(null)).toEqual({ talleres: [], certificados: [] })
    expect(parseMisTalleresInicio([])).toEqual({ talleres: [], certificados: [] })
  })
})

describe('parseLiderazgoTalleres (S2)', () => {
  const GRUPO = {
    grupo_id: 'g-1',
    grupo_nombre: 'Grupo A',
    taller_id: 't-1',
    taller_nombre: 'Matrimonios',
    taller_slug: 'matrimonios',
    edicion_id: 'e-1',
    edicion_nombre: 'Ene 2027',
    proxima_clase: '2026-12-10',
    participantes: 12,
    asistencias_pendientes: 2,
    reportes_sin_firmar: 1,
    // Not in the contract: a name must never get through.
    participante: 'Mateo Díaz',
  }

  it('lee cada grupo con solo sus nombres, fecha y conteos', () => {
    const grupos = parseLiderazgoTalleres([GRUPO])
    expect(grupos).toEqual([
      {
        grupoId: 'g-1',
        grupo: 'Grupo A',
        taller: 'Matrimonios',
        tallerSlug: 'matrimonios',
        edicionId: 'e-1',
        edicion: 'Ene 2027',
        proximaClase: '2026-12-10',
        participantes: 12,
        asistenciasPendientes: 2,
        reportesSinFirmar: 1,
      },
    ])
    expect(JSON.stringify(grupos)).not.toContain('Mateo')
  })

  it('sin grupos es una lista vacía; un conteo que no es número queda en 0', () => {
    expect(parseLiderazgoTalleres([])).toEqual([])
    expect(parseLiderazgoTalleres({})).toEqual([])
    expect(parseLiderazgoTalleres([{ nombre: 'sin id' }])).toEqual([])
    expect(parseLiderazgoTalleres([{ ...GRUPO, participantes: 'muchos', asistencias_pendientes: -1 }])[0]).toMatchObject({ participantes: 0, asistenciasPendientes: 0 })
  })
})

describe('parsePendientesTalleres (S3)', () => {
  it('lee los cinco conteos', () => {
    expect(
      parsePendientesTalleres({
        inscripciones_por_aprobar: 4,
        retiros_pendientes: 1,
        aprobados_sin_grupo: 3,
        ediciones_abiertas: 2,
        reportes_por_revisar: 5,
        por_taller: [{ taller_id: 't-1', taller_nombre: 'Matrimonios' }],
      }),
    ).toEqual({ inscripcionesPorAprobar: 4, retirosPendientes: 1, aprobadosSinGrupo: 3, edicionesAbiertas: 2, reportesPorRevisar: 5 })
  })

  it('el objeto vacío es sin capacidad: null', () => {
    expect(parsePendientesTalleres({})).toBeNull()
    expect(parsePendientesTalleres(null)).toBeNull()
    expect(parsePendientesTalleres([])).toBeNull()
  })
})

describe('leer… (cualquier error es vacío, nunca rompe el inicio)', () => {
  let consoleError: jest.SpyInstance
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => consoleError.mockRestore())

  it('llama a cada RPC sin argumentos y devuelve lo leído', async () => {
    const propio = cliente({ data: { talleres: [], certificados: [{ id: 'c-1', taller: 'X', fecha: '2026-12-01' }] }, error: null })
    await expect(leerMisTalleresInicio(propio)).resolves.toEqual({ talleres: [], certificados: [{ id: 'c-1', taller: 'X', fecha: '2026-12-01' }] })
    expect(propio.rpc).toHaveBeenCalledWith('talleres_mis_talleres_inicio')

    const lider = cliente({ data: [], error: null })
    await expect(leerLiderazgoTalleres(lider)).resolves.toEqual([])
    expect(lider.rpc).toHaveBeenCalledWith('talleres_mi_liderazgo_resumen')

    const coordinacion = cliente({ data: {}, error: null })
    await expect(leerPendientesTalleres(coordinacion)).resolves.toBeNull()
    expect(coordinacion.rpc).toHaveBeenCalledWith('talleres_pendientes_resumen')
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('un error de la RPC o una excepción devuelven vacío', async () => {
    await expect(leerMisTalleresInicio(cliente({ data: null, error: { message: 'boom' } }))).resolves.toEqual({ talleres: [], certificados: [] })
    await expect(leerMisTalleresInicio(cliente(new Error('red')))).resolves.toEqual({ talleres: [], certificados: [] })
    await expect(leerLiderazgoTalleres(cliente({ data: null, error: { code: '42883' } }))).resolves.toEqual([])
    await expect(leerLiderazgoTalleres(cliente(new Error('red')))).resolves.toEqual([])
    await expect(leerPendientesTalleres(cliente({ data: null, error: { code: '42883' } }))).resolves.toBeNull()
    await expect(leerPendientesTalleres(cliente(new Error('red')))).resolves.toBeNull()
    expect(consoleError).toHaveBeenCalledTimes(6)
  })
})

describe('contarMisGruposTalleres (S4)', () => {
  let consoleError: jest.SpyInstance
  beforeEach(() => {
    jest.clearAllMocks()
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => {
    consoleError.mockRestore()
    jest.useRealTimers()
  })

  it('cuenta los grupos de la persona con el cliente de la sesión', async () => {
    const supabase = { from: jest.fn() }
    createSupabaseServerClientOrNull.mockResolvedValue(supabase)
    loadMisGruposCount.mockResolvedValue(2)

    await expect(contarMisGruposTalleres('u-1')).resolves.toBe(2)
    expect(loadMisGruposCount).toHaveBeenCalledWith(expect.objectContaining({ supabase, personaId: 'u-1' }))
  })

  it('sin persona no lee nada', async () => {
    await expect(contarMisGruposTalleres(null)).resolves.toBe(0)
    expect(createSupabaseServerClientOrNull).not.toHaveBeenCalled()
    expect(loadMisGruposCount).not.toHaveBeenCalled()
  })

  it('sin cliente o con un error queda en 0', async () => {
    createSupabaseServerClientOrNull.mockResolvedValueOnce(null)
    await expect(contarMisGruposTalleres('u-2')).resolves.toBe(0)
    createSupabaseServerClientOrNull.mockRejectedValueOnce(new Error('sin cookies'))
    await expect(contarMisGruposTalleres('u-3')).resolves.toBe(0)
    expect(loadMisGruposCount).not.toHaveBeenCalled()
  })

  it('un error se registra, como las otras lecturas, y queda en 0', async () => {
    createSupabaseServerClientOrNull.mockResolvedValue({ from: jest.fn() })
    loadMisGruposCount.mockRejectedValueOnce(new Error('caída'))

    await expect(contarMisGruposTalleres('u-5')).resolves.toBe(0)
    expect(consoleError).toHaveBeenCalledTimes(1)
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('grupos de talleres'), 'caída')
  })

  it('un conteo que nunca responde queda en 0 al cumplirse el tiempo máximo del inicio (3000 ms)', async () => {
    jest.useFakeTimers()
    createSupabaseServerClientOrNull.mockResolvedValue({ from: jest.fn() })
    loadMisGruposCount.mockReturnValue(new Promise(() => undefined))

    let resultado: number | undefined
    void contarMisGruposTalleres('u-4').then((n) => {
      resultado = n
    })
    await jest.advanceTimersByTimeAsync(2999)
    expect(resultado).toBeUndefined()
    await jest.advanceTimersByTimeAsync(1)
    expect(resultado).toBe(0)
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('grupos de talleres'), 'más de 3000 ms')
  })
})

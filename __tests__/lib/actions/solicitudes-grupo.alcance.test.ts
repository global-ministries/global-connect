/**
 * Who reads the group requests and a person's history (odd/tasks/seguridad-fase-0.md).
 *
 * S1: listarSolicitudesCompletadas reads with the service client, so it applies
 * the same role gate as listarSolicitudesPendientes: anybody who is not a
 * reader gets the empty list and nothing is read.
 * S2: a director de etapa only reaches the groups assigned to them
 * (director_etapa_grupos + segmento_lideres, the rule of puede_ver_grupo), in
 * both listers and in obtenerHistorialMiembro.
 * Admin, pastor and the director general keep their behavior, pinned in
 * solicitudes-grupo.director-general.test.ts and solicitudes-grupo.actions.test.ts.
 */
import {
  listarSolicitudesCompletadas,
  listarSolicitudesPendientes,
  obtenerHistorialMiembro,
} from '@/lib/actions/solicitudes-grupo.actions'

const createSupabaseServerClient = jest.fn()
const createSupabaseAdminClient = jest.fn()
const getUserWithRoles = jest.fn()

jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
jest.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => createSupabaseAdminClient() }))
jest.mock('@/lib/getUserWithRoles', () => ({ getUserWithRoles: (client: unknown) => getUserWithRoles(client) }))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

const authId = '11111111-1111-1111-1111-111111111111'
const usuarioInternoId = '22222222-2222-2222-2222-222222222222'
const grupoA = '33333333-3333-3333-3333-333333333333'
const grupoB = '55555555-5555-5555-5555-555555555555'
const personaId = '44444444-4444-4444-4444-444444444444'

type Resultado = { data: unknown; error: null | { message: string } }
type Registro = { tabla: string; llamadas: Array<[string, unknown[]]> }

/** A chainable, awaitable query that records every call and resolves to `resultado`. */
function consulta(registro: Registro, resultado: Resultado) {
  const query: Record<string, unknown> = {}
  for (const metodo of ['select', 'eq', 'neq', 'in', 'is', 'order', 'limit']) {
    query[metodo] = jest.fn((...args: unknown[]) => {
      registro.llamadas.push([metodo, args])
      return query
    })
  }
  const uno = async () => ({ data: Array.isArray(resultado.data) ? resultado.data[0] ?? null : resultado.data, error: resultado.error })
  query.single = jest.fn(uno)
  query.maybeSingle = jest.fn(uno)
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resultado).then(resolve)
  return query
}

/** A client whose tables answer from `tablas` (an empty list otherwise) and that logs every query. */
function cliente(registros: Registro[], tablas: Record<string, Resultado> = {}) {
  return {
    auth: { getUser: jest.fn(async () => ({ data: { user: { id: authId } } })) },
    rpc: jest.fn(async () => ({ data: null, error: null })),
    from: jest.fn((tabla: string) => {
      const registro: Registro = { tabla, llamadas: [] }
      registros.push(registro)
      return consulta(registro, tablas[tabla] ?? { data: [], error: null })
    }),
  }
}

const ok = (data: unknown): Resultado => ({ data, error: null })

let registrosSesion: Registro[]
let registrosServicio: Registro[]

function preparar(roles: string[], tablas: Record<string, Resultado> = {}) {
  registrosSesion = []
  registrosServicio = []
  createSupabaseServerClient.mockResolvedValue(cliente(registrosSesion))
  createSupabaseAdminClient.mockReturnValue(cliente(registrosServicio, { usuarios: ok({ id: usuarioInternoId }), ...tablas }))
  getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles })
}

const leidas = (tabla: string) => registrosServicio.filter((r) => r.tabla === tabla)

beforeEach(() => {
  createSupabaseServerClient.mockReset()
  createSupabaseAdminClient.mockReset()
  getUserWithRoles.mockReset()
})

describe('listarSolicitudesCompletadas role gate (S1)', () => {
  it.each([[['lider']], [['miembro']], [[]]])('gives %j the empty list without reading any request', async (roles) => {
    preparar(roles, { solicitudes_grupo: ok([{ id: 's1', grupo_id: grupoA }]) })

    const resultado = await listarSolicitudesCompletadas()

    expect(resultado).toEqual({ success: true, data: [] })
    expect(leidas('solicitudes_grupo')).toHaveLength(0)
    expect(registrosSesion.filter((r) => r.tabla === 'solicitudes_grupo')).toHaveLength(0)
  })
})

const listadores = [
  { nombre: 'listarSolicitudesPendientes', ejecutar: listarSolicitudesPendientes, tablaSolicitudes: 'v_solicitudes_pendientes' },
  { nombre: 'listarSolicitudesCompletadas', ejecutar: listarSolicitudesCompletadas, tablaSolicitudes: 'solicitudes_grupo' },
] as const

describe.each(listadores)('$nombre scope of the director de etapa (S2)', ({ ejecutar, tablaSolicitudes }) => {
  it('filters the requests by the groups assigned to them', async () => {
    preparar(['director-etapa'], { director_etapa_grupos: ok([{ grupo_id: grupoA }, { grupo_id: grupoB }, { grupo_id: grupoA }]) })

    const resultado = await ejecutar()

    expect(resultado.success).toBe(true)
    const [asignaciones] = leidas('director_etapa_grupos')
    expect(asignaciones.llamadas).toEqual(
      expect.arrayContaining([
        ['eq', ['segmento_lideres.usuario_id', usuarioInternoId]],
        ['eq', ['segmento_lideres.tipo_lider', 'director_etapa']],
      ]),
    )
    const [solicitudes] = leidas(tablaSolicitudes)
    expect(solicitudes.llamadas).toEqual(expect.arrayContaining([['in', ['grupo_id', [grupoA, grupoB]]]]))
  })

  it('returns nothing, without reading requests, when no group is assigned to them', async () => {
    preparar(['director-etapa'], { director_etapa_grupos: ok([]) })

    const resultado = await ejecutar()

    expect(resultado).toEqual({ success: true, data: [] })
    expect(leidas(tablaSolicitudes)).toHaveLength(0)
  })

  it('reports a failure, without reading requests, when the person lookup fails', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    preparar(['director-etapa'], { usuarios: { data: null, error: { message: 'connection reset' } }, director_etapa_grupos: ok([{ grupo_id: grupoA }]) })

    const resultado = await ejecutar()

    expect(resultado).toEqual({ success: false, error: 'No se pudieron obtener los grupos del director de etapa' })
    expect(leidas(tablaSolicitudes)).toHaveLength(0)
    errorSpy.mockRestore()
  })

  it('returns nothing, without reading requests, when the person is not found', async () => {
    preparar(['director-etapa'], { usuarios: ok(null), director_etapa_grupos: ok([{ grupo_id: grupoA }]) })

    const resultado = await ejecutar()

    expect(resultado).toEqual({ success: true, data: [] })
    expect(leidas('director_etapa_grupos')).toHaveLength(0)
    expect(leidas(tablaSolicitudes)).toHaveLength(0)
  })

  it('reports a failure, without reading requests, when their groups cannot be read', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    preparar(['director-etapa'], { director_etapa_grupos: { data: null, error: { message: 'connection reset' } } })

    const resultado = await ejecutar()

    expect(resultado).toEqual({ success: false, error: 'No se pudieron obtener los grupos del director de etapa' })
    expect(leidas(tablaSolicitudes)).toHaveLength(0)
    errorSpy.mockRestore()
  })
})

describe('obtenerHistorialMiembro scope of the director de etapa (S2)', () => {
  const movimiento = { id: 'm1', usuario_id: personaId, creado_en: '2026-01-01' }
  const denegado = { success: false, error: 'No tienes permiso para ver el historial' }

  it('reads the history of a person in one of their groups', async () => {
    preparar(['director-etapa'], {
      director_etapa_grupos: ok([{ grupo_id: grupoA }]),
      grupo_miembros: ok([{ grupo_id: grupoA }]),
      v_historial_miembro: ok([movimiento]),
    })

    const resultado = await obtenerHistorialMiembro(personaId)

    expect(resultado).toEqual({ success: true, data: [movimiento] })
    const [membresia] = leidas('grupo_miembros')
    expect(membresia.llamadas).toEqual(
      expect.arrayContaining([
        ['eq', ['usuario_id', personaId]],
        ['in', ['grupo_id', [grupoA]]],
      ]),
    )
  })

  it('reads their own history even when they are not a member of their groups', async () => {
    const propio = { ...movimiento, usuario_id: usuarioInternoId }
    preparar(['director-etapa'], {
      director_etapa_grupos: ok([{ grupo_id: grupoA }]),
      grupo_miembros: ok([]),
      v_historial_miembro: ok([propio]),
    })

    const resultado = await obtenerHistorialMiembro(usuarioInternoId)

    expect(resultado).toEqual({ success: true, data: [propio] })
  })

  it('denies a person outside their groups without reading the history', async () => {
    preparar(['director-etapa'], {
      director_etapa_grupos: ok([{ grupo_id: grupoA }]),
      grupo_miembros: ok([]),
      v_historial_miembro: ok([movimiento]),
    })

    const resultado = await obtenerHistorialMiembro(personaId)

    expect(resultado).toEqual(denegado)
    expect(leidas('v_historial_miembro')).toHaveLength(0)
  })

  it('denies everybody, without reading the history, when no group is assigned to them', async () => {
    preparar(['director-etapa'], { director_etapa_grupos: ok([]), v_historial_miembro: ok([movimiento]) })

    const resultado = await obtenerHistorialMiembro(personaId)

    expect(resultado).toEqual(denegado)
    expect(leidas('grupo_miembros')).toHaveLength(0)
    expect(leidas('v_historial_miembro')).toHaveLength(0)
  })

  it('reports a failure, without reading the history, when the membership cannot be read', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    preparar(['director-etapa'], {
      director_etapa_grupos: ok([{ grupo_id: grupoA }]),
      grupo_miembros: { data: null, error: { message: 'connection reset' } },
      v_historial_miembro: ok([movimiento]),
    })

    const resultado = await obtenerHistorialMiembro(personaId)

    expect(resultado).toEqual({ success: false, error: 'No se pudo cargar el historial' })
    expect(leidas('v_historial_miembro')).toHaveLength(0)
    errorSpy.mockRestore()
  })

  it.each([['admin'], ['pastor'], ['director-general']])('keeps reading any history for %s, without a scope lookup', async (rol) => {
    preparar([rol], { v_historial_miembro: ok([movimiento]) })

    const resultado = await obtenerHistorialMiembro(personaId)

    expect(resultado).toEqual({ success: true, data: [movimiento] })
    expect(leidas('director_etapa_grupos')).toHaveLength(0)
    expect(leidas('grupo_miembros')).toHaveLength(0)
  })
})

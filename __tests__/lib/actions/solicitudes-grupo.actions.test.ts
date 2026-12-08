import { listarSolicitudesPendientes, obtenerHistorialMiembro } from '@/lib/actions/solicitudes-grupo.actions'

const createSupabaseServerClient = jest.fn()
const createSupabaseAdminClient = jest.fn()
const getUserWithRoles = jest.fn()

jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
jest.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => createSupabaseAdminClient() }))
jest.mock('@/lib/getUserWithRoles', () => ({ getUserWithRoles: (client: unknown) => getUserWithRoles(client) }))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

const authId = '11111111-1111-1111-1111-111111111111'
const pendingRequest = { id: 's1', tipo: 'ingreso', estado: 'pendiente', creado_en: '2026-01-01' }

type RpcResult = { data: unknown; error: null | { message: string } }

/** A client whose queries all resolve to `rows` and whose rpc answers `rpcResult`. */
function createClient(rows: unknown[], rpcResult: RpcResult = { data: 0, error: null }) {
  const query: Record<string, unknown> = {}
  for (const method of ['select', 'eq', 'neq', 'in', 'order', 'limit']) query[method] = jest.fn(() => query)
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve)
  return {
    auth: { getUser: jest.fn(async () => ({ data: { user: { id: authId } } })) },
    rpc: jest.fn(async () => rpcResult),
    from: jest.fn(() => query),
  }
}

// expirar_solicitudes_vencidas expires overdue requests in every group, so only
// the service client may run it (20261003110000 took it away from signed-in
// sessions).
describe('listarSolicitudesPendientes expiring overdue requests', () => {
  beforeEach(() => {
    createSupabaseServerClient.mockReset()
    createSupabaseAdminClient.mockReset()
    getUserWithRoles.mockReset()
    // Expiring does not depend on the role; the scope of a director de etapa is
    // covered in solicitudes-grupo.alcance.test.ts.
    getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles: ['admin'] })
  })

  it('expires them with the service client, never with the session client', async () => {
    const session = createClient([pendingRequest])
    const service = createClient([])
    createSupabaseServerClient.mockResolvedValue(session)
    createSupabaseAdminClient.mockReturnValue(service)

    const result = await listarSolicitudesPendientes()

    expect(result.success).toBe(true)
    expect(service.rpc).toHaveBeenCalledWith('expirar_solicitudes_vencidas')
    expect(session.rpc).not.toHaveBeenCalledWith('expirar_solicitudes_vencidas')
  })

  it('still lists the pending requests, and logs the error, when expiring fails', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    createSupabaseServerClient.mockResolvedValue(createClient([]))
    createSupabaseAdminClient.mockReturnValue(createClient([pendingRequest], { data: null, error: { message: 'connection reset' } }))

    const result = await listarSolicitudesPendientes()

    expect(result.success).toBe(true)
    expect(result.data).toEqual([expect.objectContaining({ id: 's1' })])
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('expirar_solicitudes_vencidas'), 'connection reset')
    errorSpy.mockRestore()
  })

  it('fails without listing, and logs the error, when the service client cannot be created', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    createSupabaseServerClient.mockResolvedValue(createClient([pendingRequest]))
    createSupabaseAdminClient.mockImplementation(() => {
      throw new Error('Faltan variables de entorno SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY')
    })

    const result = await listarSolicitudesPendientes()

    // The view is closed to signed-in sessions, so there is no fallback read.
    expect(result.success).toBe(false)
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('expirar_solicitudes_vencidas'),
      'Faltan variables de entorno SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY',
    )
    errorSpy.mockRestore()
  })

  it('gives a leader the empty list without reading the view', async () => {
    getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles: ['lider'] })
    const session = createClient([pendingRequest])
    const service = createClient([pendingRequest])
    createSupabaseServerClient.mockResolvedValue(session)
    createSupabaseAdminClient.mockReturnValue(service)

    const result = await listarSolicitudesPendientes()

    expect(result).toEqual({ success: true, data: [] })
    expect(service.from).not.toHaveBeenCalledWith('v_solicitudes_pendientes')
    expect(session.from).not.toHaveBeenCalledWith('v_solicitudes_pendientes')
  })
})

// v_historial_miembro is closed to signed-in sessions: only director de etapa
// and above read it, through the service client.
describe('obtenerHistorialMiembro role gate', () => {
  const usuarioId = '44444444-4444-4444-4444-444444444444'
  const movimiento = { id: 'm1', usuario_id: usuarioId, creado_en: '2026-01-01' }

  beforeEach(() => {
    createSupabaseServerClient.mockReset()
    createSupabaseAdminClient.mockReset()
    getUserWithRoles.mockReset()
  })

  it.each([['lider'], ['miembro']])('denies %s without reading the view', async (rol) => {
    getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles: [rol] })
    const session = createClient([movimiento])
    const service = createClient([movimiento])
    createSupabaseServerClient.mockResolvedValue(session)
    createSupabaseAdminClient.mockReturnValue(service)

    const result = await obtenerHistorialMiembro(usuarioId)

    expect(result.success).toBe(false)
    expect(service.from).not.toHaveBeenCalled()
    expect(session.from).not.toHaveBeenCalled()
  })

  // A director de etapa also reads through the service client, limited to the
  // people of their groups: solicitudes-grupo.alcance.test.ts.
  it.each([['director-general'], ['admin']])('reads through the service client for %s', async (rol) => {
    getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles: [rol] })
    const session = createClient([])
    const service = createClient([movimiento])
    createSupabaseServerClient.mockResolvedValue(session)
    createSupabaseAdminClient.mockReturnValue(service)

    const result = await obtenerHistorialMiembro(usuarioId)

    expect(result).toEqual({ success: true, data: [movimiento] })
    expect(service.from).toHaveBeenCalledWith('v_historial_miembro')
    expect(session.from).not.toHaveBeenCalled()
  })

  it('returns the typed failure when the service client cannot be created', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles: ['admin'] })
    createSupabaseServerClient.mockResolvedValue(createClient([]))
    createSupabaseAdminClient.mockImplementation(() => {
      throw new Error('Faltan variables de entorno')
    })

    const result = await obtenerHistorialMiembro(usuarioId)

    expect(result).toEqual({ success: false, error: expect.any(String) })
    errorSpy.mockRestore()
  })
})

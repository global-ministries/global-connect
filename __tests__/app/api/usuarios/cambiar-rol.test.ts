/**
 * @jest-environment node
 *
 * HTTP tests for POST /api/usuarios/cambiar-rol (S5 of
 * odd/tasks/seguridad-fase-0.md).
 *
 * The role change runs in ONE database call (the RPC cambiar_rol_usuarios,
 * one transaction) with the caller's own client, so a failure can no longer
 * leave somebody without a role. The responses never carry the caller's
 * roles nor a Postgres message: errors are generic Spanish texts and the
 * details only go to console.error.
 */
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: jest.fn() }))
jest.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: jest.fn() }))
jest.mock('@/lib/getUserWithRoles', () => ({ getUserWithRoles: jest.fn() }))

import { POST } from '@/app/api/usuarios/cambiar-rol/route'

const serverMock = jest.requireMock('@/lib/supabase/server').createSupabaseServerClient as jest.Mock
const adminMock = jest.requireMock('@/lib/supabase/admin').createSupabaseAdminClient as jest.Mock
const userMock = jest.requireMock('@/lib/getUserWithRoles').getUserWithRoles as jest.Mock

const PG_MESSAGE = 'duplicate key value violates unique constraint "usuario_roles_unico"'

let rpc: jest.Mock
let from: jest.Mock
let consoleError: jest.SpyInstance

function request(body: unknown) {
  return new Request('http://localhost/api/usuarios/cambiar-rol', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

async function call(body: unknown) {
  const res = await POST(request(body))
  return { status: res.status, json: await res.json() }
}

beforeEach(() => {
  jest.clearAllMocks()
  rpc = jest.fn().mockResolvedValue({ data: null, error: null })
  from = jest.fn(() => {
    throw new Error('the route must not touch tables from the client')
  })
  serverMock.mockResolvedValue({ rpc, from })
  adminMock.mockReturnValue({ rpc, from })
  userMock.mockResolvedValue({ user: { id: 'auth-admin' }, roles: ['admin'], platformSession: null })
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  consoleError.mockRestore()
})

describe('POST /api/usuarios/cambiar-rol — permisos', () => {
  it('a non-admin gets 403 without their roles and nothing is called', async () => {
    userMock.mockResolvedValue({ user: { id: 'auth-lider' }, roles: ['lider', 'pastor'], platformSession: null })

    const { status, json } = await call({ userIds: ['u1'], rol: 'admin' })

    expect(status).toBe(403)
    expect(json).toEqual({ error: 'Permiso denegado' })
    expect(rpc).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })

  it('without a session it stays 401', async () => {
    userMock.mockResolvedValue(null)

    const { status, json } = await call({ userIds: ['u1'], rol: 'lider' })

    expect(status).toBe(401)
    expect(json).toEqual({ error: 'No autenticado' })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('POST /api/usuarios/cambiar-rol — cambio atómico', () => {
  it('calls the RPC once with the caller client and never deletes or inserts from the client', async () => {
    const { status, json } = await call({ userIds: ['u1', 'u2'], rol: 'lider' })

    expect(status).toBe(200)
    expect(json).toEqual({ ok: true, count: 2, rol: 'lider' })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('cambiar_rol_usuarios', {
      p_auth_id: 'auth-admin',
      p_usuario_ids: ['u1', 'u2'],
      p_rol: 'lider',
    })
    expect(from).not.toHaveBeenCalled()
    expect(adminMock).not.toHaveBeenCalled()
  })

  it('an RPC error returns a generic message and logs the detail', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: PG_MESSAGE, code: '23505' } })

    const { status, json } = await call({ userIds: ['u1', 'u1'], rol: 'lider' })

    expect(status).toBe(500)
    expect(json).toEqual({ error: 'No se pudo cambiar el rol.' })
    expect(JSON.stringify(json)).not.toContain('usuario_roles')
    expect(consoleError).toHaveBeenCalledWith(
      '[cambiar-rol] RPC error',
      expect.objectContaining({ message: PG_MESSAGE }),
    )
  })

  it('a role missing from the catalog stays a 400', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'rol_no_encontrado', code: '22023' } })

    const { status, json } = await call({ userIds: ['u1'], rol: 'lider' })

    expect(status).toBe(400)
    expect(json).toEqual({ error: 'Rol no encontrado en catálogo' })
  })

  it('an exception returns a generic message, not its text', async () => {
    rpc.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.1:5432'))

    const { status, json } = await call({ userIds: ['u1'], rol: 'lider' })

    expect(status).toBe(500)
    expect(json).toEqual({ error: 'Error interno' })
    expect(consoleError).toHaveBeenCalled()
  })
})

describe('POST /api/usuarios/cambiar-rol — validación (sin cambios)', () => {
  it.each([
    ['invalid JSON', '{', 'JSON inválido'],
    ['no userIds', { rol: 'lider' }, 'userIds requerido'],
    ['empty userIds', { userIds: [], rol: 'lider' }, 'userIds requerido'],
    ['unknown rol', { userIds: ['u1'], rol: 'superadmin' }, 'Rol inválido'],
  ])('%s → 400 and the RPC is not called', async (_name, body, error) => {
    const { status, json } = await call(body)

    expect(status).toBe(400)
    expect(json).toEqual({ error })
    expect(rpc).not.toHaveBeenCalled()
  })
})

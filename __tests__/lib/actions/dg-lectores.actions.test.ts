/**
 * The director readers of dg-segmentos and dg-directores read with the service
 * client: every director general with their email (obtenerDirectoresGenerales),
 * the directores de etapa of any segment (obtenerDEsDeSegmentoConAsignaciones)
 * and every DG→DE assignment (obtenerDEsAsignadosPorDG). No screen calls them
 * and their writers are admin/pastor only, so they now require admin or pastor
 * (S3, odd/tasks/seguridad-fase-0.md). A director general is refused before
 * anything is read.
 */
import { obtenerDirectoresGenerales } from '@/lib/actions/dg-segmentos.actions'
import { obtenerDEsAsignadosPorDG, obtenerDEsDeSegmentoConAsignaciones } from '@/lib/actions/dg-directores.actions'

const createSupabaseServerClient = jest.fn()
const createSupabaseAdminClient = jest.fn()
const getUserWithRoles = jest.fn()

jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
jest.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => createSupabaseAdminClient() }))
jest.mock('@/lib/getUserWithRoles', () => ({ getUserWithRoles: (client: unknown) => getUserWithRoles(client) }))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

const SEG = '22222222-2222-4222-8222-222222222222'

/** Every query resolves to an empty list (single() to no row); `from` records the tables read. */
function servicioVacio() {
  const query: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'in', 'order']) query[m] = jest.fn(() => query)
  query.single = jest.fn(async () => ({ data: null, error: null }))
  query.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve)
  return { from: jest.fn(() => query) }
}

const lectores = [
  ['obtenerDirectoresGenerales', () => obtenerDirectoresGenerales()],
  ['obtenerDEsDeSegmentoConAsignaciones', () => obtenerDEsDeSegmentoConAsignaciones(SEG)],
  ['obtenerDEsAsignadosPorDG', () => obtenerDEsAsignadosPorDG()],
] as const

describe.each(lectores)('%s', (_nombre, ejecutar) => {
  let servicio: ReturnType<typeof servicioVacio>

  beforeEach(() => {
    servicio = servicioVacio()
    createSupabaseServerClient.mockReset().mockResolvedValue({})
    createSupabaseAdminClient.mockReset().mockImplementation(() => servicio)
    getUserWithRoles.mockReset()
  })

  it.each([['director-general'], ['director-etapa'], ['miembro']])('refuses %s without reading anything', async (rol) => {
    getUserWithRoles.mockResolvedValue({ user: { id: 'a' }, roles: [rol] })

    await expect(ejecutar()).rejects.toThrow('No autorizado')
    expect(createSupabaseAdminClient).not.toHaveBeenCalled()
  })

  it('refuses a request without a session', async () => {
    getUserWithRoles.mockResolvedValue(null)

    await expect(ejecutar()).rejects.toThrow('No autenticado')
    expect(createSupabaseAdminClient).not.toHaveBeenCalled()
  })

  it.each([['admin'], ['pastor']])('still reads with the service client for %s', async (rol) => {
    getUserWithRoles.mockResolvedValue({ user: { id: 'a' }, roles: [rol] })

    await expect(ejecutar()).resolves.toBeDefined()
    expect(servicio.from).toHaveBeenCalled()
  })
})

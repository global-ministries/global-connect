/**
 * Usuarios asks the one guard (odd/tasks/guardian-unico.md, S2, S7, T2): each
 * page passes its route to exigirAcceso before it reads anything. /users and
 * /users/create follow the menu's Usuarios rule (S7); one person's ficha is
 * open to any session and the page checks that person (cargarFichaPersona,
 * puede_editar_usuario), so the welcome flow and Mi familia keep working.
 */
import type { ReactElement } from 'react'
import { render, screen } from '@testing-library/react'

const exigirAcceso = jest.fn()
const from = jest.fn()
const rpc = jest.fn()
const getUser = jest.fn()
const getUserWithRoles = jest.fn()
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})

jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('next/navigation', () => ({
  redirect: (ruta: string) => redirect(ruta),
  notFound: () => {
    throw new Error('notFound')
  },
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/users',
  useSearchParams: () => new URLSearchParams(),
}))
jest.mock('@/lib/supabase/server', () => {
  const cliente = () => ({ from: (...a: unknown[]) => from(...a), rpc: (...a: unknown[]) => rpc(...a), auth: { getUser: () => getUser() } })
  return { createSupabaseServerClient: async () => cliente(), createSupabaseServerClientOrNull: async () => cliente() }
})
jest.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: () => ({ from: (...a: unknown[]) => from(...a), rpc: (...a: unknown[]) => rpc(...a) }),
}))
// next/cache pulls Next's fetch patch, which needs TextEncoder (jsdom lacks it); the server actions only revalidate.
jest.mock('next/cache', () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }))
jest.mock('@/lib/getUserWithRoles', () => ({ getUserWithRoles: (...a: unknown[]) => getUserWithRoles(...a) }))
jest.mock('@/components/users/lista/usuarios-client', () => ({ UsuariosClient: () => <p>Lista de usuarios</p> }))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: ({ titulo }: { titulo?: string }) => <h1>{titulo}</h1> }))

import PaginaUsuarios from '@/app/(auth)/users/page'
import CrearUsuarioPage from '@/app/(auth)/users/create/page'
import FichaPage from '@/app/(auth)/users/[id]/page'
import EditarUsuarioPage from '@/app/(auth)/users/[id]/edit/page'
import AsistenciaUsuarioPage from '@/app/(auth)/users/[id]/asistencia/page'

const SIN_ACCESO = 'redirect:/dashboard?sin-acceso=1'

const props = () => ({ params: Promise.resolve({ id: 'u-1' }), searchParams: Promise.resolve({}) })
const abrir = (pagina: unknown) => () => (pagina as (p: ReturnType<typeof props>) => unknown)(props())

beforeEach(() => {
  jest.clearAllMocks()
  exigirAcceso.mockImplementation(() => {
    throw new Error(SIN_ACCESO)
  })
})

describe.each([
  ['/users', abrir(PaginaUsuarios)],
  ['/users/create', abrir(CrearUsuarioPage)],
  ['/users/[id]', abrir(FichaPage)],
  ['/users/[id]/edit', abrir(EditarUsuarioPage)],
  ['/users/[id]/asistencia', abrir(AsistenciaUsuarioPage)],
])('%s', (ruta, pagina) => {
  it('asks exigirAcceso for its route and reads nothing when denied', async () => {
    await expect(Promise.resolve().then(pagina)).rejects.toThrow(SIN_ACCESO)

    expect(exigirAcceso).toHaveBeenCalledWith(ruta)
    expect(getUserWithRoles).not.toHaveBeenCalled()
    expect(getUser).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('allowed', () => {
  it('/users renders the list for whoever the rule lets in', async () => {
    exigirAcceso.mockResolvedValue({ roles: ['lider'], supportCapabilities: [] })
    render((await PaginaUsuarios()) as ReactElement)
    expect(screen.getByText('Lista de usuarios')).toBeInTheDocument()
  })

  it('/users/[id]/edit for a plain member still asks puede_editar_usuario about that person', async () => {
    exigirAcceso.mockResolvedValue({ roles: ['miembro'], supportCapabilities: [], snapshot: { authUserId: 'auth-1' } })
    getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
    rpc.mockResolvedValue({ data: false, error: null })

    await expect(EditarUsuarioPage(props())).rejects.toThrow('redirect:/users/u-1')
    expect(rpc).toHaveBeenCalledWith('puede_editar_usuario', { p_auth_id: 'auth-1', p_target_user_id: 'u-1' })
  })
})

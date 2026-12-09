/**
 * /grupos-vida/[id]/salud (RSC): member health is for director de etapa and
 * above, the registry rule the one guard applies (odd/tasks/guardian-unico.md,
 * S2, S3). A leader, even one who may edit the group, goes back to Inicio with
 * the notice and nothing is fetched; a director who may edit the group gets
 * the view.
 */
import React from 'react'
import { render, screen } from '@testing-library/react'

const createSupabaseServerClient = jest.fn()
const getUserWithRoles = jest.fn()
const obtenerSaludMiembrosGrupo = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
// The one guard (lib/navegacion/acceso.ts) deciding with the registry rule; the session is getUserWithRoles' double.
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})
jest.mock('next/navigation', () => ({ redirect: (ruta: string) => redirect(ruta) }))
const exigirAcceso = jest.fn(async (ruta: string) => {
  const sesion = await getUserWithRoles(null)
  if (!sesion?.user) return redirect('/')
  if (!permiteRuta(ruta, { roles: sesion.roles, supportCapabilities: [] })) return redirect('/dashboard?sin-acceso=1')
  return { roles: sesion.roles, supportCapabilities: [], snapshot: { authUserId: sesion.user.id } }
})
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('@/lib/actions/asistencia-avanzada.actions', () => ({
  obtenerSaludMiembrosGrupo: (id: string) => obtenerSaludMiembrosGrupo(id),
}))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))
const propsVista = jest.fn()
jest.mock('@/components/grupos/VistaSaludMiembros.client', () => ({
  __esModule: true,
  default: (props: unknown) => {
    propsVista(props)
    return <div data-testid="vista-salud" />
  },
}))
// The page header renders behind Suspense — synchronous test double.
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ titulo }: { titulo?: string }) => <h1>{titulo}</h1>,
}))

import SaludMiembrosPage from '@/app/(auth)/grupos-vida/[id]/salud/page'
import { permiteRuta } from '@/lib/navegacion/registro'

const authId = '11111111-1111-1111-1111-111111111111'
const grupoId = '33333333-3333-3333-3333-333333333333'

function sesion() {
  return {
    auth: { getUser: jest.fn(async () => ({ data: { user: { id: authId } } })) },
    rpc: jest.fn(async (name: string) => {
      if (name === 'puede_editar_grupo') return { data: true, error: null }
      if (name === 'obtener_detalle_grupo') return { data: { nombre: 'Grupo Norte' }, error: null }
      return { data: null, error: null }
    }),
  }
}

async function renderizar(roles: string[]) {
  const cliente = sesion()
  createSupabaseServerClient.mockResolvedValue(cliente)
  getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles })
  render(await SaludMiembrosPage({ params: Promise.resolve({ id: grupoId }) }))
  return cliente
}

beforeEach(() => {
  jest.clearAllMocks()
  obtenerSaludMiembrosGrupo.mockResolvedValue({ success: true, data: [] })
})

it('sends a leader back to Inicio with the notice and fetches nothing', async () => {
  const cliente = sesion()
  createSupabaseServerClient.mockResolvedValue(cliente)
  getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles: ['lider'] })

  await expect(SaludMiembrosPage({ params: Promise.resolve({ id: grupoId }) })).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  expect(exigirAcceso).toHaveBeenCalledWith('/grupos-vida/[id]/salud')
  expect(obtenerSaludMiembrosGrupo).not.toHaveBeenCalled()
  expect(cliente.rpc).not.toHaveBeenCalled()
})

it('shows "Sin permisos" to a director de etapa who may not edit the group', async () => {
  const cliente = sesion()
  cliente.rpc.mockImplementation(async (name: string) => ({ data: name === 'obtener_detalle_grupo' ? { nombre: 'Grupo Norte' } : false, error: null }))
  createSupabaseServerClient.mockResolvedValue(cliente)
  getUserWithRoles.mockResolvedValue({ user: { id: authId }, roles: ['director-etapa'] })
  render(await SaludMiembrosPage({ params: Promise.resolve({ id: grupoId }) }))

  expect(screen.getByText('Sin permisos')).toBeInTheDocument()
  expect(screen.queryByTestId('vista-salud')).toBeNull()
})

it('shows the health view to a director de etapa who may edit the group', async () => {
  await renderizar(['director-etapa'])

  expect(screen.getByTestId('vista-salud')).toBeInTheDocument()
  expect(obtenerSaludMiembrosGrupo).toHaveBeenCalledWith(grupoId)
  expect(propsVista).toHaveBeenCalledWith(expect.objectContaining({ grupoId, miembros: [] }))
})

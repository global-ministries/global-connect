/**
 * The (auth) layout feeds «Mis grupos» of Talleres to the menu
 * (odd/tasks/talleres-rol.md T4, S4): one server-side count of the person's
 * taller groups, from the same per-request credentials; without a person or
 * when the count fails, the fact is false and the layout still renders.
 */
import type { ReactElement, ReactNode } from 'react'
import { render, screen } from '@testing-library/react'

const resolverCredenciales = jest.fn()
const contarMisGruposTalleres = jest.fn()
const loadMisGruposCount = jest.fn()
const recibidos: Record<string, unknown> = {}

function proveedor(nombre: string) {
  return function Proveedor(props: Record<string, unknown> & { children?: ReactNode }) {
    const { children, ...resto } = props
    recibidos[nombre] = resto
    return <>{children}</>
  }
}

jest.mock('@/lib/navegacion/acceso', () => ({ resolverCredenciales: () => resolverCredenciales() }))
jest.mock('@/lib/platform/talleres/inicio', () => ({ contarMisGruposTalleres: (id: string | null) => contarMisGruposTalleres(id) }))
jest.mock('@/lib/platform/talleres/catalogo', () => ({ loadMisGruposCount: (...a: unknown[]) => loadMisGruposCount(...a) }))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({}),
  createSupabaseServerClientOrNull: async () => ({
    from: () => ({ select: () => ({ limit: () => ({ single: async () => ({ data: null, error: null }) }) }) }),
  }),
}))
jest.mock('@/hooks/useBranding', () => ({ BrandingProvider: proveedor('branding') }))
jest.mock('@/hooks/useCurrentUser', () => ({ CurrentUserProvider: proveedor('usuario') }))
jest.mock('@/hooks/useDreamTeamAcceso', () => ({ DreamTeamAccesoProvider: proveedor('dreamTeam') }))
jest.mock('@/hooks/useNinosAcceso', () => ({ NinosAccesoProvider: proveedor('ninos') }))
jest.mock('@/hooks/useEstudiantesAcceso', () => ({ EstudiantesAccesoProvider: proveedor('estudiantes') }))
jest.mock('@/hooks/useDpsAcceso', () => ({ DpsAccesoProvider: proveedor('dps') }))
jest.mock('@/hooks/useUnoAUnoAcceso', () => ({ UnoAUnoAccesoProvider: proveedor('unoAUno') }))
jest.mock('@/hooks/useMisHijosAcceso', () => ({ MisHijosAccesoProvider: proveedor('misHijos') }))
jest.mock('@/hooks/useTalleresMisGruposAcceso', () => ({ TalleresMisGruposAccesoProvider: proveedor('talleresMisGrupos') }))
jest.mock('@/hooks/useCampus', () => ({ CampusProvider: proveedor('campus') }))
jest.mock('@/components/ui/header-movil', () => ({ HeaderMovil: () => null }))
jest.mock('@/components/ui/menu-inferior-movil', () => ({ MenuInferiorMovil: () => null }))
jest.mock('@/components/layout/dashboard-layout', () => ({ DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</> }))

import LayoutTablero from '@/app/(auth)/layout'

const credenciales = (usuario: { id: string } | null) => ({
  snapshot: { authUserId: 'auth-1', usuario, roles: ['miembro'], supportCapabilities: [], platformSession: null },
  roles: ['miembro'],
  supportCapabilities: [],
  platformSession: null,
  ninos: { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false },
  estudiantes: { grupos: 0, lidera: false, vivo: false, gestiona: false },
  unoAUno: { lidera: false, supervisa: false, participa: false },
  dps: { ver: false, planificar: false },
  dreamTeam: { habilitado: true, puedeRegistrar: false },
  misHijos: false,
})

beforeEach(() => {
  jest.clearAllMocks()
  for (const clave of Object.keys(recibidos)) delete recibidos[clave]
})

it('con grupos de taller entrega «Mis grupos» al menú, contando con la persona de la sesión', async () => {
  resolverCredenciales.mockResolvedValue(credenciales({ id: 'u-1' }))
  contarMisGruposTalleres.mockResolvedValue(2)

  render((await LayoutTablero({ children: <p>contenido</p> })) as ReactElement)

  expect(resolverCredenciales).toHaveBeenCalledTimes(1)
  expect(contarMisGruposTalleres).toHaveBeenCalledWith('u-1')
  expect(recibidos.talleresMisGrupos).toEqual({ tieneGrupos: true })
})

it('sin grupos el hecho es falso', async () => {
  resolverCredenciales.mockResolvedValue(credenciales({ id: 'u-1' }))
  contarMisGruposTalleres.mockResolvedValue(0)

  render((await LayoutTablero({ children: <p>contenido</p> })) as ReactElement)

  expect(recibidos.talleresMisGrupos).toEqual({ tieneGrupos: false })
})

it('sin persona en la sesión cuenta con null y el hecho es falso', async () => {
  resolverCredenciales.mockResolvedValue(credenciales(null))
  contarMisGruposTalleres.mockResolvedValue(0)

  render((await LayoutTablero({ children: <p>contenido</p> })) as ReactElement)

  expect(contarMisGruposTalleres).toHaveBeenCalledWith(null)
  expect(recibidos.talleresMisGrupos).toEqual({ tieneGrupos: false })
})

it('si el conteo falla el layout se pinta igual, sin «Mis grupos»', async () => {
  resolverCredenciales.mockResolvedValue(credenciales({ id: 'u-1' }))
  contarMisGruposTalleres.mockRejectedValue(new Error('caída'))

  render((await LayoutTablero({ children: <p>contenido</p> })) as ReactElement)

  expect(screen.getByText('contenido')).toBeInTheDocument()
  expect(recibidos.talleresMisGrupos).toEqual({ tieneGrupos: false })
})

it('si el conteo real nunca responde el layout se pinta al cumplirse el tiempo máximo, sin «Mis grupos»', async () => {
  jest.useFakeTimers()
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  try {
    const real = jest.requireActual<typeof import('@/lib/platform/talleres/inicio')>('@/lib/platform/talleres/inicio')
    contarMisGruposTalleres.mockImplementation(real.contarMisGruposTalleres)
    loadMisGruposCount.mockReturnValue(new Promise(() => undefined))
    resolverCredenciales.mockResolvedValue(credenciales({ id: 'u-1' }))

    const layout = LayoutTablero({ children: <p>contenido</p> })
    await jest.advanceTimersByTimeAsync(3000)
    render((await layout) as ReactElement)

    expect(loadMisGruposCount).toHaveBeenCalledWith(expect.objectContaining({ personaId: 'u-1' }))
    expect(screen.getByText('contenido')).toBeInTheDocument()
    expect(recibidos.talleresMisGrupos).toEqual({ tieneGrupos: false })
  } finally {
    consoleError.mockRestore()
    jest.useRealTimers()
  }
})

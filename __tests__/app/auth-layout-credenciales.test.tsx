/**
 * The (auth) layout feeds the menu from the same per-request credentials the
 * pages' guard reads (odd/tasks/guardian-unico.md, S1): it calls no access RPC
 * of its own, so each one runs once per request.
 */
import type { ReactElement, ReactNode } from 'react'
import { render } from '@testing-library/react'

const resolverCredenciales = jest.fn()
const rpc = jest.fn()
const recibidos: Record<string, unknown> = {}

function proveedor(nombre: string) {
  return function Proveedor(props: Record<string, unknown> & { children?: ReactNode }) {
    const { children, ...resto } = props
    recibidos[nombre] = resto
    return <>{children}</>
  }
}

jest.mock('@/lib/navegacion/acceso', () => ({ resolverCredenciales: () => resolverCredenciales() }))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ rpc }),
  createSupabaseServerClientOrNull: async () => ({
    rpc,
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
jest.mock('@/hooks/useGruposVidaAcceso', () => ({ GruposVidaAccesoProvider: proveedor('gruposVida') }))
jest.mock('@/hooks/useMisHijosAcceso', () => ({ MisHijosAccesoProvider: proveedor('misHijos') }))
jest.mock('@/hooks/useCampus', () => ({ CampusProvider: proveedor('campus') }))
jest.mock('@/components/ui/header-movil', () => ({ HeaderMovil: () => null }))
jest.mock('@/components/ui/menu-inferior-movil', () => ({ MenuInferiorMovil: () => null }))
jest.mock('@/components/layout/dashboard-layout', () => ({ DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</> }))

import LayoutTablero from '@/app/(auth)/layout'

const snapshot = { authUserId: 'auth-1', usuario: null, roles: ['lider'], supportCapabilities: [], platformSession: null }

it('hands the menu providers the request credentials and calls no RPC itself', async () => {
  resolverCredenciales.mockResolvedValue({
    snapshot,
    roles: ['lider'],
    supportCapabilities: [],
    platformSession: null,
    ninos: { puedeOperar: true, puedeVerSalon: false, puedeConfigurar: true, puedeMarcarVoluntarios: false },
    estudiantes: { grupos: 1, lidera: true, vivo: false, gestiona: false },
    unoAUno: { lidera: true, supervisa: false, participa: false },
    dps: { ver: true, planificar: false },
    dreamTeam: { habilitado: true, puedeRegistrar: true, tieneServicio: true, pasaAsistencia: true, atiendeInteresServir: true },
    gruposVida: { pertenece: true },
    misHijos: true,
  })

  render((await LayoutTablero({ children: <p>contenido</p> })) as ReactElement)

  expect(resolverCredenciales).toHaveBeenCalledTimes(1)
  expect(rpc).not.toHaveBeenCalled()
  expect(recibidos.usuario).toEqual({ initial: snapshot })
  expect(recibidos.ninos).toEqual({ puedeOperar: true, puedeVerSalon: false, puedeConfigurar: true, puedeMarcarVoluntarios: false })
  expect(recibidos.estudiantes).toEqual({ acceso: { grupos: 1, lidera: true, vivo: false, gestiona: false } })
  expect(recibidos.unoAUno).toEqual({ acceso: { lidera: true, supervisa: false, participa: false } })
  expect(recibidos.dps).toEqual({ acceso: { ver: true, planificar: false } })
  expect(recibidos.dreamTeam).toEqual({ puedeRegistrar: true, tieneServicio: true, pasaAsistencia: true, atiendeInteresServir: true })
  expect(recibidos.gruposVida).toEqual({ acceso: { pertenece: true } })
  expect(recibidos.misHijos).toEqual({ tieneHijos: true })
})

it('an unresolved session leaves the client to load it (initial undefined)', async () => {
  resolverCredenciales.mockResolvedValue({
    snapshot: null,
    roles: [],
    supportCapabilities: [],
    platformSession: null,
    ninos: { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false },
    estudiantes: { grupos: 0, lidera: false, vivo: false, gestiona: false },
    unoAUno: { lidera: false, supervisa: false, participa: false },
    dps: { ver: false, planificar: false },
    dreamTeam: { habilitado: false, puedeRegistrar: false, tieneServicio: false },
    gruposVida: { pertenece: false },
    misHijos: false,
  })

  render((await LayoutTablero({ children: <p>contenido</p> })) as ReactElement)

  expect(recibidos.usuario).toEqual({ initial: undefined })
})

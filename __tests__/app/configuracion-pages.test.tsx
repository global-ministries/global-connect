/**
 * Configuración through the real guard and registry (odd/tasks/guardian-unico.md,
 * S2-S5): admin and pastor open it, anyone else goes back to Inicio with the
 * notice, a signed-out visitor goes to /. The platform navigation flag and its
 * kill switch no longer gate it (S5: no page uses lib/platform/routeGuard.ts any more; the file stays because tests/byte-identity protects it).
 */
import { act, render, screen } from '@testing-library/react'

const resolveCurrentUserSnapshot = jest.fn()
const redirect = jest.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`)
})
const cliente = {
  rpc: jest.fn(async () => ({ data: null, error: null })),
  from: jest.fn(() => ({ select: () => ({ limit: () => ({ single: async () => ({ data: null, error: null }) }) }) })),
}

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => cliente,
  createSupabaseServerClientOrNull: async () => cliente,
}))
jest.mock('@/lib/auth/currentUserSnapshot', () => ({
  resolveCurrentUserSnapshot: (...a: unknown[]) => resolveCurrentUserSnapshot(...a),
}))
jest.mock('@/lib/platform/dream-team/ficha-persona', () => ({ puedeRegistrarParaNavegacion: async () => false }))
jest.mock('next/navigation', () => ({ redirect: (path: string) => redirect(path) }))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: ({ titulo }: { titulo?: string }) => <h1>{titulo}</h1> }))
jest.mock('@/app/(auth)/configuracion/ConfiguracionGlobalClient', () => ({ ConfiguracionGlobalClient: () => <div data-testid="configuracion-global-client" /> }))

import PaginaConfiguracion from '@/app/(auth)/configuracion/page'
import DirectoresGeneralesPage from '@/app/(auth)/configuracion/directores-generales/page'

const originalEnabled = process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED
const originalKillSwitch = process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH

const sesion = (roles: string[]) => ({ authUserId: 'auth-1', usuario: null, roles, supportCapabilities: [], platformSession: null })

describe('Configuración through exigirAcceso', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterEach(() => {
    restoreEnv('NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED', originalEnabled)
    restoreEnv('NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH', originalKillSwitch)
  })

  it('renders for an admin even with the platform navigation flag and kill switch on', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH = 'true'
    resolveCurrentUserSnapshot.mockResolvedValue(sesion(['admin']))

    await act(async () => {
      render(await PaginaConfiguracion())
    })

    expect(await screen.findByRole('heading', { name: 'Configuración' })).toBeInTheDocument()
    expect(screen.getByTestId('configuracion-global-client')).toBeInTheDocument()
    expect(redirect).not.toHaveBeenCalled()
  })

  it('sends a director general back to Inicio with the notice', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(sesion(['director-general']))

    await expect(PaginaConfiguracion()).rejects.toThrow('NEXT_REDIRECT:/dashboard?sin-acceso=1')
    expect(cliente.from).not.toHaveBeenCalled()
  })

  it('sends a signed-out visitor to /', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue({ ...sesion([]), authUserId: null })

    await expect(PaginaConfiguracion()).rejects.toThrow(/^NEXT_REDIRECT:\/$/)
  })

  it('forwards /configuracion/directores-generales to /grupos-vida/directores (the page moved)', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(sesion(['director-general']))

    await expect(DirectoresGeneralesPage()).rejects.toThrow('NEXT_REDIRECT:/grupos-vida/directores')
  })
})

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key]
    return
  }
  process.env[key] = value
}

import { render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'

import { MenuInferiorMovil } from '@/components/ui/menu-inferior-movil'
import { GruposVidaAccesoProvider } from '@/hooks/useGruposVidaAcceso'
import { resolvePlatformNavigation } from '@/lib/platform/navigation'
import type { PlatformSession } from '@/lib/platform/session/types'

// The sample member belongs to a Grupo de Vida, so «Grupos de Vida» shows (odd/tasks/guardian-unico.md, S8).
const conGrupo = (ui: ReactElement) => <GruposVidaAccesoProvider acceso={{ pertenece: true }}>{ui}</GruposVidaAccesoProvider>

let currentPathname = '/dashboard'
let currentPlatformSession: PlatformSession | null = null
let currentLoading = false

jest.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
}))

jest.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    usuario: null,
    roles: ['miembro'],
    supportCapabilities: [],
    platformSession: currentPlatformSession,
    loading: currentLoading,
    error: null,
  }),
}))

jest.mock('@/lib/platform/navigation', () => {
  const actual = jest.requireActual('@/lib/platform/navigation')
  return {
    ...actual,
    resolvePlatformNavigation: jest.fn(actual.resolvePlatformNavigation),
  }
})

const resolvePlatformNavigationMock = jest.mocked(resolvePlatformNavigation)

const basePlatformSession: PlatformSession = {
  personaId: 'persona-1',
  subjectAuthId: 'auth-1',
  globalRoles: [],
  contexts: [],
  capabilities: [],
}
const originalPlatformNavigationEnabled = process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED
const originalPlatformNavigationKillSwitch = process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH

describe('MenuInferiorMovil platform navigation', () => {
  beforeEach(() => {
    currentPathname = '/dashboard'
    currentPlatformSession = null
    currentLoading = false
    resolvePlatformNavigationMock.mockClear()
    delete process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED
    delete process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH
  })

  afterEach(() => {
    restoreEnv('NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED', originalPlatformNavigationEnabled)
    restoreEnv('NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH', originalPlatformNavigationKillSwitch)
  })

  it.each([
    ['feature flag is off', undefined, undefined, withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
    ])],
    ['kill switch is active', 'true', 'true', withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
    ])],
    ['platform session is missing', 'true', undefined, null],
  ] satisfies Array<[string, string | undefined, string | undefined, PlatformSession | null]>)('keeps legacy bottom navigation when the %s', (_label, enabled, killSwitch, platformSession) => {
    if (enabled) process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = enabled
    if (killSwitch) process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH = killSwitch
    currentPlatformSession = platformSession

    render(conGrupo(<MenuInferiorMovil />))

    expect(screen.getByLabelText('Navegar a Inicio')).toHaveAttribute('href', '/dashboard')
    // Members do not see Usuarios: the bottom bar follows the sidebar's role rule.
    expect(screen.queryByLabelText('Navegar a Usuarios')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Navegar a Grupos de Vida')).toHaveAttribute('href', '/grupos-vida')
    expect(screen.getByLabelText('Navegar a Ayuda')).toHaveAttribute('href', '/ayuda')
  })

  it('shows legacy bottom navigation while loading when no platform items are resolved yet', () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentLoading = true
    currentPlatformSession = withCapabilities([])

    render(conGrupo(<MenuInferiorMovil />))

    expect(screen.getByLabelText('Navegar a Inicio')).toHaveAttribute('href', '/dashboard')
    // Members do not see Usuarios: the bottom bar follows the sidebar's role rule.
    expect(screen.queryByLabelText('Navegar a Usuarios')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Navegar a Grupos de Vida')).toHaveAttribute('href', '/grupos-vida')
    expect(screen.getByLabelText('Navegar a Ayuda')).toHaveAttribute('href', '/ayuda')
  })

  it('shows legacy bottom navigation while loading with a null platform session and the flag on (#224 reload)', () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentLoading = true
    currentPlatformSession = null

    render(conGrupo(<MenuInferiorMovil />))

    expect(screen.getByLabelText('Navegar a Inicio')).toHaveAttribute('href', '/dashboard')
    // Members do not see Usuarios: the bottom bar follows the sidebar's role rule.
    expect(screen.queryByLabelText('Navegar a Usuarios')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Navegar a Grupos de Vida')).toHaveAttribute('href', '/grupos-vida')
    expect(screen.getByLabelText('Navegar a Ayuda')).toHaveAttribute('href', '/ayuda')
  })

  it('shows legacy bottom navigation for a regular member after loading completes', () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentLoading = false
    currentPlatformSession = withCapabilities([])

    render(conGrupo(<MenuInferiorMovil />))

    expect(screen.getByLabelText('Navegar a Inicio')).toHaveAttribute('href', '/dashboard')
    // Members do not see Usuarios: the bottom bar follows the sidebar's role rule.
    expect(screen.queryByLabelText('Navegar a Usuarios')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Navegar a Grupos de Vida')).toHaveAttribute('href', '/grupos-vida')
    expect(screen.getByLabelText('Navegar a Ayuda')).toHaveAttribute('href', '/ayuda')
  })

  // Since the app shell (odd/tasks/sistema-diseno-v2.md, S9.6-7) platform mode
  // no longer replaces the bar: the tabs come from what the sidebar shows (the
  // registry entries plus the platform items), so the bar is never empty and
  // Talleres takes its slot after Inicio and Grupos.
  const TABS_CON_TALLERES = ['/dashboard', '/grupos-vida', '/talleres/explorar', '/ayuda']

  it('adds Talleres to the tabs when the flag is on and the route is available', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPlatformSession = withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
    ], [
      { experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' },
    ])

    render(conGrupo(<MenuInferiorMovil />))

    expect(await screen.findByLabelText('Navegar a Talleres')).toHaveAttribute('href', '/talleres/explorar')
    expect(hrefsDeLaBarra()).toEqual(TABS_CON_TALLERES)
    // The scoped Grupos de Vida item opens the same page as the Grupos tab.
    expect(screen.queryByLabelText('Navegar a Grupos de Vida — Adultos')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a Usuarios')).not.toBeInTheDocument()
  })

  it('preserves previously resolved platform links while the user session reloads', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPlatformSession = withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
    ], [
      { experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' },
    ])

    const { rerender } = render(conGrupo(<MenuInferiorMovil />))
    expect(await screen.findByLabelText('Navegar a Talleres')).toHaveAttribute('href', '/talleres/explorar')

    currentLoading = true
    rerender(conGrupo(<MenuInferiorMovil />))

    expect(await screen.findByLabelText('Navegar a Talleres')).toHaveAttribute('href', '/talleres/explorar')
    expect(hrefsDeLaBarra()).toEqual(TABS_CON_TALLERES)
  })

  it('does not present unavailable and global platform entries in the bottom navigation', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPlatformSession = withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
      { key: 'dps.team.serve', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'dream-team' },
      { key: 'ninos.room.read', experience: 'ninos', scopeType: 'salon', scopeId: 'waumbaland', source: 'family' },
      { key: 'estudiantes.room.read', experience: 'estudiantes', scopeType: 'salon', scopeId: 'insideout', source: 'family' },
      { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'de-hombre-a-hombre', source: 'ledger' },
      { key: 'dps.admin.manage', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'unsafe' },
      { key: 'nextgen.admin.manage', experience: 'nextgen', scopeType: 'experience', source: 'unsafe' },
      { key: 'talleres_crecimiento.admin.manage', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      { key: 'uno_a_uno.global.read', experience: 'the_living_room', scopeType: 'experience', source: 'unsafe' },
    ], [
      { experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' },
    ])

    render(conGrupo(<MenuInferiorMovil />))

    // A scoped Talleres grant keeps its scoped name; the tab text stays "Talleres".
    const talleres = await screen.findByLabelText('Navegar a Talleres — de-hombre-a-hombre')
    expect(talleres).toHaveAttribute('href', '/talleres/explorar')
    expect(talleres).toHaveTextContent(/^Talleres$/)
    expect(hrefsDeLaBarra()).toEqual(TABS_CON_TALLERES)
    expect(screen.queryByLabelText('Navegar a DPS Música')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a Niños')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a Estudiantes')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a Administración DPS')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a Administración NextGen')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a 1:1 Global')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a Usuarios')).not.toBeInTheDocument()
  })

  it('keeps Inicio, Grupos and Ayuda next to the shared Talleres entry when it is the only platform route', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPlatformSession = withCapabilities([
      { key: 'dps.team.serve', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'dream-team' },
    ])

    render(conGrupo(<MenuInferiorMovil />))

    // finding #1: every authenticated session resolves the shared "Talleres"
    // parent (/talleres/explorar); the other tabs are the sidebar's own entries.
    expect(await screen.findByLabelText('Navegar a Talleres')).toHaveAttribute('href', '/talleres/explorar')
    expect(hrefsDeLaBarra()).toEqual(TABS_CON_TALLERES)
    expect(screen.queryByLabelText('Navegar a Usuarios')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a DPS Música')).not.toBeInTheDocument()
  })

  it('drops stale platform links while transitioning', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPlatformSession = withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
    ], [
      { experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' },
    ])

    const { rerender } = render(conGrupo(<MenuInferiorMovil />))
    expect(await screen.findByLabelText('Navegar a Talleres')).toHaveAttribute('href', '/talleres/explorar')

    currentPlatformSession = withCapabilities([
      { key: 'dps.team.serve', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'dream-team' },
    ])
    rerender(conGrupo(<MenuInferiorMovil />))

    await waitFor(() => expect(hrefsDeLaBarra()).toEqual(TABS_CON_TALLERES))
    expect(screen.queryByLabelText('Navegar a Grupos de Vida — Adultos')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a Usuarios')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Navegar a DPS Música')).not.toBeInTheDocument()
  })
})

function hrefsDeLaBarra(): string[] {
  return screen.queryAllByRole('link').map((link) => link.getAttribute('href') ?? '')
}

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key]
    return
  }
  process.env[key] = value
}

function withCapabilities(capabilities: PlatformSession['capabilities'], contexts: PlatformSession['contexts'] = []): PlatformSession {
  return { ...basePlatformSession, contexts, capabilities }
}

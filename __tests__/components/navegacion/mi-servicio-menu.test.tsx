/**
 * «Mi servicio» in the menu (odd/tasks/mi-servicio-dream-team.md, S4): an
 * entry of the general section for whoever has an active Dream Team servicio
 * (the server-fed dreamTeam.tieneServicio, through DreamTeamAccesoProvider),
 * and on phones a tab after Inicio and Grupos, before Niños.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'

import { MenuInferiorMovil } from '@/components/ui/menu-inferior-movil'
import { SidebarModerna } from '@/components/ui/sidebar-moderna'
import { DreamTeamAccesoProvider } from '@/hooks/useDreamTeamAcceso'
import { GruposVidaAccesoProvider } from '@/hooks/useGruposVidaAcceso'
import { NinosAccesoProvider } from '@/hooks/useNinosAcceso'
import type { PlatformSession } from '@/lib/platform/session/types'

let currentPathname = '/dashboard'
let currentSession: PlatformSession | null = null

jest.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}))
jest.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    usuario: { id: 'usuario-1', nombre: 'Ana', apellido: 'Pérez', foto_perfil_url: null, email: 'ana@example.com' },
    roles: ['miembro'],
    supportCapabilities: [],
    platformSession: currentSession,
    loading: false,
    error: null,
  }),
}))
jest.mock('@/hooks/useBranding', () => ({ useBranding: () => ({ logoLightUrl: null, logoDarkUrl: null }) }))
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ info: jest.fn() }) }))
jest.mock('@/hooks/useCampus', () => ({ useCampus: () => ({ campusActivo: null, localidadActiva: null, campusDisponibles: [], localidadesDisponibles: [], campusId: null, localidadId: null, esSuperadmin: false, loading: false, seleccionarCampus: jest.fn(), seleccionarLocalidad: jest.fn() }) }))
jest.mock('@/lib/actions/auth.actions', () => ({ logout: jest.fn() }))
jest.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: jest.fn() }) }))
jest.mock('@/lib/platform/talleres/flags', () => ({
  isTalleresEnabled: () => false,
  getTalleresFlags: () => ({ enabled: false, stage: 'off', killSwitch: false, minAppVersion: null }),
  getTalleresStage: () => 'off',
  getTalleresStageGate: () => false,
  parseFlag: (value: string | undefined | null) => value === 'true' || value === 'on',
}))

const base: PlatformSession = { personaId: 'persona-1', subjectAuthId: 'auth-1', globalRoles: [], contexts: [], capabilities: [] }
const coordinador: PlatformSession = {
  ...base,
  capabilities: [{ key: 'dream_team.coordinate', experience: 'dream_team', scopeType: 'equipo', scopeId: 'eq-1', source: 'dream-team' }],
}

const conProveedor = (ui: ReactElement, { tieneServicio, ninos = false }: { tieneServicio: boolean; ninos?: boolean }) => {
  const conDreamTeam = (
    <GruposVidaAccesoProvider acceso={{ pertenece: true }}>
      <DreamTeamAccesoProvider puedeRegistrar={false} tieneServicio={tieneServicio}>
        {ui}
      </DreamTeamAccesoProvider>
    </GruposVidaAccesoProvider>
  )
  return ninos ? <NinosAccesoProvider puedeOperar puedeVerSalon puedeConfigurar>{conDreamTeam}</NinosAccesoProvider> : conDreamTeam
}
const envOriginal = { ...process.env }
const hrefs = (el: HTMLElement) => Array.from(el.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'))

beforeEach(() => {
  currentPathname = '/dashboard'
  currentSession = null
  process.env = { ...envOriginal, NEXT_PUBLIC_DREAM_TEAM_ENABLED: 'true' }
  global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) } as Response)) as unknown as typeof fetch
})
afterAll(() => {
  process.env = envOriginal
})

describe('sidebar — Mi servicio', () => {
  it('links /mis-servicios right after Inicio for whoever serves', () => {
    render(conProveedor(<SidebarModerna />, { tieneServicio: true }))
    const enlace = screen.getByRole('link', { name: 'Mi servicio' })
    expect(enlace).toHaveAttribute('href', '/mis-servicios')
    const nav = screen.getByRole('navigation', { name: 'Navegación principal', hidden: true })
    expect(hrefs(nav).slice(0, 2)).toEqual(['/dashboard', '/mis-servicios'])
  })

  it('is current on /mis-servicios', () => {
    currentPathname = '/mis-servicios'
    render(conProveedor(<SidebarModerna />, { tieneServicio: true }))
    expect(screen.getByRole('link', { name: 'Mi servicio' })).toHaveAttribute('aria-current', 'page')
  })

  it('is hidden without an active servicio', () => {
    render(conProveedor(<SidebarModerna />, { tieneServicio: false }))
    expect(screen.queryByRole('link', { name: 'Mi servicio' })).toBeNull()
  })
})

describe('phone tab bar — Mi servicio', () => {
  it('takes the tab after Inicio and Grupos, before Niños', () => {
    render(conProveedor(<MenuInferiorMovil />, { tieneServicio: true, ninos: true }))
    const barra = screen.getByRole('navigation', { name: 'Navegación inferior' })
    expect(hrefs(barra)).toEqual(['/dashboard', '/grupos-vida', '/mis-servicios', '/ninos/checkin'])
    expect(within(barra).getByRole('link', { name: 'Navegar a Mi servicio' })).toHaveTextContent('Mi servicio')
  })

  it('a coordinator who also serves keeps every Dream Team page in «Más» when Equipo has no tab', () => {
    currentSession = coordinador
    render(conProveedor(<MenuInferiorMovil />, { tieneServicio: true, ninos: true }))
    expect(hrefs(screen.getByRole('navigation', { name: 'Navegación inferior' }))).toEqual(['/dashboard', '/grupos-vida', '/mis-servicios', '/ninos/checkin'])

    fireEvent.click(screen.getByRole('button', { name: 'Más' }))
    const mas = screen.getByRole('dialog', { name: 'Más' })
    // Pendientes is one General entry for Dream Team and Talleres (odd/tasks/talleres-rol.md T5b), a row of «Más» here.
    expect(hrefs(mas)).toEqual(expect.arrayContaining(['/dream-team/mi-equipo', '/pendientes']))
  })

  it('no tab without an active servicio', () => {
    render(conProveedor(<MenuInferiorMovil />, { tieneServicio: false, ninos: true }))
    expect(hrefs(screen.getByRole('navigation', { name: 'Navegación inferior' }))).not.toContain('/mis-servicios')
  })
})

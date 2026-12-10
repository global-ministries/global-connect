/**
 * "Pendientes" in the menu with its count (odd/tasks/dream-team-pendientes-director.md,
 * T4, S2, S6; artboards design/pendientes-director/01 and 02; since
 * odd/tasks/mi-servicio-dream-team.md S5 the count is urgentes + por activar,
 * the number of Inicio), now one entry for Dream Team and Talleres
 * (odd/tasks/talleres-rol.md S5, T5b): a desktop sidebar entry of its own
 * linking to /pendientes and, on phones, a tab, for whoever sees one of its
 * sections (dreamTeam.pendientes or talleres.pendientes). The Dream Team count
 * is read once on the client after mount (GET /api/dream-team/pendientes),
 * never blocking the layout, only for the viewers who see the Dream Team
 * section; it stays hidden until it arrives, at 0 and on error. Talleres has
 * no count.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'

import { GruposVidaAccesoProvider } from '@/hooks/useGruposVidaAcceso'

import { MenuInferiorMovil } from '@/components/ui/menu-inferior-movil'
import { SidebarModerna } from '@/components/ui/sidebar-moderna'
import { DreamTeamAccesoProvider, useFijarPendientesMenu } from '@/hooks/useDreamTeamAcceso'
import { mapResumenPendientes, type ResumenPendientes } from '@/lib/platform/dream-team/pendientes'
import type { PlatformSession } from '@/lib/platform/session/types'

let currentPathname = '/dashboard'
let currentSession: PlatformSession | null = null
let currentRoles: string[] = ['miembro']

jest.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}))
jest.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    usuario: { id: 'usuario-1', nombre: 'Ana', apellido: 'Pérez', foto_perfil_url: null, email: 'ana@example.com' },
    roles: currentRoles,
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
const director: PlatformSession = {
  ...base,
  capabilities: [{ key: 'dream_team.direct', experience: 'dream_team', scopeType: 'equipo', scopeId: 'eq-1', source: 'dream-team' }],
}
const directorGdv: PlatformSession = { ...base, globalRoles: ['director-etapa'] }
const coordinacionTalleres: PlatformSession = {
  ...base,
  capabilities: [{ key: 'talleres_crecimiento.metrics.read', experience: 'talleres_crecimiento', scopeType: 'experience', source: 'talleres' }],
}

const fetchMock = jest.fn()
const respuesta = (status: number, cuerpo: unknown) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as Response)
// A member of a group, so «Grupos de Vida» keeps its tab (odd/tasks/guardian-unico.md, S8).
const conProveedor = (ui: ReactElement) => (
  <GruposVidaAccesoProvider acceso={{ pertenece: true }}>
    <DreamTeamAccesoProvider puedeRegistrar={false}>{ui}</DreamTeamAccesoProvider>
  </GruposVidaAccesoProvider>
)
const envOriginal = { ...process.env }

beforeEach(() => {
  currentPathname = '/dashboard'
  currentRoles = ['miembro']
  currentSession = director
  process.env = { ...envOriginal, NEXT_PUBLIC_DREAM_TEAM_ENABLED: 'true' }
  fetchMock.mockReset()
  global.fetch = fetchMock as unknown as typeof fetch
})
afterAll(() => {
  process.env = envOriginal
})

describe('sidebar — Pendientes, one entry for Dream Team and Talleres', () => {
  it('links Pendientes to /pendientes and shows the count once it arrives', async () => {
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 9 }))
    render(conProveedor(<SidebarModerna />))
    expect(screen.getByRole('link', { name: 'Pendientes' })).toHaveAttribute('href', '/pendientes')
    expect(await screen.findByRole('link', { name: 'Pendientes, 9 por atender' })).toHaveTextContent('Pendientes9')
    expect(screen.getAllByRole('link', { name: /^Pendientes/ })).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('/api/dream-team/pendientes', expect.objectContaining({ cache: 'no-store' }))
  })

  it('no longer lists Pendientes under Dream Team', async () => {
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 0 }))
    render(conProveedor(<SidebarModerna />))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir submenú de Dream Team' }))
    expect(screen.getByRole('link', { name: 'Servidores' })).toBeInTheDocument()
    expect(document.querySelector('a[href="/dream-team/pendientes"], a[href="/pendientes/dream-team"]')).toBeNull()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
  })

  it('hides the count at 0', async () => {
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 0 }))
    render(conProveedor(<SidebarModerna />))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.getByRole('link', { name: 'Pendientes' })).toHaveTextContent(/^Pendientes$/)
  })

  it('fails silently: no count when the read fails', async () => {
    fetchMock.mockReturnValue(respuesta(500, { error: 'x' }))
    render(conProveedor(<SidebarModerna />))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.getByRole('link', { name: 'Pendientes' })).toHaveTextContent(/^Pendientes$/)
  })

  it('gives a coordinator Mi equipo and Pendientes', async () => {
    currentSession = coordinador
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 2 }))
    render(conProveedor(<SidebarModerna />))
    expect(screen.getByRole('link', { name: 'Mi equipo' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Pendientes, 2 por atender' })).toHaveAttribute('href', '/pendientes')
  })

  it('gives Talleres coordination (metrics.read) Pendientes without a count, asking for nothing', async () => {
    currentSession = coordinacionTalleres
    render(conProveedor(<SidebarModerna />))
    expect(screen.getByRole('link', { name: 'Pendientes' })).toHaveAttribute('href', '/pendientes')
    expect(screen.queryByRole('link', { name: 'Mi equipo' })).not.toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 0))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Pendientes' })).toHaveTextContent(/^Pendientes$/)
  })

  it('gives Talleres coordination Pendientes even with Dream Team off, and a Dream Team coordinator none', async () => {
    process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = 'false'
    currentSession = coordinacionTalleres
    const { unmount } = render(conProveedor(<SidebarModerna />))
    expect(screen.getByRole('link', { name: 'Pendientes' })).toHaveAttribute('href', '/pendientes')
    unmount()
    currentSession = coordinador
    render(conProveedor(<SidebarModerna />))
    expect(screen.queryByRole('link', { name: /^Pendientes/ })).not.toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 0))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // The Pendientes page and the Mi equipo strip hand the menu the summary they read: the same sum (S5).
  it('takes the count of a summary a page already read: urgentes + por activar, without asking', async () => {
    const resumen = mapResumenPendientes([{ urgentes: 2, por_activar: 5, sin_turno: 8 }])
    function Pagina({ resumen }: { resumen: ResumenPendientes | null }) {
      useFijarPendientesMenu(resumen)
      return null
    }
    render(
      conProveedor(
        <>
          <Pagina resumen={resumen} />
          <SidebarModerna />
        </>,
      ),
    )
    expect(await screen.findByRole('link', { name: 'Pendientes, 7 por atender' })).toHaveTextContent('Pendientes7')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // odd/tasks/dream-team-asistencia.md S6: a page's summary carries the uncovered turnos too, the same count as the route.
  it('takes the uncovered turnos of a summary a page already read as urgentes', async () => {
    const resumen = { ...mapResumenPendientes([{ urgentes: 2, por_activar: 5 }])!, urgentesTurnos: 3 }
    function Pagina() {
      useFijarPendientesMenu(resumen)
      return null
    }
    render(
      conProveedor(
        <>
          <Pagina />
          <SidebarModerna />
        </>,
      ),
    )
    expect(await screen.findByRole('link', { name: 'Pendientes, 10 por atender' })).toHaveTextContent('Pendientes10')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('gives a Grupos de Vida director (role only) no Pendientes and asks for nothing', async () => {
    currentSession = directorGdv
    currentRoles = ['director-etapa']
    render(conProveedor(<SidebarModerna />))
    expect(screen.getByRole('link', { name: 'Mi equipo' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Pendientes/ })).not.toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 0))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fails closed: no Pendientes without a session', async () => {
    currentSession = null
    render(conProveedor(<SidebarModerna />))
    expect(screen.queryByRole('link', { name: /^Pendientes/ })).not.toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 0))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['/pendientes/dream-team', '/pendientes/talleres'])('marks Pendientes current on %s, and not Dream Team', async (ruta) => {
    currentPathname = ruta
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 0 }))
    render(conProveedor(<SidebarModerna />))
    expect(screen.getByRole('link', { name: 'Pendientes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Dream Team' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('button', { name: 'Abrir submenú de Dream Team' })).toBeInTheDocument()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
  })
})

describe('phone tab bar — the Pendientes tab', () => {
  it('takes the fourth tab for a director, with the count', async () => {
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 9 }))
    render(conProveedor(<MenuInferiorMovil />))
    const pestana = await screen.findByRole('link', { name: 'Navegar a Pendientes, 9 por atender' })
    expect(pestana).toHaveAttribute('href', '/pendientes')
    expect(pestana).toHaveTextContent('Pendientes9')
    const barra = screen.getByRole('navigation', { name: 'Navegación inferior' })
    expect(Array.from(barra.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'))).toEqual([
      '/dashboard',
      '/grupos-vida',
      '/dream-team',
      '/pendientes',
    ])
  })

  it('hides the count at 0', async () => {
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 0 }))
    render(conProveedor(<MenuInferiorMovil />))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.getByRole('link', { name: 'Navegar a Pendientes' })).toHaveTextContent(/^Pendientes$/)
  })

  it('gives Talleres coordination the Pendientes tab without a count, asking for nothing', async () => {
    currentSession = coordinacionTalleres
    render(conProveedor(<MenuInferiorMovil />))
    expect(screen.getByRole('link', { name: 'Navegar a Pendientes' })).toHaveAttribute('href', '/pendientes')
    await new Promise((r) => setTimeout(r, 0))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['/pendientes/dream-team', '/pendientes/talleres'])('marks only Pendientes as current on %s, not Equipo', async (ruta) => {
    currentPathname = ruta
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 0 }))
    render(conProveedor(<MenuInferiorMovil />))
    expect(screen.getByRole('link', { name: 'Navegar a Pendientes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Navegar a Dream Team' })).not.toHaveAttribute('aria-current')
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
  })

  it('keeps Equipo current on Mi equipo', async () => {
    currentPathname = '/dream-team/mi-equipo'
    fetchMock.mockReturnValue(respuesta(200, { pendientes: 0 }))
    render(conProveedor(<MenuInferiorMovil />))
    expect(screen.getByRole('link', { name: 'Navegar a Dream Team' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Navegar a Pendientes' })).not.toHaveAttribute('aria-current')
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
  })
})

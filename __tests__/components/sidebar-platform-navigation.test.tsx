import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { SidebarModerna } from '@/components/ui/sidebar-moderna'
import type { PlatformSession } from '@/lib/platform/session/types'

let currentPathname = '/dashboard'
let currentRoles = ['miembro']
let currentPlatformSession: PlatformSession | null = null
let currentLoading = false
let currentUsuario: { id: string } | null = null

jest.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({ push: jest.fn() }),
}))
jest.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    usuario: currentUsuario,
    roles: currentRoles,
    supportCapabilities: [],
    platformSession: currentPlatformSession,
    loading: currentLoading,
    error: null,
  }),
}))
jest.mock('@/hooks/useBranding', () => ({ useBranding: () => ({ logoLightUrl: null, logoDarkUrl: null }) }))
jest.mock('@/hooks/useCampus', () => ({ useCampus: () => ({ campusActivo: null, localidadActiva: null, campusDisponibles: [], localidadesDisponibles: [], campusId: null, localidadId: null, esSuperadmin: false, loading: false, seleccionarCampus: jest.fn(), seleccionarLocalidad: jest.fn() }) }))
jest.mock('@/lib/actions/auth.actions', () => ({ logout: jest.fn() }))
jest.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: jest.fn() }) }))
// Talleres flag is read at render-time by TalleresNavSubmenu. The
// test environment doesn't define NEXT_PUBLIC_TALLERES_* env vars, so
// we force the flag on here — otherwise TalleresNavSubmenu returns
// null and the sub-menu never mounts, regardless of the user's caps.
jest.mock('@/lib/platform/talleres/flags', () => ({
  isTalleresEnabled: () => true,
  getTalleresFlags: () => ({ enabled: true, stage: 'public', killSwitch: false, minAppVersion: null }),
  getTalleresStage: () => 'public',
  getTalleresStageGate: () => true,
  parseFlag: (value: string | undefined | null) => value === 'true' || value === 'on' || value === '1' || value === 'yes',
}))

const basePlatformSession: PlatformSession = {
  personaId: 'persona-1',
  subjectAuthId: 'auth-1',
  globalRoles: [],
  contexts: [],
  capabilities: [],
}

describe('SidebarModerna platform navigation', () => {
  beforeEach(() => {
    currentPathname = '/dashboard'
    currentRoles = ['miembro']
    currentPlatformSession = null
    currentLoading = false
    currentUsuario = null
    delete process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED
    delete process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH
  })

  it('keeps legacy sidebar behavior when the platform navigation flag is off', () => {
    currentRoles = ['admin']
    currentPlatformSession = withCapabilities([
      { key: 'dps.team.serve', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'dream-team' },
    ])

    render(<SidebarModerna />)

    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')
    expect(screen.queryByRole('link', { name: 'DPS Música' })).not.toBeInTheDocument()
  })

  it('keeps gated legacy items visible while loading after they were already resolved', () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentRoles = ['admin']
    currentPlatformSession = null

    const { rerender } = render(<SidebarModerna />)
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')

    currentLoading = true
    currentRoles = []
    rerender(<SidebarModerna />)

    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')
  })

  it('retains gated legacy items for a signed-in admin during loading and removes them after sign-out', () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentRoles = ['admin']
    currentUsuario = { id: 'usuario-1' }
    currentPlatformSession = null

    const { rerender } = render(<SidebarModerna />)
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')

    currentLoading = true
    currentRoles = []
    rerender(<SidebarModerna />)

    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')

    currentLoading = false
    currentRoles = []
    currentUsuario = null
    rerender(<SidebarModerna />)

    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument()
  })

  it('shows scoped platform navigation when the flag is on and the route is available', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPlatformSession = withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
    ], [
      { experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' },
    ])

    render(<SidebarModerna />)

    expect(await screen.findByRole('link', { name: 'Grupos de Vida — Adultos' })).toHaveAttribute('href', '/grupos-vida')
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument()
  })

  it('renders no pastoral link for leftover pastoral grants now that the pastoral module is gone', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentRoles = ['admin']
    currentUsuario = { id: 'usuario-1' }
    currentPlatformSession = withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
      { key: 'pastoral.read.all', experience: 'pastoral', scopeType: 'experience', source: 'pastoral' },
      { key: 'pastoral.admin.manage', experience: 'pastoral', scopeType: 'experience', source: 'pastoral' },
    ], [
      { experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' },
    ])

    render(<SidebarModerna />)

    expect(await screen.findByRole('link', { name: 'Grupos de Vida — Adultos' })).toHaveAttribute('href', '/grupos-vida')
    expect(screen.queryByRole('link', { name: 'Sesiones 1:1' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Alertas de Crisis' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Lecturas Pastorales' })).not.toBeInTheDocument()
  })

  it('does not render platform links for dashboard child routes that do not exist', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPlatformSession = withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
      { key: 'dps.team.serve', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'dream-team' },
      { key: 'ninos.room.read', experience: 'ninos', scopeType: 'salon', scopeId: 'waumbaland', source: 'family' },
      { key: 'estudiantes.room.read', experience: 'estudiantes', scopeType: 'salon', scopeId: 'insideout', source: 'family' },
      { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'de-hombre-a-hombre', source: 'ledger' },
    ], [
      { experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' },
    ])

    render(<SidebarModerna />)

    expect(await screen.findByRole('link', { name: 'Grupos de Vida — Adultos' })).toHaveAttribute('href', '/grupos-vida')
    await waitFor(() => expect(screen.queryByRole('link', { name: 'DPS Música' })).not.toBeInTheDocument())
    const dashboardChildLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/dashboard/'))
    expect(dashboardChildLinks).toHaveLength(0)
  })

  it('keeps legacy sidebar behavior when the kill switch is active', () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH = 'true'
    currentRoles = ['admin']
    currentPlatformSession = withCapabilities([
      { key: 'dps.team.serve', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'dream-team' },
    ])

    render(<SidebarModerna />)

    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')
    expect(screen.queryByRole('link', { name: 'DPS Música' })).not.toBeInTheDocument()
  })

  it('does not show global platform access without explicit allowed scope', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPlatformSession = withCapabilities([
      { key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' },
      { key: 'dps.team.serve', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'dream-team' },
      { key: 'dps.admin.manage', experience: 'dps', scopeType: 'equipo', scopeId: 'musica', source: 'unsafe' },
      { key: 'nextgen.admin.manage', experience: 'nextgen', scopeType: 'experience', source: 'unsafe' },
      // NOTE: this fixture holds NO talleres capability at all. Since
      // finding #1, that no longer keeps the talleres section hidden:
      // talleres_participation is the open self-enroll landing and is
      // revealed for ANY authenticated user, so the "Talleres" parent link
      // renders here regardless (asserted below as PRESENT). dps_admin /
      // nextgen_admin have no availableHref and still never render a link.
      { key: 'uno_a_uno.global.read', experience: 'the_living_room', scopeType: 'experience', source: 'unsafe' },
    ], [
      { experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' },
    ])

    render(<SidebarModerna />)

    expect(await screen.findByRole('link', { name: 'Grupos de Vida — Adultos' })).toHaveAttribute('href', '/grupos-vida')
    expect(screen.queryByRole('link', { name: 'DPS Música' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Administración DPS' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Administración NextGen' })).not.toBeInTheDocument()
    // finding #1: the talleres_participation parent is open to any
    // authenticated user, so its link renders even without a talleres cap.
    // Match by href (not accessible name) — the platform item's SVG icon
    // title interferes with name lookups (same reason as the PR25 tests).
    await waitFor(() => {
      const talleresLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/explorar')
      expect(talleresLinks.length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.queryByRole('link', { name: '1:1 Global' })).not.toBeInTheDocument()
  })

  // ─── PR25 — talleres sub-menu render path ────────────────────────────────
  //
  // The talleres parent (id: `platform-talleres_participation-taller-global`)
  // must render the role-grouped sub-menu — including a director-only
  // entry-point — when the user holds `talleres_crecimiento.director.read`
  // even if no other talleres cap is present. PR25 removed the `&&
  // isOpen` guard from the sub-menu render because platform items never
  // expose a chevron (`children?: never`), so the chevron-toggled path
  // was unreachable for them.
  //
  // T10 (odd/tasks/talleres-consolidar-pantallas.md) — the original
  // admin.manage + `/admin/talleres/abstracto` fixture is gone: that
  // item (and the whole admin wizard screen) is deleted, and
  // admin.manage alone no longer gates any surviving sub-item. These
  // tests now exercise the same render/auto-expand mechanics with
  // metrics.read + the surviving `/talleres/reportes` item instead (talleres-rol T5 moved
  // Pendientes to /pendientes/talleres, outside /talleres; R3l,
  // odd/tasks/talleres-rediseno.md L11: the former `/talleres/temporadas`
  // fixture is hidden; route-access.ts gates reportes on metrics.read) —
  // the behavior under test (capability-gated sub-item rendering) is
  // unrelated to which specific capability or href is used.

  it('PR25: renders a capability-gated talleres sub-item (metrics.read + participation.read)', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPathname = '/talleres/reportes'
    currentPlatformSession = withCapabilities([
      { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      { key: 'talleres_crecimiento.metrics.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
    ])

    render(<SidebarModerna />)

    // PR28: the talleres parent is now `talleres_participation`
    // (href `/talleres/explorar`), not a standalone `talleres_admin`
    // item. The parent must render because the user has both
    // `participation.read` (gates the parent) and `metrics.read`
    // (gates the sub-item). Use a manual query so we don't depend
    // on accessible-name resolution for the platform item (whose
    // SVG icon renders an SVG title that can interfere with name
    // lookups in some jsdom configs).
    await waitFor(() => {
      const parentLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/explorar')
      expect(parentLinks.length).toBeGreaterThanOrEqual(1)
    })

    // The role-grouped sub-menu must mount under the parent. With
    // metrics.read present, the sub-menu shows the Reportes
    // entry-point (T6).
    await waitFor(() => {
      const subItemLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/reportes')
      // Parent (with auto-expand active) + sub-item link both render.
      expect(subItemLinks.length).toBeGreaterThanOrEqual(1)
    })
  })

  it('PR25: auto-expand opens the talleres sub-menu when a coordinador/director navigates to /talleres/reportes', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPathname = '/talleres/reportes'
    currentPlatformSession = withCapabilities([
      { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      { key: 'talleres_crecimiento.metrics.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
    ])

    render(<SidebarModerna />)

    // Wait for the platform talleres parent to render (it's fetched
    // asynchronously by usePlatformNavigationViewItems). PR28: the
    // parent is now `talleres_participation` (href `/talleres/explorar`),
    // while the sub-item keeps its own URL `/talleres/reportes`.
    await waitFor(() => {
      const parentLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/explorar')
      expect(parentLinks.length).toBeGreaterThanOrEqual(1)
    })

    // The sub-menu item must be in the document after auto-expand
    // resolves — when the pathname matches the sub-item URL, the
    // parent opens and the sub-item renders.
    await waitFor(() => {
      const subItemLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/reportes')
      expect(subItemLinks.length).toBeGreaterThanOrEqual(1)
    })

    // Belt-and-suspenders: the sub-item link's aria-current must
    // reflect the active route once pathname matches.
    await waitFor(() => {
      const activeSubItems = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/reportes' && link.getAttribute('aria-current') === 'page')
      expect(activeSubItems.length).toBeGreaterThanOrEqual(1)
    })
  })

  it('R3l: no talleres nav link points to /talleres/temporadas, even for a director', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    currentPathname = '/talleres/explorar'
    currentPlatformSession = withCapabilities([
      { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      { key: 'talleres_crecimiento.director.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      { key: 'talleres_crecimiento.metrics.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
    ])

    render(<SidebarModerna />)

    // Wait for the talleres sub-menu itself to mount (Reportes is in it),
    // so the absence below is checked against a rendered sub-menu.
    await waitFor(() => {
      const subLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/reportes')
      expect(subLinks.length).toBeGreaterThanOrEqual(1)
    })
    const temporadasLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/talleres/temporadas'))
    expect(temporadasLinks).toHaveLength(0)
  })

  // ─── PR26 — talleres sub-menu must render for admins even when the
  // participant-facing feature flag is off ────────────────────────────────
  //
  // The user reported that PR25's sub-menu is invisible in production
  // even after the merge. The most likely cause is `isTalleresEnabled()`
  // returning `false` at runtime because the NEXT_PUBLIC_TALLERES_*
  // env vars are not (or not yet) set on Vercel for this deploy.
  //
  // The top-of-file mock forces the flag on for the existing PR25
  // tests, which is why those pass. We override that mock here to
  // simulate the production scenario: NO mock, NO env vars, flag off.
  //
  // The operational sub-items are gated by capability only — they must
  // render for users holding their own capability regardless of the
  // participant rollout stage. The flag gates end-user participation,
  // not the operational entry-points.
  //
  // T10 (odd/tasks/talleres-consolidar-pantallas.md) — the original
  // admin.manage + `/admin/talleres/abstracto` fixture is deleted along
  // with that screen; metrics.read + `/talleres/reportes` exercises (R3l:
  // Temporadas, the previous fixture, is hidden)
  // the identical mechanic (a capability-gated sub-item surviving an
  // off participant flag).

  it('PR26: a capability-gated sub-item renders even when the talleres participant-facing flag is off', async () => {
    // Override the global `isTalleresEnabled` mock to simulate the
    // production scenario where the flag env vars are unset.
    const flagsModule = jest.requireMock('@/lib/platform/talleres/flags') as {
      isTalleresEnabled: () => boolean
    }
    const originalIsTalleresEnabled = flagsModule.isTalleresEnabled
    flagsModule.isTalleresEnabled = () => false

    try {
      process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
      // No NEXT_PUBLIC_TALLERES_* env vars set — this is the
      // production scenario we want to reproduce.
      delete process.env.NEXT_PUBLIC_TALLERES_ENABLED
      delete process.env.NEXT_PUBLIC_TALLERES_STAGE
      delete process.env.NEXT_PUBLIC_TALLERES_KILL_SWITCH

      currentPathname = '/talleres/reportes'
      currentPlatformSession = withCapabilities([
        { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
        { key: 'talleres_crecimiento.metrics.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      ])

      render(<SidebarModerna />)

      // The talleres parent must still render (gated by capability,
      // not by the participant-facing flag). PR28: parent href is
      // `/talleres/explorar` (the participant landing); the sub-item
      // keeps its own URL `/talleres/reportes`.
      await waitFor(() => {
        const parentLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/explorar')
        expect(parentLinks.length).toBeGreaterThanOrEqual(1)
      })

      // The sub-item under the parent must also render. The
      // operational entry-point must work regardless of the
      // participant rollout stage — this is the production bug fix.
      await waitFor(() => {
        const subLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/reportes')
        expect(subLinks.length).toBeGreaterThanOrEqual(1)
      })
    } finally {
      flagsModule.isTalleresEnabled = originalIsTalleresEnabled
    }
  })

  // ─── PR27 — chevron consistency for the talleres sub-menu ─────────────────
  //
  // PR25 made the talleres sub-menu render unconditionally (no `&& isOpen`
  // guard) because the parent platform item never exposed a chevron
  // (`children?: never`), so the toggle path was unreachable. The
  // sub-menu was always visible, which broke visual consistency with
  // the static menu items ("Grupos de Vida", "Configuración") that have
  // a chevron and collapse/expand.
  //
  // PR27 restores the standard pattern: the talleres platform item
  // gets a chevron (driven by the `platform-talleres_` prefix), and
  // the sub-menu renders only when the chevron is open. The auto-expand
  // useEffect already opens the parent when the route matches, so the
  // active-route UX is preserved.
  //
  // These tests pin the three observable consequences:
  //   1. Pathname does NOT match  →  submenu collapsed (no sub-link)
  //   2. Pathname matches        →  submenu auto-expanded (sub-link visible)
  //   3. Manual chevron toggle   →  submenu toggles open/closed

  it('PR27: submenu is collapsed when pathname does not match the talleres parent', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    // Pathname is on a completely different route — auto-expand won't
    // fire for the talleres parent.
    currentPathname = '/dashboard'
    currentPlatformSession = withCapabilities([
      { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      { key: 'talleres_crecimiento.admin.manage', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
    ])

    render(<SidebarModerna />)

    // The parent entry must appear (it's gated by the capability).
    // PR28: the talleres parent is now `talleres_participation` with
    // href `/talleres/explorar`; the admin sub-item keeps the
    // wizard URL `/admin/talleres/abstracto`.
    await waitFor(() => {
      const parentLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/explorar')
      expect(parentLinks.length).toBeGreaterThanOrEqual(1)
    })

    // PR27 — the chevron button must be present (it wasn't before
    // this PR because platform items never exposed a chevron).
    const chevronButton = await waitFor(() => {
      const buttons = screen.getAllByRole('button').filter(
        (btn) => btn.getAttribute('aria-label')?.startsWith('Abrir submenú de Talleres')
      )
      expect(buttons.length).toBeGreaterThanOrEqual(1)
      return buttons[0]
    })
    expect(chevronButton).toHaveAttribute('aria-expanded', 'false')

    // The submenu container must be visually collapsed (max-h-0 +
    // opacity-0). The DOM still contains the sub-menu links (the
    // container is kept in the tree for the transition), but the
    // visible max-height is 0 — that's the source of truth for
    // "collapsed" in this UX.
    const submenuContainer = chevronButton.parentElement?.nextElementSibling as HTMLElement | null
    expect(submenuContainer).not.toBeNull()
    expect(submenuContainer).toHaveClass('max-h-0')
    expect(submenuContainer).toHaveClass('opacity-0')
  })

  it('PR27: submenu is auto-expanded when pathname matches the talleres parent', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    // PR28: the talleres parent is now `talleres_participation` with
    // href `/talleres/explorar` (the participant landing). The
    // sub-item keeps its own URL (R3l: `/talleres/reportes` — the
    // original `/admin/talleres/abstracto` fixture is deleted along
    // with that screen). The auto-expand useEffect matches the parent
    // href, so we drive the test via the parent's own URL.
    currentPathname = '/talleres/explorar'
    currentPlatformSession = withCapabilities([
      { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      { key: 'talleres_crecimiento.metrics.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
    ])

    render(<SidebarModerna />)

    // The auto-expand useEffect opens the parent's slot when the
    // route matches. The chevron must reflect the open state.
    const chevronButton = await waitFor(() => {
      const buttons = screen.getAllByRole('button').filter(
        (btn) => btn.getAttribute('aria-label')?.startsWith('Cerrar submenú de Talleres')
      )
      expect(buttons.length).toBeGreaterThanOrEqual(1)
      return buttons[0]
    })
    expect(chevronButton).toHaveAttribute('aria-expanded', 'true')

    // The submenu container must be visible. The talleres submenu uses a
    // taller cap (max-h-[1200px]) than the static submenus (max-h-[500px])
    // so a multi-capability user's full item list is never clipped by
    // overflow-hidden.
    const submenuContainer = chevronButton.parentElement?.nextElementSibling as HTMLElement | null
    expect(submenuContainer).not.toBeNull()
    expect(submenuContainer).toHaveClass('max-h-[1200px]')
    expect(submenuContainer).toHaveClass('opacity-100')

    // The talleres parent link must be in the DOM at the matching
    // URL, and the role-grouped sub-menu (which contains the
    // Reportes entry-point) must also mount — confirms the
    // sub-menu actually mounted for a metrics.read holder on the matching route.
    await waitFor(() => {
      const parentLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/explorar')
      expect(parentLinks.length).toBeGreaterThanOrEqual(1)
      const subLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/talleres/reportes')
      expect(subLinks.length).toBeGreaterThanOrEqual(1)
    })
  })

  it('PR27: chevron click toggles the talleres submenu open/closed', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    // Start on a non-matching pathname so the auto-expand does NOT
    // pre-open the parent — we want to assert pure manual toggle.
    currentPathname = '/dashboard'
    currentPlatformSession = withCapabilities([
      { key: 'talleres_crecimiento.participation.read', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
      { key: 'talleres_crecimiento.admin.manage', experience: 'talleres_crecimiento', scopeType: 'taller', scopeId: 'global', source: 'unsafe' },
    ])

    render(<SidebarModerna />)

    // Initially collapsed — chevron aria-expanded is false and the
    // container shows max-h-0 / opacity-0.
    const closedChevron = await waitFor(() => {
      const buttons = screen.getAllByRole('button').filter(
        (btn) => btn.getAttribute('aria-label')?.startsWith('Abrir submenú de Talleres')
      )
      expect(buttons.length).toBeGreaterThanOrEqual(1)
      return buttons[0]
    })
    expect(closedChevron).toHaveAttribute('aria-expanded', 'false')
    const collapsedContainer = closedChevron.parentElement?.nextElementSibling as HTMLElement | null
    expect(collapsedContainer).toHaveClass('max-h-0')

    // Click chevron → submenu opens.
    fireEvent.click(closedChevron)
    const openChevron = await waitFor(() => {
      const buttons = screen.getAllByRole('button').filter(
        (btn) => btn.getAttribute('aria-label')?.startsWith('Cerrar submenú de Talleres')
      )
      expect(buttons.length).toBeGreaterThanOrEqual(1)
      return buttons[0]
    })
    expect(openChevron).toHaveAttribute('aria-expanded', 'true')
    const openContainer = openChevron.parentElement?.nextElementSibling as HTMLElement | null
    expect(openContainer).toHaveClass('max-h-[1200px]')
    expect(openContainer).toHaveClass('opacity-100')

    // Click chevron again → submenu closes.
    fireEvent.click(openChevron)
    await waitFor(() => {
      const buttons = screen.getAllByRole('button').filter(
        (btn) => btn.getAttribute('aria-label')?.startsWith('Abrir submenú de Talleres')
      )
      expect(buttons.length).toBeGreaterThanOrEqual(1)
      expect(buttons[0]).toHaveAttribute('aria-expanded', 'false')
    })
  })
})

function withCapabilities(capabilities: PlatformSession['capabilities'], contexts: PlatformSession['contexts'] = []): PlatformSession {
  return { ...basePlatformSession, contexts, capabilities }
}

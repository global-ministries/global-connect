import { fireEvent, render, screen } from '@testing-library/react'

import { MenuInferiorMovil } from '@/components/ui/menu-inferior-movil'
import { SidebarModerna } from '@/components/ui/sidebar-moderna'
import { GruposVidaAccesoProvider } from '@/hooks/useGruposVidaAcceso'

// odd/tasks/guardian-unico.md, S8 — "Grupos de Vida" for whoever does not lead
// or direct shows only when they belong or belonged to a group, a fact the
// (auth) layout feeds through GruposVidaAccesoProvider and
// components/navegacion/use-entradas-navegacion.ts hands to the registry rule.
// Same harness as __tests__/components/sidebar-moderna-uno-a-uno.test.tsx.

let roles: string[] = ['miembro']
let pathname = '/dashboard'

jest.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}))
jest.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    usuario: { id: 'usuario-1', nombre: 'Ana', apellido: 'Pérez', foto_perfil_url: null, email: 'ana@example.com' },
    roles,
    supportCapabilities: [],
    platformSession: null,
    loading: false,
    error: null,
  }),
}))
jest.mock('@/hooks/useBranding', () => ({ useBranding: () => ({ logoLightUrl: null, logoDarkUrl: null }) }))
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ info: jest.fn() }) }))
jest.mock('@/hooks/useCampus', () => ({ useCampus: () => ({ campusActivo: null, localidadActiva: null, campusDisponibles: [], localidadesDisponibles: [], campusId: null, localidadId: null, esSuperadmin: false, loading: false, seleccionarCampus: jest.fn(), seleccionarLocalidad: jest.fn() }) }))
jest.mock('@/lib/actions/auth.actions', () => ({ logout: jest.fn() }))
jest.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: jest.fn() }) }))

const enlaceGruposVida = () => screen.queryByRole('link', { name: 'Grupos de Vida' })

beforeEach(() => {
  roles = ['miembro']
  pathname = '/dashboard'
})

describe('SidebarModerna «Grupos de Vida» (S8)', () => {
  it('hidden from a member with no group', () => {
    render(
      <GruposVidaAccesoProvider acceso={{ pertenece: false }}>
        <SidebarModerna />
      </GruposVidaAccesoProvider>,
    )
    expect(enlaceGruposVida()).not.toBeInTheDocument()
  })

  it('shown to a member who belongs or belonged to a group', () => {
    render(
      <GruposVidaAccesoProvider acceso={{ pertenece: true }}>
        <SidebarModerna />
      </GruposVidaAccesoProvider>,
    )
    expect(enlaceGruposVida()).toHaveAttribute('href', '/grupos-vida')
  })

  it('hidden outside the provider (fails closed)', () => {
    render(<SidebarModerna />)
    expect(enlaceGruposVida()).not.toBeInTheDocument()
  })

  it('unchanged for a líder without a group of their own', () => {
    roles = ['lider']
    render(
      <GruposVidaAccesoProvider acceso={{ pertenece: false }}>
        <SidebarModerna />
      </GruposVidaAccesoProvider>,
    )
    expect(enlaceGruposVida()).toHaveAttribute('href', '/grupos-vida')
  })
})

describe('phone tab bar «Grupos» (S8)', () => {
  const pestanaGrupos = () => screen.queryByRole('link', { name: /Grupos de Vida|Grupos/ })

  it('no tab for a member with no group, a tab once they belong', () => {
    const { unmount } = render(
      <GruposVidaAccesoProvider acceso={{ pertenece: false }}>
        <MenuInferiorMovil />
      </GruposVidaAccesoProvider>,
    )
    expect(pestanaGrupos()).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Más' }))
    expect(screen.queryByRole('link', { name: 'Grupos de Vida' })).not.toBeInTheDocument()
    unmount()

    render(
      <GruposVidaAccesoProvider acceso={{ pertenece: true }}>
        <MenuInferiorMovil />
      </GruposVidaAccesoProvider>,
    )
    expect(pestanaGrupos()).toHaveAttribute('href', '/grupos-vida')
  })
})

// odd/tasks/gdv-lider-miembro.md, S1: the fact reaches the menu through the same provider.
describe('SidebarModerna «Casas Anfitrionas» and «Mis solicitudes» for a real leader (S1)', () => {
  beforeEach(() => {
    roles = ['lider']
    pathname = '/grupos-vida'
  })

  it('shown to a líder with an active Líder row', () => {
    render(
      <GruposVidaAccesoProvider acceso={{ pertenece: true, lidera: true }}>
        <SidebarModerna />
      </GruposVidaAccesoProvider>,
    )
    expect(screen.getByRole('link', { name: 'Casas Anfitrionas' })).toHaveAttribute('href', '/grupos-vida/casas-anfitrionas')
    expect(screen.getByRole('link', { name: 'Mis solicitudes' })).toHaveAttribute('href', '/grupos-vida/solicitudes/mis-solicitudes')
  })

  it('hidden from a bare lider role without an active Líder row', () => {
    render(
      <GruposVidaAccesoProvider acceso={{ pertenece: true, lidera: false }}>
        <SidebarModerna />
      </GruposVidaAccesoProvider>,
    )
    expect(screen.queryByRole('link', { name: 'Casas Anfitrionas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Mis solicitudes' })).not.toBeInTheDocument()
  })
})

import { fireEvent, render, screen, within } from '@testing-library/react'

import { MenuInferiorMovil } from '@/components/ui/menu-inferior-movil'
import { SidebarModerna } from '@/components/ui/sidebar-moderna'
import { MisHijosAccesoProvider } from '@/hooks/useMisHijosAcceso'

// odd/tasks/mis-hijos-unificado.md T2, S2: «Mis hijos» in the menu only for
// whoever has linked children in Niños or Estudiantes (mis_hijos_resumen),
// fed by the (auth) layout through MisHijosAccesoProvider into the registry
// rule (lib/navegacion/registro.ts). Not a phone tab: it lives in «Más».
// Same harness as __tests__/components/sidebar-moderna-uno-a-uno.test.tsx.

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}))
jest.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    usuario: { id: 'usuario-1', nombre: 'Ana', apellido: 'Pérez', foto_perfil_url: null, email: 'ana@example.com' },
    roles: ['miembro'],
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

function hrefsDe(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('a[href]')).map((link) => link.getAttribute('href') ?? '')
}

describe('SidebarModerna «Mis hijos»', () => {
  it('shows the entry to whoever has linked children', () => {
    render(
      <MisHijosAccesoProvider tieneHijos>
        <SidebarModerna />
      </MisHijosAccesoProvider>,
    )
    expect(screen.getByRole('link', { name: 'Mis hijos' })).toHaveAttribute('href', '/perfil#mis-hijos')
  })

  it('hides it without linked children', () => {
    render(
      <MisHijosAccesoProvider tieneHijos={false}>
        <SidebarModerna />
      </MisHijosAccesoProvider>,
    )
    expect(screen.queryByRole('link', { name: 'Mis hijos' })).not.toBeInTheDocument()
  })

  it('hides it outside the provider (fails closed)', () => {
    render(<SidebarModerna />)
    expect(screen.queryByRole('link', { name: 'Mis hijos' })).not.toBeInTheDocument()
  })
})

describe('MenuInferiorMovil «Mis hijos»', () => {
  function abrirMas() {
    fireEvent.click(screen.getByRole('button', { name: 'Más' }))
    return within(screen.getByRole('dialog', { name: 'Más' }))
  }

  it('lists it in «Más» under General and keeps it out of the tab bar', () => {
    render(
      <MisHijosAccesoProvider tieneHijos>
        <MenuInferiorMovil />
      </MisHijosAccesoProvider>,
    )
    expect(hrefsDe(screen.getByRole('navigation', { name: 'Navegación inferior' }))).not.toContain('/perfil#mis-hijos')
    const general = within(abrirMas().getByRole('region', { name: 'General' }))
    expect(general.getByRole('link', { name: 'Mis hijos' })).toHaveAttribute('href', '/perfil#mis-hijos')
  })

  it('leaves it out of «Más» without linked children', () => {
    render(
      <MisHijosAccesoProvider tieneHijos={false}>
        <MenuInferiorMovil />
      </MisHijosAccesoProvider>,
    )
    expect(abrirMas().queryByRole('link', { name: 'Mis hijos' })).not.toBeInTheDocument()
  })
})

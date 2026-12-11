/**
 * odd/tasks/copiloto.md L4 (T4): the campus selector leaves the app chrome
 * until there is more than one campus in use. The phone «Más» sheet shows no
 * «Campus» group, even for a person with several campus to choose from.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { MenuInferiorMovil } from '@/components/ui/menu-inferior-movil'
import { GruposVidaAccesoProvider } from '@/hooks/useGruposVidaAcceso'

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: jest.fn() }),
}))
jest.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({ usuario: null, roles: ['admin'], supportCapabilities: [], platformSession: null, loading: false, error: null }),
}))
jest.mock('@/hooks/useBranding', () => ({ useBranding: () => ({ logoLightUrl: null, logoDarkUrl: null }) }))
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ info: jest.fn() }) }))
jest.mock('@/hooks/useCampus', () => ({
  useCampus: () => ({
    campusActivo: { id: 'c1', nombre: 'Barquisimeto' },
    localidadActiva: null,
    campusDisponibles: [
      { id: 'c1', nombre: 'Barquisimeto' },
      { id: 'c2', nombre: 'Cabudare' },
    ],
    localidadesDisponibles: [],
    campusId: 'c1',
    localidadId: null,
    esSuperadmin: true,
    loading: false,
    seleccionarCampus: jest.fn(),
    seleccionarLocalidad: jest.fn(),
  }),
}))
jest.mock('@/lib/actions/auth.actions', () => ({ logout: jest.fn() }))
jest.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: jest.fn() }) }))

describe('«Más» sin selector de campus (L4)', () => {
  it('no muestra el grupo «Campus» aunque haya varios campus', async () => {
    render(
      <GruposVidaAccesoProvider acceso={{ pertenece: true }}>
        <MenuInferiorMovil />
      </GruposVidaAccesoProvider>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Más' }))
    const mas = within(screen.getByRole('dialog', { name: 'Más' }))

    expect(mas.queryByRole('combobox', { name: 'Seleccionar campus' })).not.toBeInTheDocument()
    expect(mas.queryByText('Campus')).not.toBeInTheDocument()
    // The rest of the sheet is still there.
    expect(mas.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
  })
})

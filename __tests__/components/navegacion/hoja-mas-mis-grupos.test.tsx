import { fireEvent, render, screen, within } from '@testing-library/react'

import { paginasTalleres } from '@/components/navegacion/componer-navegacion'
import { MenuInferiorMovil } from '@/components/ui/menu-inferior-movil'
import { NinosAccesoProvider } from '@/hooks/useNinosAcceso'
import { TalleresMisGruposAccesoProvider } from '@/hooks/useTalleresMisGruposAcceso'

/**
 * «Mis grupos» of Talleres in the phone «Más» sheet (odd/tasks/talleres-rol.md
 * T4, S4): the (auth) layout counts the person's taller groups (líder or
 * voluntario) on the server and hands the fact to the menu, so the Talleres
 * block lists «Mis grupos» only for them, as the sidebar does. The sample
 * person has Niños and Dream Team tabs, so Talleres is not a tab and gets its
 * «Más» block (S10).
 */

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}))
jest.mock('@/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    usuario: { id: 'usuario-1', nombre: 'Ana', apellido: 'Pérez', foto_perfil_url: null, email: 'ana@example.com' },
    roles: ['admin'],
    supportCapabilities: [],
    platformSession: {
      personaId: 'persona-1',
      subjectAuthId: 'auth-1',
      globalRoles: [],
      contexts: [],
      capabilities: [{ key: 'dream_team.org.manage', experience: 'dream_team', scopeType: 'experience', source: 'manual' }],
    },
    loading: false,
    error: null,
  }),
}))
jest.mock('@/hooks/useCampus', () => ({
  useCampus: () => ({
    campusActivo: null,
    localidadActiva: null,
    campusDisponibles: [],
    localidadesDisponibles: [],
    campusId: null,
    localidadId: null,
    esSuperadmin: false,
    loading: false,
    seleccionarCampus: jest.fn(),
    seleccionarLocalidad: jest.fn(),
  }),
}))
jest.mock('@/lib/actions/auth.actions', () => ({ logout: jest.fn() }))
jest.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: jest.fn() }) }))

const ENTORNO = ['NEXT_PUBLIC_TALLERES_ENABLED', 'NEXT_PUBLIC_TALLERES_STAGE', 'NEXT_PUBLIC_TALLERES_KILL_SWITCH', 'NEXT_PUBLIC_DREAM_TEAM_ENABLED'] as const

beforeEach(() => {
  process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = 'true'
  process.env.NEXT_PUBLIC_TALLERES_ENABLED = 'true'
  process.env.NEXT_PUBLIC_TALLERES_STAGE = 'public'
  process.env.NEXT_PUBLIC_TALLERES_KILL_SWITCH = 'false'
})
afterAll(() => {
  for (const clave of ENTORNO) delete process.env[clave]
})

function bloqueTalleres(tieneGrupos?: boolean) {
  const barra = (
    <NinosAccesoProvider puedeOperar puedeVerSalon puedeConfigurar>
      <MenuInferiorMovil />
    </NinosAccesoProvider>
  )
  render(tieneGrupos === undefined ? barra : <TalleresMisGruposAccesoProvider tieneGrupos={tieneGrupos}>{barra}</TalleresMisGruposAccesoProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Más', hidden: true }))
  return within(screen.getByRole('region', { name: 'Talleres' }))
}

describe('«Mis grupos» en «Más» (S4)', () => {
  it('aparece en el bloque de Talleres para quien tiene grupos de taller', () => {
    expect(bloqueTalleres(true).getByRole('link', { name: 'Mis grupos' })).toHaveAttribute('href', '/talleres#mis-grupos-heading')
  })

  it('no aparece sin grupos', () => {
    const talleres = bloqueTalleres(false)
    expect(talleres.getByRole('link', { name: 'Explorar' })).toBeInTheDocument()
    expect(talleres.queryByRole('link', { name: 'Mis grupos' })).toBeNull()
  })

  it('fuera del proveedor falla cerrado: sin «Mis grupos»', () => {
    expect(bloqueTalleres().queryByRole('link', { name: 'Mis grupos' })).toBeNull()
  })
})

describe('paginasTalleres', () => {
  it('lista «Mis grupos» solo con grupos, en el grupo «Como Líder»', () => {
    expect(paginasTalleres([]).map((p) => p.label)).toEqual(['Catálogo', 'Explorar', 'Mi Recorrido'])
    expect(paginasTalleres([], true).map((p) => p.label)).toEqual(['Catálogo', 'Explorar', 'Mi Recorrido', 'Mis grupos'])
  })
})

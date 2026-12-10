/**
 * «Asistencia» under Dream Team (odd/tasks/dream-team-asistencia.md, T4, S2):
 * a child of the Dream Team group for whoever may take attendance in some
 * área (the server-fed dreamTeam.pasaAsistencia, through
 * DreamTeamAccesoProvider). A person designated without any Dream Team
 * capability gets a group with Asistencia alone, whose phone root is the
 * attendance page (they cannot open /dream-team).
 */
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'

import { useEntradasNavegacion } from '@/components/navegacion/use-entradas-navegacion'
import { DreamTeamAccesoProvider } from '@/hooks/useDreamTeamAcceso'
import type { PlatformSession } from '@/lib/platform/session/types'

let currentSession: PlatformSession | null = null

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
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

const envOriginal = { ...process.env }

function dreamTeam(pasaAsistencia: boolean) {
  const envoltura = ({ children }: { children: ReactNode }) => (
    <DreamTeamAccesoProvider puedeRegistrar={false} pasaAsistencia={pasaAsistencia}>
      {children}
    </DreamTeamAccesoProvider>
  )
  const { result } = renderHook(() => useEntradasNavegacion(), { wrapper: envoltura })
  return result.current.principales.find((e) => e.id === 'dream-team') ?? null
}

beforeEach(() => {
  currentSession = base
  process.env = { ...envOriginal, NEXT_PUBLIC_DREAM_TEAM_ENABLED: 'true' }
})
afterAll(() => {
  process.env = envOriginal
})

describe('Dream Team › Asistencia in the menu', () => {
  it('a coordinator who takes attendance gets Asistencia after Mi equipo', () => {
    currentSession = coordinador
    const grupo = dreamTeam(true)
    expect(grupo?.children?.map((h) => [h.id, h.label, h.href])).toEqual([
      ['dt-mi-equipo', 'Mi equipo', '/dream-team/mi-equipo'],
      ['dt-asistencia', 'Asistencia', '/dream-team/asistencia'],
    ])
    expect(grupo?.hrefRaiz).toBe('/dream-team')
  })

  it('someone only designated gets a Dream Team group with Asistencia alone, rooted at the attendance page', () => {
    const grupo = dreamTeam(true)
    expect(grupo?.children?.map((h) => h.href)).toEqual(['/dream-team/asistencia'])
    expect(grupo?.href).toBe('/dream-team/asistencia')
    expect(grupo?.hrefRaiz).toBe('/dream-team/asistencia')
  })

  it('no Asistencia without the fact', () => {
    currentSession = coordinador
    expect(dreamTeam(false)?.children?.map((h) => h.id)).toEqual(['dt-mi-equipo'])
    currentSession = base
    expect(dreamTeam(false)).toBeNull()
  })

  it('nothing with Dream Team off', () => {
    process.env = { ...envOriginal, NEXT_PUBLIC_DREAM_TEAM_ENABLED: 'false' }
    expect(dreamTeam(true)).toBeNull()
  })
})

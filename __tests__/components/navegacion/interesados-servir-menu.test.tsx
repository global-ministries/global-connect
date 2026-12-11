/**
 * «Interesados en servir» under Dream Team (odd/tasks/recien-llegados.md, T4,
 * S5): a child of the Dream Team group for whoever handles «Quiero servir»
 * requests (the server-fed dreamTeam.atiendeInteresServir, through
 * DreamTeamAccesoProvider). A DPS / Estudiantes / Niños leader without any
 * other Dream Team page gets a group with it alone, rooted at the inbox (they
 * cannot open /dream-team).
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

function dreamTeam({ atiendeInteresServir, pasaAsistencia = false }: { atiendeInteresServir: boolean; pasaAsistencia?: boolean }) {
  const envoltura = ({ children }: { children: ReactNode }) => (
    <DreamTeamAccesoProvider puedeRegistrar={false} pasaAsistencia={pasaAsistencia} atiendeInteresServir={atiendeInteresServir}>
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

describe('Dream Team › Interesados en servir in the menu', () => {
  it('goes last, after Mi equipo and Asistencia', () => {
    currentSession = coordinador
    expect(dreamTeam({ atiendeInteresServir: true, pasaAsistencia: true })?.children?.map((h) => [h.id, h.label, h.href])).toEqual([
      ['dt-mi-equipo', 'Mi equipo', '/dream-team/mi-equipo'],
      ['dt-asistencia', 'Asistencia', '/dream-team/asistencia'],
      ['dt-interesados', 'Interesados en servir', '/dream-team/interesados'],
    ])
  })

  it('a ministry leader with no other Dream Team page gets a group with it alone, rooted at the inbox', () => {
    const grupo = dreamTeam({ atiendeInteresServir: true })
    expect(grupo?.children?.map((h) => h.href)).toEqual(['/dream-team/interesados'])
    expect(grupo?.href).toBe('/dream-team/interesados')
    expect(grupo?.hrefRaiz).toBe('/dream-team/interesados')
  })

  it('no entry without the fact, and nothing with Dream Team off', () => {
    currentSession = coordinador
    expect(dreamTeam({ atiendeInteresServir: false })?.children?.map((h) => h.id)).toEqual(['dt-mi-equipo'])
    currentSession = base
    expect(dreamTeam({ atiendeInteresServir: false })).toBeNull()
    process.env = { ...envOriginal, NEXT_PUBLIC_DREAM_TEAM_ENABLED: 'false' }
    expect(dreamTeam({ atiendeInteresServir: true })).toBeNull()
  })
})

/**
 * @jest-environment node
 *
 * GET /api/dream-team/pendientes (odd/tasks/dream-team-pendientes-director.md, T4):
 * the count of the menu badge, read by the client after mount so the (auth)
 * layout never waits for dream_team_pendientes_resumen(). Since
 * odd/tasks/mi-servicio-dream-team.md S5 the count is urgentes + por activar,
 * as Inicio's. Same gate as the page; `pendientes: null` when the summary
 * cannot be read.
 */
const isDreamTeamEnabled = jest.fn(() => true)
const requireDreamTeamSession = jest.fn()
const hasDreamTeamPendientesAccess = jest.fn(() => true)
jest.mock('@/lib/platform/dream-team/route-access', () => ({
  isDreamTeamEnabled: () => isDreamTeamEnabled(),
  requireDreamTeamSession: () => requireDreamTeamSession(),
  hasDreamTeamPendientesAccess: () => hasDreamTeamPendientesAccess(),
}))
let puedeRegistrar = false
jest.mock('@/lib/platform/dream-team/ficha-persona', () => ({
  puedeRegistrarParaNavegacion: async () => puedeRegistrar,
}))
const rpc = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc }) }))

import { GET } from '@/app/api/dream-team/pendientes/route'

beforeEach(() => {
  jest.clearAllMocks()
  isDreamTeamEnabled.mockReturnValue(true)
  requireDreamTeamSession.mockResolvedValue({ personaId: 'yo', globalRoles: [], capabilities: [] })
  hasDreamTeamPendientesAccess.mockReturnValue(true)
  puedeRegistrar = false
  rpc.mockResolvedValue({ data: [{ urgentes: 9, por_activar: 4, sin_turno: 6, personas_total: 3 }], error: null })
})

describe('GET /api/dream-team/pendientes', () => {
  it('answers the urgentes + por activar of the caller (S5)', async () => {
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ pendientes: 13 })
    expect(rpc).toHaveBeenCalledWith('dream_team_pendientes_resumen', undefined)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  // odd/tasks/dream-team-asistencia.md S6: plus the uncovered turnos of the next 7 days, as Inicio. The polled route
  // reads only their count (dream_team_cobertura_urgentes, L8 d), never the full coverage.
  it('adds the count of dream_team_cobertura_urgentes without reading dream_team_cobertura_resumen', async () => {
    rpc.mockImplementation(async (nombre: string) =>
      nombre === 'dream_team_cobertura_urgentes'
        ? { data: 2, error: null }
        : { data: [{ urgentes: 9, por_activar: 4, sin_turno: 6, personas_total: 3 }], error: null },
    )
    expect(await (await GET()).json()).toEqual({ pendientes: 15 })
    expect(rpc).toHaveBeenCalledWith('dream_team_cobertura_urgentes', undefined)
    expect(rpc.mock.calls.map(([nombre]) => nombre)).not.toContain('dream_team_cobertura_resumen')
  })

  it('answers null when the summary cannot be read', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000' } })
    expect(await (await GET()).json()).toEqual({ pendientes: null })
  })

  it('is 404 with Dream Team off and 401 without a session', async () => {
    isDreamTeamEnabled.mockReturnValue(false)
    expect((await GET()).status).toBe(404)
    isDreamTeamEnabled.mockReturnValue(true)
    requireDreamTeamSession.mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
  })

  it('is 403 without team authority, unless the caller registers people', async () => {
    hasDreamTeamPendientesAccess.mockReturnValue(false)
    expect((await GET()).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
    puedeRegistrar = true
    expect((await GET()).status).toBe(200)
  })
})

/**
 * /dps (the root of the "DPS" menu section, odd/tasks/dps-asistencia-pco.md,
 * T9, L29; T10): planners open the plan, whoever passes attendance opens the
 * attendance, everyone else who sees DPS the plan. Who sees DPS is the rule
 * of /dps (dps.ver), asked of exigirAcceso (odd/tasks/guardian-unico.md, S2);
 * the facts (dps_puede_ver / dps_puede_planificar and the session's
 * coordinate / direct grants) are the credentials it returns.
 */
jest.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`)
  },
}))

const exigirAcceso = jest.fn()
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))

import DpsPage from '@/app/(auth)/dps/page'

const credenciales = (ver: boolean, planificar: boolean, capacidades: string[] = []) => ({
  roles: [],
  supportCapabilities: [],
  dps: { ver, planificar },
  platformSession: {
    personaId: 'p1',
    subjectAuthId: 'u1',
    globalRoles: [],
    contexts: [],
    capabilities: capacidades.map((key) => ({ key, experience: 'dream_team', scopeType: 'equipo', scopeId: 'e1', source: 'grant' })),
  },
})

beforeEach(() => {
  jest.clearAllMocks()
})

describe('/dps', () => {
  it('opens the plan for a planner', async () => {
    exigirAcceso.mockResolvedValue(credenciales(true, true))
    await expect(DpsPage()).rejects.toThrow('NEXT_REDIRECT:/dps/plan')
    expect(exigirAcceso).toHaveBeenCalledWith('/dps')
  })

  it('opens the attendance for a DPS coordinator or director', async () => {
    exigirAcceso.mockResolvedValue(credenciales(true, false, ['dream_team.coordinate']))
    await expect(DpsPage()).rejects.toThrow('NEXT_REDIRECT:/dps/asistencia')
    exigirAcceso.mockResolvedValue(credenciales(true, false, ['dream_team.direct']))
    await expect(DpsPage()).rejects.toThrow('NEXT_REDIRECT:/dps/asistencia')
  })

  it('opens the plan for a plain DPS servidor', async () => {
    exigirAcceso.mockResolvedValue(credenciales(true, false))
    await expect(DpsPage()).rejects.toThrow('NEXT_REDIRECT:/dps/plan')
  })

  it('leaves through the guard for whoever does not see DPS or has no session', async () => {
    exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT:/dashboard?sin-acceso=1'))
    await expect(DpsPage()).rejects.toThrow('NEXT_REDIRECT:/dashboard?sin-acceso=1')
    exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT:/'))
    await expect(DpsPage()).rejects.toThrow(/^NEXT_REDIRECT:\/$/)
  })
})

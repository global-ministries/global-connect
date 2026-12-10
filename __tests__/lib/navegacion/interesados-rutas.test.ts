/**
 * The recién llegados screens in the registry (odd/tasks/recien-llegados.md
 * T4; S3-S5):
 *   - /grupos-vida/interesados: dirección (admin, pastor, director general)
 *     and the director de etapa (who sees only the funnel), as a child of
 *     Grupos de Vida.
 *   - /dream-team/interesados: whoever handles «Quiero servir» requests (the
 *     Dream Team director or a DPS / Estudiantes / Niños leader, the server
 *     fact dreamTeam.atiendeInteresServir), never under /dream-team's Mi
 *     equipo rule, and never with Dream Team off.
 */
import { ENTRADAS_NAVEGACION, filtrarVisibles, permiteRegla, reglaDeRuta, type CredencialesAcceso } from '@/lib/navegacion/registro'
import type { PlatformSession } from '@/lib/platform/session/types'

const sinHechos: CredencialesAcceso = {
  roles: [],
  supportCapabilities: [],
  platformSession: null,
  ninos: { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false },
  estudiantes: { grupos: 0, lidera: false, vivo: false, gestiona: false },
  unoAUno: { lidera: false, supervisa: false, participa: false },
  dps: { ver: false, planificar: false },
  dreamTeam: { habilitado: true, puedeRegistrar: false, tieneServicio: false },
  gruposVida: { pertenece: false },
  misHijos: false,
}
const con = (cambios: Partial<CredencialesAcceso>): CredencialesAcceso => ({ ...sinHechos, ...cambios })
const permite = (ruta: string, c: CredencialesAcceso) => {
  const regla = reglaDeRuta(ruta)
  return regla !== null && permiteRegla(regla, c)
}
const sesion = (capacidades: string[]): PlatformSession => ({
  personaId: 'p-1',
  subjectAuthId: 'auth-1',
  globalRoles: [],
  contexts: [],
  capabilities: capacidades.map((key) => ({ key, experience: 'x', scopeType: 'experience', source: 'legacy' })) as PlatformSession['capabilities'],
})
const hijasGruposVida = (c: CredencialesAcceso) =>
  filtrarVisibles(ENTRADAS_NAVEGACION, c)
    .find((e) => e.id === 'grupos-vida')
    ?.children?.map((h) => [h.id, h.label, h.href])

describe('/grupos-vida/interesados (S3, S4)', () => {
  it('has its own rule, not one group\'s page', () => {
    expect(reglaDeRuta('/grupos-vida/interesados')).toMatchObject({ id: 'gv-interesados', roles: ['admin', 'pastor', 'director-general', 'director-etapa'] })
  })

  it.each(['admin', 'pastor', 'director-general', 'director-etapa'])('opens for %s', (rol) => {
    expect(permite('/grupos-vida/interesados', con({ roles: [rol] }))).toBe(true)
  })

  it.each([[['lider']], [['miembro']], [[]]])('is closed to roles %p, a real leader of a group included', (roles) => {
    expect(permite('/grupos-vida/interesados', con({ roles, gruposVida: { pertenece: true, lidera: true } }))).toBe(false)
  })

  it('is a Grupos de Vida child after Solicitudes for dirección and the director de etapa', () => {
    expect(hijasGruposVida(con({ roles: ['director-general'] }))).toEqual(
      expect.arrayContaining([['gv-interesados', 'Interesados', '/grupos-vida/interesados']]),
    )
    const ids = (hijasGruposVida(con({ roles: ['director-general'] })) ?? []).map(([id]) => id)
    expect(ids.indexOf('gv-interesados')).toBe(ids.indexOf('gv-solicitudes') + 1)
    expect((hijasGruposVida(con({ roles: ['director-etapa'] })) ?? []).map(([id]) => id)).toContain('gv-interesados')
    expect((hijasGruposVida(con({ roles: ['lider'], gruposVida: { pertenece: true, lidera: true } })) ?? []).map(([id]) => id)).not.toContain('gv-interesados')
  })
})

describe('/dream-team/interesados (S5)', () => {
  const atiende = (habilitado = true) => con({ dreamTeam: { habilitado, puedeRegistrar: false, tieneServicio: false, atiendeInteresServir: true } })

  it('has its own rule, not Mi equipo\'s', () => {
    expect(reglaDeRuta('/dream-team/interesados')).toMatchObject({ id: 'dt-interesados', acceso: ['dreamTeam.interesServir'] })
  })

  it('opens for whoever handles the requests, without any other Dream Team page', () => {
    expect(permite('/dream-team/interesados', atiende())).toBe(true)
    expect(permite('/dream-team/mi-equipo', atiende())).toBe(false)
  })

  it('is closed without the fact (Mi equipo alone included) and with Dream Team off', () => {
    expect(permite('/dream-team/interesados', sinHechos)).toBe(false)
    expect(permite('/dream-team/interesados', con({ platformSession: sesion(['dream_team.direct']) }))).toBe(false)
    expect(permite('/dream-team/interesados', atiende(false))).toBe(false)
  })
})

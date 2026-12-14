/**
 * «Semanas sin Grupos de Vida» in the registry (odd/tasks/recesos-y-temporadas.md
 * T4, S3): the route is open to any session because recesos_listar('grupos_vida')
 * decides on the page (admin, pastor, the Dirección de GdV, director general and
 * director de etapa); the menu entry shows to the roles among them, never to a
 * leader or a member.
 */
import { ENTRADAS_NAVEGACION, filtrarVisibles, reglaDeRuta, type CredencialesAcceso } from '@/lib/navegacion/registro'

const RUTA = '/grupos-vida/configuracion/recesos'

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
const hijasGruposVida = (roles: string[], gruposVida = sinHechos.gruposVida) =>
  filtrarVisibles(ENTRADAS_NAVEGACION, { ...sinHechos, roles, gruposVida })
    .find((e) => e.id === 'grupos-vida')
    ?.children?.map((h) => h.id) ?? []

describe(RUTA, () => {
  it('has its own rule, below Configuración\'s admin/pastor rule, that the page decides', () => {
    expect(reglaDeRuta(RUTA)).toEqual({ id: 'gv-recesos' })
    expect(reglaDeRuta('/grupos-vida/configuracion')).toMatchObject({ id: 'gv-config', roles: ['admin', 'pastor'] })
  })

  it.each(['admin', 'pastor', 'director-general', 'director-etapa'])('the menu shows it to %s, before Configuración', (rol) => {
    const hijas = hijasGruposVida([rol])
    expect(hijas).toContain('gv-recesos')
    if (hijas.includes('gv-config')) expect(hijas.indexOf('gv-recesos')).toBe(hijas.indexOf('gv-config') - 1)
  })

  it('a leader or a member does not see it', () => {
    expect(hijasGruposVida(['lider'], { pertenece: true, lidera: true })).not.toContain('gv-recesos')
    expect(hijasGruposVida(['miembro'], { pertenece: true })).not.toContain('gv-recesos')
  })

  it('is named as its page', () => {
    const entrada = ENTRADAS_NAVEGACION.find((e) => e.id === 'grupos-vida')?.children?.find((h) => h.id === 'gv-recesos')
    expect(entrada).toMatchObject({ label: 'Semanas sin Grupos de Vida', href: RUTA })
  })
})

/**
 * «Domingos sin servicio» (T3, S2): the same screen on a route the Dream Team, Niños and Estudiantes directors
 * reach without Grupos de Vida's configuración. The route is open (recesos_listar decides per ámbito); the menu
 * entry shows to whoever holds a Dream Team direction capability (the grants copiloto_equipos_dirigidos reads).
 */
describe('/configuracion/recesos', () => {
  const NEUTRA = '/configuracion/recesos'
  const conCapacidad = (key: string, scopeId?: string): CredencialesAcceso => ({
    ...sinHechos,
    platformSession: {
      personaId: 'p-1',
      subjectAuthId: 'auth-1',
      globalRoles: [],
      contexts: [],
      capabilities: [{ key, experience: 'dream_team', scopeType: 'equipo', ...(scopeId && { scopeId }), source: 'dream-team' }],
    },
  })
  const visibles = (credenciales: CredencialesAcceso) => filtrarVisibles(ENTRADAS_NAVEGACION, credenciales).map((e) => e.id)

  it('has its own open rule, below Configuración General\'s admin/pastor rule, that the page decides', () => {
    expect(reglaDeRuta(NEUTRA)).toEqual({ id: 'recesos' })
    expect(reglaDeRuta('/configuracion')).toMatchObject({ id: 'config-general', roles: ['admin', 'pastor'] })
  })

  it.each([
    ['dream_team.direct', 'eq-1'],
    ['dream_team.director.coordinate', 'eq-1'],
    ['dream_team.org.manage', undefined],
  ])('the menu shows «Domingos sin servicio» to a director (%s)', (key, scopeId) => {
    expect(visibles(conCapacidad(key, scopeId))).toContain('recesos')
  })

  it('a server, a coordinator or a member without a direction capability does not see it', () => {
    expect(visibles(conCapacidad('dream_team.coordinate', 'eq-1'))).not.toContain('recesos')
    expect(visibles({ ...sinHechos, roles: ['miembro'] })).not.toContain('recesos')
    expect(visibles({ ...sinHechos, roles: ['director-etapa'] })).not.toContain('recesos')
  })

  // odd/tasks/pendientes-tecnicos.md T3, S4: like every other dreamTeam.* key, only with Dream Team on.
  it('a director does not see it while Dream Team is off', () => {
    const director = conCapacidad('dream_team.direct', 'eq-1')
    expect(visibles({ ...director, dreamTeam: { ...director.dreamTeam, habilitado: false } })).not.toContain('recesos')
  })

  it('is named as its page', () => {
    expect(ENTRADAS_NAVEGACION.find((e) => e.id === 'recesos')).toMatchObject({ label: 'Domingos sin servicio', href: NEUTRA, seccion: 'administracion' })
  })
})

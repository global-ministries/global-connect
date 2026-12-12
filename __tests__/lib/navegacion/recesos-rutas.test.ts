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

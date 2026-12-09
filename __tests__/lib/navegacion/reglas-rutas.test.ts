/**
 * Route rules of the registry (odd/tasks/guardian-unico.md, S1, S2): every
 * protected route resolves to one rule by its longest matching prefix, and the
 * rule decides with the same credentials the menu reads.
 */
import {
  ENTRADAS_NAVEGACION,
  REGLAS_RUTAS,
  RUTAS_ABIERTAS,
  permiteRegla,
  reglaDeRuta,
  type CredencialesAcceso,
} from '@/lib/navegacion/registro'
import type { PlatformSession } from '@/lib/platform/session/types'

const sinHechos: CredencialesAcceso = {
  roles: [],
  supportCapabilities: [],
  platformSession: null,
  ninos: { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false },
  estudiantes: { grupos: 0, lidera: false, vivo: false, gestiona: false },
  unoAUno: { lidera: false, supervisa: false, participa: false },
  dps: { ver: false, planificar: false },
  dreamTeam: { habilitado: true, puedeRegistrar: false },
  misHijos: false,
}

const con = (cambios: Partial<CredencialesAcceso>): CredencialesAcceso => ({ ...sinHechos, ...cambios })

const sesion = (capacidades: string[], globalRoles: string[] = []): PlatformSession => ({
  personaId: 'p-1',
  subjectAuthId: 'auth-1',
  globalRoles,
  contexts: [],
  capabilities: capacidades.map((key) => ({ key, experience: 'x', scopeType: 'experience', source: 'legacy' })) as PlatformSession['capabilities'],
})

const permite = (ruta: string, credenciales: Parameters<typeof permiteRegla>[1]) => {
  const regla = reglaDeRuta(ruta)
  return regla !== null && permiteRegla(regla, credenciales)
}

describe('reglaDeRuta', () => {
  it('opens the routes listed as open to any session, and the routes below them', () => {
    expect(RUTAS_ABIERTAS).toEqual(expect.arrayContaining(['/dashboard', '/perfil', '/ayuda', '/actualizaciones']))
    for (const ruta of ['/dashboard', '/perfil', '/ayuda', '/ayuda/tickets/123', '/ayuda/reportar', '/actualizaciones']) {
      expect(permite(ruta, sinHechos)).toBe(true)
    }
  })

  it('picks the longest matching prefix: /ayuda is open, /ayuda/admin needs a support capability', () => {
    expect(permite('/ayuda/admin', sinHechos)).toBe(false)
    expect(permite('/ayuda/admin', con({ supportCapabilities: ['support.view'] }))).toBe(true)
  })

  it('matches whole segments only and ignores the query string', () => {
    expect(reglaDeRuta('/usersx')).toBeNull()
    expect(reglaDeRuta('/users?q=ana')?.id).toBe('usuarios')
    expect(reglaDeRuta('/users/123/edit')?.id).toBe('usuarios')
  })

  it('fails closed: a route with no rule has none', () => {
    expect(reglaDeRuta('/no-existe')).toBeNull()
    expect(reglaDeRuta('/')).toBeNull()
  })

  it('a [param] segment matches any one segment, and a literal segment wins over it', () => {
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas/c-1')?.id).toBe('gv-casa-registro')
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas/c-1/editar')?.id).toBe('gv-casa-registro')
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas/revision')?.id).toBe('gv-casas')
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas')?.id).toBe('gv-casas')
  })

  it('declares each route once across the registry, the rules and the open list', () => {
    const todas = [
      ...ENTRADAS_NAVEGACION.flatMap((e) => [e, ...(e.children ?? [])]).flatMap((e) => e.rutas ?? []),
      ...REGLAS_RUTAS.flatMap((r) => r.rutas),
      ...RUTAS_ABIERTAS,
    ]
    expect(new Set(todas).size).toBe(todas.length)
  })
})

describe('permiteRegla', () => {
  it('Configuración: admin and pastor; a director general is denied (S6 page rule)', () => {
    expect(permite('/configuracion', con({ roles: ['admin'] }))).toBe(true)
    expect(permite('/configuracion', con({ roles: ['pastor'] }))).toBe(true)
    expect(permite('/configuracion', con({ roles: ['director-general'] }))).toBe(false)
    expect(permite('/configuracion/grupos-vida', con({ roles: ['director-general'] }))).toBe(false)
  })

  it('Configuración de soporte: a high role and support.manage, both', () => {
    expect(permite('/configuracion/soporte', con({ roles: ['director-general'], supportCapabilities: ['support.manage'] }))).toBe(true)
    expect(permite('/configuracion/soporte', con({ roles: ['admin'] }))).toBe(false)
    expect(permite('/configuracion/soporte', con({ roles: ['lider'], supportCapabilities: ['support.manage'] }))).toBe(false)
  })

  it('the old directores-generales route follows Directores', () => {
    expect(permite('/configuracion/directores-generales', con({ roles: ['director-general'] }))).toBe(true)
    expect(permite('/configuracion/directores-generales', con({ roles: ['director-etapa'] }))).toBe(false)
  })

  it('named keys read the RPC facts: Niños', () => {
    const ninos = (cambios: Partial<CredencialesAcceso['ninos']>) => con({ ninos: { ...sinHechos.ninos, ...cambios } })
    expect(permite('/ninos/checkin', ninos({ puedeOperar: true }))).toBe(true)
    expect(permite('/ninos/checkin', ninos({ puedeConfigurar: true }))).toBe(false)
    expect(permite('/ninos/salones', ninos({ puedeConfigurar: true }))).toBe(true)
    expect(permite('/ninos/salon', ninos({ puedeVerSalon: true }))).toBe(true)
    expect(permite('/ninos/salon', ninos({ puedeOperar: true }))).toBe(false)
    expect(permite('/ninos/reportes', ninos({ puedeMarcarVoluntarios: true }))).toBe(true)
    expect(permite('/ninos/voluntarios', ninos({ puedeConfigurar: true }))).toBe(false)
  })

  it('named keys read the RPC facts: Estudiantes, DPS and Mis 1 a 1', () => {
    const estudiantes = (cambios: Partial<CredencialesAcceso['estudiantes']>) => con({ estudiantes: { ...sinHechos.estudiantes, ...cambios } })
    expect(permite('/estudiantes', estudiantes({ grupos: 1 }))).toBe(true)
    expect(permite('/estudiantes/grupos', estudiantes({ grupos: 1 }))).toBe(false)
    expect(permite('/estudiantes/grupos/g-1', estudiantes({ grupos: 1 }))).toBe(true)
    expect(permite('/estudiantes/reportes', estudiantes({ vivo: true }))).toBe(true)
    expect(permite('/estudiantes/voluntarios', estudiantes({ voluntarios: true }))).toBe(true)
    expect(permite('/estudiantes/voluntarios', estudiantes({ gestiona: true }))).toBe(false)
    // The director's inbox of parents' requests (odd/tasks/mis-hijos-unificado.md T2b, S3): Estudiantes management only.
    expect(reglaDeRuta('/estudiantes/solicitudes-padres')?.id).toBe('estudiantes-grupos')
    expect(permite('/estudiantes/solicitudes-padres', estudiantes({ gestiona: true }))).toBe(true)
    expect(permite('/estudiantes/solicitudes-padres', estudiantes({ grupos: 1, lidera: true, vivo: true, reportes: true, voluntarios: true }))).toBe(false)

    expect(permite('/dps/plan', con({ dps: { ver: true, planificar: false } }))).toBe(true)
    expect(permite('/dps/configuracion', con({ dps: { ver: true, planificar: false } }))).toBe(false)
    expect(permite('/dps/asistencia', con({ dps: { ver: true, planificar: false } }))).toBe(false)
    expect(permite('/dps/asistencia', con({ dps: { ver: true, planificar: false }, platformSession: sesion(['dream_team.coordinate']) }))).toBe(true)

    expect(permite('/mis-uno-a-uno', sinHechos)).toBe(false)
    expect(permite('/mis-uno-a-uno', con({ unoAUno: { lidera: false, supervisa: false, participa: true } }))).toBe(true)
  })

  // odd/tasks/mis-hijos-unificado.md S2, S3: the Mis hijos tab lives in /perfil, open with or without children;
  // the parents' requests inbox is Estudiantes management, never a group leader's.
  it('Mis hijos: /perfil stays open; the inbox is estudiantes-grupos and refuses a leader', () => {
    expect(permite('/perfil', con({ misHijos: false }))).toBe(true)
    expect(permite('/perfil', con({ misHijos: true }))).toBe(true)
    expect(reglaDeRuta('/estudiantes/solicitudes-padres')?.id).toBe('estudiantes-grupos')
    expect(permite('/estudiantes/solicitudes-padres', con({ estudiantes: { ...sinHechos.estudiantes, grupos: 1 } }))).toBe(false)
  })

  it('named keys read the session capabilities: Dream Team and Talleres', () => {
    expect(permite('/admin/dream-team/servidores', con({ platformSession: sesion(['dream_team.direct']) }))).toBe(true)
    expect(permite('/admin/dream-team/servidores', con({ platformSession: sesion([], ['director-general']) }))).toBe(false)
    expect(permite('/dream-team/mi-equipo', con({ platformSession: sesion([], ['director-general']) }))).toBe(true)
    expect(permite('/dream-team/mi-equipo', con({ dreamTeam: { habilitado: true, puedeRegistrar: true } }))).toBe(true)
    expect(permite('/dream-team/mi-equipo', con({ platformSession: sesion(['dream_team.direct']), dreamTeam: { habilitado: false, puedeRegistrar: false } }))).toBe(false)
    expect(permite('/dream-team/pendientes', con({ platformSession: sesion([], ['director-general']) }))).toBe(false)

    expect(permite('/talleres', sinHechos)).toBe(true)
    expect(permite('/talleres/reportes', sinHechos)).toBe(false)
    expect(permite('/talleres/pendientes', con({ platformSession: sesion(['talleres_crecimiento.metrics.read']) }))).toBe(true)
  })

  // odd/tasks/talleres-rol.md S5 (T5): one Pendientes for Dream Team and Talleres. /pendientes admits exactly the
  // union of the two audiences; each section keeps its own audience.
  describe('Pendientes unificado', () => {
    const soloDreamTeam = con({ platformSession: sesion(['dream_team.coordinate']) })
    const soloRegistra = con({ dreamTeam: { habilitado: true, puedeRegistrar: true } })
    const soloTalleres = con({ platformSession: sesion(['talleres_crecimiento.metrics.read']) })
    const ambos = con({ platformSession: sesion(['dream_team.coordinate', 'talleres_crecimiento.metrics.read']) })

    it('/pendientes admits a Dream Team coordinator, whoever registers people, a Talleres coordinator and both', () => {
      expect(reglaDeRuta('/pendientes')?.id).toBe('pendientes')
      for (const credenciales of [soloDreamTeam, soloRegistra, soloTalleres, ambos]) {
        expect(permite('/pendientes', credenciales)).toBe(true)
      }
    })

    it('/pendientes refuses whoever has neither audience: no facts, a Grupos de Vida director, Dream Team off', () => {
      expect(permite('/pendientes', sinHechos)).toBe(false)
      expect(permite('/pendientes', con({ platformSession: sesion([], ['director-general']) }))).toBe(false)
      expect(permite('/pendientes', con({ platformSession: sesion(['dream_team.coordinate']), dreamTeam: { habilitado: false, puedeRegistrar: true } }))).toBe(false)
    })

    it('each section keeps its own audience, never widened', () => {
      expect(reglaDeRuta('/pendientes/dream-team')?.id).toBe('dt-pendientes')
      expect(reglaDeRuta('/pendientes/talleres')?.id).toBe('talleres-metricas')
      expect(permite('/pendientes/dream-team', soloDreamTeam)).toBe(true)
      expect(permite('/pendientes/dream-team', soloRegistra)).toBe(true)
      expect(permite('/pendientes/dream-team', soloTalleres)).toBe(false)
      expect(permite('/pendientes/talleres', soloTalleres)).toBe(true)
      expect(permite('/pendientes/talleres', soloDreamTeam)).toBe(false)
      expect(permite('/pendientes/talleres', soloRegistra)).toBe(false)
      expect(permite('/pendientes/dream-team', ambos)).toBe(true)
      expect(permite('/pendientes/talleres', ambos)).toBe(true)
    })

    it('the old routes keep their rules (they only redirect)', () => {
      expect(reglaDeRuta('/dream-team/pendientes')?.id).toBe('dt-pendientes')
      expect(reglaDeRuta('/talleres/pendientes')?.id).toBe('talleres-metricas')
    })
  })

  it('a rule with a named key is closed when the credentials do not carry that fact', () => {
    expect(permite('/ninos/checkin', { roles: ['admin'], supportCapabilities: [] })).toBe(false)
  })
})

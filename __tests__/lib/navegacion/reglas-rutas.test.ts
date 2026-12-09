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
  permiteRuta,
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
    expect(reglaDeRuta('/users/create')?.id).toBe('usuarios')
    expect(reglaDeRuta('/users/123/edit')?.id).toBe('usuario-ficha')
  })

  it('fails closed: a route with no rule has none', () => {
    expect(reglaDeRuta('/no-existe')).toBeNull()
    expect(reglaDeRuta('/')).toBeNull()
  })

  it('a [param] segment matches any one segment, and a literal segment wins over it', () => {
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas/c-1')?.id).toBe('gv-casa-registro')
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas/c-1/editar')?.id).toBe('gv-casa-registro')
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas/revision')?.id).toBe('gv-casas')
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas/asignar')?.id).toBe('gv-casas-asignar')
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas')?.id).toBe('gv-casas-lista')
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

    expect(permite('/dps/plan', con({ dps: { ver: true, planificar: false } }))).toBe(true)
    expect(permite('/dps/configuracion', con({ dps: { ver: true, planificar: false } }))).toBe(false)
    expect(permite('/dps/asistencia', con({ dps: { ver: true, planificar: false } }))).toBe(false)
    expect(permite('/dps/asistencia', con({ dps: { ver: true, planificar: false }, platformSession: sesion(['dream_team.coordinate']) }))).toBe(true)

    expect(permite('/mis-uno-a-uno', sinHechos)).toBe(false)
    expect(permite('/mis-uno-a-uno', con({ unoAUno: { lidera: false, supervisa: false, participa: true } }))).toBe(true)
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

  it('a rule with a named key is closed when the credentials do not carry that fact', () => {
    expect(permite('/ninos/checkin', { roles: ['admin'], supportCapabilities: [] })).toBe(false)
  })
})

/** Grupos de Vida, Usuarios and Notas de líderes (odd/tasks/guardian-unico.md, T2: S6, S7). */
describe('area A rules', () => {
  const miembro = con({ roles: ['miembro'] })
  const lider = con({ roles: ['lider'] })
  const etapa = con({ roles: ['director-etapa'] })
  const general = con({ roles: ['director-general'] })

  it('S7: /users and /users/create only for the roles that see Usuarios in the menu', () => {
    for (const ruta of ['/users', '/users/create']) {
      expect(permite(ruta, miembro)).toBe(false)
      for (const rol of ['admin', 'pastor', 'director-general', 'director-etapa', 'lider']) {
        expect(permite(ruta, con({ roles: [rol] }))).toBe(true)
      }
    }
  })

  it('one person\'s ficha is open to any session: the page checks that person (welcome flow, Mi familia)', () => {
    for (const ruta of ['/users/u-1', '/users/u-1/edit', '/users/u-1/asistencia']) {
      expect(permite(ruta, miembro)).toBe(true)
    }
  })

  it('Casas anfitrionas: the list is open (the RPC lists only visible casas), asignar adds the líder, revision does not', () => {
    expect(permite('/grupos-vida/casas-anfitrionas', miembro)).toBe(true)
    expect(permite('/grupos-vida/casas-anfitrionas/asignar', lider)).toBe(true)
    expect(permite('/grupos-vida/casas-anfitrionas/asignar', miembro)).toBe(false)
    expect(permite('/grupos-vida/casas-anfitrionas/revision', lider)).toBe(false)
    expect(permite('/grupos-vida/casas-anfitrionas/revision', etapa)).toBe(true)
    expect(permite('/grupos-vida/casas-anfitrionas/nueva', miembro)).toBe(true)
  })

  it('a segment page stays director de etapa and above; a líder is denied', () => {
    expect(permite('/grupos-vida/segmentos/s-1', lider)).toBe(false)
    expect(permite('/grupos-vida/segmentos/s-1', etapa)).toBe(true)
    expect(permite('/grupos-vida/segmentos/s-1/directores', etapa)).toBe(true)
  })

  it('the pages a líder used to open by URL with only a session: mapa, reportes and notas de líderes', () => {
    for (const ruta of ['/grupos-vida/mapa', '/grupos-vida/reportes/asistencia-semanal', '/notas-lideres']) {
      expect(permite(ruta, lider)).toBe(false)
      expect(permite(ruta, etapa)).toBe(true)
    }
  })

  it('Temporadas is direction only; creating or editing one is the admin', () => {
    expect(permite('/grupos-vida/temporadas', etapa)).toBe(false)
    expect(permite('/grupos-vida/temporadas', general)).toBe(true)
    expect(permite('/grupos-vida/temporadas/crear', general)).toBe(false)
    expect(permite('/grupos-vida/temporadas/t-1/edit', con({ roles: ['admin'] }))).toBe(true)
  })

  it('one group\'s pages are open to any session (the page checks the group), its salud is not', () => {
    for (const ruta of ['/grupos-vida', '/grupos-vida/g-1', '/grupos-vida/g-1/edit', '/grupos-vida/g-1/asistencia/historial']) {
      expect(permite(ruta, miembro)).toBe(true)
    }
    expect(permite('/grupos-vida/g-1/salud', lider)).toBe(false)
    expect(permite('/grupos-vida/solicitudes', etapa)).toBe(false)
    expect(permite('/grupos-vida/solicitudes/mis-solicitudes', miembro)).toBe(true)
  })
})

describe('permiteRuta', () => {
  it('is the rule of the route deciding with the credentials; no rule is a no', () => {
    expect(permiteRuta('/grupos-vida/temporadas', con({ roles: ['director-general'] }))).toBe(true)
    expect(permiteRuta('/grupos-vida/temporadas', con({ roles: ['director-etapa'] }))).toBe(false)
    expect(permiteRuta('/no-existe', con({ roles: ['admin'] }))).toBe(false)
  })
})

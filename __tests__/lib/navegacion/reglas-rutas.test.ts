/**
 * Route rules of the registry (odd/tasks/guardian-unico.md, S1, S2): every
 * protected route resolves to one rule by its longest matching prefix, and the
 * rule decides with the same credentials the menu reads.
 */
import { readdirSync } from 'fs'
import { join, sep } from 'path'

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
  dreamTeam: { habilitado: true, puedeRegistrar: false, tieneServicio: false },
  gruposVida: { pertenece: false },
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
    expect(reglaDeRuta('/grupos-vida/casas-anfitrionas/revision')?.id).toBe('gv-casas-revision')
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

  it('named keys read the RPC facts: Estudiantes and DPS', () => {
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

  })

  // odd/tasks/mis-hijos-unificado.md S2, S3: the Mis hijos tab lives in /perfil, open with or without children;
  // the parents' requests inbox is Estudiantes management, never a group leader's.
  it('Mis hijos: /perfil stays open; the inbox is estudiantes-grupos and refuses a leader', () => {
    expect(permite('/perfil', con({ misHijos: false }))).toBe(true)
    expect(permite('/perfil', con({ misHijos: true }))).toBe(true)
    expect(reglaDeRuta('/estudiantes/solicitudes-padres')?.id).toBe('estudiantes-grupos')
    expect(permite('/estudiantes/solicitudes-padres', con({ estudiantes: { ...sinHechos.estudiantes, grupos: 1 } }))).toBe(false)
  })

  it('Mis 1 a 1, Reportes and Pendientes de talleres are open to any session: their RPC and RLS decide what shows (guardian-unico L5)', () => {
    for (const ruta of ['/mis-uno-a-uno', '/talleres/reportes', '/talleres/pendientes']) {
      expect(reglaDeRuta(ruta)?.id).toBe('abierta')
      expect(permite(ruta, sinHechos)).toBe(true)
    }
  })

  it('named keys read the session capabilities: Dream Team', () => {
    expect(permite('/admin/dream-team/servidores', con({ platformSession: sesion(['dream_team.direct']) }))).toBe(true)
    expect(permite('/admin/dream-team/servidores', con({ platformSession: sesion([], ['director-general']) }))).toBe(false)
    expect(permite('/dream-team/mi-equipo', con({ platformSession: sesion([], ['director-general']) }))).toBe(true)
    expect(permite('/dream-team/mi-equipo', con({ dreamTeam: { habilitado: true, puedeRegistrar: true, tieneServicio: false } }))).toBe(true)
    expect(permite('/dream-team/mi-equipo', con({ platformSession: sesion(['dream_team.direct']), dreamTeam: { habilitado: false, puedeRegistrar: false, tieneServicio: false } }))).toBe(false)
    expect(permite('/dream-team/pendientes', con({ platformSession: sesion([], ['director-general']) }))).toBe(false)

    expect(permite('/talleres', sinHechos)).toBe(true)
  })

  // odd/tasks/dream-team-asistencia.md T4, S2: whoever may take attendance in some área (dream_team_asistencia_marcables
  // not empty, resolved server-side) opens Asistencia and its Configuración; nobody else, and never with Dream Team off.
  describe('Dream Team › Asistencia', () => {
    const pasa = (habilitado = true) => con({ dreamTeam: { habilitado, puedeRegistrar: false, tieneServicio: false, pasaAsistencia: true } })

    it('one rule for the planilla and the configuración', () => {
      expect(reglaDeRuta('/dream-team/asistencia')).toMatchObject({ id: 'dt-asistencia', acceso: ['dreamTeam.asistencia'] })
      expect(reglaDeRuta('/dream-team/asistencia/configuracion')?.id).toBe('dt-asistencia')
    })

    it('admits whoever takes attendance somewhere, a designated server without any capability included', () => {
      expect(permite('/dream-team/asistencia', pasa())).toBe(true)
      expect(permite('/dream-team/asistencia/configuracion', pasa())).toBe(true)
      // Being designated opens nothing else of Dream Team.
      expect(permite('/dream-team/mi-equipo', pasa())).toBe(false)
      expect(permite('/dream-team', pasa())).toBe(false)
    })

    it('refuses without the fact (an area director without turnos to mark included) and with Dream Team off', () => {
      expect(permite('/dream-team/asistencia', sinHechos)).toBe(false)
      expect(permite('/dream-team/asistencia', con({ platformSession: sesion(['dream_team.direct']) }))).toBe(false)
      expect(permite('/dream-team/asistencia', pasa(false))).toBe(false)
    })
  })

  // odd/tasks/talleres-rol.md S5 (T5): one Pendientes for Dream Team and Talleres. /pendientes admits exactly the
  // union of the two audiences; the Dream Team section keeps its own audience and the Talleres one is open to any
  // session, as every Talleres page (guardian-unico L5; talleres-rol L9).
  describe('Pendientes unificado', () => {
    const soloDreamTeam = con({ platformSession: sesion(['dream_team.coordinate']) })
    const soloRegistra = con({ dreamTeam: { habilitado: true, puedeRegistrar: true, tieneServicio: false } })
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
      expect(permite('/pendientes', con({ platformSession: sesion(['dream_team.coordinate']), dreamTeam: { habilitado: false, puedeRegistrar: true, tieneServicio: false } }))).toBe(false)
    })

    it('the Dream Team section keeps its own audience, never widened', () => {
      expect(reglaDeRuta('/pendientes/dream-team')?.id).toBe('dt-pendientes')
      expect(permite('/pendientes/dream-team', soloDreamTeam)).toBe(true)
      expect(permite('/pendientes/dream-team', soloRegistra)).toBe(true)
      expect(permite('/pendientes/dream-team', soloTalleres)).toBe(false)
      expect(permite('/pendientes/dream-team', ambos)).toBe(true)
    })

    it('the Talleres section is open to any session: the page and RLS decide (talleres-rol L9)', () => {
      expect(reglaDeRuta('/pendientes/talleres')).toEqual({ id: 'pendientes-talleres' })
      for (const credenciales of [sinHechos, soloDreamTeam, soloRegistra, soloTalleres, ambos]) {
        expect(permite('/pendientes/talleres', credenciales)).toBe(true)
      }
    })

    it('the old routes keep their rules (they only redirect)', () => {
      expect(reglaDeRuta('/dream-team/pendientes')?.id).toBe('dt-pendientes')
      expect(reglaDeRuta('/talleres/pendientes')?.id).toBe('abierta')
    })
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

  // odd/tasks/gdv-lider-miembro.md, S1: the menu shows the list to a real leader; the queue stays direction.
  it('Casas anfitrionas: an active Líder row opens the list, never the review queue', () => {
    const liderConGrupo = con({ roles: ['lider'], gruposVida: { pertenece: true, lidera: true } })
    const miembroQueLidera = con({ roles: ['miembro'], gruposVida: { pertenece: true, lidera: true } })
    for (const credenciales of [liderConGrupo, miembroQueLidera]) {
      expect(permite('/grupos-vida/casas-anfitrionas', credenciales)).toBe(true)
      expect(permite('/grupos-vida/casas-anfitrionas/revision', credenciales)).toBe(false)
      expect(permite('/grupos-vida/solicitudes/mis-solicitudes', credenciales)).toBe(true)
    }
    for (const rol of ['admin', 'pastor', 'director-general', 'director-etapa']) {
      expect(permite('/grupos-vida/casas-anfitrionas/revision', con({ roles: [rol] }))).toBe(true)
    }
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
    for (const ruta of ['/grupos-vida/g-1', '/grupos-vida/g-1/edit', '/grupos-vida/g-1/asistencia/historial']) {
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

/**
 * S8: the Grupos de Vida list is for whoever leads or directs it, or belongs or
 * belonged to a group; every page below it keeps the rule T2 left it.
 */
describe('Grupos de Vida list for members (S8)', () => {
  const paginasGruposVida = (readdirSync(join(process.cwd(), 'app', '(auth)', 'grupos-vida'), { recursive: true }) as string[])
    .filter((archivo) => archivo === 'page.tsx' || archivo.endsWith(`${sep}page.tsx`))
    .map((archivo) => ['/grupos-vida', ...archivo.split(sep).slice(0, -1)].join('/'))

  it('a person with no group and no leading role is denied the list', () => {
    expect(permite('/grupos-vida', con({ roles: ['miembro'] }))).toBe(false)
    expect(permite('/grupos-vida', sinHechos)).toBe(false)
  })

  it('a person who belongs or belonged to a group opens it', () => {
    expect(permite('/grupos-vida', con({ roles: ['miembro'], gruposVida: { pertenece: true } }))).toBe(true)
  })

  it.each(['admin', 'pastor', 'director-general', 'director-etapa', 'lider'])('%s opens it without a group of their own', (rol) => {
    expect(permite('/grupos-vida', con({ roles: [rol] }))).toBe(true)
  })

  it('closed when the credentials do not carry the fact (fails closed)', () => {
    expect(permite('/grupos-vida', { roles: ['miembro'], supportCapabilities: [] })).toBe(false)
  })

  it('one group\'s pages keep their rule: open to any session, the page checks the group', () => {
    for (const ruta of ['/grupos-vida/[id]', '/grupos-vida/g-1', '/grupos-vida/[id]/asistencia/historial', '/grupos-vida/[id]/edit']) {
      const regla = reglaDeRuta(ruta)
      expect(regla).not.toBeNull()
      expect([regla?.roles, regla?.capabilities, regla?.acceso]).toEqual([undefined, undefined, undefined])
      expect(permite(ruta, sinHechos)).toBe(true)
    }
    expect(reglaDeRuta('/grupos-vida/[id]/salud')?.id).toBe('gv-salud-grupo')
  })

  it('the named key applies to the list page only: no page below it takes the list rule', () => {
    expect(paginasGruposVida.length).toBeGreaterThan(30)
    expect(reglaDeRuta('/grupos-vida')?.acceso).toEqual(['gruposVida.ver'])
    const conReglaDeLista = paginasGruposVida.filter((ruta) => ruta !== '/grupos-vida' && reglaDeRuta(ruta)?.id === 'grupos-vida')
    expect(conReglaDeLista).toEqual([])
    for (const ruta of paginasGruposVida.filter((r) => r !== '/grupos-vida')) {
      expect(reglaDeRuta(ruta)?.acceso ?? []).not.toContain('gruposVida.ver')
    }
  })
})

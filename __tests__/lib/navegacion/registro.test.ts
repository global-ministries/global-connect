import {
  esLiderDeGrupoActual,
  SIN_ACCESO_GRUPOS_VIDA,
  tieneRolDireccionGruposVida,
  type MiGrupoVida,
} from '@/lib/navegacion/grupos-vida'
import {
  ENTRADAS_NAVEGACION,
  entradasDeSecciones,
  esEntradaActiva,
  esRutaActiva,
  filtrarVisibles,
  reglaDeRuta,
  RUTAS_MOVIDAS,
} from '@/lib/navegacion/registro'
import type { PlatformSession } from '@/lib/platform/session/types'

const todas = ENTRADAS_NAVEGACION.flatMap((entrada) => [entrada, ...(entrada.children ?? [])])

describe('navigation registry', () => {
  it('gives every entry a unique id', () => {
    const ids = todas.map((entrada) => entrada.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('never shows two links with the same name to the most privileged user', () => {
    const visibles = filtrarVisibles(ENTRADAS_NAVEGACION, {
      roles: ['admin'],
      supportCapabilities: ['support.view', 'support.reply', 'support.manage'],
    }).flatMap((entrada) => [entrada, ...(entrada.children ?? [])])
    // "Configuración" is both the section and the Grupos de Vida setting; each sits under its own parent.
    const nombres = visibles.map((entrada) => entrada.label).filter((label) => label !== 'Configuración')
    expect(new Set(nombres).size).toBe(nombres.length)
    expect(nombres).toEqual(expect.arrayContaining(['Cola de soporte', 'Configuración de soporte']))
    expect(nombres).not.toContain('Soporte')
  })

  // The bottom bar's priority list (entradasBarraInferior) gave way to the tab
  // rule in lib/navegacion/secciones.ts (__tests__/lib/navegacion/secciones.test.ts).
  it('lists the entries of the requested sections in registry order', () => {
    expect(entradasDeSecciones('pie', 'cuenta').map((e) => e.href)).toEqual(['/actualizaciones', '/ayuda', '/perfil'])
    expect(entradasDeSecciones('general', 'ministerios', 'dream-team', 'administracion').map((e) => e.href)).toEqual([
      '/dashboard', '/mis-servicios', '/perfil#mis-hijos', '/pendientes', '/users', '/admin/personas/fusionar', '/admin/uno-a-uno', '/grupos-vida', '/configuracion', '/configuracion/recesos', '/ayuda/admin',
    ])
  })

  it('shows «Configuración de 1 a 1» in Administración only to an admin (T13d-4)', () => {
    const entrada = ENTRADAS_NAVEGACION.filter((e) => e.id === 'configuracion-uno-a-uno')
    expect(entrada.map((e) => [e.label, e.href, e.seccion])).toEqual([
      ['Configuración de 1 a 1', '/admin/uno-a-uno', 'administracion'],
    ])
    const ve = (roles: string[]) => filtrarVisibles(entrada, { roles, supportCapabilities: ['support.manage'] }).length === 1
    expect(ve(['admin'])).toBe(true)
    expect(ve(['pastor'])).toBe(false)
    expect(ve(['director-general'])).toBe(false)
    expect(ve(['director-etapa'])).toBe(false)
    expect(ve(['lider'])).toBe(false)
    expect(ve([])).toBe(false)
  })

  it('shows «Fusionar personas» in Administración only to an admin or a pastor', () => {
    const fusionar = ENTRADAS_NAVEGACION.filter((entrada) => entrada.id === 'fusionar-personas')
    expect(fusionar.map((e) => [e.label, e.href, e.seccion])).toEqual([
      ['Fusionar personas', '/admin/personas/fusionar', 'administracion'],
    ])
    const ve = (roles: string[]) => filtrarVisibles(fusionar, { roles, supportCapabilities: ['support.manage'] }).length === 1
    expect(ve(['admin'])).toBe(true)
    expect(ve(['pastor'])).toBe(true)
    expect(ve(['director-general'])).toBe(false)
    expect(ve(['director-etapa'])).toBe(false)
    expect(ve(['lider'])).toBe(false)
    expect(ve([])).toBe(false)
  })

  // odd/tasks/mis-hijos-unificado.md S2: only with linked children (Niños or Estudiantes); the page is /perfil.
  it('shows «Mis hijos» in General only with the misHijos fact, whatever the role', () => {
    const entrada = ENTRADAS_NAVEGACION.filter((e) => e.id === 'mis-hijos')
    expect(entrada.map((e) => [e.label, e.href, e.seccion])).toEqual([['Mis hijos', '/perfil#mis-hijos', 'general']])
    const ve = (credenciales: Parameters<typeof filtrarVisibles>[1]) => filtrarVisibles(entrada, credenciales).length === 1
    expect(ve({ roles: [], supportCapabilities: [], misHijos: true })).toBe(true)
    expect(ve({ roles: ['miembro'], supportCapabilities: [], misHijos: false })).toBe(false)
    expect(ve({ roles: ['admin'], supportCapabilities: ['support.manage'] })).toBe(false)
  })

  // odd/tasks/talleres-rol.md S5, T5b: one «Pendientes» for Dream Team and Talleres, under the rule of /pendientes.
  describe('«Pendientes»', () => {
    const entrada = ENTRADAS_NAVEGACION.filter((e) => e.id === 'pendientes')
    const sesion = (capacidades: string[], globalRoles: string[] = []): PlatformSession => ({
      personaId: 'persona-1',
      subjectAuthId: 'auth-1',
      globalRoles,
      contexts: [],
      capabilities: capacidades.map((key) => ({ key, experience: key.split('.')[0], scopeType: 'experience', source: 'manual' })),
    })
    const ve = (credenciales: Parameters<typeof filtrarVisibles>[1]) => filtrarVisibles(entrada, credenciales).length === 1
    const sinHechos = { roles: ['admin'], supportCapabilities: ['support.manage'] }
    const dreamTeam = { habilitado: true, puedeRegistrar: false, tieneServicio: false }

    it('is one entry in General linking to /pendientes, with no children', () => {
      expect(entrada.map((e) => [e.label, e.href, e.seccion, e.children])).toEqual([['Pendientes', '/pendientes', 'general', undefined]])
    })

    it('shows to whoever sees a section: Dream Team pendientes (capability or registering people) or Talleres metrics', () => {
      expect(ve({ ...sinHechos, platformSession: sesion(['dream_team.coordinate']), dreamTeam })).toBe(true)
      expect(ve({ ...sinHechos, platformSession: null, dreamTeam: { ...dreamTeam, puedeRegistrar: true } })).toBe(true)
      expect(ve({ ...sinHechos, platformSession: sesion(['talleres_crecimiento.metrics.read']), dreamTeam: { ...dreamTeam, habilitado: false } })).toBe(true)
      expect(ve({ ...sinHechos, platformSession: sesion(['dream_team.coordinate', 'talleres_crecimiento.metrics.read']), dreamTeam })).toBe(true)
    })

    it('fails closed: no facts, a Grupos de Vida director, Dream Team off, a plain Talleres participant', () => {
      expect(ve(sinHechos)).toBe(false)
      expect(ve({ ...sinHechos, platformSession: sesion([], ['director-general']), dreamTeam })).toBe(false)
      expect(ve({ ...sinHechos, platformSession: sesion(['dream_team.coordinate']), dreamTeam: { habilitado: false, puedeRegistrar: true, tieneServicio: false } })).toBe(false)
      expect(ve({ ...sinHechos, platformSession: sesion(['talleres_crecimiento.participation.read']), dreamTeam })).toBe(false)
    })

    // The Talleres section shows as the Talleres submenu showed its item (talleres-rol L9): the kill switch hides it.
    it('hides the Talleres side with the Talleres kill switch on, as the Talleres submenu', () => {
      const original = process.env.NEXT_PUBLIC_TALLERES_KILL_SWITCH
      process.env.NEXT_PUBLIC_TALLERES_KILL_SWITCH = 'true'
      try {
        expect(ve({ ...sinHechos, platformSession: sesion(['talleres_crecimiento.metrics.read']), dreamTeam })).toBe(false)
        expect(ve({ ...sinHechos, platformSession: sesion(['dream_team.coordinate', 'talleres_crecimiento.metrics.read']), dreamTeam })).toBe(true)
      } finally {
        if (original === undefined) delete process.env.NEXT_PUBLIC_TALLERES_KILL_SWITCH
        else process.env.NEXT_PUBLIC_TALLERES_KILL_SWITCH = original
      }
    })

    it('is the same rule the guard applies to /pendientes', () => {
      expect(reglaDeRuta('/pendientes')).toEqual({ id: 'pendientes', roles: undefined, capabilities: undefined, acceso: entrada[0].acceso })
      expect(entrada[0].acceso).toEqual(['dreamTeam.pendientes', 'talleres.pendientes'])
    })

    it('stays current on both sections', () => {
      expect(esRutaActiva('/pendientes', '/pendientes')).toBe(true)
      expect(esRutaActiva('/pendientes/dream-team', '/pendientes')).toBe(true)
      expect(esRutaActiva('/pendientes/talleres', '/pendientes')).toBe(true)
      expect(esRutaActiva('/pendientesx', '/pendientes')).toBe(false)
    })
  })

  it('drops the children a role cannot see', () => {
    const [gruposVida] = filtrarVisibles(
      ENTRADAS_NAVEGACION.filter((entrada) => entrada.id === 'grupos-vida'),
      { roles: ['director-etapa'], supportCapabilities: [] },
    )
    expect(gruposVida.children?.map((hija) => hija.id)).not.toEqual(expect.arrayContaining(['gv-directores']))
    expect(gruposVida.children?.map((hija) => hija.id)).toContain('gv-mapa')
  })

  it('hides «Configuración» from whoever cannot open any of its pages (odd/tasks/guardian-unico.md, S6)', () => {
    const configuracion = ENTRADAS_NAVEGACION.filter((entrada) => entrada.id === 'configuracion-global')
    const hijas = (roles: string[], supportCapabilities: string[]) =>
      filtrarVisibles(configuracion, { roles, supportCapabilities }).map((entrada) => entrada.children?.map((hija) => hija.id))
    expect(hijas(['director-general'], [])).toEqual([])
    expect(hijas(['director-general'], ['support.manage'])).toEqual([['config-soporte']])
    expect(hijas(['pastor'], [])).toEqual([['config-general']])
  })

  it('keeps a parent with a page of its own when none of its children shows: Grupos de Vida for a member', () => {
    const [gruposVida] = filtrarVisibles(
      ENTRADAS_NAVEGACION.filter((entrada) => entrada.id === 'grupos-vida'),
      { roles: ['miembro'], supportCapabilities: [], gruposVida: { pertenece: true } },
    )
    expect(gruposVida?.href).toBe('/grupos-vida')
    expect(gruposVida?.children).toEqual([])
  })

  // odd/tasks/guardian-unico.md, S8.
  describe('«Grupos de Vida» for whoever does not lead or direct', () => {
    const gruposVida = (credenciales: Parameters<typeof filtrarVisibles>[1]) =>
      filtrarVisibles(ENTRADAS_NAVEGACION.filter((entrada) => entrada.id === 'grupos-vida'), credenciales)

    it('hidden from a member with no group, current or past', () => {
      expect(gruposVida({ roles: ['miembro'], supportCapabilities: [], gruposVida: { pertenece: false } })).toEqual([])
      expect(gruposVida({ roles: ['miembro'], supportCapabilities: [] })).toEqual([])
    })

    it('shown to a member who belongs or belonged to a group (past groups only included)', () => {
      expect(gruposVida({ roles: ['miembro'], supportCapabilities: [], gruposVida: { pertenece: true } }).map((e) => e.id)).toEqual(['grupos-vida'])
    })

    it('unchanged for whoever leads or directs: the entry and the children of their role, with no group of their own', () => {
      const lider = gruposVida({ roles: ['lider'], supportCapabilities: [], gruposVida: { pertenece: false } })
      expect(lider.map((e) => e.id)).toEqual(['grupos-vida'])
      expect(lider[0].children?.map((h) => h.id)).toEqual([])
      const etapa = gruposVida({ roles: ['director-etapa'], supportCapabilities: [] })
      expect(etapa[0].children?.map((h) => h.id)).toEqual(
        expect.arrayContaining(['gv-casas', 'gv-segmentos', 'gv-planificar', 'gv-mapa', 'gv-reportes', 'gv-riesgo']),
      )
      for (const rol of ['admin', 'pastor', 'director-general']) {
        expect(gruposVida({ roles: [rol], supportCapabilities: [] }).map((e) => e.id)).toEqual(['grupos-vida'])
      }
    })
  })

  // odd/tasks/gdv-lider-miembro.md, S1: a real leader is a direction role or an active Líder row.
  describe('«Casas Anfitrionas» and «Mis solicitudes» for a real leader (gruposVida.lidera)', () => {
    const gruposVida = ENTRADAS_NAVEGACION.filter((entrada) => entrada.id === 'grupos-vida')
    const hijas = (credenciales: Parameters<typeof filtrarVisibles>[1]) =>
      (filtrarVisibles(gruposVida, credenciales)[0]?.children ?? []).map((h) => [h.id, h.label, h.href])
    const CASAS = ['gv-casas', 'Casas Anfitrionas', '/grupos-vida/casas-anfitrionas']
    const MIS_SOLICITUDES = ['gv-mis-solicitudes', 'Mis solicitudes', '/grupos-vida/solicitudes/mis-solicitudes']
    const lidera = { pertenece: true, lidera: true }

    it('a líder with an active Líder row sees the list of casas and their own requests', () => {
      expect(hijas({ roles: ['lider'], supportCapabilities: [], gruposVida: lidera })).toEqual([CASAS, MIS_SOLICITUDES])
    })

    it('the row decides, not the role: a member who leads a group sees them too', () => {
      expect(hijas({ roles: ['miembro'], supportCapabilities: [], gruposVida: lidera })).toEqual([CASAS, MIS_SOLICITUDES])
    })

    it('a bare lider role without an active Líder row does not count', () => {
      expect(hijas({ roles: ['lider'], supportCapabilities: [], gruposVida: { pertenece: true, lidera: false } })).toEqual([])
      expect(hijas({ roles: ['lider'], supportCapabilities: [] })).toEqual([])
    })

    it.each(['admin', 'pastor', 'director-general'])(
      '%s sees Casas Anfitrionas and Solicitudes by role and never Mis solicitudes, with or without a group',
      (rol) => {
        for (const credenciales of [{ roles: [rol], supportCapabilities: [] }, { roles: [rol], supportCapabilities: [], gruposVida: lidera }]) {
          const visibles = hijas(credenciales)
          expect(visibles).toContainEqual(CASAS)
          expect(visibles.map(([id]) => id)).toContain('gv-solicitudes')
          expect(visibles.map(([id]) => id)).not.toContain('gv-mis-solicitudes')
          const nombres = visibles.map(([, label]) => label)
          expect(new Set(nombres).size).toBe(nombres.length)
        }
      },
    )

    // A director de etapa creates requests and follows them, but cannot approve them.
    it('director-etapa sees Casas Anfitrionas and Mis solicitudes, never Solicitudes, with or without a group', () => {
      for (const credenciales of [{ roles: ['director-etapa'], supportCapabilities: [] }, { roles: ['director-etapa'], supportCapabilities: [], gruposVida: lidera }]) {
        const visibles = hijas(credenciales)
        expect(visibles).toContainEqual(CASAS)
        expect(visibles).toContainEqual(MIS_SOLICITUDES)
        expect(visibles.map(([id]) => id)).not.toContain('gv-solicitudes')
      }
    })

    it('a director general who is also director de etapa sees Solicitudes only', () => {
      const ids = hijas({ roles: ['director-etapa', 'director-general'], supportCapabilities: [], gruposVida: lidera }).map(([id]) => id)
      expect(ids).toContain('gv-solicitudes')
      expect(ids).not.toContain('gv-mis-solicitudes')
    })

    // The S1 table, with gruposVida built as resolverGruposVida does: a direction role is not read from the rows.
    describe('S1 table', () => {
      const grupo = (rol: string): MiGrupoVida => ({
        id: 'g-1', nombre: 'G1', rol, temporada: 'T', temporadaInicio: null, temporadaFin: null, desde: null, hasta: null, actual: true,
      })
      const credenciales = (roles: string[], grupos: MiGrupoVida[]) => ({
        roles,
        supportCapabilities: [],
        gruposVida: tieneRolDireccionGruposVida(roles)
          ? SIN_ACCESO_GRUPOS_VIDA
          : { pertenece: grupos.length > 0, lidera: esLiderDeGrupoActual(grupos) },
      })
      const SOLICITUDES = 'gv-solicitudes'

      it.each([
        ['Líder of a current group', ['lider'], [grupo('Líder')], { casas: true, solicitudes: false, misSolicitudes: true }],
        ['Colíder of a current group', ['miembro'], [grupo('Colíder')], { casas: false, solicitudes: false, misSolicitudes: false }],
        ['bare lider role without a Líder row', ['lider'], [], { casas: false, solicitudes: false, misSolicitudes: false }],
        ['director-etapa', ['director-etapa'], [], { casas: true, solicitudes: false, misSolicitudes: true }],
        ['director-general', ['director-general'], [], { casas: true, solicitudes: true, misSolicitudes: false }],
        ['admin', ['admin'], [grupo('Líder')], { casas: true, solicitudes: true, misSolicitudes: false }],
      ])('%s', (_caso, roles, grupos, esperado) => {
        const visibles = hijas(credenciales(roles, grupos))
        const ids = visibles.map(([id]) => id)
        expect({
          casas: ids.includes(CASAS[0]),
          solicitudes: ids.includes(SOLICITUDES),
          misSolicitudes: ids.includes(MIS_SOLICITUDES[0]),
        }).toEqual(esperado)
        if (esperado.casas) expect(visibles).toContainEqual(CASAS)
        if (esperado.misSolicitudes) expect(visibles).toContainEqual(MIS_SOLICITUDES)
        expect(ids.includes(SOLICITUDES) && ids.includes(MIS_SOLICITUDES[0])).toBe(false)
        expect(new Set(ids).size).toBe(ids.length)
      })
    })

    it('Mis solicitudes goes right after Solicitudes', () => {
      const ids = (gruposVida[0].children ?? []).map((h) => h.id)
      expect(ids.indexOf('gv-mis-solicitudes')).toBe(ids.indexOf('gv-solicitudes') + 1)
    })
  })

  // odd/tasks/director-etapa.md, S2: the page already had its rule (REGLAS_RUTAS); now the menu links it under Grupos de Vida.
  describe('«Notas de líderes» under Grupos de Vida', () => {
    const gruposVida = ENTRADAS_NAVEGACION.filter((entrada) => entrada.id === 'grupos-vida')
    const hijas = (roles: string[], extra: Partial<Parameters<typeof filtrarVisibles>[1]> = {}) =>
      (filtrarVisibles(gruposVida, { roles, supportCapabilities: [], ...extra })[0]?.children ?? []).map((h) => h.id)

    it('links /notas-lideres right after Salud de los Grupos', () => {
      const ids = (gruposVida[0].children ?? []).map((h) => h.id)
      expect(gruposVida[0].children?.find((h) => h.id === 'notas-lideres')).toMatchObject({ label: 'Notas de líderes', href: '/notas-lideres' })
      expect(ids.indexOf('notas-lideres')).toBe(ids.indexOf('gv-riesgo') + 1)
    })

    it.each(['admin', 'pastor', 'director-general', 'director-etapa'])('%s sees it, as the page rule admits', (rol) => {
      expect(hijas([rol])).toContain('notas-lideres')
    })

    it('a líder or a member does not, with or without a group they lead', () => {
      expect(hijas(['lider'], { gruposVida: { pertenece: true, lidera: true } })).not.toContain('notas-lideres')
      expect(hijas(['miembro'], { gruposVida: { pertenece: true, lidera: true } })).not.toContain('notas-lideres')
    })

    it('the route keeps its rule: director de etapa and above', () => {
      expect(reglaDeRuta('/notas-lideres')).toMatchObject({ id: 'notas-lideres', roles: ['admin', 'pastor', 'director-general', 'director-etapa'] })
    })
  })

  // odd/tasks/mi-servicio-dream-team.md, S4.
  describe('«Mi servicio» for whoever has an active Dream Team servicio', () => {
    const miServicio = (credenciales: Parameters<typeof filtrarVisibles>[1]) =>
      filtrarVisibles(ENTRADAS_NAVEGACION.filter((entrada) => entrada.id === 'mi-servicio'), credenciales)
    const dreamTeam = (tieneServicio: boolean) => ({ habilitado: true, puedeRegistrar: false, tieneServicio })

    it('links /mis-servicios in the general section', () => {
      expect(ENTRADAS_NAVEGACION.find((e) => e.id === 'mi-servicio')).toMatchObject({ label: 'Mi servicio', href: '/mis-servicios', seccion: 'general' })
    })

    it('shown only with the credential, whatever the role', () => {
      expect(miServicio({ roles: ['miembro'], supportCapabilities: [], dreamTeam: dreamTeam(true) }).map((e) => e.id)).toEqual(['mi-servicio'])
      expect(miServicio({ roles: ['miembro'], supportCapabilities: [], dreamTeam: dreamTeam(false) })).toEqual([])
      expect(miServicio({ roles: ['admin'], supportCapabilities: [] })).toEqual([])
    })
  })

  it('matches a route and the routes below it, but /dashboard only itself', () => {
    expect(esRutaActiva('/users/123', '/users')).toBe(true)
    expect(esRutaActiva('/usersx', '/users')).toBe(false)
    expect(esRutaActiva('/dashboard/otro', '/dashboard')).toBe(false)
    expect(esRutaActiva(null, '/users')).toBe(false)
  })

  // odd/tasks/talleres-rol.md T5: the old Pendientes routes redirect into /pendientes; an entry still linking
  // there stays current on the new home.
  it('treats a moved route as its new home', () => {
    expect(RUTAS_MOVIDAS).toEqual({ '/dream-team/pendientes': '/pendientes/dream-team', '/talleres/pendientes': '/pendientes/talleres' })
    expect(esRutaActiva('/pendientes/dream-team', '/dream-team/pendientes')).toBe(true)
    expect(esRutaActiva('/pendientes/talleres', '/dream-team/pendientes')).toBe(false)
    expect(esRutaActiva('/dream-team/pendientes', '/dream-team/pendientes')).toBe(true)
  })

  it('marks a parent active on any child route', () => {
    const gruposVida = ENTRADAS_NAVEGACION.find((entrada) => entrada.id === 'grupos-vida')!
    expect(esEntradaActiva('/grupos-vida/mapa', gruposVida)).toBe(true)
    expect(esEntradaActiva('/actualizaciones', gruposVida)).toBe(false)
  })
})

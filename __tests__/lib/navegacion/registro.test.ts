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
      '/dashboard', '/perfil#mis-hijos', '/pendientes', '/users', '/admin/personas/fusionar', '/admin/uno-a-uno', '/grupos-vida', '/configuracion', '/ayuda/admin',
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
    const dreamTeam = { habilitado: true, puedeRegistrar: false }

    it('is one entry in General linking to /pendientes, with no children', () => {
      expect(entrada.map((e) => [e.label, e.href, e.seccion, e.children])).toEqual([['Pendientes', '/pendientes', 'general', undefined]])
    })

    it('shows to whoever sees a section: Dream Team pendientes (capability or registering people) or Talleres metrics', () => {
      expect(ve({ ...sinHechos, platformSession: sesion(['dream_team.coordinate']), dreamTeam })).toBe(true)
      expect(ve({ ...sinHechos, platformSession: null, dreamTeam: { habilitado: true, puedeRegistrar: true } })).toBe(true)
      expect(ve({ ...sinHechos, platformSession: sesion(['talleres_crecimiento.metrics.read']), dreamTeam: { habilitado: false, puedeRegistrar: false } })).toBe(true)
      expect(ve({ ...sinHechos, platformSession: sesion(['dream_team.coordinate', 'talleres_crecimiento.metrics.read']), dreamTeam })).toBe(true)
    })

    it('fails closed: no facts, a Grupos de Vida director, Dream Team off, a plain Talleres participant', () => {
      expect(ve(sinHechos)).toBe(false)
      expect(ve({ ...sinHechos, platformSession: sesion([], ['director-general']), dreamTeam })).toBe(false)
      expect(ve({ ...sinHechos, platformSession: sesion(['dream_team.coordinate']), dreamTeam: { habilitado: false, puedeRegistrar: true } })).toBe(false)
      expect(ve({ ...sinHechos, platformSession: sesion(['talleres_crecimiento.participation.read']), dreamTeam })).toBe(false)
    })

    it('is the same rule the guard applies to /pendientes', () => {
      expect(reglaDeRuta('/pendientes')).toEqual({ id: 'pendientes', roles: undefined, capabilities: undefined, acceso: entrada[0].acceso })
      expect(entrada[0].acceso).toEqual(['dreamTeam.pendientes', 'talleres.metricas'])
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

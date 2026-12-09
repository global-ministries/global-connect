import {
  ENTRADAS_NAVEGACION,
  entradasDeSecciones,
  esEntradaActiva,
  esRutaActiva,
  filtrarVisibles,
  RUTAS_MOVIDAS,
} from '@/lib/navegacion/registro'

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
      '/dashboard', '/perfil#mis-hijos', '/users', '/admin/personas/fusionar', '/admin/uno-a-uno', '/grupos-vida', '/configuracion', '/ayuda/admin',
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
  // there (the Dream Team child) stays current on the new home.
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

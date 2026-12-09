/**
 * Probes of the one page guard (odd/tasks/guardian-unico.md, S2, S6, S7, S8):
 * every guarded page calls exigirAcceso with its own route, routes resolve to
 * the rule meant for them (literal segments over [param], longest prefix,
 * fail closed), everything the menu shows opens, and a plain member's
 * Usuarios and Grupos de Vida routes behave as the user decided.
 */
import { readdirSync, readFileSync } from 'fs'
import { join, sep } from 'path'

import {
  ENTRADAS_NAVEGACION,
  filtrarVisibles,
  permiteRuta,
  reglaDeRuta,
  type CredencialesAcceso,
} from '@/lib/navegacion/registro'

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

const DIR_AUTH = join(process.cwd(), 'app', '(auth)')

/** Each page of app/(auth) with its route: route groups such as (auth) dropped, [param] kept. */
const paginas = (readdirSync(DIR_AUTH, { recursive: true }) as string[])
  .filter((archivo) => archivo === 'page.tsx' || archivo.endsWith(`${sep}page.tsx`))
  .map((archivo) => {
    const segmentos = archivo.split(sep).slice(0, -1).filter((s) => !(s.startsWith('(') && s.endsWith(')')))
    return { archivo: join(DIR_AUTH, archivo), ruta: `/${segmentos.join('/')}` }
  })

const escaparRegex = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

describe('every guarded page calls exigirAcceso with its own route (S2)', () => {
  const guardadas = paginas.filter(({ ruta }) => reglaDeRuta(ruta)?.id !== 'abierta')

  it('finds the pages', () => {
    expect(paginas.length).toBeGreaterThan(100)
    expect(guardadas.length).toBeGreaterThan(50)
  })

  it.each(guardadas.map(({ ruta, archivo }) => [ruta, archivo]))('%s', (ruta, archivo) => {
    const llamada = new RegExp(`exigirAcceso\\(\\s*(['"\`])${escaparRegex(ruta)}\\1\\s*\\)`)
    expect(readFileSync(archivo, 'utf8')).toMatch(llamada)
  })
})

describe('route matching', () => {
  it.each([
    ['/users', 'usuarios'],
    ['/users/create', 'usuarios'],
    ['/users/[id]', 'usuario-ficha'],
    ['/users/u-1', 'usuario-ficha'],
    ['/users/u-1/edit', 'usuario-ficha'],
    ['/grupos-vida/casas-anfitrionas', 'gv-casas-lista'],
    ['/grupos-vida/casas-anfitrionas/asignar', 'gv-casas-asignar'],
    ['/grupos-vida/casas-anfitrionas/revision', 'gv-casas-revision'],
    ['/grupos-vida/casas-anfitrionas/[id]', 'gv-casa-registro'],
    ['/grupos-vida/casas-anfitrionas/c-1', 'gv-casa-registro'],
    ['/ayuda', 'abierta'],
    ['/ayuda/reportar', 'abierta'],
    ['/ayuda/admin', 'soporte-admin'],
    ['/grupos-vida', 'grupos-vida'],
    ['/grupos-vida/[id]', 'gv-grupo'],
    ['/grupos-vida/g-1', 'gv-grupo'],
    // Mi servicio (odd/tasks/mi-servicio-dream-team.md, S4): the person's own data, open as before; DPS pages unchanged.
    ['/mis-servicios', 'abierta'],
    ['/mis-servicios/[planId]', 'abierta'],
    ['/mis-servicios/fechas', 'abierta'],
  ])('%s → %s', (ruta, id) => {
    expect(reglaDeRuta(ruta)?.id).toBe(id)
  })

  it.each(['/foo', '/admin', '/admin/otra', '/', '', '/dashboardx', '/USERS'])('fails closed for %p', (ruta) => {
    expect(reglaDeRuta(ruta)).toBeNull()
    expect(permiteRuta(ruta, con({ roles: ['admin'], supportCapabilities: ['support.manage'] }))).toBe(false)
  })
})

describe('every visible menu entry opens (S6)', () => {
  const perfiles: [string, CredencialesAcceso][] = [
    ['miembro', con({ roles: ['miembro'] })],
    ['miembro con grupo', con({ roles: ['miembro'], gruposVida: { pertenece: true } })],
    ['servidor de Dream Team', con({ roles: ['miembro'], dreamTeam: { habilitado: true, puedeRegistrar: false, tieneServicio: true } })],
    ['lider', con({ roles: ['lider'] })],
    // odd/tasks/gdv-lider-miembro.md, S1: Casas Anfitrionas and Mis solicitudes for a real leader.
    ['lider con fila Líder activa', con({ roles: ['lider'], gruposVida: { pertenece: true, lidera: true } })],
    ['miembro que lidera un grupo', con({ roles: ['miembro'], gruposVida: { pertenece: true, lidera: true } })],
    ['director-etapa que lidera un grupo', con({ roles: ['director-etapa'], gruposVida: { pertenece: true, lidera: true } })],
    ['director-etapa', con({ roles: ['director-etapa'] })],
    ['director-general', con({ roles: ['director-general'] })],
    ['director-general con support.manage', con({ roles: ['director-general'], supportCapabilities: ['support.manage'] })],
    ['pastor', con({ roles: ['pastor'] })],
    ['admin', con({ roles: ['admin'] })],
  ]

  it.each(perfiles)('%s', (_perfil, credenciales) => {
    const hrefs = filtrarVisibles(ENTRADAS_NAVEGACION, credenciales).flatMap((entrada) => [
      entrada.href,
      ...(entrada.children ?? []).map((hija) => hija.href),
    ])
    expect(hrefs.length).toBeGreaterThan(0)
    expect(hrefs.filter((href) => !permiteRuta(href, credenciales))).toEqual([])
  })
})

describe('Mi servicio (odd/tasks/mi-servicio-dream-team.md, S4)', () => {
  it('the menu links it only with an active servicio, and the page opens for any session', () => {
    const visibles = (credenciales: CredencialesAcceso) => filtrarVisibles(ENTRADAS_NAVEGACION, credenciales).map((entrada) => entrada.href)
    const servidor = con({ roles: ['miembro'], dreamTeam: { habilitado: true, puedeRegistrar: false, tieneServicio: true } })
    expect(visibles(servidor)).toContain('/mis-servicios')
    expect(visibles(con({ roles: ['admin'] }))).not.toContain('/mis-servicios')
    expect(permiteRuta('/mis-servicios', con({ roles: ['miembro'] }))).toBe(true)
  })
})

describe('a plain member (S7, S8)', () => {
  const miembro = con({ roles: ['miembro'] })
  const miembroConGrupo = con({ roles: ['miembro'], gruposVida: { pertenece: true } })

  it('is denied the Usuarios list and Agregar persona, and opens a ficha', () => {
    expect(permiteRuta('/users', miembro)).toBe(false)
    expect(permiteRuta('/users/create', miembro)).toBe(false)
    expect(permiteRuta('/users/[id]', miembro)).toBe(true)
  })

  it('opens the Grupos de Vida list only when they belong or belonged to a group, and one group always', () => {
    expect(permiteRuta('/grupos-vida', miembro)).toBe(false)
    expect(permiteRuta('/grupos-vida', miembroConGrupo)).toBe(true)
    expect(permiteRuta('/grupos-vida/[id]', miembro)).toBe(true)
  })
})

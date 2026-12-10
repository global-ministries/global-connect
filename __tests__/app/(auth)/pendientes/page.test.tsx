/**
 * @jest-environment node
 *
 * The unified Pendientes (odd/tasks/talleres-rol.md, S5, T5): /pendientes opens
 * the first section the viewer may see, each section keeps its own audience
 * (the fact its menu item always had, lib/navegacion/registro.ts; talleres-rol
 * L9) and the old routes redirect to their section keeping the query.
 */
import type { CredencialesAcceso } from '@/lib/navegacion/registro'
import type { PlatformSession } from '@/lib/platform/session/types'

const redirect = jest.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT:${to}`)
})
jest.mock('next/navigation', () => ({ redirect: (to: string) => redirect(to) }))

const exigirAcceso = jest.fn()
jest.mock('@/lib/navegacion/acceso', () => ({
  RUTA_SIN_ACCESO: '/dashboard?sin-acceso=1',
  exigirAcceso: (ruta: string) => exigirAcceso(ruta),
}))

import PendientesPage from '@/app/(auth)/pendientes/page'
import DreamTeamPendientesRedirect from '@/app/(auth)/dream-team/pendientes/page'
import TalleresPendientesRedirect from '@/app/(auth)/talleres/pendientes/page'
import { seccionesVisibles } from '@/components/pendientes/secciones-pendientes'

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

const sesion = (capacidades: string[]): PlatformSession => ({
  personaId: 'p-1',
  subjectAuthId: 'auth-1',
  globalRoles: [],
  contexts: [],
  capabilities: capacidades.map((key) => ({ key, experience: 'x', scopeType: 'experience', source: 'legacy' })) as PlatformSession['capabilities'],
})

const SOLO_DREAM_TEAM = { ...sinHechos, platformSession: sesion(['dream_team.coordinate']) }
const SOLO_REGISTRA = { ...sinHechos, dreamTeam: { habilitado: true, puedeRegistrar: true, tieneServicio: false } }
const SOLO_TALLERES = { ...sinHechos, platformSession: sesion(['talleres_crecimiento.metrics.read']) }
const AMBOS = { ...sinHechos, platformSession: sesion(['dream_team.coordinate', 'talleres_crecimiento.metrics.read']) }

beforeEach(() => {
  jest.clearAllMocks()
})

describe('seccionesVisibles — each section by its own fact', () => {
  it('Dream Team only, Talleres only, both, neither', () => {
    expect(seccionesVisibles(SOLO_DREAM_TEAM).map((s) => s.id)).toEqual(['dream-team'])
    expect(seccionesVisibles(SOLO_REGISTRA).map((s) => s.id)).toEqual(['dream-team'])
    expect(seccionesVisibles(SOLO_TALLERES).map((s) => s.id)).toEqual(['talleres'])
    expect(seccionesVisibles(AMBOS)).toEqual([
      { id: 'dream-team', etiqueta: 'Dream Team', href: '/pendientes/dream-team', acceso: 'dreamTeam.pendientes' },
      { id: 'talleres', etiqueta: 'Talleres', href: '/pendientes/talleres', acceso: 'talleres.pendientes' },
    ])
    expect(seccionesVisibles(sinHechos)).toEqual([])
  })
})

describe('/pendientes', () => {
  it('is guarded by its own route rule', async () => {
    exigirAcceso.mockResolvedValue(AMBOS)
    await expect(PendientesPage()).rejects.toThrow(/^NEXT_REDIRECT:/)
    expect(exigirAcceso).toHaveBeenCalledWith('/pendientes')
  })

  it('opens Dream Team for a Dream Team coordinator and for whoever sees both', async () => {
    for (const credenciales of [SOLO_DREAM_TEAM, SOLO_REGISTRA, AMBOS]) {
      exigirAcceso.mockResolvedValue(credenciales)
      await expect(PendientesPage()).rejects.toThrow(/^NEXT_REDIRECT:\/pendientes\/dream-team$/)
    }
  })

  it('opens Talleres for a Talleres coordinator', async () => {
    exigirAcceso.mockResolvedValue(SOLO_TALLERES)
    await expect(PendientesPage()).rejects.toThrow(/^NEXT_REDIRECT:\/pendientes\/talleres$/)
  })

  it('stops at the guard for whoever sees neither (exigirAcceso leaves the page)', async () => {
    exigirAcceso.mockImplementation(async () => redirect('/dashboard?sin-acceso=1'))
    await expect(PendientesPage()).rejects.toThrow('NEXT_REDIRECT:/dashboard?sin-acceso=1')
    expect(redirect).toHaveBeenCalledTimes(1)
  })
})

describe('the old routes redirect to their section, keeping the query', () => {
  it('/dream-team/pendientes → /pendientes/dream-team', async () => {
    exigirAcceso.mockResolvedValue(SOLO_DREAM_TEAM)
    await expect(DreamTeamPendientesRedirect({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      /^NEXT_REDIRECT:\/pendientes\/dream-team$/,
    )
    await expect(DreamTeamPendientesRedirect({ searchParams: Promise.resolve({ grupo: 'fichas' }) })).rejects.toThrow(
      /^NEXT_REDIRECT:\/pendientes\/dream-team\?grupo=fichas$/,
    )
    // Its rule still applies before the redirect (guardian-unico S2).
    expect(exigirAcceso).toHaveBeenCalledWith('/dream-team/pendientes')
  })

  it('/talleres/pendientes → /pendientes/talleres', async () => {
    await expect(TalleresPendientesRedirect({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      /^NEXT_REDIRECT:\/pendientes\/talleres$/,
    )
    await expect(
      TalleresPendientesRedirect({ searchParams: Promise.resolve({ atencion: 'identidad', taller: ['a', 'b'], item: 'aprobar:insc-1' }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/pendientes/talleres?atencion=identidad&taller=a&taller=b&item=aprobar%3Ainsc-1')
  })
})

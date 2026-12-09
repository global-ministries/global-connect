/**
 * The one server guard (odd/tasks/guardian-unico.md, S1-S3): the credentials
 * are read once per request and every protected page asks exigirAcceso.
 */
const rpc = jest.fn()
const resolveCurrentUserSnapshot = jest.fn()
const puedeRegistrarParaNavegacion = jest.fn()
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})

jest.mock('next/navigation', () => ({ redirect: (ruta: string) => redirect(ruta) }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClientOrNull: async () => ({ rpc }) }))
jest.mock('@/lib/auth/currentUserSnapshot', () => ({
  resolveCurrentUserSnapshot: (...a: unknown[]) => resolveCurrentUserSnapshot(...a),
}))
jest.mock('@/lib/platform/dream-team/ficha-persona', () => ({
  puedeRegistrarParaNavegacion: (...a: unknown[]) => puedeRegistrarParaNavegacion(...a),
}))
// React only memoizes `cache` inside a server request; here one Map stands for one request.
jest.mock('react', () => {
  const actual = jest.requireActual('react')
  return {
    ...actual,
    cache: <T,>(fn: () => Promise<T>) => {
      let valor: Promise<T> | undefined
      const memo = () => (valor ??= fn())
      memo.reiniciar = () => {
        valor = undefined
      }
      return memo
    },
  }
})

import { exigirAcceso, resolverCredenciales } from '@/lib/navegacion/acceso'

const reiniciarPeticion = () => (resolverCredenciales as unknown as { reiniciar: () => void }).reiniciar()

const snapshot = (roles: string[], supportCapabilities: string[] = []) => ({
  authUserId: 'auth-1',
  usuario: null,
  roles,
  supportCapabilities,
  platformSession: null,
})

const RESPUESTAS: Record<string, { data: unknown; error: unknown }> = {
  ninos_puede_operar_algun_area: { data: true, error: null },
  ninos_puede_ver_algun_salon: { data: false, error: null },
  ninos_puede_configurar_algun_area: { data: true, error: null },
  ninos_puede_marcar_voluntarios_algun_area: { data: false, error: null },
  estudiantes_acceso: { data: { grupos: 2, lidera: true, vivo: false, gestiona: false }, error: null },
  estudiantes_puede_marcar_voluntarios: { data: true, error: null },
  uno_a_uno_acceso: { data: { lidera: true, supervisa: false, participa: false }, error: null },
  dps_puede_ver: { data: true, error: null },
  dps_puede_planificar: { data: false, error: null },
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarPeticion()
  process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = 'true'
  rpc.mockImplementation(async (nombre: string) => RESPUESTAS[nombre] ?? { data: null, error: { message: 'desconocida' } })
  resolveCurrentUserSnapshot.mockResolvedValue(snapshot(['lider']))
  puedeRegistrarParaNavegacion.mockResolvedValue(false)
})

afterAll(() => {
  delete process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED
})

describe('resolverCredenciales', () => {
  it('reads the session, roles, capabilities and every menu fact', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(snapshot(['lider'], ['support.view']))
    puedeRegistrarParaNavegacion.mockResolvedValue(true)

    const credenciales = await resolverCredenciales()

    expect(credenciales).toEqual(
      expect.objectContaining({
        roles: ['lider'],
        supportCapabilities: ['support.view'],
        platformSession: null,
        ninos: { puedeOperar: true, puedeVerSalon: false, puedeConfigurar: true, puedeMarcarVoluntarios: false },
        estudiantes: { grupos: 2, lidera: true, vivo: false, gestiona: false, voluntarios: true },
        unoAUno: { lidera: true, supervisa: false, participa: false },
        dps: { ver: true, planificar: false },
        dreamTeam: { habilitado: true, puedeRegistrar: true },
      }),
    )
    expect(credenciales.snapshot).toEqual(snapshot(['lider'], ['support.view']))
  })

  it('runs each RPC once per request, however many callers ask', async () => {
    await Promise.all([resolverCredenciales(), resolverCredenciales(), exigirAcceso('/dashboard')])

    const nombres = rpc.mock.calls.map(([nombre]) => nombre)
    expect(nombres.sort()).toEqual(Object.keys(RESPUESTAS).sort())
    expect(resolveCurrentUserSnapshot).toHaveBeenCalledTimes(1)
    expect(puedeRegistrarParaNavegacion).toHaveBeenCalledTimes(1)
  })

  it('fails closed when the facts cannot be read', async () => {
    rpc.mockRejectedValue(new Error('red caída'))

    const credenciales = await resolverCredenciales()

    expect(credenciales.ninos).toEqual({ puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false })
    expect(credenciales.estudiantes).toEqual({ grupos: 0, lidera: false, vivo: false, gestiona: false })
    expect(credenciales.unoAUno).toEqual({ lidera: false, supervisa: false, participa: false })
    expect(credenciales.dps).toEqual({ ver: false, planificar: false })
  })
})

describe('exigirAcceso', () => {
  it('without a session goes to / (S2, S4)', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue({ ...snapshot([]), authUserId: null })
    await expect(exigirAcceso('/configuracion')).rejects.toThrow('redirect:/')
    expect(redirect).toHaveBeenCalledWith('/')
  })

  it('goes to / when the session could not be resolved', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(null)
    await expect(exigirAcceso('/dashboard')).rejects.toThrow('redirect:/')
    expect(redirect).toHaveBeenCalledWith('/')
  })

  it('denied: back to Inicio with the notice (S3)', async () => {
    await expect(exigirAcceso('/configuracion')).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
    expect(redirect).toHaveBeenCalledTimes(1)
  })

  it('an unknown route is denied (fails closed)', async () => {
    await expect(exigirAcceso('/no-registrada')).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })

  it('allowed: returns the credentials and does not redirect', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(snapshot(['pastor']))

    const credenciales = await exigirAcceso('/configuracion')

    expect(credenciales.roles).toEqual(['pastor'])
    expect(credenciales.snapshot?.authUserId).toBe('auth-1')
    expect(redirect).not.toHaveBeenCalled()
  })

  it('a route open to any session lets any signed-in person through', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(snapshot([]))
    await expect(exigirAcceso('/perfil')).resolves.toEqual(expect.objectContaining({ roles: [] }))
  })

  it('decides named keys with the RPC facts of the request', async () => {
    await expect(exigirAcceso('/ninos/checkin')).resolves.toBeTruthy()
    await expect(exigirAcceso('/ninos/salon')).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })
})

// odd/tasks/guardian-unico.md, T2: the people the area A pages must keep letting in.
describe('exigirAcceso: Usuarios and Casas anfitrionas', () => {
  it('a plain member opens their own ficha to edit (the welcome flow) and a family ficha; the page checks the person', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(snapshot(['miembro']))

    await expect(exigirAcceso('/users/[id]/edit')).resolves.toEqual(expect.objectContaining({ roles: ['miembro'] }))
    await expect(exigirAcceso('/users/[id]')).resolves.toBeTruthy()
    expect(redirect).not.toHaveBeenCalled()
  })

  it('a plain member opening /users goes back to Inicio with the notice (S7)', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(snapshot(['miembro']))

    await expect(exigirAcceso('/users')).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
    await expect(exigirAcceso('/users/create')).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })

  it('a líder opens Asignar casa anfitriona (Inicio «Buscar casa») and the list of casas', async () => {
    await expect(exigirAcceso('/grupos-vida/casas-anfitrionas/asignar')).resolves.toBeTruthy()
    await expect(exigirAcceso('/grupos-vida/casas-anfitrionas')).resolves.toBeTruthy()
    expect(redirect).not.toHaveBeenCalled()
  })
})

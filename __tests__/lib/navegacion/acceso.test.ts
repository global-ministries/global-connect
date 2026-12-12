/**
 * The one server guard (odd/tasks/guardian-unico.md, S1-S3): the credentials
 * are read once per request and every protected page asks exigirAcceso.
 */
const rpc = jest.fn()
const from = jest.fn()
const eq = jest.fn()
const resolveCurrentUserSnapshot = jest.fn()
const puedeRegistrarParaNavegacion = jest.fn()
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})

jest.mock('next/navigation', () => ({ redirect: (ruta: string) => redirect(ruta) }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClientOrNull: async () => ({ rpc, from }) }))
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
    cache: <T,>(fn: (...argumentos: unknown[]) => Promise<T>) => {
      let valor: Promise<T> | undefined
      const memo = (...argumentos: unknown[]) => (valor ??= fn(...argumentos))
      memo.reiniciar = () => {
        valor = undefined
      }
      return memo
    },
  }
})

import { cargarMisGruposVida, exigirAcceso, resolverCredenciales } from '@/lib/navegacion/acceso'
import { ENTRADAS_NAVEGACION, filtrarVisibles } from '@/lib/navegacion/registro'

const reiniciarPeticion = () => {
  ;(resolverCredenciales as unknown as { reiniciar: () => void }).reiniciar()
  ;(cargarMisGruposVida as unknown as { reiniciar: () => void }).reiniciar()
}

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
  dream_team_tiene_servicio: { data: true, error: null },
  // odd/tasks/dream-team-asistencia.md T4, L8 (a): the light fact, never the picker (dream_team_asistencia_marcables).
  dream_team_asistencia_puede_pasar_alguna: { data: true, error: null },
  // odd/tasks/mis-hijos-unificado.md S2: one linked child in Estudiantes, one in neither.
  mis_hijos_resumen: {
    data: { respuesta: null, hijos: [{ id: 'h-1', en_ninos: false, en_estudiantes: true }, { id: 'h-2', en_ninos: false, en_estudiantes: false }] },
    error: null,
  },
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarPeticion()
  process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = 'true'
  rpc.mockImplementation(async (nombre: string) => RESPUESTAS[nombre] ?? { data: null, error: { message: 'desconocida' } })
  resolveCurrentUserSnapshot.mockResolvedValue(snapshot(['lider']))
  puedeRegistrarParaNavegacion.mockResolvedValue(false)
  from.mockReturnValue({ select: () => ({ eq }) })
  eq.mockResolvedValue({ data: [], error: null })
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
        // ninos_puede_configurar_algun_area is true: a Niños leader handles «Quiero servir» requests (recien-llegados S5).
        dreamTeam: { habilitado: true, puedeRegistrar: true, tieneServicio: true, pasaAsistencia: true, atiendeInteresServir: true },
        misHijos: true,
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
    expect(credenciales.misHijos).toBe(false)
    expect(credenciales.dreamTeam.tieneServicio).toBe(false)
    expect(credenciales.dreamTeam.pasaAsistencia).toBe(false)
  })

  it('«Mis hijos» needs a linked child in Niños or Estudiantes; a 42501 (minor) is no', async () => {
    const con = async (resumen: { data: unknown; error: unknown }) => {
      reiniciarPeticion()
      rpc.mockImplementation(async (nombre: string) => (nombre === 'mis_hijos_resumen' ? resumen : RESPUESTAS[nombre] ?? { data: null, error: null }))
      return (await resolverCredenciales()).misHijos
    }
    await expect(con({ data: { respuesta: 'si', hijos: [] }, error: null })).resolves.toBe(false)
    await expect(con({ data: { respuesta: null, hijos: [{ id: 'h-1', en_ninos: false, en_estudiantes: false }] }, error: null })).resolves.toBe(false)
    await expect(con({ data: { respuesta: null, hijos: [{ id: 'h-1', en_ninos: true, en_estudiantes: false }] }, error: null })).resolves.toBe(true)
    await expect(con({ data: null, error: { code: '42501', message: 'sin_autoridad' } })).resolves.toBe(false)
  })
})

// odd/tasks/mi-servicio-dream-team.md, S4: «Mi servicio» for who has an active servicio.
describe('resolverCredenciales: Mi servicio (S4)', () => {
  it('reads dream_team_tiene_servicio; anything but true is no', async () => {
    expect((await resolverCredenciales()).dreamTeam.tieneServicio).toBe(true)

    reiniciarPeticion()
    rpc.mockImplementation(async (nombre: string) =>
      nombre === 'dream_team_tiene_servicio' ? { data: null, error: { message: 'caída' } } : (RESPUESTAS[nombre] ?? { data: null, error: null }),
    )
    expect((await resolverCredenciales()).dreamTeam.tieneServicio).toBe(false)
  })

  it('fails closed when it throws, keeping the other facts', async () => {
    rpc.mockImplementation(async (nombre: string) => {
      if (nombre === 'dream_team_tiene_servicio') throw new Error('red caída')
      return RESPUESTAS[nombre]
    })

    const credenciales = await resolverCredenciales()

    expect(credenciales.dreamTeam.tieneServicio).toBe(false)
    expect(credenciales.dps).toEqual({ ver: true, planificar: false })
  })

  it('does not ask with Dream Team off', async () => {
    delete process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED

    const credenciales = await resolverCredenciales()

    expect(credenciales.dreamTeam).toEqual({ habilitado: false, puedeRegistrar: false, tieneServicio: false, pasaAsistencia: false, atiendeInteresServir: false })
    expect(rpc).not.toHaveBeenCalledWith('dream_team_tiene_servicio')
    expect(rpc).not.toHaveBeenCalledWith('dream_team_asistencia_puede_pasar_alguna')
  })

  it('/mis-servicios stays open to any session, with or without a servicio', async () => {
    rpc.mockImplementation(async (nombre: string) => (nombre === 'dream_team_tiene_servicio' ? { data: false, error: null } : RESPUESTAS[nombre]))
    resolveCurrentUserSnapshot.mockResolvedValue(snapshot(['miembro']))

    await expect(exigirAcceso('/mis-servicios')).resolves.toBeTruthy()
    await expect(exigirAcceso('/mis-servicios/[planId]')).resolves.toBeTruthy()
    await expect(exigirAcceso('/mis-servicios/fechas')).resolves.toBeTruthy()
    expect(redirect).not.toHaveBeenCalled()
  })
})

// odd/tasks/dream-team-asistencia.md, T4 (S2): Asistencia for whoever may take attendance in some área, read with the
// light boolean dream_team_asistencia_puede_pasar_alguna (L8 a) instead of the picker on every request.
describe('resolverCredenciales: Dream Team › Asistencia', () => {
  const con = (respuesta: { data: unknown; error: unknown } | Error) => {
    rpc.mockImplementation(async (nombre: string) => {
      if (nombre !== 'dream_team_asistencia_puede_pasar_alguna') return RESPUESTAS[nombre]
      if (respuesta instanceof Error) throw respuesta
      return respuesta
    })
  }

  it('true from dream_team_asistencia_puede_pasar_alguna opens /dream-team/asistencia, without reading the picker', async () => {
    expect((await resolverCredenciales()).dreamTeam.pasaAsistencia).toBe(true)
    await expect(exigirAcceso('/dream-team/asistencia')).resolves.toBeTruthy()
    await expect(exigirAcceso('/dream-team/asistencia/configuracion')).resolves.toBeTruthy()
    expect(rpc).toHaveBeenCalledWith('dream_team_asistencia_puede_pasar_alguna')
    expect(rpc.mock.calls.map(([nombre]) => nombre)).not.toContain('dream_team_asistencia_marcables')
  })

  it.each([
    ['false', { data: false, error: null }],
    ['an error', { data: null, error: { code: '42501', message: 'sin_autoridad' } }],
    ['not a boolean', { data: [{ equipo_id: 'a-1' }], error: null }],
    ['null', { data: null, error: null }],
  ])('%s is no (fails closed), and the page is denied', async (_caso, respuesta) => {
    con(respuesta)
    expect((await resolverCredenciales()).dreamTeam.pasaAsistencia).toBe(false)
    await expect(exigirAcceso('/dream-team/asistencia')).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })

  it('a throw is no, keeping the other facts', async () => {
    con(new Error('red caída'))
    const credenciales = await resolverCredenciales()
    expect(credenciales.dreamTeam.pasaAsistencia).toBe(false)
    expect(credenciales.dreamTeam.tieneServicio).toBe(true)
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

// odd/tasks/guardian-unico.md, S8: whether a person who does not lead or direct belongs or belonged to a group.
describe('resolverCredenciales: Grupos de Vida for members (S8)', () => {
  const miembro = { ...snapshot(['miembro']), usuario: { id: 'u-1' } }
  const fila = (grupo: Record<string, unknown>, cambios: Record<string, unknown> = {}) => ({
    rol: 'Miembro',
    estado: 'activo',
    fecha_asignacion: '2025-02-01',
    fecha_salida: null,
    ...cambios,
    grupo: { id: 'g-1', nombre: 'Jóvenes', activo: true, eliminado: false, temporada: null, ...grupo },
  })

  beforeEach(() => {
    resolveCurrentUserSnapshot.mockResolvedValue(miembro)
  })

  it('reads the person\'s own grupo_miembros rows: one group makes them belong', async () => {
    eq.mockResolvedValue({ data: [fila({})], error: null })

    const credenciales = await resolverCredenciales()

    expect(credenciales.gruposVida).toEqual({ pertenece: true, lidera: false })
    expect(from).toHaveBeenCalledWith('grupo_miembros')
    expect(eq).toHaveBeenCalledWith('usuario_id', 'u-1')
  })

  it('a past group only (inactive group, ended temporada or a leaving date) also counts', async () => {
    eq.mockResolvedValue({ data: [fila({ activo: false }), fila({ id: 'g-2' }, { fecha_salida: '2025-06-01' })], error: null })
    expect((await resolverCredenciales()).gruposVida).toEqual({ pertenece: true, lidera: false })
  })

  it('no row, or only deleted groups: does not belong; the list is denied and one group\'s page is not', async () => {
    eq.mockResolvedValue({ data: [fila({ eliminado: true })], error: null })

    expect((await resolverCredenciales()).gruposVida).toEqual({ pertenece: false, lidera: false })
    await expect(exigirAcceso('/grupos-vida')).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
    await expect(exigirAcceso('/grupos-vida/[id]')).resolves.toBeTruthy()
  })

  it('a member with a group opens the list', async () => {
    eq.mockResolvedValue({ data: [fila({})], error: null })
    await expect(exigirAcceso('/grupos-vida')).resolves.toEqual(expect.objectContaining({ gruposVida: { pertenece: true, lidera: false } }))
  })

  it('fails closed when the rows cannot be read', async () => {
    eq.mockResolvedValue({ data: null, error: { message: 'caída' } })
    expect((await resolverCredenciales()).gruposVida).toEqual({ pertenece: false, lidera: false })
  })

  it.each(['admin', 'pastor', 'director-general', 'director-etapa'])('%s opens the list without the query (the role decides)', async (rol) => {
    resolveCurrentUserSnapshot.mockResolvedValue({ ...snapshot([rol]), usuario: { id: 'u-1' } })

    await expect(exigirAcceso('/grupos-vida')).resolves.toBeTruthy()
    expect(from).not.toHaveBeenCalled()
  })

  it('the page and the credentials share one read per request', async () => {
    eq.mockResolvedValue({ data: [fila({})], error: null })

    await Promise.all([resolverCredenciales(), cargarMisGruposVida('u-1')])

    expect(from).toHaveBeenCalledTimes(1)
  })
})

// odd/tasks/gdv-lider-miembro.md, S1: a real leader is a direction role or an active Líder row (lideraGrupoActual).
describe('resolverCredenciales: who leads a Grupo de Vida (S1)', () => {
  const conUsuario = (roles: string[]) => ({ ...snapshot(roles), usuario: { id: 'u-1' } })
  const fila = (rol: string, cambios: Record<string, unknown> = {}, grupo: Record<string, unknown> = {}) => ({
    rol,
    estado: 'activo',
    fecha_asignacion: '2025-02-01',
    fecha_salida: null,
    ...cambios,
    grupo: { id: 'g-1', nombre: 'Jóvenes', activo: true, eliminado: false, temporada: null, ...grupo },
  })

  it('a lider role with an active Líder row leads', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(conUsuario(['lider']))
    eq.mockResolvedValue({ data: [fila('Líder')], error: null })

    expect((await resolverCredenciales()).gruposVida).toEqual({ pertenece: true, lidera: true })
    expect(eq).toHaveBeenCalledWith('usuario_id', 'u-1')
  })

  it('a member with an active Líder row leads too: the row decides, not the role', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(conUsuario(['miembro']))
    eq.mockResolvedValue({ data: [fila('Líder')], error: null })

    expect((await resolverCredenciales()).gruposVida).toEqual({ pertenece: true, lidera: true })
  })

  it('a bare lider role does not lead: no row, a Miembro row or a Líder row that ended', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(conUsuario(['lider']))
    for (const data of [[], [fila('Miembro')], [fila('Líder', { fecha_salida: '2025-06-01' })], [fila('Líder', {}, { activo: false })]]) {
      reiniciarPeticion()
      eq.mockResolvedValue({ data, error: null })
      expect((await resolverCredenciales()).gruposVida.lidera).toBe(false)
    }
  })

  it('fails closed when the rows cannot be read', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(conUsuario(['lider']))
    eq.mockResolvedValue({ data: null, error: { message: 'caída' } })

    expect((await resolverCredenciales()).gruposVida).toEqual({ pertenece: false, lidera: false })
  })

  // Decision D1: the Colíder stays read-only.
  it.each([['lider'], ['miembro']])('an active Colíder (%s role) does not lead: no Casas Anfitrionas nor Mis solicitudes', async (rol) => {
    resolveCurrentUserSnapshot.mockResolvedValue(conUsuario([rol]))
    eq.mockResolvedValue({ data: [fila('Colíder')], error: null })

    const credenciales = await resolverCredenciales()

    expect(credenciales.gruposVida).toEqual({ pertenece: true, lidera: false })
    const [gruposVida] = filtrarVisibles(ENTRADAS_NAVEGACION.filter((e) => e.id === 'grupos-vida'), credenciales)
    const ids = (gruposVida?.children ?? []).map((h) => h.id)
    expect(ids).not.toContain('gv-casas')
    expect(ids).not.toContain('gv-mis-solicitudes')
  })
})

// odd/tasks/recien-llegados.md, T4 (S5): who handles «Quiero servir» requests, the fact of /dream-team/interesados and
// its menu entry. A DPS / Estudiantes / Niños leader by the facts already read (the ones interes_servir_destinos uses),
// admin or pastor; the Dream Team director by interes_servir_bandeja, asked only with a Dream Team direction capability.
describe('resolverCredenciales: Quiero servir', () => {
  const NADA: Record<string, { data: unknown; error: unknown }> = {
    ...RESPUESTAS,
    ninos_puede_configurar_algun_area: { data: false, error: null },
    estudiantes_acceso: { data: { grupos: 0, lidera: false, vivo: false, gestiona: false }, error: null },
    dps_puede_planificar: { data: false, error: null },
  }
  const sesionCon = (key: string) => ({
    ...snapshot(['miembro']),
    platformSession: { personaId: 'p-1', subjectAuthId: 'auth-1', globalRoles: [], contexts: [], capabilities: [{ key, experience: 'dream_team', scopeType: 'equipo', scopeId: 'eq-1', source: 'dream-team' }] },
  })
  const con = (cambios: Record<string, { data: unknown; error: unknown } | Error>) => {
    rpc.mockImplementation(async (nombre: string) => {
      const r = { ...NADA, ...cambios }[nombre] ?? { data: null, error: { message: 'desconocida' } }
      if (r instanceof Error) throw r
      return r
    })
  }
  const atiende = async () => (await resolverCredenciales()).dreamTeam.atiendeInteresServir

  beforeEach(() => resolveCurrentUserSnapshot.mockResolvedValue(snapshot(['miembro'])))

  it.each([
    ['a Niños leader (configures some área)', { ninos_puede_configurar_algun_area: { data: true, error: null } }],
    ['an Estudiantes leader (gestiona)', { estudiantes_acceso: { data: { grupos: 0, lidera: false, vivo: false, gestiona: true }, error: null } }],
    ['a DPS planner', { dps_puede_planificar: { data: true, error: null } }],
  ])('%s handles them, without reading the inbox', async (_caso, cambios) => {
    con(cambios)
    await expect(atiende()).resolves.toBe(true)
    expect(rpc).not.toHaveBeenCalledWith('interes_servir_bandeja')
  })

  it.each(['admin', 'pastor'])('%s handles them as the Dream Team director', async (rol) => {
    con({})
    resolveCurrentUserSnapshot.mockResolvedValue(snapshot([rol]))
    await expect(atiende()).resolves.toBe(true)
    expect(rpc).not.toHaveBeenCalledWith('interes_servir_bandeja')
  })

  it('a Dream Team direction capability asks the inbox whether they are the director', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(sesionCon('dream_team.direct'))
    con({ interes_servir_bandeja: { data: { director_dream_team: true, destinos: [], solicitudes: [] }, error: null } })
    await expect(atiende()).resolves.toBe(true)
    expect(rpc).toHaveBeenCalledWith('interes_servir_bandeja')
  })

  it.each([
    ['not the director', { data: { director_dream_team: false, destinos: [], solicitudes: [] }, error: null }],
    ['an error', { data: null, error: { message: 'boom' } }],
    ['a throw', new Error('red caída')],
  ])('%s is no (fails closed)', async (_caso, respuesta) => {
    resolveCurrentUserSnapshot.mockResolvedValue(sesionCon('dream_team.org.manage'))
    con({ interes_servir_bandeja: respuesta })
    await expect(atiende()).resolves.toBe(false)
  })

  it('anyone else is no and the inbox is never read; /dream-team/interesados is denied', async () => {
    con({})
    await expect(atiende()).resolves.toBe(false)
    expect(rpc).not.toHaveBeenCalledWith('interes_servir_bandeja')
    await expect(exigirAcceso('/dream-team/interesados')).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })

  it('with Dream Team off it is no', async () => {
    process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = 'false'
    con({ ninos_puede_configurar_algun_area: { data: true, error: null } })
    await expect(atiende()).resolves.toBe(false)
  })
})

// odd/tasks/recesos-y-temporadas.md, T6: the Dirección de Grupos de Vida (whoever directs the Grupos de Vida root,
// copiloto_es_direccion_gdv) opens the reportes the copiloto sends them to, with no direction role. One light RPC
// (gdv_dirige_grupos_vida), asked only with a Dream Team direction capability and no direction role; fails closed.
describe('resolverCredenciales: the Dirección de Grupos de Vida', () => {
  const RUTAS = ['/grupos-vida/reportes/sin-reporte', '/grupos-vida/reportes/asistencia-semanal']
  const sesion = (roles: string[], key?: string) => ({
    ...snapshot(roles),
    usuario: { id: 'u-1' },
    platformSession: key
      ? { personaId: 'u-1', subjectAuthId: 'auth-1', globalRoles: [], contexts: [], capabilities: [{ key, experience: 'dream_team', scopeType: 'equipo', scopeId: 'eq-1', source: 'dream-team' }] }
      : null,
  })
  const dirige = (respuesta: { data: unknown; error: unknown } | Error) =>
    rpc.mockImplementation(async (nombre: string) => {
      const r = nombre === 'gdv_dirige_grupos_vida' ? respuesta : RESPUESTAS[nombre] ?? { data: null, error: { message: 'desconocida' } }
      if (r instanceof Error) throw r
      return r
    })

  it('a Dirección de GdV without a direction role opens sin-reporte and asistencia-semanal', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(sesion(['miembro'], 'dream_team.direct'))
    dirige({ data: true, error: null })

    expect((await resolverCredenciales()).gruposVida).toEqual({ pertenece: false, lidera: false, direccion: true })
    for (const ruta of RUTAS) await expect(exigirAcceso(ruta)).resolves.toBeTruthy()
    expect(rpc.mock.calls.filter(([nombre]) => nombre === 'gdv_dirige_grupos_vida')).toHaveLength(1)
  })

  it('a member cannot, and is never asked', async () => {
    resolveCurrentUserSnapshot.mockResolvedValue(sesion(['miembro']))
    dirige({ data: true, error: null })

    for (const ruta of RUTAS) await expect(exigirAcceso(ruta)).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
    expect(rpc).not.toHaveBeenCalledWith('gdv_dirige_grupos_vida')
  })

  it.each([
    ['another dirección', { data: false, error: null }],
    ['an error', { data: null, error: { message: 'boom' } }],
    ['a throw', new Error('red caída')],
  ])('a Dream Team director of %s cannot (fails closed)', async (_caso, respuesta) => {
    resolveCurrentUserSnapshot.mockResolvedValue(sesion(['miembro'], 'dream_team.org.manage'))
    dirige(respuesta)

    expect((await resolverCredenciales()).gruposVida.direccion).toBe(false)
    for (const ruta of RUTAS) await expect(exigirAcceso(ruta)).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })

  it.each(['admin', 'pastor', 'director-general', 'director-etapa'])('%s opens both by role, without the RPC', async (rol) => {
    resolveCurrentUserSnapshot.mockResolvedValue(sesion([rol], 'dream_team.direct'))

    for (const ruta of RUTAS) await expect(exigirAcceso(ruta)).resolves.toBeTruthy()
    expect(rpc).not.toHaveBeenCalledWith('gdv_dirige_grupos_vida')
  })
})

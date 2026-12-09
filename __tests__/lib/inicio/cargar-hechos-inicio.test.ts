import { cargarHechosInicio, type ClienteInicio } from '@/lib/inicio/cargar-hechos'
import { HECHOS_VACIOS } from '@/lib/inicio/hechos'

const adminFrom = jest.fn()
const obtenerCasasRevisionPendiente = jest.fn()
const obtenerGruposSinCasaAnfitriona = jest.fn()
const cargarPendientesCargo = jest.fn()
const resolverCredenciales = jest.fn()

jest.mock('@/lib/inicio/cargar-pendientes', () => ({ cargarPendientesCargo: (...a: unknown[]) => cargarPendientesCargo(...a) }))
jest.mock('@/lib/navegacion/acceso', () => ({ resolverCredenciales: () => resolverCredenciales() }))
jest.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => ({ from: adminFrom }) }))
jest.mock('@/lib/actions/casas-anfitrionas.actions', () => ({
  obtenerCasasRevisionPendiente: () => obtenerCasasRevisionPendiente(),
  obtenerGruposSinCasaAnfitriona: (input: unknown) => obtenerGruposSinCasaAnfitriona(input),
}))

type Resultado = { data: unknown; error: unknown; count?: number | null }

// Chainable PostgREST query that resolves to one result.
function consulta(resultado: Resultado | (() => never)) {
  const q: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'is', 'in']) q[m] = jest.fn(() => q)
  const resolver = () => (typeof resultado === 'function' ? resultado() : resultado)
  q.maybeSingle = jest.fn(() => Promise.resolve().then(resolver))
  q.then = (ok: (r: Resultado) => unknown, mal: (e: unknown) => unknown) => Promise.resolve().then(resolver).then(ok, mal)
  return q
}

const ok = (data: unknown): Resultado => ({ data, error: null })
const fallo = (mensaje: string): Resultado => ({ data: null, error: { message: mensaje } })

function clienteSesion(tablas: Record<string, Resultado | (() => never)>, rpcs: Record<string, Resultado | (() => never)>) {
  return {
    from: jest.fn((tabla: string) => consulta(tablas[tabla] ?? ok([]))),
    rpc: jest.fn((nombre: string) => {
      const r = rpcs[nombre] ?? ok(null)
      return Promise.resolve().then(() => (typeof r === 'function' ? r() : r))
    }),
  }
}

const TABLAS = {
  grupo_miembros: ok([
    { grupo_id: 'g-1', rol: 'Líder', estado: 'activo', grupo: { nombre: 'Hombres +36', activo: true, eliminado: false } },
    { grupo_id: 'g-2', rol: 'Colíder', estado: null, grupo: { nombre: 'Matrimonios', activo: true, eliminado: false } },
    { grupo_id: 'g-3', rol: 'Miembro', estado: 'inactivo', grupo: { nombre: 'Viejo', activo: true, eliminado: false } },
    { grupo_id: 'g-4', rol: 'Miembro', estado: 'activo', grupo: { nombre: 'Borrado', activo: true, eliminado: true } },
  ]),
  segmento_lideres: ok([{ id: 'sl-1' }]),
  director_general_segmentos: ok([{ segmento_id: 'seg-1' }]),
  dream_team_servicios: ok([
    { id: 's-1', equipo_id: 'eq-ninos', rol: { nivel: 'director' } },
    { id: 's-2', equipo_id: 'eq-host', rol: null },
  ]),
}

const RPCS = {
  es_admin_o_pastor: ok(false),
  contar_solicitudes_pendientes: ok(2),
  // mis-hijos-unificado T2: the unified summary; only children in Niños or Estudiantes count (L3).
  mis_hijos_resumen: ok({
    respuesta: null,
    hijos: [
      { id: 'n-1', nombre: 'Sofía', en_ninos: true, en_estudiantes: false },
      { id: 'n-2', nombre: 'Mateo', en_ninos: false, en_estudiantes: true },
      { id: 'n-3', nombre: 'Ana', en_ninos: false, en_estudiantes: false },
    ],
  }),
  hizo_proximo_paso: ok(true),
}

function preparar({ usuario = ok({ id: 'u-1', telefono: '0414', fecha_nacimiento: '1990-05-01' }) as Resultado, tablas = {}, rpcs = {} } = {}) {
  adminFrom.mockImplementation(() => consulta(usuario))
  return clienteSesion({ ...TABLAS, ...tablas }, { ...RPCS, ...rpcs })
}

const cargar = (cliente: ReturnType<typeof clienteSesion>) => cargarHechosInicio(cliente as unknown as ClienteInicio, { id: 'auth-1' })

describe('cargarHechosInicio', () => {
  let consoleError: jest.SpyInstance

  beforeEach(() => {
    jest.clearAllMocks()
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    obtenerCasasRevisionPendiente.mockResolvedValue({ success: true, data: [{}, {}, {}] })
    obtenerGruposSinCasaAnfitriona.mockResolvedValue({ success: true, data: [{}] })
    cargarPendientesCargo.mockResolvedValue({ reportesSinCargar: 0, lideresSinReporte: 0, marcarProximoPaso: 0 })
    resolverCredenciales.mockResolvedValue({ dreamTeam: { habilitado: true, puedeRegistrar: false } })
  })

  afterEach(() => consoleError.mockRestore())

  it('junta los hechos de cada fuente', async () => {
    const cliente = preparar()

    await expect(cargar(cliente)).resolves.toEqual({
      ...HECHOS_VACIOS,
      usuarioId: 'u-1',
      esAdminOPastor: false,
      grupos: [
        { grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Líder' },
        { grupoId: 'g-2', nombre: 'Matrimonios', rol: 'Colíder' },
      ],
      etapasDirigidas: ['sl-1'],
      segmentosDirigidos: ['seg-1'],
      serviciosActivos: [
        { servicioId: 's-1', equipoId: 'eq-ninos', nivel: 'director' },
        { servicioId: 's-2', equipoId: 'eq-host', nivel: null },
      ],
      hijos: 2,
      respuestaHijos: null,
      perfilCompleto: true,
      hizoProximoPaso: true,
      pendientes: { ...HECHOS_VACIOS.pendientes, solicitudesGrupo: 2, casasPorRevisar: 3, gruposSinCasa: 1 },
    })
    expect(cliente.rpc).toHaveBeenCalledWith('es_admin_o_pastor', { p_auth_id: 'auth-1' })
    expect(cliente.rpc).toHaveBeenCalledWith('hizo_proximo_paso', { p_usuario_id: 'u-1' })
    expect(obtenerGruposSinCasaAnfitriona).toHaveBeenCalledWith({ scope: 'active' })
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('una fuente que falla queda vacía sin romper las demás', async () => {
    const cliente = preparar({
      tablas: { grupo_miembros: fallo('permission denied') },
      rpcs: {
        mis_hijos_resumen: () => {
          throw new Error('timeout')
        },
        hizo_proximo_paso: fallo('function hizo_proximo_paso does not exist'),
      },
    })
    obtenerCasasRevisionPendiente.mockRejectedValue(new Error('caído'))

    const hechos = await cargar(cliente)

    expect(hechos.grupos).toEqual([])
    expect(hechos.hijos).toBe(0)
    expect(hechos.respuestaHijos).toBeUndefined()
    expect(hechos.hizoProximoPaso).toBeNull()
    expect(hechos.pendientes.casasPorRevisar).toBe(0)
    expect(hechos.etapasDirigidas).toEqual(['sl-1'])
    expect(hechos.serviciosActivos).toHaveLength(2)
    expect(hechos.pendientes.solicitudesGrupo).toBe(2)
    expect(consoleError).toHaveBeenCalledTimes(4)
  })

  it('cuenta los pendientes de lo que tiene a cargo', async () => {
    cargarPendientesCargo.mockResolvedValue({ reportesSinCargar: 1, lideresSinReporte: 4, marcarProximoPaso: 3 })
    const cliente = preparar()

    const hechos = await cargar(cliente)

    expect(cargarPendientesCargo).toHaveBeenCalledWith(cliente, {
      usuarioId: 'u-1',
      hoy: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      gruposLider: ['g-1'],
      etapas: ['sl-1'],
      segmentos: ['seg-1'],
      areas: ['eq-ninos'],
    })
    expect(hechos.pendientes).toMatchObject({ reportesSinCargar: 1, lideresSinReporte: 4, marcarProximoPaso: 3, solicitudesGrupo: 2 })
  })

  it('sin cargos no busca pendientes de cargo', async () => {
    const cliente = preparar({ tablas: { grupo_miembros: ok([]), segmento_lideres: ok([]), director_general_segmentos: ok([]), dream_team_servicios: ok([]) } })

    await cargar(cliente)

    expect(cargarPendientesCargo).not.toHaveBeenCalled()
  })

  it('marca el perfil incompleto sin teléfono o fecha de nacimiento', async () => {
    const hechos = await cargar(preparar({ usuario: ok({ id: 'u-1', telefono: ' ', fecha_nacimiento: '1990-05-01' }) }))
    expect(hechos.perfilCompleto).toBe(false)
  })

  it('a un menor no le busca hijos', async () => {
    const cliente = preparar({ usuario: ok({ id: 'u-1', telefono: '0414', fecha_nacimiento: '2015-01-01' }) })
    const hechos = await cargar(cliente)
    expect(hechos.hijos).toBe(0)
    expect(hechos.respuestaHijos).toBeUndefined()
    expect(cliente.rpc).not.toHaveBeenCalledWith('mis_hijos_resumen')
  })

  it('lee la respuesta guardada; un 42501 deja la respuesta desconocida, sin hijos', async () => {
    await expect(cargar(preparar({ rpcs: { mis_hijos_resumen: ok({ respuesta: 'no', hijos: [] }) } }))).resolves.toMatchObject({ hijos: 0, respuestaHijos: 'no' })
    const sinAutoridad = await cargar(preparar({ rpcs: { mis_hijos_resumen: { data: null, error: { code: '42501', message: 'sin_autoridad' } } } }))
    expect(sinAutoridad.hijos).toBe(0)
    expect(sinAutoridad.respuestaHijos).toBeUndefined()
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('una fecha de nacimiento desconocida cuenta como adulto, como la tarjeta Mis hijos', async () => {
    await expect(cargar(preparar({ usuario: ok({ id: 'u-1', telefono: '0414', fecha_nacimiento: null }) }))).resolves.toMatchObject({ esMayorDeEdad: true })
    await expect(cargar(preparar())).resolves.toMatchObject({ esMayorDeEdad: true })
    await expect(cargar(preparar({ usuario: ok({ id: 'u-1', telefono: '0414', fecha_nacimiento: '2015-01-01' }) }))).resolves.toMatchObject({ esMayorDeEdad: false })
  })

  // S16 (2): the area coordinator (nivel coordinador → dream_team.coordinate) counts its area, as a director.
  it('el coordinador de área pide los pendientes de su área; el voluntario no', async () => {
    const cliente = preparar({
      tablas: {
        grupo_miembros: ok([]),
        segmento_lideres: ok([]),
        director_general_segmentos: ok([]),
        dream_team_servicios: ok([
          { id: 's-1', equipo_id: 'eq-host', rol: { nivel: 'coordinador' } },
          { id: 's-2', equipo_id: 'eq-prod', rol: { nivel: 'voluntario' } },
          { id: 's-3', equipo_id: 'eq-sonido', rol: { nivel: 'lider' } },
        ]),
      },
    })

    await cargar(cliente)

    expect(cargarPendientesCargo).toHaveBeenCalledWith(cliente, expect.objectContaining({ areas: ['eq-host'] }))
  })

  describe('tickets de soporte (S16.3)', () => {
    const ABIERTOS = ['received', 'in_review', 'in_progress']

    it('quien atiende soporte recibe los tickets abiertos de la cola', async () => {
      const cliente = preparar({ tablas: { support_user_capabilities: ok([{ capability: 'support.reply' }]), support_tickets: { data: null, error: null, count: 4 } } })

      const hechos = await cargar(cliente)

      expect(hechos.pendientes.ticketsAbiertos).toBe(4)
      const tickets = cliente.from.mock.results[cliente.from.mock.calls.findIndex(([t]) => t === 'support_tickets')].value
      expect(tickets.select).toHaveBeenCalledWith('id', { count: 'exact', head: true })
      expect(tickets.in).toHaveBeenCalledWith('status', ABIERTOS)
      const capacidades = cliente.from.mock.results[cliente.from.mock.calls.findIndex(([t]) => t === 'support_user_capabilities')].value
      expect(capacidades.eq).toHaveBeenCalledWith('usuario_id', 'u-1')
      expect(capacidades.is).toHaveBeenCalledWith('revoked_at', null)
    })

    it('quien no atiende soporte no cuenta tickets', async () => {
      const cliente = preparar({ tablas: { support_user_capabilities: ok([]), support_tickets: { data: null, error: null, count: 9 } } })

      const hechos = await cargar(cliente)

      expect(hechos.pendientes.ticketsAbiertos).toBe(0)
      expect(cliente.from).not.toHaveBeenCalledWith('support_tickets')
    })

    it('si el conteo falla queda en 0 sin romper lo demás', async () => {
      const cliente = preparar({ tablas: { support_user_capabilities: ok([{ capability: 'support.view' }]), support_tickets: fallo('permission denied') } })

      const hechos = await cargar(cliente)

      expect(hechos.pendientes.ticketsAbiertos).toBe(0)
      expect(hechos.pendientes.solicitudesGrupo).toBe(2)
      expect(consoleError).toHaveBeenCalledTimes(1)
    })
  })

  // odd/tasks/mi-servicio-dream-team.md, S5: urgentes + por activar of dream_team_pendientes_resumen.
  describe('pendientes de Dream Team (S5)', () => {
    const flagOriginal = process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED
    const SIN_CARGOS = { grupo_miembros: ok([]), segmento_lideres: ok([]), director_general_segmentos: ok([]) }
    const RESUMEN = ok([{ urgentes: 3, por_activar: 4, sin_turno: 9, fichas_incompletas: 2 }])
    const servicio = (nivel: string) => ok([{ id: 's-1', equipo_id: 'eq-host', rol: { nivel } }])
    const pidioResumen = (cliente: ReturnType<typeof clienteSesion>) =>
      cliente.rpc.mock.calls.some(([nombre]) => nombre === 'dream_team_pendientes_resumen')

    beforeEach(() => {
      process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = 'true'
    })
    afterAll(() => {
      if (flagOriginal === undefined) delete process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED
      else process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = flagOriginal
    })

    it('quien tiene un área a cargo cuenta urgentes + por activar', async () => {
      const cliente = preparar({ tablas: { ...SIN_CARGOS, dream_team_servicios: servicio('coordinador') }, rpcs: { dream_team_pendientes_resumen: RESUMEN } })

      const hechos = await cargar(cliente)

      expect(hechos.pendientes.dreamTeam).toBe(7)
      expect(pidioResumen(cliente)).toBe(true)
      expect(resolverCredenciales).not.toHaveBeenCalled()
    })

    it('quien registra personas sin área a cargo también lo cuenta', async () => {
      resolverCredenciales.mockResolvedValue({ dreamTeam: { habilitado: true, puedeRegistrar: true } })
      const cliente = preparar({ tablas: { ...SIN_CARGOS, dream_team_servicios: servicio('voluntario') }, rpcs: { dream_team_pendientes_resumen: RESUMEN } })

      expect((await cargar(cliente)).pendientes.dreamTeam).toBe(7)
    })

    it('un servidor sin área a cargo ni registro no lo pide', async () => {
      const cliente = preparar({ tablas: { ...SIN_CARGOS, dream_team_servicios: servicio('voluntario') }, rpcs: { dream_team_pendientes_resumen: RESUMEN } })

      expect((await cargar(cliente)).pendientes.dreamTeam).toBe(0)
      expect(pidioResumen(cliente)).toBe(false)
    })

    it('si el resumen o las credenciales fallan queda en 0 sin romper lo demás', async () => {
      const cliente = preparar({ tablas: { ...SIN_CARGOS, dream_team_servicios: servicio('director') }, rpcs: { dream_team_pendientes_resumen: fallo('permission denied') } })
      const hechos = await cargar(cliente)
      expect(hechos.pendientes.dreamTeam).toBe(0)
      expect(hechos.pendientes.solicitudesGrupo).toBe(2)

      resolverCredenciales.mockRejectedValue(new Error('caído'))
      const otro = preparar({ tablas: { ...SIN_CARGOS, dream_team_servicios: servicio('voluntario') }, rpcs: { dream_team_pendientes_resumen: RESUMEN } })
      expect((await cargar(otro)).pendientes.dreamTeam).toBe(0)
      expect(pidioResumen(otro)).toBe(false)
    })

    it('con Dream Team apagado no lo pide', async () => {
      delete process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED
      const cliente = preparar({ tablas: { ...SIN_CARGOS, dream_team_servicios: servicio('director') }, rpcs: { dream_team_pendientes_resumen: RESUMEN } })

      expect((await cargar(cliente)).pendientes.dreamTeam).toBe(0)
      expect(pidioResumen(cliente)).toBe(false)
    })
  })

  it('sin fila en usuarios devuelve los hechos vacíos', async () => {
    const cliente = preparar({ usuario: ok(null) })
    await expect(cargar(cliente)).resolves.toEqual(HECHOS_VACIOS)
    expect(cliente.from).not.toHaveBeenCalled()
  })
})

// odd/tasks/ninos-estudiantes-rol.md T4 (S1-S5): the role summaries are read only with the role the menu
// already resolved (resolverCredenciales), and the Niños service of today only for who serves.
describe('cargarHechosInicio · Niños y Estudiantes por rol', () => {
  const NINGUNO = { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false }
  const SIN_ESTUDIANTES = { grupos: 0, lidera: false, vivo: false, gestiona: false }
  const roles = (r: { ninos?: Partial<typeof NINGUNO>; estudiantes?: Partial<typeof SIN_ESTUDIANTES> & { reportes?: boolean } } = {}) => ({
    ninos: { ...NINGUNO, ...r.ninos },
    estudiantes: { ...SIN_ESTUDIANTES, ...r.estudiantes },
  })
  const SIN_SERVICIOS = { dream_team_servicios: ok([]) }
  const llamadas = (cliente: ReturnType<typeof clienteSesion>) => cliente.rpc.mock.calls.map(([nombre]) => nombre)

  let consoleError: jest.SpyInstance
  beforeEach(() => {
    jest.clearAllMocks()
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    obtenerCasasRevisionPendiente.mockResolvedValue({ success: true, data: [] })
    obtenerGruposSinCasaAnfitriona.mockResolvedValue({ success: true, data: [] })
    cargarPendientesCargo.mockResolvedValue({ reportesSinCargar: 0, lideresSinReporte: 0, marcarProximoPaso: 0 })
  })
  afterEach(() => consoleError.mockRestore())

  it('sin roles ni servicios no llama a ninguna RPC de resumen ni de servicio de Niños', async () => {
    const cliente = preparar({ tablas: SIN_SERVICIOS })

    const hechos = await cargarHechosInicio(cliente as unknown as ClienteInicio, { id: 'auth-1' }, roles())

    expect(llamadas(cliente)).not.toContain('ninos_inicio_resumen')
    expect(llamadas(cliente)).not.toContain('estudiantes_inicio_resumen')
    expect(llamadas(cliente)).not.toContain('ninos_mi_servicio_hoy')
    expect(hechos).toMatchObject({ ninos: {}, estudiantes: {}, ninosHoy: [], gruposEstudiantes: [] })
  })

  it('sin credenciales (llamada anterior) se comporta como sin roles', async () => {
    const cliente = preparar({ tablas: SIN_SERVICIOS })
    await cargar(cliente)
    expect(llamadas(cliente)).not.toContain('ninos_inicio_resumen')
    expect(llamadas(cliente)).not.toContain('estudiantes_inicio_resumen')
  })

  it.each([['puedeOperar'], ['puedeVerSalon'], ['puedeConfigurar']] as const)('con %s lee el resumen de Niños', async (rol) => {
    const cliente = preparar({ tablas: SIN_SERVICIOS, rpcs: { ninos_inicio_resumen: ok({ coordinador: { en_vivo: [], turnos_sin_cubrir: 2 } }) } })

    const hechos = await cargarHechosInicio(cliente as unknown as ClienteInicio, { id: 'auth-1' }, roles({ ninos: { [rol]: true } }))

    expect(cliente.rpc).toHaveBeenCalledWith('ninos_inicio_resumen')
    expect(hechos.ninos).toEqual({ coordinador: { enVivo: [], turnosSinCubrir: 2 } })
  })

  it('solo marcar voluntarios no es un rol del bloque Niños hoy', async () => {
    const cliente = preparar({ tablas: SIN_SERVICIOS })
    await cargarHechosInicio(cliente as unknown as ClienteInicio, { id: 'auth-1' }, roles({ ninos: { puedeMarcarVoluntarios: true } }))
    expect(llamadas(cliente)).not.toContain('ninos_inicio_resumen')
  })

  it.each([['lidera'], ['vivo'], ['gestiona'], ['reportes']] as const)('con %s lee el resumen de Estudiantes y suma los visitantes por confirmar', async (rol) => {
    const lidera = [
      { grupo_id: 'g-1', nombre: 'A', horario: [], miembros: 5, visitantes: 2, visitantes_por_confirmar: 2 },
      { grupo_id: 'g-2', nombre: 'B', horario: [], miembros: 5, visitantes: 1, visitantes_por_confirmar: 1 },
    ]
    const cliente = preparar({ tablas: SIN_SERVICIOS, rpcs: { estudiantes_inicio_resumen: ok({ lidera }) } })

    const hechos = await cargarHechosInicio(cliente as unknown as ClienteInicio, { id: 'auth-1' }, roles({ estudiantes: { [rol]: true } }))

    expect(cliente.rpc).toHaveBeenCalledWith('estudiantes_inicio_resumen')
    expect(hechos.estudiantes.lidera).toHaveLength(2)
    expect(hechos.pendientes.visitantesPorConfirmar).toBe(3)
  })

  it('quien sirve en Dream Team lee su servicio de Niños de hoy', async () => {
    const cliente = preparar({
      rpcs: { ninos_mi_servicio_hoy: ok([{ turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', salon_id: null, salon: null, rol: 'Anfitrión' }]) },
    })

    const hechos = await cargarHechosInicio(cliente as unknown as ClienteInicio, { id: 'auth-1' }, roles())

    expect(cliente.rpc).toHaveBeenCalledWith('ninos_mi_servicio_hoy')
    expect(hechos.ninosHoy).toEqual([{ turnoId: 't-1', turno: 'Primer servicio', hora: '09:00:00', salonId: null, salon: null, rol: 'Anfitrión' }])
  })

  it('el estudiante sin credencial recibe «Tu grupo» del objeto que devuelve la RPC propia', async () => {
    const cliente = preparar({ tablas: SIN_SERVICIOS, rpcs: { estudiantes_mi_grupo: ok({ grupos: [{ id: 'ge-1', nombre: 'Chicas', subarea: 'Inside Out', zona: null, horario: [], lideres: [] }] }) } })

    const hechos = await cargarHechosInicio(cliente as unknown as ClienteInicio, { id: 'auth-1' }, roles())

    expect(hechos.gruposEstudiantes).toEqual([{ id: 'ge-1', nombre: 'Chicas', subarea: 'Inside Out', zona: null, horario: [], lideres: [] }])
  })

  it('un resumen que falla queda vacío sin romper los demás hechos', async () => {
    const cliente = preparar({ tablas: SIN_SERVICIOS, rpcs: { ninos_inicio_resumen: fallo('boom'), estudiantes_inicio_resumen: fallo('boom') } })

    const hechos = await cargarHechosInicio(cliente as unknown as ClienteInicio, { id: 'auth-1' }, roles({ ninos: { puedeConfigurar: true }, estudiantes: { gestiona: true } }))

    expect(hechos).toMatchObject({ ninos: {}, estudiantes: {}, usuarioId: 'u-1' })
    expect(hechos.pendientes.solicitudesGrupo).toBe(2)
  })
})

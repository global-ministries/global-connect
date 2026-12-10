/**
 * Dream Team attendance of any área (odd/tasks/dream-team-asistencia.md, T4,
 * S2-S4): reading the T2 RPCs (marcables, planilla), the picker, the counts,
 * who can still be added as an extra, the Spanish errors and the per-área
 * configuration permissions (the same capability checks as the T1 RPCs).
 */
import {
  agruparPorSubarea,
  areasConfigurables,
  candidatosExtra,
  contarAsistencia,
  elegirMarcable,
  etiquetaMarcable,
  leerMarcables,
  leerPlanillaAsistencia,
  mensajeErrorAsistencia,
  permisosConfiguracion,
  servidoresActivosDeArea,
  urlAsistencia,
  type FilaAsistencia,
} from '@/lib/platform/dream-team/asistencia'

const fila = (cambios: Partial<FilaAsistencia> = {}): FilaAsistencia => ({
  servicioId: 's-1',
  personaId: 'p-1',
  nombre: 'Ana',
  apellido: 'Pérez',
  subareaId: 'e-1',
  subarea: 'Cámaras',
  esperado: true,
  estado: null,
  justificadoPorDps: false,
  marcadoAt: null,
  estadoEfectivo: null,
  ...cambios,
})

const MARCABLES = [
  { equipo_id: 'a-1', equipo: 'Producción', turno_id: 't-1', turno: 'Domingo 9am', hora: '09:00:00', campus_id: 'c-1', campus: 'Central', fecha: '2026-12-06' },
  { equipo_id: 'a-1', equipo: 'Producción', turno_id: 't-2', turno: 'Domingo 11am', hora: '11:00:00', campus_id: 'c-1', campus: 'Central', fecha: '2026-11-29' },
]

describe('leerMarcables', () => {
  it('reads the rows in the order the RPC gives (newest first) and shortens the hour', () => {
    expect(leerMarcables(MARCABLES)).toEqual([
      { equipoId: 'a-1', equipo: 'Producción', turnoId: 't-1', turno: 'Domingo 9am', hora: '09:00', campusId: 'c-1', campus: 'Central', fecha: '2026-12-06' },
      { equipoId: 'a-1', equipo: 'Producción', turnoId: 't-2', turno: 'Domingo 11am', hora: '11:00', campusId: 'c-1', campus: 'Central', fecha: '2026-11-29' },
    ])
  })

  it('anything but a list, or a row without its ids, is left out', () => {
    expect(leerMarcables(null)).toEqual([])
    expect(leerMarcables({})).toEqual([])
    expect(leerMarcables([{ equipo: 'x' }])).toEqual([])
  })
})

describe('the picker', () => {
  const marcables = leerMarcables(MARCABLES)

  it('picks the área · turno · fecha of the URL, else the most recent', () => {
    expect(elegirMarcable(marcables, { area: 'a-1', turno: 't-2', fecha: '2026-11-29' })).toBe(marcables[1])
    expect(elegirMarcable(marcables, { area: 'a-1', turno: 't-2', fecha: '2026-12-06' })).toBe(marcables[0])
    expect(elegirMarcable(marcables, {})).toBe(marcables[0])
    expect(elegirMarcable([], {})).toBeNull()
  })

  it('labels each option «área · turno · fecha», with the campus only when there are several', () => {
    expect(etiquetaMarcable(marcables[0], '2026-12-09')).toBe('Producción · Domingo 9am · Domingo 6 dic')
    expect(etiquetaMarcable(marcables[0], '2026-12-09', true)).toBe('Producción · Domingo 9am (Central) · Domingo 6 dic')
  })

  it('keeps the choice in the URL', () => {
    expect(urlAsistencia(marcables[1])).toBe('/dream-team/asistencia?area=a-1&turno=t-2&fecha=2026-11-29')
  })
})

describe('leerPlanillaAsistencia', () => {
  it('reads the planilla of T2 (editable, servidores with their mark, DPS notice and estado efectivo)', () => {
    const planilla = leerPlanillaAsistencia({
      equipo_id: 'a-1',
      equipo: 'Producción',
      turno_id: 't-1',
      turno: 'Domingo 9am',
      fecha: '2026-12-06',
      hoy: '2026-12-09',
      editable: true,
      servidores: [
        {
          servicio_id: 's-1', persona_id: 'p-1', nombre: 'Ana', apellido: 'Pérez', subarea_id: 'e-1', subarea: 'Cámaras',
          esperado: true, estado: null, justificado_por_dps: true, marcado_por: null, marcado_at: null, estado_efectivo: 'justificado',
        },
        {
          servicio_id: 's-2', persona_id: 'p-2', nombre: 'Luis', apellido: null, subarea_id: 'e-2', subarea: 'Sonido',
          esperado: false, estado: 'presente', justificado_por_dps: false, marcado_por: 'u-9', marcado_at: '2026-12-06T13:05:00Z', estado_efectivo: 'presente',
        },
        { servicio_id: 's-3', estado: 'tarde', estado_efectivo: 'otro' },
      ],
    })
    expect(planilla).toEqual({
      equipoId: 'a-1',
      equipo: 'Producción',
      turnoId: 't-1',
      turno: 'Domingo 9am',
      fecha: '2026-12-06',
      hoy: '2026-12-09',
      editable: true,
      servidores: [
        fila({ justificadoPorDps: true, estadoEfectivo: 'justificado' }),
        fila({ servicioId: 's-2', personaId: 'p-2', nombre: 'Luis', apellido: null, subareaId: 'e-2', subarea: 'Sonido', esperado: false, estado: 'presente', marcadoAt: '2026-12-06T13:05:00Z', estadoEfectivo: 'presente' }),
        fila({ servicioId: 's-3', personaId: '', nombre: '', apellido: null, subareaId: '', subarea: '', esperado: false }),
      ],
    })
  })

  it('editable only when the RPC says true', () => {
    expect(leerPlanillaAsistencia({ editable: 'true', servidores: null }).editable).toBe(false)
    expect(leerPlanillaAsistencia(null).servidores).toEqual([])
  })
})

describe('counts and groups', () => {
  const filas = [
    fila({ servicioId: 'a', estadoEfectivo: 'presente', estado: 'presente' }),
    fila({ servicioId: 'b', estadoEfectivo: 'justificado', justificadoPorDps: true }),
    fila({ servicioId: 'c', estadoEfectivo: 'ausente', subareaId: 'e-2', subarea: 'Sonido' }),
    fila({ servicioId: 'd', subareaId: 'e-2', subarea: 'Sonido' }),
  ]

  it('counts by the estado efectivo (a DPS notice is justificado, an unmarked row after the window is ausente)', () => {
    expect(contarAsistencia(filas)).toEqual({ presentes: 1, justificados: 1, ausentes: 1, sinMarcar: 1 })
  })

  it('groups by sub-área in the server order', () => {
    expect(agruparPorSubarea(filas).map((g) => [g.id, g.nombre, g.filas.map((f) => f.servicioId)])).toEqual([
      ['e-1', 'Cámaras', ['a', 'b']],
      ['e-2', 'Sonido', ['c', 'd']],
    ])
  })

  it('extras: the active servers of the área not in the planilla yet', () => {
    const activos = [
      { servicioId: 'a', personaId: 'p-a', nombre: 'Ana Pérez', subarea: 'Cámaras' },
      { servicioId: 'z', personaId: 'p-z', nombre: 'Zoe Ruiz', subarea: 'Sonido' },
    ]
    expect(candidatosExtra(activos, filas)).toEqual([activos[1]])
  })
})

describe('mensajeErrorAsistencia', () => {
  const error = (message: string, code = '22023') => ({ code, message })

  it('42501 is a friendly sentence for each action', () => {
    expect(mensajeErrorAsistencia(error('sin_autoridad', '42501'), 'marcar')).toBe('No puedes pasar asistencia en esta área.')
    expect(mensajeErrorAsistencia(error('sin_autoridad', '42501'), 'planilla')).toBe('No puedes pasar asistencia en esta área.')
    expect(mensajeErrorAsistencia(error('sin_autoridad', '42501'), 'designar')).toBe(
      'Solo la dirección o la coordinación del área elige quién pasa asistencia.',
    )
    expect(mensajeErrorAsistencia(error('permission denied', '42501'), 'minimo')).toBe('Solo la dirección del área fija el mínimo por turno.')
  })

  it('maps the T1 / T2 codes', () => {
    expect(mensajeErrorAsistencia(error('fecha_invalida'), 'marcar')).toBe('La asistencia se pasa el mismo día y hasta 14 días después.')
    expect(mensajeErrorAsistencia(error('fecha_invalida'), 'planilla')).toBe('Ese turno no se da en esa fecha.')
    expect(mensajeErrorAsistencia(error('servicio_invalido'), 'marcar')).toBe('Esa persona ya no sirve activa en el área. Actualiza la página.')
    expect(mensajeErrorAsistencia(error('area_con_asistencia_propia'), 'planilla')).toBe(
      'Niños y Estudiantes pasan asistencia de sus servidores en sus propias pantallas.',
    )
    expect(mensajeErrorAsistencia(error('no_es_servidor'), 'designar')).toBe('Solo puedes designar a alguien que sirve activo en el área.')
    expect(mensajeErrorAsistencia(error('minimo_invalido'), 'minimo')).toBe('El mínimo por turno va de 0 a 100.')
    expect(mensajeErrorAsistencia(error('turno_invalido'), 'minimo')).toBe('Ese turno no está entre los turnos del área.')
  })

  it('anything else is the generic sentence of the action', () => {
    expect(mensajeErrorAsistencia(null, 'planilla')).toBe('No se pudo cargar la asistencia.')
    expect(mensajeErrorAsistencia(error('boom', 'XX000'), 'marcar')).toBe('No se pudo guardar la asistencia. Intenta de nuevo.')
    expect(mensajeErrorAsistencia(error('boom', 'XX000'), 'quitar')).toBe('No se pudo guardar el cambio. Intenta de nuevo.')
  })
})

describe('permisosConfiguracion', () => {
  const cliente = (tiene: readonly string[]) => {
    const rpc = jest.fn(async (_nombre: string, args: { p_capability_key: string; p_equipo_id: string }) => ({
      data: tiene.includes(args.p_capability_key),
      error: null,
    }))
    return { rpc }
  }

  it('the área director designates and fixes the minimum', async () => {
    const c = cliente(['dream_team.direct'])
    await expect(permisosConfiguracion(c as never, 'a-1')).resolves.toEqual({ designar: true, minimo: true })
    expect(c.rpc).toHaveBeenCalledWith('auth_has_dream_team_capability_in_tree', { p_capability_key: 'dream_team.direct', p_equipo_id: 'a-1' })
  })

  it('a coordinator designates but does not fix the minimum (T1)', async () => {
    await expect(permisosConfiguracion(cliente(['dream_team.coordinate']) as never, 'a-1')).resolves.toEqual({ designar: true, minimo: false })
  })

  it('someone only designated does neither; a failed read is no (fails closed)', async () => {
    await expect(permisosConfiguracion(cliente([]) as never, 'a-1')).resolves.toEqual({ designar: false, minimo: false })
    const caida = { rpc: jest.fn(async () => ({ data: null, error: { message: 'caída' } })) }
    await expect(permisosConfiguracion(caida as never, 'a-1')).resolves.toEqual({ designar: false, minimo: false })
  })
})

describe('areasConfigurables', () => {
  it('the áreas of the picker where the caller designates, once each, by name', async () => {
    const marcables = leerMarcables([
      ...MARCABLES,
      { ...MARCABLES[0], equipo_id: 'a-2', equipo: 'Alabanza' },
      { ...MARCABLES[0], equipo_id: 'a-3', equipo: 'Bienvenida' },
    ])
    const rpc = jest.fn(async (_nombre: string, args: { p_capability_key: string; p_equipo_id: string }) => ({
      data: (args.p_equipo_id === 'a-1' && args.p_capability_key === 'dream_team.direct') || (args.p_equipo_id === 'a-2' && args.p_capability_key === 'dream_team.coordinate'),
      error: null,
    }))

    expect(await areasConfigurables({ rpc } as never, marcables)).toEqual([
      { id: 'a-2', nombre: 'Alabanza', permisos: { designar: true, minimo: false } },
      { id: 'a-1', nombre: 'Producción', permisos: { designar: true, minimo: true } },
    ])
  })
})

// odd/tasks/dream-team-asistencia.md L8 (b): the candidates come from the database
// (dream_team_asistencia_candidatos), so a designee without capabilities, whom RLS
// shows no servicios, still gets the área's servers.
describe('servidoresActivosDeArea', () => {
  const sinTablas = jest.fn(() => {
    throw new Error('no table reads')
  })

  it('reads dream_team_asistencia_candidatos for the área and maps its rows, by name', async () => {
    const rpc = jest.fn(async () => ({
      data: [
        { servicio_id: 's-1', persona_id: 'p-1', nombre: 'Zoe', apellido: 'Ruiz', subarea_id: 'a-1', subarea: 'Producción' },
        { servicio_id: 's-2', persona_id: 'p-2', nombre: 'Ana', apellido: 'Pérez', subarea_id: 'e-1', subarea: 'Cámaras' },
        { servicio_id: 's-3', persona_id: 'p-3', nombre: 'Íker', apellido: null, subarea_id: 'e-1', subarea: 'Cámaras' },
      ],
      error: null,
    }))

    const activos = await servidoresActivosDeArea({ from: sinTablas, rpc } as never, 'a-1')

    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('dream_team_asistencia_candidatos', { p_equipo: 'a-1' })
    expect(sinTablas).not.toHaveBeenCalled()
    expect(activos).toEqual([
      { servicioId: 's-2', personaId: 'p-2', nombre: 'Ana Pérez', subarea: 'Cámaras' },
      { servicioId: 's-3', personaId: 'p-3', nombre: 'Íker', subarea: 'Cámaras' },
      { servicioId: 's-1', personaId: 'p-1', nombre: 'Zoe Ruiz', subarea: 'Producción' },
    ])
  })

  it('drops malformed rows and rows without a name; no rows is an empty list', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValueOnce({
        data: [
          { servicio_id: 's-1', persona_id: 'p-1', nombre: '', apellido: null, subarea_id: 'a-1', subarea: 'Producción' },
          { persona_id: 'p-2', nombre: 'Ana', apellido: 'Pérez', subarea: 'Cámaras' },
          null,
          { servicio_id: 's-4', persona_id: 'p-4', nombre: 'Luis', apellido: 'Gil', subarea_id: 'a-1', subarea: 'Producción' },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null })

    expect(await servidoresActivosDeArea({ from: sinTablas, rpc } as never, 'a-1')).toEqual([
      { servicioId: 's-4', personaId: 'p-4', nombre: 'Luis Gil', subarea: 'Producción' },
    ])
    expect(await servidoresActivosDeArea({ from: sinTablas, rpc } as never, 'a-1')).toEqual([])
  })

  it('throws the RPC error (sin_autoridad included) for the caller to word', async () => {
    const error = { code: '42501', message: 'sin_autoridad' }
    const rpc = jest.fn(async () => ({ data: null, error }))
    await expect(servidoresActivosDeArea({ from: sinTablas, rpc } as never, 'a-1')).rejects.toBe(error)
    expect(mensajeErrorAsistencia(error, 'servidores')).toBe('No puedes pasar asistencia en esta área.')
  })
})

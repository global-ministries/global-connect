/**
 * cargarDireccion (odd/tasks/copiloto.md T5, S4): each dirección asks only
 * for its blocks (artboards 06-11), in parallel, each on its own: one RPC
 * error never blanks the rest. Niños reads its own coverage
 * (ninos_cobertura_resumen, 20261208440000, L20).
 */
import { cargarDireccion, direccionSinLeer } from '@/lib/copiloto/cargar-direccion'
import type { Direccion } from '@/lib/inicio/hechos'

type Respuesta = { data: unknown; error: { message: string } | null }

const area = (equipo_id: string, padre_id: string | null, equipo: string, nivel: number) => ({
  equipo_id,
  padre_id,
  equipo,
  nivel,
  servidores_activos: 10,
  personas: 12,
  personas_en_orden: 9,
  porcentaje_en_orden: 75,
  sin_cuenta: 1,
  por_activar: 2,
  por_activar_sin_proximo_paso: 1,
  turnos_sin_cubrir: 1,
  puestos: 10,
  puestos_cubiertos: 9,
  porcentaje_cobertura: 90,
})

const RESPUESTAS: Record<string, unknown> = {
  dream_team_iglesia_resumen: {
    alcance: 'dream_team',
    servidores_activos: 219,
    personas: 230,
    personas_en_orden: 186,
    porcentaje_en_orden: 81,
    pendientes: { sin_cuenta: 17, sin_turno: 5 },
    turnos_sin_cubrir: 6,
  },
  dream_team_areas_resumen: { alcance: 'dream_team', equipos: [area('eq-exp', null, 'Dirección de Experiencia', 0), area('eq-dps', 'eq-exp', 'DPS', 1)] },
  uno_a_uno_iglesia_resumen: { alcance: 'cadena', lideres: 13, al_dia: 11, atrasados: 2 },
  ninos_iglesia_serie: { alcance: 'dream_team', domingos: [{ fecha: '2026-12-06', ninos: 162, checkins: 170 }] },
  estudiantes_iglesia_serie: { alcance: 'dream_team', domingos: [{ fecha: '2026-12-06', presentes: 88, por_turno: [] }] },
  ninos_programas_serie: {
    alcance: 'dream_team',
    domingos: [{ fecha: '2026-12-06', primera_vez: 6, por_programa: [{ programa: 'waumba', ninos: 112, checkins: 115, primera_vez: 4 }, { programa: 'upstreet', ninos: 50, checkins: 50, primera_vez: 2 }] }],
  },
  proximo_paso_resumen: { alcance: 'dream_team', ediciones: [{ edicion_id: 'ed-1', fecha_inicio: '2026-12-13', inscritos: 27 }], terminados_30_dias: 34, voluntarios_sin_marca: 5 },
  talleres_iglesia_resumen: { alcance: 'dream_team', ediciones_abiertas: 4, inscritos_activos: 226, inscripciones_por_aprobar: 12, aprobados_sin_grupo: 5, certificados_del_mes: 9 },
  talleres_por_taller_resumen: { alcance: 'dream_team', asistencia: 82, talleres: [{ taller_id: 't-1', taller: 'Mujer de Hoy', grupos: 5, participantes: 71, asistencia: 81 }] },
  gdv_iglesia_salud: {
    alcance: 'direccion_gdv',
    totales: { grupos: 62, sanos: 47, requieren_atencion: 10, en_riesgo: 5 },
    por_semana: [{ semana: '2026-11-30', porcentaje: 76, presentes: 486, grupos_con_reporte: 52 }],
  },
  ninos_cobertura_resumen: {
    alcance: 'ninos',
    fecha: '2026-12-13',
    puestos: 28,
    puestos_cubiertos: 26,
    porcentaje_cobertura: 93,
    turnos_sin_cubrir: 1,
    filas: [
      { tipo: 'area', area_id: 'eq-w', area: 'Waumba Land', salon_id: null, salon: null, turno_id: 't1', turno: 'Primer servicio', hora: '09:00', minimo: 20, esperados: 18, faltan: 2 },
      { tipo: 'salon', area_id: 'eq-w', area: 'Waumba Land', salon_id: 's-1', salon: 'Bebés', turno_id: 't1', turno: 'Primer servicio', hora: '09:00', minimo: 12, esperados: 11, faltan: 1 },
      { tipo: 'area', area_id: 'eq-u', area: 'UpStreet', salon_id: null, salon: null, turno_id: 't1', turno: 'Primer servicio', hora: '09:00', minimo: 8, esperados: 9, faltan: 0 },
    ],
  },
  gdv_segmentos_resumen: { alcance: 'direccion_gdv', segmentos: [{ segmento_id: 's-1', segmento: 'Matrimonios', grupos: 18, porcentaje: 83 }] },
  uno_a_uno_segmentos_resumen: {
    alcance: 'direccion_gdv',
    totales: { lideres: 52, al_dia: 48, atrasados: 4 },
    segmentos: [{ segmento_id: 's-1', segmento: 'Matrimonios', lideres: 20, al_dia: 18, atrasados: 2 }],
  },
}

function cliente(fallan: string[] = []) {
  const rpc = jest.fn(async (fn: string): Promise<Respuesta> => (fallan.includes(fn) ? { data: null, error: { message: 'sin_autoridad' } } : { data: RESPUESTAS[fn], error: null }))
  return { rpc }
}

const llamadas = (supabase: ReturnType<typeof cliente>) => supabase.rpc.mock.calls.map(([fn]) => fn).sort()

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => undefined))
afterEach(() => jest.restoreAllMocks())

describe('cargarDireccion · qué pide cada dirección', () => {
  it.each<[Direccion, string[]]>([
    ['experiencia', ['dream_team_areas_resumen', 'dream_team_iglesia_resumen', 'estudiantes_iglesia_serie', 'ninos_iglesia_serie', 'proximo_paso_resumen', 'uno_a_uno_iglesia_resumen']],
    ['dps', ['dream_team_areas_resumen', 'dream_team_iglesia_resumen', 'proximo_paso_resumen', 'uno_a_uno_iglesia_resumen']],
    ['ninos', ['dream_team_areas_resumen', 'dream_team_iglesia_resumen', 'ninos_cobertura_resumen', 'ninos_iglesia_serie', 'ninos_programas_serie', 'uno_a_uno_iglesia_resumen']],
    ['estudiantes', ['dream_team_areas_resumen', 'dream_team_iglesia_resumen', 'estudiantes_iglesia_serie', 'uno_a_uno_iglesia_resumen']],
    ['conexion', ['dream_team_areas_resumen', 'dream_team_iglesia_resumen', 'talleres_iglesia_resumen', 'talleres_por_taller_resumen', 'uno_a_uno_iglesia_resumen']],
    ['grupos-vida', ['gdv_iglesia_salud', 'gdv_segmentos_resumen', 'uno_a_uno_segmentos_resumen']],
  ])('%s', async (direccion, rpcs) => {
    const supabase = cliente()

    const datos = await cargarDireccion(supabase as never, direccion)

    expect(datos.direccion).toBe(direccion)
    expect(llamadas(supabase)).toEqual(rpcs)
    expect(datos.unoAUno.estado).toBe('ok')
  })

  it('Experiencia: Dream Team, áreas, series por domingo y Próximo Paso; nada de Grupos de Vida ni Talleres', async () => {
    const datos = await cargarDireccion(cliente() as never, 'experiencia')

    expect(datos.dreamTeam).toMatchObject({ estado: 'ok', datos: { servidoresActivos: 219, turnosSinCubrir: 6 } })
    expect(datos.areas).toMatchObject({ estado: 'ok', datos: [{ equipo: 'Dirección de Experiencia' }, { equipo: 'DPS' }] })
    expect(datos.ninos).toEqual({ estado: 'ok', datos: [{ fecha: '2026-12-06', valor: 162 }] })
    expect(datos.estudiantes).toEqual({ estado: 'ok', datos: [{ fecha: '2026-12-06', valor: 88 }] })
    expect(datos.proximoPaso).toMatchObject({ estado: 'ok', datos: { terminados30Dias: 34, voluntariosSinMarca: 5 } })
    expect([datos.gruposVida, datos.segmentos, datos.talleres, datos.talleresPorTaller, datos.programasNinos, datos.coberturaNinos]).toEqual([null, null, null, null, null, null])
  })

  it('Niños: su cobertura propia con los totales del RPC; las filas de salón solo como detalle', async () => {
    const supabase = cliente()

    const datos = await cargarDireccion(supabase as never, 'ninos')

    expect(datos.coberturaNinos).toMatchObject({ estado: 'ok', datos: { puestos: 28, puestosCubiertos: 26, porcentaje: 93, turnosSinCubrir: 1 } })
    expect(datos.programasNinos).toEqual({ estado: 'ok', datos: [{ fecha: '2026-12-06', primeraVez: 6, waumba: 112, upstreet: 50 }] })
  })

  it('Dirección de Grupos de Vida: salud, segmentos y 1 a 1 por segmento de una sola lectura', async () => {
    const supabase = cliente()

    const datos = await cargarDireccion(supabase as never, 'grupos-vida')

    expect(supabase.rpc).toHaveBeenCalledWith('gdv_iglesia_salud', { p_semanas: 8 })
    expect(supabase.rpc).toHaveBeenCalledWith('gdv_segmentos_resumen', { p_semanas: 4 })
    expect(datos.unoAUno).toEqual({ estado: 'ok', datos: { lideres: 52, alDia: 48, atrasados: 4 } })
    expect(datos.unoAUnoSegmentos).toEqual({ estado: 'ok', datos: [{ segmentoId: 's-1', segmento: 'Matrimonios', lideres: 20, alDia: 18, atrasados: 2 }] })
    expect(datos.dreamTeam).toBeNull()
  })
})

describe('cargarDireccion · cada bloque falla solo', () => {
  it('un RPC que falla deja solo su bloque en error', async () => {
    const datos = await cargarDireccion(cliente(['dream_team_areas_resumen', 'proximo_paso_resumen']) as never, 'experiencia')

    expect(datos.areas).toEqual({ estado: 'error' })
    expect(datos.proximoPaso).toEqual({ estado: 'error' })
    expect(datos.dreamTeam?.estado).toBe('ok')
    expect(datos.ninos?.estado).toBe('ok')
    expect(datos.unoAUno.estado).toBe('ok')
    expect(console.error).toHaveBeenCalled()
  })

  it('el 1 a 1 por segmento falla: sus dos bloques en error, la salud sigue', async () => {
    const datos = await cargarDireccion(cliente(['uno_a_uno_segmentos_resumen']) as never, 'grupos-vida')

    expect(datos.unoAUno).toEqual({ estado: 'error' })
    expect(datos.unoAUnoSegmentos).toEqual({ estado: 'error' })
    expect(datos.gruposVida?.estado).toBe('ok')
  })

  it('sin leer nada (el cargador se rechazó): cada bloque de su dirección en error', () => {
    const datos = direccionSinLeer('ninos')
    expect(datos.dreamTeam).toEqual({ estado: 'error' })
    expect(datos.programasNinos).toEqual({ estado: 'error' })
    expect(datos.coberturaNinos).toEqual({ estado: 'error' })
    expect(datos.talleres).toBeNull()
  })
})

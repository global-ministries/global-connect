/**
 * cargarCopiloto (odd/tasks/copiloto.md T4, S1-S3): the church-wide RPCs of
 * T3 in parallel, each block on its own: one RPC error never blanks the rest.
 * The director general asks only for his scope (S2).
 */
import { cargarCopiloto } from '@/lib/copiloto/cargar'

type Respuesta = { data: unknown; error: { message: string } | null }

const RESPUESTAS: Record<string, unknown> = {
  gdv_iglesia_salud: {
    alcance: 'iglesia',
    totales: { grupos: 62, sanos: 47, requieren_atencion: 10, en_riesgo: 5 },
    por_semana: [{ semana: '2026-11-30', porcentaje: 76, presentes: 486, grupos_con_reporte: 52 }],
  },
  dream_team_iglesia_resumen: {
    alcance: 'iglesia',
    servidores_activos: 268,
    personas: 270,
    personas_en_orden: 219,
    porcentaje_en_orden: 81,
    pendientes: { sin_cuenta: 22 },
    turnos_sin_cubrir: 7,
  },
  ninos_iglesia_serie: { alcance: 'iglesia', domingos: [{ fecha: '2026-12-06', ninos: 162, checkins: 170 }] },
  estudiantes_iglesia_serie: { alcance: 'iglesia', domingos: [{ fecha: '2026-12-06', presentes: 88, por_turno: [] }] },
  talleres_iglesia_resumen: { alcance: 'iglesia', ediciones_abiertas: 4, inscritos_activos: 226, inscripciones_por_aprobar: 12, aprobados_sin_grupo: 5, certificados_del_mes: 9 },
  soporte_resumen: { alcance: 'iglesia', abiertos: 3, sin_asignar: 1 },
  uno_a_uno_iglesia_resumen: { alcance: 'iglesia', lideres: 52, al_dia: 48, atrasados: 4 },
  interes_grupo_vida_metrica: {
    totales: { interesados: 46, iniciaron_corto_plazo: 21, entraron_grupo_vida: 14, sin_accion: 11 },
    por_semana: [{ semana: '2026-12-07', interesados: 46, iniciaron_corto_plazo: 21, entraron_grupo_vida: 14, sin_accion: 11 }],
  },
}

function cliente(fallan: string[] = []) {
  const rpc = jest.fn(async (fn: string): Promise<Respuesta> => (fallan.includes(fn) ? { data: null, error: { message: 'sin_autoridad' } } : { data: RESPUESTAS[fn], error: null }))
  return { rpc }
}

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => undefined))
afterEach(() => jest.restoreAllMocks())

describe('cargarCopiloto', () => {
  it('admin o pastor: toda la iglesia, servidores activos desde dream_team_iglesia_resumen', async () => {
    const supabase = cliente()

    const datos = await cargarCopiloto(supabase as never, 'iglesia', '2026-12-11')

    expect(datos.alcance).toBe('iglesia')
    expect(datos.gruposVida).toMatchObject({ estado: 'ok', datos: { grupos: 62, requierenAtencion: 10 } })
    expect(datos.dreamTeam).toMatchObject({ estado: 'ok', datos: { servidoresActivos: 268, porcentajeEnOrden: 81, turnosSinCubrir: 7 } })
    expect(datos.ninos).toEqual({ estado: 'ok', datos: [{ fecha: '2026-12-06', valor: 162 }] })
    expect(datos.estudiantes).toEqual({ estado: 'ok', datos: [{ fecha: '2026-12-06', valor: 88 }] })
    expect(datos.talleres).toMatchObject({ estado: 'ok', datos: { inscritosActivos: 226 } })
    expect(datos.soporte).toEqual({ estado: 'ok', datos: { abiertos: 3, sinAsignar: 1 } })
    expect(datos.unoAUno).toEqual({ estado: 'ok', datos: { lideres: 52, alDia: 48, atrasados: 4 } })
    expect(datos.interesados).toEqual({ estado: 'ok', datos: { interesados: 46, cortoPlazo: 21, grupoVida: 14, porUbicar: 32 } })
    expect(supabase.rpc).toHaveBeenCalledWith('gdv_iglesia_salud', { p_semanas: 8 })
    expect(supabase.rpc).toHaveBeenCalledWith('ninos_iglesia_serie', { p_semanas: 8 })
    expect(supabase.rpc).toHaveBeenCalledWith('estudiantes_iglesia_serie', { p_semanas: 8 })
    expect(supabase.rpc).toHaveBeenCalledWith('interes_grupo_vida_metrica', {})
  })

  it('un RPC que falla deja solo su bloque en error; los demás cargan', async () => {
    const datos = await cargarCopiloto(cliente(['dream_team_iglesia_resumen', 'soporte_resumen']) as never, 'iglesia', '2026-12-11')

    expect(datos.dreamTeam).toEqual({ estado: 'error' })
    expect(datos.soporte).toEqual({ estado: 'error' })
    expect(datos.gruposVida.estado).toBe('ok')
    expect(datos.talleres?.estado).toBe('ok')
    expect(datos.unoAUno.estado).toBe('ok')
    expect(console.error).toHaveBeenCalled()
  })

  it('una respuesta sin los conteos es un error de su bloque', async () => {
    const supabase = cliente()
    supabase.rpc.mockImplementation(async (fn: string) => ({ data: fn === 'talleres_iglesia_resumen' ? { alcance: 'iglesia' } : RESPUESTAS[fn], error: null }))

    const datos = await cargarCopiloto(supabase as never, 'iglesia', '2026-12-11')

    expect(datos.talleres).toEqual({ estado: 'error' })
    expect(datos.ninos?.estado).toBe('ok')
  })

  it('director general: solo Grupos de Vida, 1 a 1 e interesados; lo demás queda fuera de su alcance (null)', async () => {
    const supabase = cliente()

    const datos = await cargarCopiloto(supabase as never, 'director-general', '2026-12-11')

    expect(datos.alcance).toBe('director-general')
    expect(datos.gruposVida.estado).toBe('ok')
    expect(datos.unoAUno.estado).toBe('ok')
    expect(datos.interesados.estado).toBe('ok')
    expect([datos.dreamTeam, datos.ninos, datos.estudiantes, datos.talleres, datos.soporte]).toEqual([null, null, null, null, null])
    expect(supabase.rpc.mock.calls.map(([fn]) => fn).sort()).toEqual(['gdv_iglesia_salud', 'interes_grupo_vida_metrica', 'uno_a_uno_iglesia_resumen'])
  })
})

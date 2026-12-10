/**
 * Server actions of Dream Team attendance (odd/tasks/dream-team-asistencia.md,
 * T4, S2-S4): they call the T1 / T2 RPCs with the session client, check the
 * input before calling and return the RPC errors in Spanish (42501 included).
 */
const rpc = jest.fn()
const getUser = jest.fn()
const servidoresActivosDeArea = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, rpc }),
}))
jest.mock('@/lib/platform/dream-team/asistencia', () => ({
  ...jest.requireActual('@/lib/platform/dream-team/asistencia'),
  servidoresActivosDeArea: (...a: unknown[]) => servidoresActivosDeArea(...a),
}))

import {
  cargarCandidatosExtra,
  cargarPlanillaAsistencia,
  designarAsistencia,
  fijarMinimoTurno,
  marcarAsistencia,
  quitarDesignadoAsistencia,
} from '@/lib/actions/dream-team-asistencia.actions'

const AREA = '11111111-1111-4111-8111-111111111111'
const TURNO = '22222222-2222-4222-8222-222222222222'
const SERVICIO = '33333333-3333-4333-8333-333333333333'
const USUARIO = '44444444-4444-4444-8444-444444444444'
const DATOS_INVALIDOS = { ok: false, message: 'Revisa los datos e inténtalo de nuevo.' }

beforeEach(() => {
  rpc.mockReset()
  getUser.mockReset()
  servidoresActivosDeArea.mockReset()
  getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
})

describe('cargarPlanillaAsistencia', () => {
  it('reads the planilla of the área, turno and fecha', async () => {
    rpc.mockResolvedValueOnce({ data: { equipo_id: AREA, editable: true, servidores: [] }, error: null })
    const r = await cargarPlanillaAsistencia({ equipoId: AREA, turnoId: TURNO, fecha: '2026-12-06' })
    expect(rpc).toHaveBeenCalledWith('dream_team_asistencia_planilla', { p_equipo: AREA, p_turno: TURNO, p_fecha: '2026-12-06' })
    expect(r).toMatchObject({ ok: true, data: { equipoId: AREA, editable: true, servidores: [] } })
  })

  it('rejects bad ids or dates before calling, and asks to sign in without a session', async () => {
    expect(await cargarPlanillaAsistencia({ equipoId: 'x', turnoId: TURNO, fecha: '2026-12-06' })).toEqual(DATOS_INVALIDOS)
    expect(await cargarPlanillaAsistencia({ equipoId: AREA, turnoId: TURNO, fecha: '06/12/2026' })).toEqual(DATOS_INVALIDOS)
    getUser.mockResolvedValueOnce({ data: { user: null } })
    expect(await cargarPlanillaAsistencia({ equipoId: AREA, turnoId: TURNO, fecha: '2026-12-06' })).toEqual({
      ok: false,
      message: 'Tu sesión terminó. Vuelve a iniciar sesión.',
    })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('a 42501 is a friendly sentence', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
    expect(await cargarPlanillaAsistencia({ equipoId: AREA, turnoId: TURNO, fecha: '2026-12-06' })).toEqual({
      ok: false,
      message: 'No puedes pasar asistencia en esta área.',
    })
  })
})

describe('marcarAsistencia', () => {
  const base = { equipoId: AREA, turnoId: TURNO, fecha: '2026-12-06', servicioId: SERVICIO, estado: 'presente' as const }

  it('marks one server and returns the stored mark', async () => {
    rpc.mockResolvedValueOnce({ data: { servicio_id: SERVICIO, estado: 'presente', esperado: false, marcado_at: '2026-12-06T13:00:00Z', cambiado: true }, error: null })
    expect(await marcarAsistencia(base)).toEqual({ ok: true, data: { estado: 'presente', marcadoAt: '2026-12-06T13:00:00Z' } })
    expect(rpc).toHaveBeenCalledWith('dream_team_asistencia_marcar', {
      p_equipo: AREA,
      p_turno: TURNO,
      p_fecha: '2026-12-06',
      p_servicio: SERVICIO,
      p_estado: 'presente',
    })
  })

  it('rejects an unknown estado (no clearing: a mark is only changed) or a bad servicio before calling', async () => {
    expect(await marcarAsistencia({ ...base, estado: null as unknown as 'presente' })).toEqual(DATOS_INVALIDOS)
    expect(await marcarAsistencia({ ...base, estado: 'tarde' as unknown as 'presente' })).toEqual(DATOS_INVALIDOS)
    expect(await marcarAsistencia({ ...base, servicioId: 'x' })).toEqual(DATOS_INVALIDOS)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('maps the window and authority errors', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'fecha_invalida' } })
    expect(await marcarAsistencia(base)).toEqual({ ok: false, message: 'La asistencia se pasa el mismo día y hasta 14 días después.' })
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
    expect(await marcarAsistencia(base)).toEqual({ ok: false, message: 'No puedes pasar asistencia en esta área.' })
  })
})

describe('cargarCandidatosExtra', () => {
  it('lists the active servers of the área with the session client', async () => {
    servidoresActivosDeArea.mockResolvedValueOnce([{ servicioId: SERVICIO, personaId: USUARIO, nombre: 'Ana Pérez', subarea: 'Cámaras' }])
    expect(await cargarCandidatosExtra({ equipoId: AREA })).toEqual({
      ok: true,
      data: [{ servicioId: SERVICIO, personaId: USUARIO, nombre: 'Ana Pérez', subarea: 'Cámaras' }],
    })
    expect(servidoresActivosDeArea).toHaveBeenCalledWith(expect.objectContaining({ rpc }), AREA)
  })

  it('a failed read is a sentence', async () => {
    servidoresActivosDeArea.mockRejectedValueOnce(new Error('caída'))
    expect(await cargarCandidatosExtra({ equipoId: AREA })).toEqual({ ok: false, message: 'No se pudo cargar la lista de servidores del área.' })
  })

  // L8 (b): dream_team_asistencia_candidatos refuses whoever may not take attendance in the área.
  it('a 42501 of the candidates read is the attendance sentence', async () => {
    servidoresActivosDeArea.mockRejectedValueOnce({ code: '42501', message: 'sin_autoridad' })
    expect(await cargarCandidatosExtra({ equipoId: AREA })).toEqual({ ok: false, message: 'No puedes pasar asistencia en esta área.' })
  })
})

describe('designados and mínimo', () => {
  it('designates and removes someone', async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null })
    expect(await designarAsistencia({ equipoId: AREA, usuarioId: USUARIO })).toEqual({ ok: true, data: { cambiado: true } })
    expect(rpc).toHaveBeenLastCalledWith('dream_team_asistencia_designar', { p_equipo: AREA, p_usuario: USUARIO })

    rpc.mockResolvedValueOnce({ data: false, error: null })
    expect(await quitarDesignadoAsistencia({ equipoId: AREA, usuarioId: USUARIO })).toEqual({ ok: true, data: { cambiado: false } })
    expect(rpc).toHaveBeenLastCalledWith('dream_team_asistencia_quitar_designado', { p_equipo: AREA, p_usuario: USUARIO })
  })

  it('a 42501 when designating is the friendly sentence', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
    expect(await designarAsistencia({ equipoId: AREA, usuarioId: USUARIO })).toEqual({
      ok: false,
      message: 'Solo la dirección o la coordinación del área elige quién pasa asistencia.',
    })
  })

  it('fixes the minimum of a turno (0 to 100) and returns the stored one', async () => {
    rpc.mockResolvedValueOnce({ data: 4, error: null })
    expect(await fijarMinimoTurno({ equipoId: AREA, turnoId: TURNO, minimo: 4 })).toEqual({ ok: true, data: { minimo: 4 } })
    expect(rpc).toHaveBeenCalledWith('dream_team_turno_minimo_fijar', { p_equipo: AREA, p_turno: TURNO, p_minimo: 4 })
  })

  it('rejects a minimum outside 0..100 or not whole before calling; maps a 42501', async () => {
    expect(await fijarMinimoTurno({ equipoId: AREA, turnoId: TURNO, minimo: 101 })).toEqual(DATOS_INVALIDOS)
    expect(await fijarMinimoTurno({ equipoId: AREA, turnoId: TURNO, minimo: 1.5 })).toEqual(DATOS_INVALIDOS)
    expect(await fijarMinimoTurno({ equipoId: AREA, turnoId: TURNO, minimo: -1 })).toEqual(DATOS_INVALIDOS)
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
    expect(await fijarMinimoTurno({ equipoId: AREA, turnoId: TURNO, minimo: 2 })).toEqual({
      ok: false,
      message: 'Solo la dirección del área fija el mínimo por turno.',
    })
  })
})

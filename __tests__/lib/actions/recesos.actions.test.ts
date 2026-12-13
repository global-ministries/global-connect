/**
 * Server actions of the recesos screen (odd/tasks/recesos-y-temporadas.md T4,
 * S1-S3; T3, S2): each calls its RPC (recesos_guardar / recesos_eliminar) with
 * the session client, which decides who may (S3; the directors of an área for
 * Dream Team, Niños and Estudiantes), and answers every error as the Spanish
 * copy of its ámbito. Both routes of the screen are recalculated; nothing on
 * error.
 */
import { eliminarReceso, guardarReceso } from '@/lib/actions/recesos.actions'

const rpc = jest.fn()
const revalidatePath = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }))
jest.mock('next/cache', () => ({ revalidatePath: (ruta: string) => revalidatePath(ruta) }))

const RUTAS = ['/grupos-vida/configuracion/recesos', '/configuracion/recesos']
const ID = 'c0000000-0000-4000-8000-000000000001'
const S1 = 'a0000000-0000-4000-8000-000000000001'
const E1 = 'e0000000-0000-4000-8000-000000000001'
const C1 = 'b0000000-0000-4000-8000-000000000001'

beforeEach(() => jest.clearAllMocks())

const recalculadas = () => revalidatePath.mock.calls.map(([ruta]) => ruta)

describe('guardarReceso', () => {
  it('crea un receso de Grupos de Vida (fechas pasadas incluidas) y recalcula las dos rutas', async () => {
    rpc.mockResolvedValue({ data: ID, error: null })
    const r = await guardarReceso({ ambito: 'grupos_vida', fechaInicio: '2026-08-03', fechaFin: '2026-08-16', motivo: 'Receso de agosto', segmentoId: S1, campusId: null, equipoId: null })
    expect(r).toEqual({ ok: true, id: ID })
    expect(rpc).toHaveBeenCalledWith('recesos_guardar', {
      p_ambito: 'grupos_vida',
      p_fecha_inicio: '2026-08-03',
      p_fecha_fin: '2026-08-16',
      p_motivo: 'Receso de agosto',
      p_segmento: S1,
      p_campus: null,
      p_equipo: null,
      p_id: null,
    })
    expect(recalculadas()).toEqual(RUTAS)
  })

  it('crea un domingo sin servicio de Niños para un área y un campus (sin segmento)', async () => {
    rpc.mockResolvedValue({ data: ID, error: null })
    await guardarReceso({ ambito: 'ninos', fechaInicio: '2026-12-27', fechaFin: '2026-12-27', motivo: 'Sin servicio', segmentoId: S1, campusId: C1, equipoId: E1 })
    expect(rpc).toHaveBeenCalledWith('recesos_guardar', {
      p_ambito: 'ninos',
      p_fecha_inicio: '2026-12-27',
      p_fecha_fin: '2026-12-27',
      p_motivo: 'Sin servicio',
      p_segmento: null,
      p_campus: C1,
      p_equipo: E1,
      p_id: null,
    })
  })

  it('Grupos de Vida no lleva área', async () => {
    rpc.mockResolvedValue({ data: ID, error: null })
    await guardarReceso({ ambito: 'grupos_vida', id: ID, fechaInicio: '2026-12-19', fechaFin: '2026-12-31', motivo: 'Diciembre', segmentoId: null, campusId: null, equipoId: E1 })
    expect(rpc).toHaveBeenCalledWith('recesos_guardar', expect.objectContaining({ p_id: ID, p_segmento: null, p_campus: null, p_equipo: null }))
  })

  it.each([
    ['sin_autoridad', '42501', 'No tienes permiso para configurar recesos. Solo admin, pastor o la Dirección de Grupos de Vida pueden hacerlo.'],
    ['fechas_invalidas', '22023', 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.'],
    ['motivo_vacio', '22023', 'Escribe el motivo del receso.'],
    ['receso_no_encontrado', 'P0002', 'Este receso ya no existe: alguien lo eliminó. Recarga la página.'],
  ])('Grupos de Vida %s: el mensaje en español y nada se recalcula', async (message, code, texto) => {
    rpc.mockResolvedValue({ data: null, error: { message, code } })
    expect(await guardarReceso({ ambito: 'grupos_vida', fechaInicio: '2026-12-31', fechaFin: '2026-12-19', motivo: ' ', segmentoId: null, campusId: null, equipoId: null })).toEqual({ ok: false, mensaje: texto })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('Dream Team sin_autoridad (un director sin área o fuera de su área): el mensaje del ámbito', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'sin_autoridad', code: '42501' } })
    expect(await guardarReceso({ ambito: 'dream_team', fechaInicio: '2026-12-27', fechaFin: '2026-12-27', motivo: 'Sin servicio', segmentoId: null, campusId: null, equipoId: null })).toEqual({
      ok: false,
      mensaje: 'No tienes permiso para este receso. La dirección de un área configura los de sus áreas; los de toda la iglesia o un campus sin área, solo admin y pastor.',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('una excepción del cliente es el mensaje genérico', async () => {
    rpc.mockRejectedValue(new Error('fetch failed'))
    expect(await guardarReceso({ ambito: 'grupos_vida', fechaInicio: '2026-12-19', fechaFin: '2026-12-31', motivo: 'Diciembre', segmentoId: null, campusId: null, equipoId: null })).toEqual({
      ok: false,
      mensaje: 'No pudimos guardar el receso. Vuelve a intentarlo en unos minutos.',
    })
  })
})

describe('eliminarReceso', () => {
  it('elimina y recalcula las dos rutas', async () => {
    rpc.mockResolvedValue({ data: ID, error: null })
    expect(await eliminarReceso(ID, 'grupos_vida')).toEqual({ ok: true, id: ID })
    expect(rpc).toHaveBeenCalledWith('recesos_eliminar', { p_id: ID })
    expect(recalculadas()).toEqual(RUTAS)
  })

  it('ya eliminado, sin autoridad o un fallo: el mensaje en español de su ámbito', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'receso_no_encontrado', code: 'P0002' } })
    expect(await eliminarReceso(ID, 'grupos_vida')).toEqual({ ok: false, mensaje: 'Este receso ya no existe: alguien lo eliminó. Recarga la página.' })
    rpc.mockResolvedValue({ data: null, error: { message: 'sin_autoridad', code: '42501' } })
    expect(await eliminarReceso(ID, 'estudiantes')).toEqual({
      ok: false,
      mensaje: 'No tienes permiso para este receso. La dirección de un área configura los de sus áreas; los de toda la iglesia o un campus sin área, solo admin y pastor.',
    })
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    expect(await eliminarReceso(ID, 'ninos')).toEqual({ ok: false, mensaje: 'No pudimos eliminar el receso. Vuelve a intentarlo en unos minutos.' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

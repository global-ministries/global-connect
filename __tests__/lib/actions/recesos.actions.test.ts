/**
 * Server actions of «Semanas sin Grupos de Vida» (odd/tasks/recesos-y-temporadas.md
 * T4, S1-S3): each calls its RPC (recesos_guardar / recesos_eliminar,
 * 20261208470000_recesos.sql) with the session client, which decides who may
 * (S3), and answers every error as Spanish copy. Nothing is revalidated on error.
 */
import { eliminarReceso, guardarReceso } from '@/lib/actions/recesos.actions'

const rpc = jest.fn()
const revalidatePath = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }))
jest.mock('next/cache', () => ({ revalidatePath: (ruta: string) => revalidatePath(ruta) }))

const RUTA = '/grupos-vida/configuracion/recesos'
const ID = 'c0000000-0000-4000-8000-000000000001'
const S1 = 'a0000000-0000-4000-8000-000000000001'

beforeEach(() => jest.clearAllMocks())

describe('guardarReceso', () => {
  it('crea un receso de Grupos de Vida (fechas pasadas incluidas) y recalcula la página', async () => {
    rpc.mockResolvedValue({ data: ID, error: null })
    const r = await guardarReceso({ fechaInicio: '2026-08-03', fechaFin: '2026-08-16', motivo: 'Receso de agosto', segmentoId: S1, campusId: null })
    expect(r).toEqual({ ok: true, id: ID })
    expect(rpc).toHaveBeenCalledWith('recesos_guardar', {
      p_ambito: 'grupos_vida',
      p_fecha_inicio: '2026-08-03',
      p_fecha_fin: '2026-08-16',
      p_motivo: 'Receso de agosto',
      p_segmento: S1,
      p_campus: null,
      p_id: null,
    })
    expect(revalidatePath).toHaveBeenCalledWith(RUTA)
  })

  it('edita uno existente con su id', async () => {
    rpc.mockResolvedValue({ data: ID, error: null })
    await guardarReceso({ id: ID, fechaInicio: '2026-12-19', fechaFin: '2026-12-31', motivo: 'Diciembre', segmentoId: null, campusId: null })
    expect(rpc).toHaveBeenCalledWith('recesos_guardar', expect.objectContaining({ p_id: ID, p_segmento: null, p_campus: null }))
  })

  it.each([
    ['sin_autoridad', '42501', 'No tienes permiso para configurar recesos. Solo admin, pastor o la Dirección de Grupos de Vida pueden hacerlo.'],
    ['fechas_invalidas', '22023', 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.'],
    ['motivo_vacio', '22023', 'Escribe el motivo del receso.'],
    ['receso_no_encontrado', 'P0002', 'Este receso ya no existe: alguien lo eliminó. Recarga la página.'],
  ])('%s: el mensaje en español y nada se recalcula', async (message, code, texto) => {
    rpc.mockResolvedValue({ data: null, error: { message, code } })
    expect(await guardarReceso({ fechaInicio: '2026-12-31', fechaFin: '2026-12-19', motivo: ' ', segmentoId: null, campusId: null })).toEqual({ ok: false, mensaje: texto })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('una excepción del cliente es el mensaje genérico', async () => {
    rpc.mockRejectedValue(new Error('fetch failed'))
    expect(await guardarReceso({ fechaInicio: '2026-12-19', fechaFin: '2026-12-31', motivo: 'Diciembre', segmentoId: null, campusId: null })).toEqual({
      ok: false,
      mensaje: 'No pudimos guardar el receso. Vuelve a intentarlo en unos minutos.',
    })
  })
})

describe('eliminarReceso', () => {
  it('elimina y recalcula la página', async () => {
    rpc.mockResolvedValue({ data: ID, error: null })
    expect(await eliminarReceso(ID)).toEqual({ ok: true, id: ID })
    expect(rpc).toHaveBeenCalledWith('recesos_eliminar', { p_id: ID })
    expect(revalidatePath).toHaveBeenCalledWith(RUTA)
  })

  it('sin autoridad o ya eliminado: el mensaje en español', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'receso_no_encontrado', code: 'P0002' } })
    expect(await eliminarReceso(ID)).toEqual({ ok: false, mensaje: 'Este receso ya no existe: alguien lo eliminó. Recarga la página.' })
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    expect(await eliminarReceso(ID)).toEqual({ ok: false, mensaje: 'No pudimos eliminar el receso. Vuelve a intentarlo en unos minutos.' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

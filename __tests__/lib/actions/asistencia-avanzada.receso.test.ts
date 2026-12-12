/**
 * obtenerRecesoSemanaGrupo (odd/tasks/recesos-y-temporadas.md T4, S1, S2): the
 * attendance form asks it again each time the leader picks a date. It reads
 * gdv_receso_semana with the session client (the RPC decides who sees the
 * group); bad input or any failure is «no notice», never an error.
 */
import { obtenerRecesoSemanaGrupo } from '@/lib/actions/asistencia-avanzada.actions'

const rpc = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }))
jest.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: jest.fn() }))
jest.mock('@/lib/getUserWithRoles', () => ({ getUserWithRoles: jest.fn() }))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }))

const G1 = 'a0000000-0000-4000-8000-000000000001'

beforeEach(() => jest.clearAllMocks())

describe('obtenerRecesoSemanaGrupo', () => {
  it('the motivo of the receso of that week', async () => {
    rpc.mockResolvedValue({ data: { en_receso: true, motivo: 'Vacaciones de diciembre', fecha_inicio: '2026-12-19', fecha_fin: '2026-12-31' }, error: null })
    expect(await obtenerRecesoSemanaGrupo(G1, '2026-12-28')).toEqual({ motivo: 'Vacaciones de diciembre' })
    expect(rpc).toHaveBeenCalledWith('gdv_receso_semana', { p_grupo: G1, p_fecha: '2026-12-28' })
  })

  it('outside a receso or on error: null', async () => {
    rpc.mockResolvedValue({ data: { en_receso: false, motivo: null, fecha_inicio: null, fecha_fin: null }, error: null })
    expect(await obtenerRecesoSemanaGrupo(G1, '2026-11-26')).toBeNull()
    rpc.mockResolvedValue({ data: null, error: { message: 'sin_autoridad', code: '42501' } })
    expect(await obtenerRecesoSemanaGrupo(G1, '2026-12-28')).toBeNull()
  })

  it.each([
    ['not a group id', 'g-1', '2026-12-28'],
    ['not a date', G1, '28/12/2026'],
    ['an empty date', G1, ''],
  ])('%s: null without asking', async (_caso, grupo, fecha) => {
    expect(await obtenerRecesoSemanaGrupo(grupo, fecha)).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
  })
})

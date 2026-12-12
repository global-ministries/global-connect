/**
 * Whether a Grupo de Vida's week is in receso, for the leader's notice
 * (odd/tasks/recesos-y-temporadas.md T4, S1, S2): gdv_receso_semana(p_grupo,
 * p_fecha) → {en_receso, motivo, fecha_inicio, fecha_fin}. Any error (sin_autoridad
 * included), a throw or an unreadable answer is «no notice»: recording is never
 * blocked.
 */
import { leerRecesoSemanaGrupo } from '@/lib/grupos-vida/recesos/semana-grupo'

const G1 = 'a0000000-0000-4000-8000-000000000001'

function cliente(respuesta: { data: unknown; error: unknown } | Error) {
  return { rpc: jest.fn(async () => (respuesta instanceof Error ? Promise.reject(respuesta) : respuesta)) }
}
type Cliente = Parameters<typeof leerRecesoSemanaGrupo>[0]
const leer = (c: ReturnType<typeof cliente>) => leerRecesoSemanaGrupo(c as unknown as Cliente, G1, '2026-12-22')

describe('leerRecesoSemanaGrupo', () => {
  it('asks gdv_receso_semana for the group and the date, and answers its motivo in receso', async () => {
    const c = cliente({ data: { en_receso: true, motivo: 'Vacaciones de diciembre', fecha_inicio: '2026-12-19', fecha_fin: '2026-12-31' }, error: null })
    expect(await leer(c)).toEqual({ motivo: 'Vacaciones de diciembre' })
    expect(c.rpc).toHaveBeenCalledWith('gdv_receso_semana', { p_grupo: G1, p_fecha: '2026-12-22' })
  })

  it('in receso without a motivo: the notice without it', async () => {
    expect(await leer(cliente({ data: { en_receso: true, motivo: null, fecha_inicio: null, fecha_fin: null }, error: null }))).toEqual({ motivo: null })
  })

  it('not in receso: null', async () => {
    expect(await leer(cliente({ data: { en_receso: false, motivo: null, fecha_inicio: null, fecha_fin: null }, error: null }))).toBeNull()
  })

  it.each([
    ['sin_autoridad', cliente({ data: null, error: { message: 'sin_autoridad', code: '42501' } })],
    ['another error', cliente({ data: null, error: { message: 'boom' } })],
    ['a throw', cliente(new Error('fetch failed'))],
    ['an unreadable answer', cliente({ data: 'true', error: null })],
  ])('%s: null, never blocks', async (_caso, c) => {
    expect(await leer(c)).toBeNull()
  })
})

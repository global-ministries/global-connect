/**
 * Grupos de Corto Plazo for the invitation after «Me interesa» (odd/tasks/
 * recien-llegados.md T3; S1, S2): the talleres with an edición abierta or en
 * curso (read under the session's RLS, as the Talleres tile) that
 * taller_es_corto_plazo says belong to the Corto Plazo direcciones, each once,
 * by name.
 */
import { cargarTalleresCortoPlazo } from '@/lib/platform/interes/corto-plazo'

const ENTORNO = { ...process.env }

type Resultado = { data: unknown; error: { message: string } | null }

function cliente(ediciones: Resultado, cortoPlazo: Record<string, boolean | Error>) {
  const q: Record<string, jest.Mock> = {}
  q.select = jest.fn(() => q)
  q.in = jest.fn(() => Promise.resolve(ediciones))
  const rpc = jest.fn(async (_fn: string, { p_taller }: { p_taller: string }) => {
    const r = cortoPlazo[p_taller]
    return r instanceof Error ? { data: null, error: { message: r.message } } : { data: r ?? false, error: null }
  })
  return { from: jest.fn(() => q), rpc, q }
}

const edicion = (estado: string, taller: { id: string; slug: string; nombre: string } | null) => ({ estado, taller })
const PAREJAS = { id: 't-1', slug: 'parejas', nombre: 'Parejas que crecen' }
const AMIGOS = { id: 't-2', slug: 'amigos', nombre: 'Amigos de verdad' }
const FINANZAS = { id: 't-3', slug: 'finanzas', nombre: 'Finanzas' }

describe('cargarTalleresCortoPlazo', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_TALLERES_ENABLED = 'on'
    process.env.NEXT_PUBLIC_TALLERES_STAGE = 'public'
    delete process.env.NEXT_PUBLIC_TALLERES_KILL_SWITCH
  })
  afterEach(() => {
    process.env = { ...ENTORNO }
  })

  it('keeps the Corto Plazo talleres, each once, by name; abierto wins over en curso', async () => {
    const c = cliente(
      { data: [edicion('en_curso', PAREJAS), edicion('abierto', PAREJAS), edicion('en_curso', AMIGOS), edicion('abierto', FINANZAS), edicion('abierto', null)], error: null },
      { 't-1': true, 't-2': true, 't-3': false },
    )
    await expect(cargarTalleresCortoPlazo(c as never)).resolves.toEqual([
      { id: 't-2', slug: 'amigos', nombre: 'Amigos de verdad', abierto: false },
      { id: 't-1', slug: 'parejas', nombre: 'Parejas que crecen', abierto: true },
    ])
    expect(c.from).toHaveBeenCalledWith('taller_ediciones')
    expect(c.q.in).toHaveBeenCalledWith('estado', ['abierto', 'en_curso'])
    expect(c.rpc.mock.calls.map(([, a]) => a.p_taller).sort()).toEqual(['t-1', 't-2', 't-3'])
  })

  it('a taller whose check fails is left out', async () => {
    const c = cliente({ data: [edicion('abierto', PAREJAS), edicion('abierto', AMIGOS)], error: null }, { 't-1': new Error('boom'), 't-2': true })
    await expect(cargarTalleresCortoPlazo(c as never)).resolves.toEqual([{ id: 't-2', slug: 'amigos', nombre: 'Amigos de verdad', abierto: true }])
  })

  it('a failed read throws (the home degrades it)', async () => {
    await expect(cargarTalleresCortoPlazo(cliente({ data: null, error: { message: 'permission denied' } }, {}) as never)).rejects.toThrow('permission denied')
  })

  it('with Talleres off it reads nothing', async () => {
    process.env.NEXT_PUBLIC_TALLERES_ENABLED = 'off'
    const c = cliente({ data: [edicion('abierto', PAREJAS)], error: null }, { 't-1': true })
    await expect(cargarTalleresCortoPlazo(c as never)).resolves.toEqual([])
    expect(c.from).not.toHaveBeenCalled()
  })
})

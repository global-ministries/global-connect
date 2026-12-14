/**
 * @jest-environment node
 */
/**
 * Mínimo de voluntarios por área y turno de Niños (odd/tasks/copiloto.md T5,
 * S4, S6; L16): the director saves it from /ninos/salones through
 * ninos_cobertura_minimo_fijar (20261208440000). The action checks the session
 * and the shape, maps each RPC error to one Spanish sentence and, on success,
 * revalidates /ninos/salones and the copilot (/dashboard).
 */
const rpc = jest.fn()
const getUser = jest.fn()
const revalidatePath = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, rpc }),
}))
jest.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }))

import { fijarMinimoCobertura } from '@/lib/actions/ninos-cobertura.actions'

const AREA = '11111111-1111-4111-8111-111111111111'
const TURNO = '22222222-2222-4222-8222-222222222222'
const SIN_SESION = { ok: false, message: 'Tu sesión terminó. Vuelve a iniciar sesión.' }
const DATOS_INVALIDOS = { ok: false, message: 'Revisa los datos e inténtalo de nuevo.' }
const MINIMO_INVALIDO = { ok: false, message: 'El mínimo por turno va de 0 a 100.' }

beforeEach(() => {
  jest.clearAllMocks()
  getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
})

describe('fijarMinimoCobertura', () => {
  it('llama al RPC con el área, el turno y el mínimo, devuelve el mínimo guardado y revalida salones y el copiloto', async () => {
    rpc.mockResolvedValue({ data: 4, error: null })
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: 4 })).resolves.toEqual({ ok: true, data: { minimo: 4 } })
    expect(rpc).toHaveBeenCalledWith('ninos_cobertura_minimo_fijar', { p_equipo: AREA, p_turno: TURNO, p_minimo: 4 })
    expect(revalidatePath).toHaveBeenCalledWith('/ninos/salones')
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
  })

  it('0 es un mínimo válido (sin mínimo) y 100 el máximo', async () => {
    rpc.mockResolvedValueOnce({ data: 0, error: null }).mockResolvedValueOnce({ data: 100, error: null })
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: 0 })).resolves.toEqual({ ok: true, data: { minimo: 0 } })
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: 100 })).resolves.toEqual({ ok: true, data: { minimo: 100 } })
    expect(rpc.mock.calls.map((c) => c[1].p_minimo)).toEqual([0, 100])
  })

  // odd/tasks/pendientes-tecnicos.md T3, S4: «Quitar mínimo», p_minimo NULL borra el guardado (vuelve la suma de salones).
  it('null quita el mínimo guardado: llama al RPC con p_minimo null, devuelve null y revalida', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: null })).resolves.toEqual({ ok: true, data: { minimo: null } })
    expect(rpc).toHaveBeenCalledWith('ninos_cobertura_minimo_fijar', { p_equipo: AREA, p_turno: TURNO, p_minimo: null })
    expect(revalidatePath).toHaveBeenCalledWith('/ninos/salones')
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
  })

  it('rechaza sin llamar a la base ni revalidar: sin sesión, ids mal formados o mínimo fuera de 0..100 o no entero', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: 3 })).resolves.toEqual(SIN_SESION)
    await expect(fijarMinimoCobertura({ areaId: 'x', turnoId: TURNO, minimo: 3 })).resolves.toEqual(DATOS_INVALIDOS)
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: 'y', minimo: 3 })).resolves.toEqual(DATOS_INVALIDOS)
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: -1 })).resolves.toEqual(MINIMO_INVALIDO)
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: 101 })).resolves.toEqual(MINIMO_INVALIDO)
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: 2.5 })).resolves.toEqual(MINIMO_INVALIDO)
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: undefined as unknown as number })).resolves.toEqual(MINIMO_INVALIDO)
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    ['42501', 'sin_autoridad', 'Solo la dirección o la coordinación de Niños fija el mínimo por turno.'],
    ['22023', 'minimo_invalido', 'El mínimo por turno va de 0 a 100.'],
    ['22023', 'turno_invalido', 'Ese turno ya no está activo o no es de esta área. Recarga la página.'],
    ['22023', 'equipo_invalido', 'Esa área no es de Niños en el campus del turno. Recarga la página.'],
    ['22023', 'equipo_no_es_area', 'El mínimo se fija por área de Niños (Waumba Land, UpStreet), no por sub-área.'],
    ['XX000', 'algo_raro', 'No se pudo guardar el mínimo. Inténtalo de nuevo.'],
  ])('error %s %s: una frase clara y sin revalidar', async (code, message, frase) => {
    rpc.mockResolvedValue({ data: null, error: { code, message, hint: 'pista del RPC' } })
    await expect(fijarMinimoCobertura({ areaId: AREA, turnoId: TURNO, minimo: 2 })).resolves.toEqual({ ok: false, message: frase })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

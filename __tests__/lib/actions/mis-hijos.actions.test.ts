/**
 * @jest-environment node
 */
/**
 * The children question (odd/tasks/mis-hijos-unificado.md T2, S1): only the
 * answer is stored, with mis_hijos_responder through the session client, so
 * the database decides who may answer (42501 for a minor or no person). Mi
 * perfil is revalidated (its «Mis hijos» tab follows a «Sí»); the home is not,
 * so the onboarding can show its last card before it refreshes itself.
 */
const rpc = jest.fn()
const getUser = jest.fn()
const revalidatePath = jest.fn()

jest.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, rpc }),
}))

import { responderPreguntaHijos } from '@/lib/actions/mis-hijos.actions'

beforeEach(() => {
  jest.clearAllMocks()
  getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
})

describe('responderPreguntaHijos', () => {
  it.each(['si', 'no'] as const)('guarda «%s» y revalida Mi perfil', async (respuesta) => {
    rpc.mockResolvedValue({ data: respuesta, error: null })

    await expect(responderPreguntaHijos(respuesta)).resolves.toEqual({ ok: true, respuesta })
    expect(rpc).toHaveBeenCalledWith('mis_hijos_responder', { p_respuesta: respuesta })
    expect(revalidatePath).toHaveBeenCalledWith('/perfil')
    expect(revalidatePath).not.toHaveBeenCalledWith('/dashboard')
  })

  it('rechaza otra respuesta sin llamar a la base', async () => {
    await expect(responderPreguntaHijos('tal vez' as 'si')).resolves.toEqual({ ok: false, message: 'Revisa los datos e inténtalo de nuevo.' })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('sin sesión no guarda', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    await expect(responderPreguntaHijos('no')).resolves.toEqual({ ok: false, message: 'Tu sesión terminó. Vuelve a iniciar sesión.' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('un 42501 (menor o sin persona) dice que no aplica, sin revalidar', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
    await expect(responderPreguntaHijos('si')).resolves.toEqual({ ok: false, message: 'Esta pregunta no aplica a tu cuenta.' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('otro error o una excepción da un mensaje genérico y se registra', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'internal' } })
    await expect(responderPreguntaHijos('no')).resolves.toEqual({ ok: false, message: 'No pudimos guardar tu respuesta. Inténtalo de nuevo.' })
    rpc.mockRejectedValueOnce(new Error('red caída'))
    await expect(responderPreguntaHijos('no')).resolves.toEqual({ ok: false, message: 'No pudimos guardar tu respuesta. Inténtalo de nuevo.' })
    expect(consola).toHaveBeenCalledTimes(2)
    expect(revalidatePath).not.toHaveBeenCalled()
    consola.mockRestore()
  })
})

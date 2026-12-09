/**
 * @jest-environment node
 */
/**
 * Calls from the salón to the parent (odd/tasks/mis-hijos-unificado.md T5,
 * S6): the three writes go through the session client, so the database decides
 * who may (the salón team calls and closes; only the padre / tutor of that
 * child answers «Voy en camino»; custody and the active visit are checked in
 * 20261208260000). The action checks the session and the shape, and returns
 * the RPC's HINT as is.
 */
const rpc = jest.fn()
const getUser = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, rpc }),
}))

import { atenderLlamado, cancelarLlamado, llamarPadre } from '@/lib/actions/ninos-llamados.actions'

const CHECKIN = '11111111-1111-4111-8111-111111111111'
const LLAMADO = '22222222-2222-4222-8222-222222222222'
const SIN_SESION = { ok: false, message: 'Tu sesión terminó. Vuelve a iniciar sesión.' }
const DATOS_INVALIDOS = { ok: false, message: 'Revisa los datos e inténtalo de nuevo.' }

beforeEach(() => {
  jest.clearAllMocks()
  getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
})

describe('llamarPadre', () => {
  it('llama con el motivo y la nota recortada, y devuelve el id del llamado', async () => {
    rpc.mockResolvedValue({ data: LLAMADO, error: null })
    await expect(llamarPadre({ checkinId: CHECKIN, motivo: 'panal', nota: '  Trae pañales  ' })).resolves.toEqual({ ok: true, data: { id: LLAMADO } })
    expect(rpc).toHaveBeenCalledWith('ninos_llamar_padre', { p_checkin: CHECKIN, p_motivo: 'panal', p_nota: 'Trae pañales' })
  })

  it('una nota vacía no se envía (queda NULL)', async () => {
    rpc.mockResolvedValue({ data: LLAMADO, error: null })
    await llamarPadre({ checkinId: CHECKIN, motivo: 'recoger', nota: '   ' })
    expect(rpc.mock.calls[0]).toEqual(['ninos_llamar_padre', { p_checkin: CHECKIN, p_motivo: 'recoger' }])
    expect(rpc.mock.calls[0][1]).not.toHaveProperty('p_nota')
  })

  it('rechaza sin llamar a la base: sin sesión, check-in mal formado, motivo desconocido o nota larga', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    await expect(llamarPadre({ checkinId: CHECKIN, motivo: 'panal', nota: '' })).resolves.toEqual(SIN_SESION)
    await expect(llamarPadre({ checkinId: 'x', motivo: 'panal', nota: '' })).resolves.toEqual(DATOS_INVALIDOS)
    await expect(llamarPadre({ checkinId: CHECKIN, motivo: 'fiesta' as 'panal', nota: '' })).resolves.toEqual({ ok: false, message: 'Elige el motivo del llamado.' })
    await expect(llamarPadre({ checkinId: CHECKIN, motivo: 'otro', nota: 'x'.repeat(201) })).resolves.toEqual({
      ok: false,
      message: 'La nota es muy larga (máximo 200 caracteres).',
    })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('devuelve el HINT del RPC', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'llamado_abierto', hint: 'Ya llamaste al padre de este niño. Cierra ese llamado para llamar de nuevo.' } })
    await expect(llamarPadre({ checkinId: CHECKIN, motivo: 'panal', nota: '' })).resolves.toEqual({
      ok: false,
      message: 'Ya llamaste al padre de este niño. Cierra ese llamado para llamar de nuevo.',
    })
  })
})

describe('cancelarLlamado', () => {
  it('cierra el llamado', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    await expect(cancelarLlamado(LLAMADO)).resolves.toEqual({ ok: true, data: null })
    expect(rpc).toHaveBeenCalledWith('ninos_llamado_cancelar', { p_llamado: LLAMADO })
  })

  it('rechaza sin sesión o con un id mal formado; devuelve el error del RPC', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    await expect(cancelarLlamado(LLAMADO)).resolves.toEqual(SIN_SESION)
    await expect(cancelarLlamado('x')).resolves.toEqual(DATOS_INVALIDOS)
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: null, error: { code: '22023', message: 'llamado_cerrado' } })
    await expect(cancelarLlamado(LLAMADO)).resolves.toEqual({ ok: false, message: 'Este llamado ya se cerró.' })
  })
})

describe('atenderLlamado', () => {
  it('marca «Voy en camino»', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    await expect(atenderLlamado(LLAMADO)).resolves.toEqual({ ok: true, data: null })
    expect(rpc).toHaveBeenCalledWith('mis_llamados_atender', { p_llamado: LLAMADO })
  })

  it('rechaza sin sesión o con un id mal formado; devuelve el error del RPC', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    await expect(atenderLlamado(LLAMADO)).resolves.toEqual(SIN_SESION)
    await expect(atenderLlamado('x')).resolves.toEqual(DATOS_INVALIDOS)
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'sin_autoridad', hint: 'Este llamado no es de uno de tus hijos.' } })
    await expect(atenderLlamado(LLAMADO)).resolves.toEqual({ ok: false, message: 'Este llamado no es de uno de tus hijos.' })
  })

  it('una excepción es un mensaje genérico', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    rpc.mockRejectedValue(new Error('red caída'))
    await expect(atenderLlamado(LLAMADO)).resolves.toEqual({ ok: false, message: 'No pudimos completar el llamado. Inténtalo de nuevo.' })
    consola.mockRestore()
  })
})

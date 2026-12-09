/**
 * Notas de líderes asks the one guard (odd/tasks/guardian-unico.md, S2, S6,
 * T2): whoever oversees leaders, as Inicio's «Notas de líderes»; it no longer
 * opens with only a session to show an empty list.
 */
const exigirAcceso = jest.fn()
const rpc = jest.fn()
const getUser = jest.fn()

jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a), auth: { getUser: () => getUser() } }),
}))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: () => null }))

import PaginaNotasLideres from '@/app/(auth)/notas-lideres/page'

it('asks exigirAcceso for /notas-lideres and reads nothing when denied', async () => {
  exigirAcceso.mockImplementation(() => {
    throw new Error('redirect:/dashboard?sin-acceso=1')
  })

  await expect(PaginaNotasLideres()).rejects.toThrow('redirect:/dashboard?sin-acceso=1')

  expect(exigirAcceso).toHaveBeenCalledWith('/notas-lideres')
  expect(getUser).not.toHaveBeenCalled()
  expect(rpc).not.toHaveBeenCalled()
})

/**
 * @jest-environment node
 *
 * /admin/personas/fusionar (T5, S6c): only admin and pastor reach it, the
 * registry rule of its route that exigirAcceso applies (odd/tasks/guardian-unico.md,
 * S2); anyone else goes back to Inicio with the notice.
 */
const exigirAcceso = jest.fn()
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
}))
jest.mock('@/components/personas/fusionar-personas', () => ({ FusionarPersonas: () => null }))

import FusionarPersonasPage from '@/app/(auth)/admin/personas/fusionar/page'
import { FusionarPersonas } from '@/components/personas/fusionar-personas'

beforeEach(() => {
  exigirAcceso.mockReset().mockResolvedValue({ roles: ['admin'] })
})

/** Whether the rendered tree contains an element of the given type. */
function contiene(nodo: unknown, tipo: unknown): boolean {
  if (!nodo || typeof nodo !== 'object') return false
  const el = nodo as { type?: unknown; props?: { children?: unknown } }
  if (el.type === tipo) return true
  const hijos = el.props?.children
  return Array.isArray(hijos) ? hijos.some((h) => contiene(h, tipo)) : contiene(hijos, tipo)
}

describe('/admin/personas/fusionar', () => {
  it('asks exigirAcceso for its route; a denial is the guard\'s redirect', async () => {
    exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT /dashboard?sin-acceso=1'))
    await expect(FusionarPersonasPage()).rejects.toThrow('NEXT_REDIRECT /dashboard?sin-acceso=1')
    expect(exigirAcceso).toHaveBeenCalledWith('/admin/personas/fusionar')
  })

  it('renders the flow for admin or pastor', async () => {
    const pagina = await FusionarPersonasPage()
    expect(contiene(pagina, FusionarPersonas)).toBe(true)
  })
})

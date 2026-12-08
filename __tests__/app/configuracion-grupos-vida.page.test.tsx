const createSupabaseServerClient = jest.fn()

jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
// Who opens it is the guard's rule (__tests__/app/configuracion/guardian-configuracion.test.tsx).
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: async () => ({ roles: ['admin'] }) }))
jest.mock('@/app/(auth)/configuracion/grupos-vida/geocodificacion-panel', () => ({ GeocodificacionPanel: () => null }))

jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ titulo }: { titulo?: string }) => <h1>{titulo}</h1>,
}))

import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import ConfiguracionGruposPage from '@/app/(auth)/configuracion/grupos-vida/page'

function createClient() {
  const query: Record<string, unknown> = {}
  for (const method of ['select', 'or']) query[method] = jest.fn(() => query)
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ count: 0, error: null }).then(resolve)
  return { from: jest.fn(() => query) }
}

describe('ConfiguracionGruposPage layout', () => {
  it('uses the full content width and lays its cards out with SeccionesSistema', async () => {
    createSupabaseServerClient.mockResolvedValue(createClient())

    const { container } = render((await ConfiguracionGruposPage()) as ReactElement)

    expect(container.querySelector('[data-ancho="form"]')).toBeNull()
    const secciones = container.querySelector('[data-slot="secciones"]')
    expect(secciones).not.toBeNull()
    for (const nombre of [/Geocodificación de Direcciones/, /Tipos de Grupo/, /Casas Anfitrionas/]) {
      expect(secciones).toContainElement(await screen.findByRole('heading', { name: nombre }))
    }
  })
})

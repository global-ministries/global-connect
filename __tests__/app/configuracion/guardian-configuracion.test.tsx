/**
 * Configuración asks the one guard (odd/tasks/guardian-unico.md, S2, S3, S5):
 * each page passes its route to exigirAcceso before it reads anything, and a
 * denial is the guard's redirect, not a page of its own.
 */
import type { ReactElement } from 'react'
import { render, screen } from '@testing-library/react'

const exigirAcceso = jest.fn()
const from = jest.fn()
const rpc = jest.fn()
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})

jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('next/navigation', () => ({ redirect: (ruta: string) => redirect(ruta) }))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ from: (...a: unknown[]) => from(...a), rpc: (...a: unknown[]) => rpc(...a) }),
}))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: ({ titulo }: { titulo?: string }) => <h1>{titulo}</h1> }))
jest.mock('@/lib/actions/support-capabilities.actions', () => ({ grantSupportCapability: jest.fn(), revokeSupportCapability: jest.fn() }))
jest.mock('@/app/(auth)/configuracion/ConfiguracionGlobalClient', () => ({
  ConfiguracionGlobalClient: () => <form aria-label="Configuración global" />,
}))
jest.mock('@/app/(auth)/configuracion/grupos-vida/geocodificacion-panel', () => ({
  GeocodificacionPanel: () => <div>Panel de geocodificación</div>,
}))

import PaginaConfiguracion from '@/app/(auth)/configuracion/page'
import SupportCapabilitiesPage from '@/app/(auth)/configuracion/soporte/page'
import ConfiguracionGruposPage from '@/app/(auth)/configuracion/grupos-vida/page'
import DirectoresGeneralesPage from '@/app/(auth)/configuracion/directores-generales/page'

const negar = () => {
  throw new Error('redirect:/dashboard?sin-acceso=1')
}

// A thenable query builder: every chained call returns itself and awaiting it gives an empty result.
function consulta(resultado: { data: unknown; error: null; count?: number }) {
  const q: Record<string, unknown> = {}
  for (const metodo of ['select', 'limit', 'eq', 'is', 'or']) q[metodo] = () => q
  q.single = async () => resultado
  q.maybeSingle = async () => resultado
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve(resultado).then(ok)
  return q
}

beforeEach(() => {
  jest.clearAllMocks()
  exigirAcceso.mockResolvedValue({ roles: ['admin'], supportCapabilities: ['support.manage'] })
  from.mockImplementation(() => consulta({ data: null, error: null, count: 0 }))
})

describe.each([
  ['/configuracion', () => PaginaConfiguracion()],
  ['/configuracion/soporte', () => SupportCapabilitiesPage()],
  ['/configuracion/grupos-vida', () => ConfiguracionGruposPage()],
  ['/configuracion/directores-generales', async () => DirectoresGeneralesPage()],
])('%s', (ruta, abrir) => {
  it('asks exigirAcceso for its route and reads nothing when denied', async () => {
    exigirAcceso.mockImplementation(negar)

    await expect(abrir()).rejects.toThrow('redirect:/dashboard?sin-acceso=1')

    expect(exigirAcceso).toHaveBeenCalledWith(ruta)
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('allowed', () => {
  it('Configuración renders the settings', async () => {
    render((await PaginaConfiguracion()) as ReactElement)
    expect(screen.getByRole('form', { name: 'Configuración global' })).toBeInTheDocument()
    expect(from).toHaveBeenCalledWith('configuracion_plataforma')
  })

  it('Configuración de soporte renders the forms without a second capability lookup', async () => {
    render((await SupportCapabilitiesPage()) as ReactElement)
    expect(screen.getByRole('button', { name: 'Otorgar capacidad' })).toBeInTheDocument()
    expect(screen.queryByText('Acceso requerido')).not.toBeInTheDocument()
    expect(from).not.toHaveBeenCalled()
  })

  it('Configuración de Grupos de Vida renders without its own role RPCs', async () => {
    render((await ConfiguracionGruposPage()) as ReactElement)
    expect(screen.getByText('Panel de geocodificación')).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('the old directores-generales route still forwards to Directores', async () => {
    await expect(DirectoresGeneralesPage()).rejects.toThrow('redirect:/grupos-vida/directores')
  })
})

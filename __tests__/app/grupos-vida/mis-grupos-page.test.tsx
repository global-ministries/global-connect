/**
 * /grupos-vida for whoever does not lead or direct (odd/tasks/guardian-unico.md,
 * S8): their current group and, apart, the groups they were in before, with
 * no management actions. Whoever leads or directs keeps today's list.
 */
import React, { type ReactElement } from 'react'
import { render, screen, within } from '@testing-library/react'

import type { MiGrupoVida } from '@/lib/navegacion/grupos-vida'

const exigirAcceso = jest.fn()
const cargarMisGruposVida = jest.fn()
const from = jest.fn()
const rpc = jest.fn()

jest.mock('@/lib/navegacion/acceso', () => ({
  exigirAcceso: (ruta: string) => exigirAcceso(ruta),
  cargarMisGruposVida: (usuarioId: string) => cargarMisGruposVida(usuarioId),
}))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    from: (...a: unknown[]) => from(...a),
    rpc: (...a: unknown[]) => rpc(...a),
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } } }) },
  }),
}))
jest.mock('@/lib/actions/configuracion-grupos-vida.actions', () => ({
  obtenerConfiguracionGrupos: async () => ({ success: true, data: { creacion_grupos_habilitada: true } }),
}))
jest.mock('@/components/grupos/GruposList.client', () => ({
  __esModule: true,
  default: () => <div data-testid="lista-gestion" />,
}))
// The page header renders behind Suspense (React.lazy): a synchronous double with the title and the actions.
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ titulo, accionPrincipal }: { titulo?: string; accionPrincipal?: React.ReactNode }) => (
    <header>
      <h1>{titulo}</h1>
      {accionPrincipal}
    </header>
  ),
}))

import GruposVidaPage from '@/app/(auth)/grupos-vida/page'

const credenciales = (roles: string[]) => ({
  roles,
  supportCapabilities: [],
  snapshot: { authUserId: 'auth-1', usuario: { id: 'u-1' } },
  gruposVida: { pertenece: true },
})

const grupo = (cambios: Partial<MiGrupoVida>): MiGrupoVida => ({
  id: 'g-1',
  nombre: 'Jóvenes Norte',
  rol: 'Miembro',
  temporada: 'Temporada 2026-2',
  temporadaInicio: '2026-09-01',
  temporadaFin: '2027-01-31',
  desde: '2026-09-10',
  hasta: null,
  actual: true,
  ...cambios,
})

const ACTUAL = grupo({})
const ANTERIOR = grupo({
  id: 'g-0',
  nombre: 'Adultos Centro',
  rol: 'Colíder',
  temporada: 'Temporada 2026-1',
  temporadaInicio: '2026-02-01',
  temporadaFin: '2026-07-31',
  desde: '2026-02-03',
  actual: false,
})
const SALIDA = grupo({ id: 'g-s', nombre: 'Matrimonios', temporada: null, temporadaInicio: null, temporadaFin: null, desde: '2025-03-01', hasta: '2025-06-15', actual: false })

const abrir = async () =>
  render((await GruposVidaPage({ searchParams: Promise.resolve({}) })) as ReactElement)

beforeEach(() => {
  jest.clearAllMocks()
  const consulta = { select: () => consulta, order: async () => ({ data: [], error: null }) }
  from.mockReturnValue(consulta)
  rpc.mockResolvedValue({ data: [], error: null })
})

describe('a member (no leading role, no current group they lead)', () => {
  beforeEach(() => {
    exigirAcceso.mockResolvedValue(credenciales(['miembro']))
  })

  it('shows their current group with a link to it, and the earlier ones apart as their history', async () => {
    cargarMisGruposVida.mockResolvedValue([ACTUAL, ANTERIOR, SALIDA])

    await abrir()

    expect(exigirAcceso).toHaveBeenCalledWith('/grupos-vida')
    expect(cargarMisGruposVida).toHaveBeenCalledWith('u-1')
    const actual = screen.getByRole('region', { name: /Tu grupo/ })
    expect(within(actual).getByRole('link', { name: /Jóvenes Norte/ })).toHaveAttribute('href', '/grupos-vida/g-1')
    expect(within(actual).getByText(/Temporada 2026-2/)).toBeInTheDocument()

    const historia = screen.getByRole('region', { name: /Grupos anteriores/ })
    expect(within(historia).getByText('Adultos Centro')).toBeInTheDocument()
    expect(within(historia).getByText(/Temporada 2026-1/)).toBeInTheDocument()
    expect(within(historia).getByText('Colíder')).toBeInTheDocument()
    expect(within(historia).getByText('Matrimonios')).toBeInTheDocument()
    expect(within(historia).queryByRole('link')).not.toBeInTheDocument()
    expect(within(actual).queryByText('Adultos Centro')).not.toBeInTheDocument()
  })

  it('says what became of each past group from gdv_mis_grupos_anteriores (S4)', async () => {
    cargarMisGruposVida.mockResolvedValue([ACTUAL, ANTERIOR])
    rpc.mockResolvedValue({
      data: [{ grupo_id: 'g-0', nombre: 'Adultos Centro', temporada: 'Temporada 2026-1', sigue_activo: true, eliminado: false, lideres: ['Ana Pérez'] }],
      error: null,
    })

    await abrir()

    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('gdv_mis_grupos_anteriores')
    const historia = screen.getByRole('region', { name: /Grupos anteriores/ })
    expect(within(historia).getByText('Lo lidera Ana Pérez')).toBeInTheDocument()
    expect(historia).toHaveTextContent('Sigue activo')
  })

  it('no management: no list, no Importar CSV, no other read', async () => {
    cargarMisGruposVida.mockResolvedValue([ACTUAL])

    await abrir()

    expect(screen.queryByTestId('lista-gestion')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Importar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
    expect(screen.queryByRole('region', { name: /Grupos anteriores/ })).not.toBeInTheDocument()
  })

  it('with past groups only: says they are in no group today and keeps their history', async () => {
    cargarMisGruposVida.mockResolvedValue([ANTERIOR])

    await abrir()

    expect(within(screen.getByRole('region', { name: /Tu grupo/ })).getByText('Hoy no estás en ningún grupo.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: /Grupos anteriores/ })).getByText('Adultos Centro')).toBeInTheDocument()
  })
})

describe('whoever leads or directs keeps today\'s page', () => {
  it.each(['admin', 'pastor', 'director-general', 'director-etapa', 'lider'])('%s: the management list, without reading their own groups', async (rol) => {
    exigirAcceso.mockResolvedValue(credenciales([rol]))

    await abrir()

    expect(screen.getByTestId('lista-gestion')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Grupos anteriores/ })).not.toBeInTheDocument()
    expect(cargarMisGruposVida).not.toHaveBeenCalled()
  })

  it('a Colíder of a current group with no leading role keeps the read-only list', async () => {
    exigirAcceso.mockResolvedValue(credenciales(['miembro']))
    cargarMisGruposVida.mockResolvedValue([grupo({ rol: 'Colíder' }), ANTERIOR])

    await abrir()

    expect(screen.getByTestId('lista-gestion')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Grupos anteriores/ })).not.toBeInTheDocument()
  })
})

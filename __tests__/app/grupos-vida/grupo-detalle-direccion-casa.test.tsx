/**
 * /grupos-vida/[id] and the host home's address (odd/tasks/gdv-lider-miembro.md,
 * T5, S5, L7). The street and coordinates of a casa come through the
 * direcciones policy, which now gives them only to its group, its leaders and
 * the direction. Whoever does not get them sees the casa's barrio from
 * casas_zona, or nothing; the map and its button appear only with real
 * coordinates (never 0,0).
 */
import React from 'react'
import { render, screen } from '@testing-library/react'

const createSupabaseServerClient = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
jest.mock('@/lib/actions/configuracion-grupos-vida.actions', () => ({
  obtenerConfiguracionGrupos: async () => ({ success: false }),
}))
jest.mock('@/lib/actions/solicitudes-grupo.actions', () => ({ crearSolicitudGrupo: jest.fn() }))
jest.mock('@/components/grupos/GroupAuditPreview.client', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/modals/ConfirmationModal', () => ({ ConfirmationModal: () => null }))
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ success: jest.fn(), error: jest.fn() }) }))
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }) }))
jest.mock('@/components/ui/sistema-diseno', () => ({
  PaginaSistema: ({ children, titulo }: { children: React.ReactNode; titulo: string }) => (
    <section>
      <h1>{titulo}</h1>
      {children}
    </section>
  ),
  TarjetaSistema: ({ children }: { children: React.ReactNode }) => <article>{children}</article>,
  BadgeSistema: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  BotonSistema: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick}>{children}</button>
  ),
}))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}))
// next/dynamic: the map modal is the only dynamic component with coordinates.
jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: () =>
    function Dinamico(props: { lat?: number; lng?: number }) {
      if (!('lat' in props)) return null
      return <div data-testid="mapa" data-lat={String(props.lat)} data-lng={String(props.lng)} />
    },
}))

const authId = '11111111-1111-1111-1111-111111111111'
const grupoId = '22222222-2222-2222-2222-222222222222'
const casaId = '33333333-3333-3333-3333-333333333333'

type CasaRow = {
  nombre_lugar: string
  usuarios: { nombre: string; apellido: string } | null
  co_anfitrion: null
  direcciones: { calle: string | null; barrio: string | null; latitud: number | null; longitud: number | null } | null
}

function clienteServidor(casa: CasaRow, zona: Array<{ id: string; nombre_lugar: string; barrio: string | null; capacidad: number | null }>) {
  const rpc = jest.fn(async (nombre: string) => {
    if (nombre === 'obtener_detalle_grupo') return { data: { nombre: 'Grupo Norte', miembros: [], direccion: null }, error: null }
    if (nombre === 'puede_editar_grupo') return { data: false, error: null }
    if (nombre === 'obtener_roles_sistema_usuario') return { data: ['miembro'], error: null }
    if (nombre === 'casas_zona') return { data: zona, error: null }
    throw new Error(`RPC inesperado ${nombre}`)
  })
  const consulta = (fila: unknown) => ({
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: fila, error: null }),
  })
  return {
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: authId } }, error: null }) },
    rpc,
    from: jest.fn((tabla: string) => {
      if (tabla === 'grupos') return consulta({ casa_anfitriona_id: casaId })
      if (tabla === 'casas_anfitrionas') return consulta(casa)
      throw new Error(`Tabla inesperada ${tabla}`)
    }),
  }
}

async function cargar() {
  const { default: GrupoDetailServer } = await import('@/app/(auth)/grupos-vida/[id]/GrupoDetailServer')
  const elemento = (await GrupoDetailServer({ params: Promise.resolve({ id: grupoId }) })) as React.ReactElement<{
    grupo: { casa_anfitriona_info?: Record<string, unknown> | null }
  }>
  return elemento.props.grupo.casa_anfitriona_info
}

describe('GrupoDetailServer: the host home of the group', () => {
  it('without the street (policy), takes the barrio from casas_zona and no street or coordinates', async () => {
    const cliente = clienteServidor(
      { nombre_lugar: 'Casa de Ana', usuarios: { nombre: 'Ana', apellido: 'Pérez' }, co_anfitrion: null, direcciones: null },
      [{ id: casaId, nombre_lugar: 'Casa de Ana', barrio: 'Las Mercedes', capacidad: 12 }]
    )
    createSupabaseServerClient.mockResolvedValue(cliente)

    const info = await cargar()

    expect(cliente.rpc).toHaveBeenCalledWith('casas_zona', { p_casa_ids: [casaId] })
    expect(info).toEqual({
      nombre_lugar: 'Casa de Ana',
      anfitrion_nombre: 'Ana Pérez',
      co_anfitrion_nombre: undefined,
      calle: undefined,
      barrio: 'Las Mercedes',
      latitud: undefined,
      longitud: undefined,
    })
  })

  it('with the street, keeps street, barrio and coordinates and does not ask casas_zona', async () => {
    const cliente = clienteServidor(
      {
        nombre_lugar: 'Casa de Ana',
        usuarios: { nombre: 'Ana', apellido: 'Pérez' },
        co_anfitrion: null,
        direcciones: { calle: 'Calle 1', barrio: 'Las Mercedes', latitud: 10.5, longitud: -66.9 },
      },
      []
    )
    createSupabaseServerClient.mockResolvedValue(cliente)

    const info = await cargar()

    expect(cliente.rpc).not.toHaveBeenCalledWith('casas_zona', expect.anything())
    expect(info).toMatchObject({ calle: 'Calle 1', barrio: 'Las Mercedes', latitud: 10.5, longitud: -66.9 })
  })
})

describe('GrupoDetailClient: address line and map', () => {
  async function pintar(grupo: Record<string, unknown>) {
    const { default: GrupoDetailClient } = await import('@/app/(auth)/grupos-vida/[id]/GrupoDetailClient')
    render(<GrupoDetailClient id={grupoId} grupo={{ nombre: 'Grupo Norte', miembros: [], ...grupo }} />)
  }

  it('with only the casa barrio shows the barrio, no Mapa button and no map', async () => {
    await pintar({ casa_anfitriona_info: { nombre_lugar: 'Casa de Ana', barrio: 'Las Mercedes' } })

    expect(screen.getByText('Las Mercedes')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mapa/ })).not.toBeInTheDocument()
    expect(screen.queryByTestId('mapa')).not.toBeInTheDocument()
  })

  it('with the casa coordinates shows street, Mapa button and the map at those coordinates', async () => {
    await pintar({
      casa_anfitriona_info: { nombre_lugar: 'Casa de Ana', calle: 'Calle 1', barrio: 'Las Mercedes', latitud: 10.5, longitud: -66.9 },
    })

    expect(screen.getByText('Calle 1, Las Mercedes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mapa/ })).toBeInTheDocument()
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-lat', '10.5')
    expect(screen.getByTestId('mapa')).toHaveAttribute('data-lng', '-66.9')
  })

  it('with no address and no coordinates shows no address, no Mapa button and no map at 0,0', async () => {
    await pintar({ casa_anfitriona_info: { nombre_lugar: 'Casa de Ana' } })

    expect(screen.queryByRole('button', { name: /Mapa/ })).not.toBeInTheDocument()
    expect(screen.queryByTestId('mapa')).not.toBeInTheDocument()
  })
})

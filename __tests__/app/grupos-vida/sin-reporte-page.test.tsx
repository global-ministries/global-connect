/**
 * /grupos-vida/reportes/sin-reporte (RSC; odd/tasks/recesos-y-temporadas.md
 * T6, S6): the scoped active Grupos de Vida that did not report the last
 * complete week, with segmento, campus, leaders (and their WhatsApp / Llamar),
 * last report and weeks without report of the last 4. The route guard runs
 * first with the gv-reportes rule (director de etapa and above); the database
 * scopes the list (gdv_grupos_sin_reporte). The client island is real; the
 * session and the RPC are doubles. Every person is fictitious.
 */
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'

const createSupabaseServerClient = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})
jest.mock('next/navigation', () => ({
  redirect: (ruta: string) => redirect(ruta),
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grupos-vida/reportes/sin-reporte',
}))
// The one guard (lib/navegacion/acceso.ts) deciding with the registry rule for the session's roles.
let roles: string[] = []
const exigirAcceso = jest.fn(async (ruta: string) => {
  if (!permiteRuta(ruta, { roles, supportCapabilities: [] })) return redirect('/dashboard?sin-acceso=1')
  return { roles, supportCapabilities: [], snapshot: { authUserId: 'auth-1' } }
})
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: () => null }))
jest.mock('@/components/reportes/ReporteSemanal.client', () => ({ __esModule: true, default: () => <div data-testid="reporte-semanal" /> }))

import PaginaGruposSinReporte from '@/app/(auth)/grupos-vida/reportes/sin-reporte/page'
import ReporteSemanalPage from '@/app/(auth)/grupos-vida/reportes/asistencia-semanal/page'
import { permiteRuta, reglaDeRuta } from '@/lib/navegacion/registro'

const RUTA = '/grupos-vida/reportes/sin-reporte'
const G1 = 'a0000000-0000-4000-8000-000000000001'
const G2 = 'a0000000-0000-4000-8000-000000000002'

const PAYLOAD = {
  alcance: 'iglesia',
  semana: '2026-11-30',
  grupos: [
    {
      grupo_id: G1,
      nombre: 'Matrimonios 5',
      segmento: 'Matrimonios',
      campus: 'Barquisimeto',
      lideres: [
        { id: 'l-1', nombre: 'Ana Pérez', telefono: '0414-123.4567' },
        { id: 'l-2', nombre: 'Luis Mora', telefono: null },
      ],
      ultimo_reporte: '2026-11-22',
      semanas_sin_reporte: 2,
      semanas_activo: 4,
    },
    { grupo_id: G2, nombre: 'Jóvenes 2', segmento: 'Jóvenes', campus: null, lideres: [], ultimo_reporte: null, semanas_sin_reporte: 1, semanas_activo: 1 },
  ],
}

function cliente(respuesta: { data: unknown; error: unknown }) {
  const c = { rpc: jest.fn(async () => respuesta) }
  createSupabaseServerClient.mockResolvedValue(c)
  return c
}

async function renderizar(respuesta: { data: unknown; error: unknown }, conRoles = ['pastor']) {
  roles = conRoles
  const c = cliente(respuesta)
  render(await PaginaGruposSinReporte())
  return c
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('access rule', () => {
  it('the page is under the reportes rule: director de etapa and above', () => {
    expect(reglaDeRuta(RUTA)).toMatchObject({ id: 'gv-reportes' })
    for (const rol of ['admin', 'pastor', 'director-general', 'director-etapa']) expect(permiteRuta(RUTA, { roles: [rol], supportCapabilities: [] })).toBe(true)
    for (const rol of ['lider', 'miembro']) expect(permiteRuta(RUTA, { roles: [rol], supportCapabilities: [] })).toBe(false)
  })

  it('the Dirección de GdV opens it and the weekly report without a direction role; a member does not', () => {
    for (const ruta of [RUTA, '/grupos-vida/reportes/asistencia-semanal']) {
      expect(permiteRuta(ruta, { roles: ['miembro'], supportCapabilities: [], gruposVida: { pertenece: false, direccion: true } })).toBe(true)
      expect(permiteRuta(ruta, { roles: ['miembro'], supportCapabilities: [], gruposVida: { pertenece: true, lidera: true } })).toBe(false)
    }
  })

  it('a leader goes back to Inicio with the notice and nothing is read', async () => {
    roles = ['lider']
    const c = cliente({ data: PAYLOAD, error: null })
    await expect(PaginaGruposSinReporte()).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
    expect(exigirAcceso).toHaveBeenCalledWith(RUTA)
    expect(c.rpc).not.toHaveBeenCalled()
  })
})

describe('the list', () => {
  it('reads the last 4 complete weeks and lists each group with segmento, campus, leaders, weeks and last report', async () => {
    const c = await renderizar({ data: PAYLOAD, error: null }, ['director-etapa'])

    expect(c.rpc).toHaveBeenCalledWith('gdv_grupos_sin_reporte', { p_semanas: 4 })
    expect(screen.getByText('2 grupos no reportaron la semana del 30 nov al 6 dic')).toBeInTheDocument()
    const tabla = screen.getByRole('table', { name: 'Grupos sin reporte' })
    const [, ...filas] = within(tabla).getAllByRole('row')
    expect(filas).toHaveLength(2)
    expect(filas[0]).toHaveTextContent('Matrimonios 5')
    expect(filas[0]).toHaveTextContent('Matrimonios')
    expect(filas[0]).toHaveTextContent('Barquisimeto')
    expect(filas[0]).toHaveTextContent('Ana Pérez, Luis Mora')
    expect(filas[0]).toHaveTextContent('2 de 4')
    expect(filas[0]).toHaveTextContent('22 nov 2026')
    expect(filas[1]).toHaveTextContent('Jóvenes 2')
    expect(filas[1]).toHaveTextContent('Sin líder')
    expect(filas[1]).toHaveTextContent('1 de 1')
    expect(filas[1]).toHaveTextContent('Nunca')
  })

  it('one group reads in singular', async () => {
    await renderizar({ data: { ...PAYLOAD, grupos: [PAYLOAD.grupos[1]] }, error: null })
    expect(screen.getByText('1 grupo no reportó la semana del 30 nov al 6 dic')).toBeInTheDocument()
  })

  it('a row opens the group panel with each leader\'s WhatsApp and Llamar and the link to the group', async () => {
    await renderizar({ data: PAYLOAD, error: null })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Matrimonios 5' }))

    const panel = screen.getByRole('dialog', { name: 'Matrimonios 5' })
    expect(within(panel).getByRole('link', { name: 'WhatsApp a Ana Pérez' })).toHaveAttribute('href', 'https://wa.me/584141234567')
    expect(within(panel).getByRole('link', { name: 'Llamar a Ana Pérez' })).toHaveAttribute('href', 'tel:04141234567')
    // Without a number the actions stay, disabled.
    const sinNumero = within(panel).getAllByRole('button', { name: /WhatsApp|Llamar/ })
    expect(sinNumero).toHaveLength(2)
    sinNumero.forEach((b) => expect(b).toBeDisabled())
    expect(within(panel).getByRole('link', { name: 'Ver grupo' })).toHaveAttribute('href', `/grupos-vida/${G1}`)
  })

  it('a number with no digits is no number: Llamar and WhatsApp disabled, «Sin teléfono registrado»', async () => {
    const grupo = { ...PAYLOAD.grupos[0], lideres: [{ id: 'l-3', nombre: 'Eva Ruiz', telefono: ' - ' }] }
    await renderizar({ data: { ...PAYLOAD, grupos: [grupo] }, error: null })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Matrimonios 5' }))

    const panel = screen.getByRole('dialog', { name: 'Matrimonios 5' })
    expect(within(panel).queryByRole('link', { name: /Llamar|WhatsApp/ })).toBeNull()
    expect(within(panel).getByRole('button', { name: 'Llamar' })).toBeDisabled()
    expect(within(panel).getByRole('button', { name: 'WhatsApp' })).toBeDisabled()
    expect(within(panel).getByText('Sin teléfono registrado.')).toBeInTheDocument()
  })

  it('every group reported: «Todos los grupos reportaron»', async () => {
    await renderizar({ data: { ...PAYLOAD, grupos: [] }, error: null })
    expect(screen.getByText('Todos los grupos reportaron')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('a failed read shows the error, never an empty list', async () => {
    await renderizar({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
    expect(screen.getByText('No pudimos cargar los grupos sin reporte')).toBeInTheDocument()
    expect(screen.queryByText('Todos los grupos reportaron')).toBeNull()
    expect(screen.queryByText('sin_autoridad')).toBeNull()
  })

  it('an unreadable payload is an error too', async () => {
    await renderizar({ data: { alcance: 'iglesia' }, error: null })
    expect(screen.getByText('No pudimos cargar los grupos sin reporte')).toBeInTheDocument()
  })
})

describe('the reportes of Grupos de Vida link to it', () => {
  it('the weekly report (the menu\'s «Reportes») has «Grupos sin reporte»', async () => {
    roles = ['director-general']
    createSupabaseServerClient.mockResolvedValue({
      auth: { getUser: jest.fn(async () => ({ data: { user: { id: 'auth-1' } }, error: null })) },
      rpc: jest.fn(async () => ({ data: { semana: { inicio: '2026-11-30', fin: '2026-12-06' } }, error: null })),
    })
    render(await ReporteSemanalPage({ searchParams: Promise.resolve({}) }))

    expect(screen.getByTestId('reporte-semanal')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Grupos sin reporte' })).toHaveAttribute('href', RUTA)
  })
})

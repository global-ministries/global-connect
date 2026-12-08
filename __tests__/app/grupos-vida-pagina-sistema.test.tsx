/**
 * First adopters of the layout primitives (docs/design-system.md): the
 * Temporadas list, the create-season form and the CSV import form use the full
 * content width; the import page lays its cards out with SeccionesSistema and
 * puts its submit action in the shared action footer.
 */
import type { ReactElement } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'

jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ titulo, accionPrincipal }: { titulo?: string; accionPrincipal?: React.ReactNode }) => (
    <header>
      <h1>{titulo}</h1>
      {accionPrincipal}
    </header>
  ),
}))
jest.mock('@/components/forms/SeasonForm', () => ({ __esModule: true, default: () => <form aria-label="Temporada" /> }))
const mockPropsLista = jest.fn()
jest.mock('@/components/temporadas/TemporadasList.client', () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockPropsLista(props)
    return <ul aria-label="Temporadas" />
  },
}))

const getUserWithRoles = jest.fn()
// The one guard (lib/navegacion/acceso.ts) deciding with the registry rule; the session is getUserWithRoles' double.
const exigirAcceso = jest.fn(async (ruta: string) => {
  const sesion = await getUserWithRoles(null)
  if (!sesion?.user) throw new Error('redirect:/')
  if (!permiteRuta(ruta, { roles: sesion.roles, supportCapabilities: [] })) throw new Error('redirect:/dashboard?sin-acceso=1')
  return { roles: sesion.roles, supportCapabilities: [], snapshot: { authUserId: sesion.user.id } }
})
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    from: () => ({ select: () => ({ order: async () => ({ data: [], error: null }) }) }),
  }),
}))
jest.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`)
  },
}))

import ImportarGruposPage from '@/app/(auth)/grupos-vida/importar/page'
import { permiteRuta } from '@/lib/navegacion/registro'
import CreateSeasonPage from '@/app/(auth)/grupos-vida/temporadas/crear/page'
import TemporadasPage from '@/app/(auth)/grupos-vida/temporadas/page'

function columnaDe(elemento: HTMLElement) {
  return elemento.closest('[data-ancho]')
}

beforeEach(() => {
  getUserWithRoles.mockResolvedValue({ user: { id: 'u1' }, roles: ['admin'] })
})

describe('Temporadas list', () => {
  it('uses the wide page width and renders its description', async () => {
    getUserWithRoles.mockResolvedValue({ user: { id: 'u1' }, roles: ['admin'] })
    render((await TemporadasPage()) as ReactElement)
    const lista = await screen.findByRole('list', { name: 'Temporadas' })
    expect(columnaDe(lista)).toHaveAttribute('data-ancho', 'default')
    expect(screen.getByText('Administra los períodos temporales de tu organización')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Crear Temporada/ })).toHaveAttribute('href', '/grupos-vida/temporadas/crear')
  })

  it.each(['pastor', 'director-general'])('shows no Crear Temporada to a %s: creating a season is the admin (guardian-unico S6)', async (rol) => {
    getUserWithRoles.mockResolvedValue({ user: { id: 'u1' }, roles: [rol] })
    render((await TemporadasPage()) as ReactElement)
    await screen.findByRole('list', { name: 'Temporadas' })
    expect(screen.queryByRole('link', { name: /Crear Temporada/ })).toBeNull()
    expect(mockPropsLista).toHaveBeenLastCalledWith(expect.objectContaining({ puedeEditar: false }))
  })

  it('lets the admin edit seasons from the list', async () => {
    render((await TemporadasPage()) as ReactElement)
    expect(mockPropsLista).toHaveBeenLastCalledWith(expect.objectContaining({ puedeEditar: true }))
  })
})

describe('Crear temporada', () => {
  it('uses the full content width and does not wrap the sectioned form in another card', async () => {
    // A server page now (it asks the one guard first): render what it returns.
    render((await CreateSeasonPage()) as ReactElement)
    const formulario = await screen.findByRole('form', { name: 'Temporada' })
    expect(columnaDe(formulario)).toHaveAttribute('data-ancho', 'default')
    expect(formulario.closest('.glass-panel')).toBeNull()
    expect(screen.getByText('Ingresa los datos para crear una nueva temporada')).toBeInTheDocument()
  })
})

describe('Importar grupos', () => {
  it('uses the full content width, lays out its cards in sections and puts the submit action in the action footer', async () => {
    render((await ImportarGruposPage()) as ReactElement)
    const subir = await screen.findByRole('button', { name: 'Subir CSV' })
    expect(columnaDe(subir)).toHaveAttribute('data-ancho', 'default')
    expect(subir.closest('[data-slot="secciones"]')).not.toBeNull()
    expect(subir.closest('[data-slot="pie-acciones"]')).not.toBeNull()
    expect(subir).toBeDisabled()

    const archivo = new File(['nombre_grupo'], 'grupos.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText('Archivo CSV'), { target: { files: [archivo] } })
    expect(subir).toBeEnabled()
  })
})

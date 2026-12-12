/**
 * «Personas en un grupo que no corresponde» (odd/tasks/recesos-y-temporadas.md,
 * T5; S5 «Avisar y listar para corregir», S7): /grupos-vida/reportes/genero
 * asks the guard with its route (the gv-reportes rule of the other reportes),
 * reads gdv_genero_no_coincide() with the session client and lists, per
 * group, its segment, campus and the people who do not match, with a link to
 * the group to fix it. Nobody: «Todo en orden».
 */
import type { ReactElement } from 'react'
import { render, screen, within } from '@testing-library/react'

const exigirAcceso = jest.fn()
const rpc = jest.fn()

jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('next/navigation', () => ({
  redirect: (ruta: string) => {
    throw new Error(`redirect:${ruta}`)
  },
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grupos-vida/reportes/genero',
  useSearchParams: () => new URLSearchParams(),
}))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a) }),
}))
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ titulo }: { titulo?: string }) => (
    <header>
      <h1>{titulo}</h1>
    </header>
  ),
}))

import ReporteGeneroPage from '@/app/(auth)/grupos-vida/reportes/genero/page'
import { reglaDeRuta } from '@/lib/navegacion/registro'

const fila = (parcial: Record<string, unknown> = {}) => ({
  grupo_id: 'g1',
  grupo: 'Mujeres +36 - 1',
  segmento_id: 's1',
  segmento: 'Mujeres +36',
  segmento_genero: 'mujeres',
  campus: 'Cabudare',
  usuario_id: 'u1',
  nombre: 'Juan',
  apellido: 'Pérez',
  genero: 'Masculino',
  rol: 'Miembro',
  ...parcial,
})

async function abrir(): Promise<void> {
  render((await ReporteGeneroPage()) as ReactElement)
}

beforeEach(() => {
  exigirAcceso.mockReset().mockResolvedValue({ roles: ['admin'], snapshot: { authUserId: 'auth-1' } })
  rpc.mockReset()
})

describe('/grupos-vida/reportes/genero', () => {
  it('has the rule of the other reportes', () => {
    expect(reglaDeRuta('/grupos-vida/reportes/genero')).toMatchObject({ id: 'gv-reportes' })
  })

  it('asks the guard with its route before reading', async () => {
    rpc.mockResolvedValue({ data: { alcance: 'iglesia', casos: [] }, error: null })
    await abrir()
    expect(exigirAcceso).toHaveBeenCalledWith('/grupos-vida/reportes/genero')
    expect(rpc).toHaveBeenCalledWith('gdv_genero_no_coincide')
  })

  it('lists each group with its segment, campus, people and a link to fix it', async () => {
    rpc.mockResolvedValue({
      data: {
        alcance: 'iglesia',
        casos: [
          fila(),
          fila({ usuario_id: 'u2', nombre: 'Pedro', apellido: 'Gil', rol: 'Líder' }),
          fila({ grupo_id: 'g2', grupo: 'Hombres - 1', segmento: 'Hombres', segmento_genero: 'hombres', campus: null, usuario_id: 'u3', nombre: 'Ana', apellido: 'Ruiz', genero: 'Femenino', rol: 'Colíder' }),
        ],
      },
      error: null,
    })

    await abrir()

    expect(screen.getByRole('heading', { level: 1, name: 'Personas en un grupo que no corresponde' })).toBeInTheDocument()
    expect(screen.getByText('3 personas en 2 grupos')).toBeInTheDocument()
    const g1 = screen.getByRole('region', { name: 'Mujeres +36 - 1' })
    expect(within(g1).getByText('Mujeres +36 · para mujeres · Cabudare')).toBeInTheDocument()
    expect(within(g1).getByText('Juan Pérez')).toBeInTheDocument()
    expect(within(g1).getByText('Hombre · Miembro')).toBeInTheDocument()
    expect(within(g1).getByText('Pedro Gil')).toBeInTheDocument()
    expect(within(g1).getByText('Hombre · Líder')).toBeInTheDocument()
    expect(within(g1).getByRole('link', { name: 'Abrir Mujeres +36 - 1 para corregir' })).toHaveAttribute('href', '/grupos-vida/g1')
    const g2 = screen.getByRole('region', { name: 'Hombres - 1' })
    expect(within(g2).getByText('Hombres · para hombres')).toBeInTheDocument()
    expect(within(g2).getByText('Mujer · Colíder')).toBeInTheDocument()
    expect(within(g2).getByRole('link', { name: 'Abrir Hombres - 1 para corregir' })).toHaveAttribute('href', '/grupos-vida/g2')
  })

  it('says «Todo en orden» when nobody is in a group that does not match', async () => {
    rpc.mockResolvedValue({ data: { alcance: 'director_general', casos: [] }, error: null })
    await abrir()
    expect(screen.getByText('Todo en orden')).toBeInTheDocument()
    expect(screen.getByText('Nadie está en un grupo que no corresponde a su género.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /para corregir/ })).not.toBeInTheDocument()
  })

  it('says who can see it when the RPC refuses the caller (42501)', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
    await abrir()
    expect(screen.getByText('No tienes acceso a esta lista')).toBeInTheDocument()
    expect(screen.getByText('La ven administradores, pastores, la Dirección de Grupos de Vida, los directores generales y los directores de etapa.')).toBeInTheDocument()
  })

  it('says it could not load on another error', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'boom' } })
    await abrir()
    expect(screen.getByText('No se pudo cargar la lista')).toBeInTheDocument()
    expect(screen.getByText('No se pudo cargar la lista. Recarga la página.')).toBeInTheDocument()
    consola.mockRestore()
  })
})

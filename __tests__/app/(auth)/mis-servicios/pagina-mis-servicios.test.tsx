/**
 * /mis-servicios (odd/tasks/mi-servicio-dream-team.md, S4): no longer a
 * redirect to Inicio but the person's own page: the DPS card, «Tu equipo»
 * (route, rol, up to 8 next dates) and the compañeros (name and rol, read
 * only); an empty state for whoever does not serve.
 */
import React from 'react'
import { render, screen, within } from '@testing-library/react'

import { mapMiServicio } from '@/lib/platform/dream-team/mi-servicio'

const exigirAcceso = jest.fn()
const cargarMisServiciosPanel = jest.fn()
const cargarMiServicioDreamTeam = jest.fn()
const supabase = { rpc: jest.fn() }
const notFound = jest.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})
const redirect = jest.fn()

jest.mock('next/navigation', () => ({ notFound: () => notFound(), redirect: (r: string) => redirect(r) }))
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => supabase }))
jest.mock('@/components/mis-servicios/cargar-mis-servicios', () => ({ cargarMisServiciosPanel: () => cargarMisServiciosPanel() }))
jest.mock('@/components/mis-servicios/cargar-mi-servicio', () => ({ cargarMiServicioDreamTeam: (...a: unknown[]) => cargarMiServicioDreamTeam(...a) }))
jest.mock('@/components/mis-servicios/tarjeta-mis-servicios', () => ({
  TarjetaMisServicios: ({ inicial }: { inicial: { porResponder: number } }) => <h2>Mis servicios · {inicial.porResponder}</h2>,
}))
jest.mock('@/components/ui/sistema-diseno', () => ({
  ...jest.requireActual('@/components/ui/sistema-diseno'),
  PaginaSistema: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}))

import MisServiciosPage from '@/app/(auth)/mis-servicios/page'

const SERVICIOS = mapMiServicio([
  {
    servicio_id: '11111111-1111-4111-8111-111111111111',
    equipo: { id: '22222222-2222-4222-8222-222222222222', nombre: 'Cámaras', ruta: ['Producción', 'Cámaras'] },
    rol: { nombre: 'Operador de cámara', nivel: 'voluntario' },
    turnos: [{ id: '33333333-3333-4333-8333-333333333333', nombre: 'Primer servicio', dia_semana: 0, hora: '09:00', tipo: 'semanal', frecuencia: 'semanal', fechas: [] }],
    companeros: [{ persona_id: '44444444-4444-4444-8444-444444444444', nombre: 'Ana', apellido: 'Pérez', rol: 'Líder de cámaras' }],
  },
])
const flagOriginal = process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED

beforeEach(() => {
  jest.clearAllMocks()
  process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = 'true'
  exigirAcceso.mockResolvedValue({})
  cargarMisServiciosPanel.mockResolvedValue(null)
  cargarMiServicioDreamTeam.mockResolvedValue([])
})
afterAll(() => {
  if (flagOriginal === undefined) delete process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED
  else process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = flagOriginal
})

describe('/mis-servicios', () => {
  it('asks the guard first, then shows the DPS card, «Tu equipo» with up to 8 dates and the compañeros', async () => {
    cargarMisServiciosPanel.mockResolvedValue({ servicios: [{}], avisos: [], porResponder: 2, fechasBloqueadas: 0 })
    cargarMiServicioDreamTeam.mockResolvedValue(SERVICIOS)

    render(await MisServiciosPage())

    expect(exigirAcceso).toHaveBeenCalledWith('/mis-servicios')
    expect(exigirAcceso.mock.invocationCallOrder[0]).toBeLessThan(cargarMiServicioDreamTeam.mock.invocationCallOrder[0])
    expect(cargarMiServicioDreamTeam).toHaveBeenCalledWith(supabase)
    expect(redirect).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: 'Mi servicio' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Mis servicios · 2' })).toBeInTheDocument()

    const equipo = screen.getByRole('region', { name: 'Próximos turnos del equipo' })
    expect(within(equipo).getByRole('article', { name: 'Cámaras' })).toHaveTextContent('Operador de cámara')
    expect(within(equipo).getAllByRole('listitem')).toHaveLength(8)
    expect(within(equipo).queryByRole('link', { name: 'Ver mi servicio' })).toBeNull()

    const companeros = screen.getByRole('region', { name: 'Compañeros' })
    expect(within(companeros).getByRole('list', { name: 'Cámaras' })).toHaveTextContent('Ana Pérez')
  })

  it('without servicios: the empty state', async () => {
    render(await MisServiciosPage())

    expect(screen.getByText('Todavía no sirves en un equipo')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a Inicio' })).toHaveAttribute('href', '/dashboard')
    expect(screen.queryByRole('region', { name: 'Próximos turnos del equipo' })).toBeNull()
  })

  it('only a DPS convocation: the DPS card and no empty state', async () => {
    cargarMisServiciosPanel.mockResolvedValue({ servicios: [{}], avisos: [], porResponder: 1, fechasBloqueadas: 0 })

    render(await MisServiciosPage())

    expect(screen.getByRole('heading', { level: 2, name: 'Mis servicios · 1' })).toBeInTheDocument()
    expect(screen.queryByText('Todavía no sirves en un equipo')).toBeNull()
  })

  it('when «Tu equipo» cannot be read: says so and keeps the DPS card', async () => {
    cargarMisServiciosPanel.mockResolvedValue({ servicios: [{}], avisos: [], porResponder: 1, fechasBloqueadas: 0 })
    cargarMiServicioDreamTeam.mockResolvedValue(null)

    render(await MisServiciosPage())

    expect(screen.getByText('No se pudo cargar tu equipo')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Mis servicios · 1' })).toBeInTheDocument()
    expect(screen.queryByText('Todavía no sirves en un equipo')).toBeNull()
  })

  it('is a 404 with Dream Team off, before the guard', async () => {
    delete process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED

    await expect(MisServiciosPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(exigirAcceso).not.toHaveBeenCalled()
  })
})

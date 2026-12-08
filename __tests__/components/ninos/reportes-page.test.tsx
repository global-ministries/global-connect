import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'

import NinosReportesPage from '@/app/(auth)/ninos/reportes/page'

const rpc = jest.fn()
const exigirAcceso = jest.fn()

function consulta(data: unknown) {
  const q = {
    select: () => q,
    eq: () => q,
    in: () => q,
    order: () => q,
    then: (resolve: (v: { data: unknown; error: null }) => unknown) => Promise.resolve({ data, error: null }).then(resolve),
  }
  return q
}

const from = jest.fn((tabla: string) =>
  consulta(
    tabla === 'ninos_salones'
      ? [{ campus_id: 'c1' }]
      : tabla === 'campus'
        ? [{ id: 'c1', nombre: 'Campus Uno' }]
        : [{ id: 't9', nombre: 'Domingo 9:00', campus_id: 'c1', orden: 1 }],
  ),
)

jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc, from }) }))
jest.mock('@/lib/platform/ninos/fecha', () => ({
  ...jest.requireActual('@/lib/platform/ninos/fecha'),
  hoyEnCaracas: () => '2026-10-10',
}))
jest.mock('@/components/ui/sistema-diseno', () => ({
  ContenedorDashboard: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
jest.mock('@/components/ninos/reportes-client', () => ({
  ReportesClient: () => <p data-testid="reporte-ninos" />,
}))
jest.mock('@/components/ninos/reportes-voluntarios-client', () => ({
  ReportesVoluntariosClient: (props: { filtrosIniciales: unknown; turnos: { nombre: string }[] }) => (
    <p data-testid="reporte-voluntarios">{JSON.stringify({ filtros: props.filtrosIniciales, turnos: props.turnos.map((t) => t.nombre) })}</p>
  ),
}))

beforeEach(() => {
  rpc.mockReset()
  from.mockClear()
  rpc.mockResolvedValue({ data: true, error: null })
  exigirAcceso.mockReset().mockResolvedValue({ ninos: { puedeOperar: true, puedeVerSalon: true, puedeConfigurar: true, puedeMarcarVoluntarios: true } })
})

describe('/ninos/reportes page', () => {
  it('shows the children report by default, with the tabs', async () => {
    render(await NinosReportesPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByTestId('reporte-ninos')).toBeInTheDocument()
    expect(screen.queryByTestId('reporte-voluntarios')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Niños' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows the volunteers report with the same filters on ?reporte=voluntarios', async () => {
    render(await NinosReportesPage({ searchParams: Promise.resolve({ reporte: 'voluntarios', desde: '2026-09-06', campus: 'c1' }) }))
    expect(screen.queryByTestId('reporte-ninos')).not.toBeInTheDocument()
    expect(JSON.parse(screen.getByTestId('reporte-voluntarios').textContent ?? '')).toEqual({
      filtros: { desde: '2026-09-06', hasta: '2026-10-04', campusId: 'c1', turnoId: '' },
      turnos: ['Domingo 9:00'],
    })
    expect(screen.getByRole('link', { name: 'Voluntarios' })).toHaveAttribute('aria-current', 'page')
  })

  it('gives a sub-area coordinator only the volunteers report, with the turnos they mark', async () => {
    // The guard's facts: marks volunteers, configures no area.
    exigirAcceso.mockResolvedValue({ ninos: { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: true } })
    rpc.mockResolvedValue({
      data: [
        { id: 't9', nombre: 'Domingo 9:00', campus_id: 'c1', campus: 'Campus Uno', dia_semana: 0, orden: 1 },
        { id: 't7', nombre: 'Miércoles 7:00', campus_id: 'c1', campus: 'Campus Uno', dia_semana: 3, orden: 2 },
      ],
      error: null,
    })
    render(await NinosReportesPage({ searchParams: Promise.resolve({ campus: 'c1' }) }))
    expect(screen.queryByTestId('reporte-ninos')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Niños' })).not.toBeInTheDocument()
    expect(JSON.parse(screen.getByTestId('reporte-voluntarios').textContent ?? '').turnos).toEqual(['Domingo 9:00'])
    expect(from).not.toHaveBeenCalledWith('ninos_salones')
    expect(rpc).not.toHaveBeenCalledWith('ninos_puede_configurar_algun_area')
  })

  it('asks exigirAcceso for its route; whoever cannot see the reports leaves through the guard', async () => {
    exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT:/dashboard?sin-acceso=1'))
    await expect(NinosReportesPage({ searchParams: Promise.resolve({ reporte: 'voluntarios' }) })).rejects.toThrow('NEXT_REDIRECT:/dashboard?sin-acceso=1')
    expect(exigirAcceso).toHaveBeenCalledWith('/ninos/reportes')
    expect(rpc).not.toHaveBeenCalled()
  })
})

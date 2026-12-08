import { render, screen } from '@testing-library/react'

import NinosVoluntariosPage from '@/app/(auth)/ninos/voluntarios/page'

const rpc = jest.fn()
const exigirAcceso = jest.fn()

jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc }) }))
jest.mock('@/lib/platform/ninos/fecha', () => ({
  ...jest.requireActual('@/lib/platform/ninos/fecha'),
  hoyEnCaracas: () => '2026-10-10',
}))
jest.mock('@/components/ninos/voluntarios-client', () => ({
  VoluntariosClient: (props: {
    turnos: { nombre: string }[]
    servicio: { turnoId: string | null; fecha: string }
    hoy: string
  }) => (
    <p data-testid="cliente">
      {JSON.stringify({ turnos: props.turnos.map((t) => t.nombre), servicio: props.servicio, hoy: props.hoy })}
    </p>
  ),
}))

const turnos = [
  { id: 't11', nombre: 'Domingo 11:00', hora: '11:00:00', orden: 2, dia_semana: 0, campus_id: 'c1', campus: 'Campus Uno' },
  { id: 't9', nombre: 'Domingo 9:00', hora: '09:00:00', orden: 1, dia_semana: 0, campus_id: 'c1', campus: 'Campus Uno' },
]

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: turnos, error: null })
  exigirAcceso.mockReset().mockResolvedValue({ ninos: { puedeOperar: false, puedeVerSalon: false, puedeMarcarVoluntarios: true } })
})

describe('/ninos/voluntarios page', () => {
  it('asks exigirAcceso for its route; whoever cannot mark volunteers leaves through the guard', async () => {
    exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT:/dashboard?sin-acceso=1'))
    await expect(NinosVoluntariosPage({ searchParams: Promise.resolve({}) })).rejects.toThrow('NEXT_REDIRECT:/dashboard?sin-acceso=1')
    expect(exigirAcceso).toHaveBeenCalledWith('/ninos/voluntarios')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('hands the services and the last service date to the screen', async () => {
    render(await NinosVoluntariosPage({ searchParams: Promise.resolve({}) }))
    expect(JSON.parse(screen.getByTestId('cliente').textContent ?? '')).toEqual({
      turnos: ['Domingo 11:00', 'Domingo 9:00'],
      servicio: { turnoId: 't9', fecha: '2026-10-04' },
      hoy: '2026-10-10',
    })
  })
})

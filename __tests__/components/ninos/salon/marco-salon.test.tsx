/**
 * Niños › Salón in the planning frame (odd/tasks/ninos-checkin-pco.md, T5a,
 * S11, S2, S7; artboard design/ninos-checkin-pco/06-salon-celular.html):
 * breadcrumbs «Niños / Salón», the salón name as the title with the date and
 * horario above it, the summary («14/18 niños · 3 voluntarios») and the
 * volunteers verdict in the header, and one row per child with its age, code
 * and arrival time («3 años · código 4827 · desde 8:58»).
 */
import { render, screen, within } from '@testing-library/react'

import { SalonClient } from '@/components/ninos/salon-client'
import type { TurnoFila } from '@/lib/platform/ninos/checkin'

const rpc = jest.fn()

jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }))
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs }: { breadcrumbs?: React.ReactNode }) => <header>{breadcrumbs}</header>,
}))

const turnos: TurnoFila[] = [{ id: 't9', nombre: 'Domingo 9:00', hora: '09:00:00', orden: 1 }]
const salones = [{ id: 's1', nombre: 'Preescolar II' }]

const nino = {
  nino_id: 'n1', nombre: 'Luis', apellido: 'Pérez', fecha_nacimiento: '2025-04-01', grado: null, codigo: '4821',
  entrada_at: '2026-11-08T13:05:00Z', alergias: 'maní', necesidades_especiales: null, habitos: null,
  puede_comer: null, cambio_panal: null, autoriza_imagen: null,
}

const voluntarios = {
  salon_id: 's1', capacidad: 18, ninos_por_voluntario: 6, min_voluntarios: 2, asignados: 2,
  voluntarios: [{ servicio_id: 'v1', nombre: 'Yelitza', apellido: 'Mujica', rol: 'Voluntaria', esperado: true, estado: 'presente', marcado_at: '2026-11-08T12:35:00Z' }],
}

function responder(conVoluntarios = true) {
  rpc.mockImplementation((nombre: string) => {
    if (nombre === 'ninos_lista_salon') return Promise.resolve({ data: [nino], error: null })
    if (nombre === 'ninos_salon_voluntarios') {
      return Promise.resolve(conVoluntarios ? { data: voluntarios, error: null } : { data: null, error: { message: 'sin_autoridad' } })
    }
    return Promise.resolve({ data: [], error: null })
  })
}

function renderSalon() {
  return render(
    <SalonClient salones={salones} turnos={turnos} servicio={{ turnoId: 't9', fecha: '2026-11-08' }} salonId="s1" puedeOperar={false} />,
  )
}

beforeEach(() => rpc.mockReset())

describe('SalonClient · planning frame (artboard 06)', () => {
  it('breadcrumbs «Niños / Salón» with the current page marked', async () => {
    responder()
    renderSalon()
    const migas = await screen.findByRole('navigation', { name: 'Ubicación' })
    expect(within(migas).getByText('Niños')).toBeInTheDocument()
    expect(within(migas).getByText('Salón')).toHaveAttribute('aria-current', 'page')
  })

  it('the title is the salón, with the date and horario above it', async () => {
    responder()
    renderSalon()
    const encabezado = await screen.findByTestId('encabezado-salon')
    expect(within(encabezado).getAllByRole('heading', { level: 1, name: 'Preescolar II' }).length).toBeGreaterThan(0)
    expect(within(encabezado).getByText('Dom 8 nov · Domingo 9:00')).toBeInTheDocument()
  })

  it('the header carries the summary and the volunteers verdict', async () => {
    responder()
    renderSalon()
    const encabezado = await screen.findByTestId('encabezado-salon')
    await within(encabezado).findAllByText('Faltan voluntarios · falta 1')
    expect(encabezado).toHaveTextContent('1/18 niños · 1 voluntario')
    expect(encabezado).toHaveTextContent('máximo 6 niños por voluntario, mínimo 2 voluntarios')
    const bloque = screen.getByRole('region', { name: 'Voluntarios de hoy' })
    expect(bloque).not.toHaveTextContent('1/18 niños')
  })

  it('without volunteers data the summary counts the children present', async () => {
    responder(false)
    renderSalon()
    await screen.findByTestId('fila-n1')
    expect(screen.getByTestId('encabezado-salon')).toHaveTextContent('1 niño presente')
  })

  it('one row per child at every width: age, code and arrival time on its second line', async () => {
    responder()
    renderSalon()
    const fila = await screen.findByTestId('fila-n1')
    expect(within(screen.getByRole('list', { name: 'Niños presentes' })).getByTestId('fila-n1')).toBe(fila)
    expect(fila).toHaveTextContent('19 meses · código 4821 · desde 09:05')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByTestId('fila-tabla-n1')).not.toBeInTheDocument()
  })
})

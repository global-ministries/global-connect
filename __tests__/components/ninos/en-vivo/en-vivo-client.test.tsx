/**
 * Niños › En vivo — /ninos/en-vivo (odd/tasks/ninos-checkin-pco.md, T5c,
 * S11, S9.1, S9.2, S7; artboard design/ninos-checkin-pco/04-admin-en-vivo.html):
 * the salón cards (children / capacity, «Lleno», «Cerrado», the volunteers
 * verdict), the attention metrics that filter the cards, the alerts (custody
 * by name only, full salón, missing volunteers, printer without connection)
 * and the activity lists; refreshed every 30 s. Fictitious data.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'

import { EnVivoClient, type EnVivoClientProps } from '@/components/ninos/en-vivo/en-vivo-client'
import { leerEnVivo } from '@/lib/platform/ninos/en-vivo'
import { leerEstaciones } from '@/lib/platform/ninos/impresion-vista'

const refresh = jest.fn()
const replace = jest.fn()
const push = jest.fn()

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh, replace, push }) }))
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs }: { breadcrumbs?: React.ReactNode }) => <header>{breadcrumbs}</header>,
}))

const datos = leerEnVivo({
  salones: [
    { id: 's1', nombre: 'Maternal', area: 'waumba', adentro: 16, capacidad: 20, cupo_visitantes: 2, abierto: true, esperados: 2, voluntarios_llegaron: 5, ninos_por_voluntario: 3, min_voluntarios: 3 },
    { id: 's2', nombre: 'Preescolar III', area: 'waumba', adentro: 23, capacidad: 23, cupo_visitantes: 0, abierto: true, esperados: 0, voluntarios_llegaron: 2, ninos_por_voluntario: 12, min_voluntarios: 2 },
    { id: 's3', nombre: 'UpStreet 3º grado', area: 'upstreet', adentro: 21, capacidad: 23, cupo_visitantes: 0, abierto: true, esperados: 1, voluntarios_llegaron: 2, ninos_por_voluntario: 8, min_voluntarios: 2 },
    { id: 's4', nombre: 'Preadolescentes', area: 'upstreet', adentro: 0, capacidad: 24, cupo_visitantes: 0, abierto: false, esperados: 0, voluntarios_llegaron: 0, ninos_por_voluntario: 10, min_voluntarios: 2 },
  ],
  totales: { adentro: 60, salieron: 4, esperados: 3 },
  llegadas: [{ nino_id: 'n1', nombre: 'Isabella', apellido: 'Mendoza', salon: 'Maternal', hora: '2026-12-06T13:05:00Z' }],
  retiros: [{ nino_id: 'n2', nombre: 'Tomás', apellido: 'Arrieta', salon: 'Preescolar III', hora: '2026-12-06T14:40:00Z' }],
  forzados: [{ nino_id: 'n3', nombre: 'Samuel', apellido: 'Ortiz', salon: 'Preescolar III', hora: '2026-12-06T13:12:00Z', forzado_por: 'Rosa Díaz' }],
  movimientos: [{ nino_id: 'n4', nombre: 'Emma', apellido: 'Quintero', desde: 'Preescolar III', hacia: 'Maternal', hora: '2026-12-06T13:30:00Z' }],
  custodia: [{ nino_id: 'n5', nombre: 'Lucas', apellido: 'Pérez', salon: 'UpStreet 3º grado' }],
})!

const estaciones = leerEstaciones([
  { id: 'e1', campus_id: 'c1', nombre: 'Mesa 2', ancho_mm: null, alto_mm: null, dpi: 203, activa: true,
    ultima_conexion: new Date(Date.now() - 40 * 60_000).toISOString(), pendientes: 0, puede_administrar: true },
])

function pintar(props: Partial<EnVivoClientProps> = {}) {
  return render(
    <EnVivoClient
      campus={[{ id: 'c1', nombre: 'Barquisimeto' }]}
      campusId="c1"
      turnos={[{ id: 't9', nombre: 'Domingo 9:00', hora: '09:00', orden: 1 }]}
      servicio={{ turnoId: 't9', fecha: '2026-12-06' }}
      datos={datos}
      estaciones={estaciones}
      errorLectura={null}
      {...props}
    />,
  )
}

beforeEach(() => {
  refresh.mockReset()
  replace.mockReset()
})

it('frames the page like Eventos / Salones / Etiquetas: «Niños / En vivo», the tabs and the summary', async () => {
  pintar()
  expect(await screen.findByRole('navigation', { name: 'Ubicación' })).toHaveTextContent('Niños/En vivo')
  expect(screen.getByRole('link', { name: 'En vivo' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByTestId('resumen-en-vivo')).toHaveTextContent('60 niños en 3 salones · 3 en camino · 9 de 11 voluntarios')
})

it('a card per salón: children / capacity, Lleno, Cerrado and the volunteers verdict', () => {
  pintar()
  const salones = screen.getByRole('list', { name: 'Salones' })
  const lleno = within(salones).getByRole('link', { name: /Preescolar III/ })
  expect(lleno).toHaveTextContent('Lleno')
  expect(lleno).toHaveTextContent('23/ 23')
  expect(lleno).toHaveAttribute('href', '/ninos/salon?turno=t9&fecha=2026-12-06&salon=s2')
  expect(within(salones).getByRole('link', { name: /UpStreet 3º grado/ })).toHaveTextContent('Voluntarios 2 de 3 · falta 1')
  expect(within(salones).getByRole('link', { name: /Maternal/ })).toHaveTextContent('Voluntarios 5 de 6 · falta 1')
  expect(within(salones).getByRole('link', { name: /Maternal/ })).toHaveTextContent('2 en camino')
  expect(within(salones).getByRole('listitem', { name: /Preadolescentes/ })).toHaveTextContent('Cerrado')
})

it('the attention metrics filter the cards; a second press clears', () => {
  pintar()
  const llenos = screen.getByRole('button', { name: /Salones llenos/ })
  fireEvent.click(llenos)
  expect(llenos).toHaveAttribute('aria-pressed', 'true')
  const salones = screen.getByRole('list', { name: 'Salones' })
  expect(within(salones).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual(['Preescolar III'])
  fireEvent.click(llenos)
  expect(within(screen.getByRole('list', { name: 'Salones' })).getAllByRole('listitem')).toHaveLength(4)
})

it('alerts: custody by name and salón only, the full salón, missing volunteers and a printer without connection', () => {
  pintar()
  const alertas = screen.getByRole('region', { name: /Alertas/ })
  expect(alertas).toHaveTextContent('Lucas Pérez · UpStreet 3º grado')
  expect(alertas).toHaveTextContent('Custodia')
  expect(alertas).toHaveTextContent('Preescolar III está lleno')
  expect(alertas).toHaveTextContent('UpStreet 3º grado: 2 voluntarios para 21 niños')
  expect(alertas).toHaveTextContent('Mesa 2 sin conexión')
})

it('activity: arrivals, pickups, forced entries with who forced, and moves', () => {
  pintar()
  expect(screen.getByRole('region', { name: 'Llegadas' })).toHaveTextContent('Isabella Mendoza')
  expect(screen.getByRole('region', { name: 'Retiros' })).toHaveTextContent('Tomás Arrieta')
  expect(screen.getByRole('region', { name: 'Ingresos con el salón lleno' })).toHaveTextContent('Samuel Ortiz · Preescolar III')
  expect(screen.getByRole('region', { name: 'Ingresos con el salón lleno' })).toHaveTextContent('Rosa Díaz')
  expect(screen.getByRole('region', { name: 'Cambios de salón' })).toHaveTextContent('Emma Quintero: Preescolar III → Maternal')
})

it('changing the service keeps the campus in the URL', () => {
  pintar({ turnos: [{ id: 't9', nombre: 'Domingo 9:00', hora: '09:00', orden: 1 }, { id: 't11', nombre: 'Domingo 11:00', hora: '11:00', orden: 2 }] })
  fireEvent.change(screen.getByLabelText('Servicio'), { target: { value: 't11' } })
  expect(replace).toHaveBeenCalledWith('/ninos/en-vivo?campus=c1&turno=t11&fecha=2026-12-06')
})

it('refreshes every 30 s', () => {
  jest.useFakeTimers()
  try {
    pintar()
    act(() => {
      jest.advanceTimersByTime(30_000)
    })
    expect(refresh).toHaveBeenCalledTimes(1)
  } finally {
    jest.useRealTimers()
  }
})

it('a failed read is said', () => {
  pintar({ datos: null, errorLectura: 'Solo coordinación.' })
  expect(screen.getByText('Solo coordinación.')).toBeInTheDocument()
})

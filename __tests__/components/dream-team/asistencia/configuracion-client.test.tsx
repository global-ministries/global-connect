/**
 * `<ConfiguracionAsistenciaClient>` — the área's attendance configuration
 * (odd/tasks/dream-team-asistencia.md, T4, S1, S2): «Quién pasa asistencia»
 * (designate / remove, director or coordinator) and «Mínimo por turno» (the
 * área director only). Each action shows only to who can perform it; the
 * server actions are mocked. Every person is fictitious.
 */
import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ConfiguracionAsistenciaClient, type ConfiguracionArea } from '@/components/dream-team/asistencia/configuracion-client'
import * as acciones from '@/lib/actions/dream-team-asistencia.actions'

jest.mock('@/lib/actions/dream-team-asistencia.actions', () => ({
  designarAsistencia: jest.fn(),
  quitarDesignadoAsistencia: jest.fn(),
  fijarMinimoTurno: jest.fn(),
}))

const toastError = jest.fn()
const toastSuccess = jest.fn()
jest.mock('@/hooks/use-notificaciones', () => ({
  useNotificaciones: () => ({ success: toastSuccess, error: toastError, info: jest.fn() }),
}))

const replace = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh: jest.fn(), push: jest.fn() }),
  usePathname: () => '/dream-team/asistencia/configuracion',
}))

jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs }: { breadcrumbs?: React.ReactNode }) => <header>{breadcrumbs}</header>,
}))

const designar = acciones.designarAsistencia as jest.MockedFunction<typeof acciones.designarAsistencia>
const quitar = acciones.quitarDesignadoAsistencia as jest.MockedFunction<typeof acciones.quitarDesignadoAsistencia>
const fijar = acciones.fijarMinimoTurno as jest.MockedFunction<typeof acciones.fijarMinimoTurno>

const AREA: ConfiguracionArea = {
  id: 'a-1',
  nombre: 'Producción',
  permisos: { designar: true, minimo: true },
  designados: [{ usuarioId: 'p-1', nombre: 'Ana Rivas' }],
  turnos: [
    { turnoId: 't-1', turno: 'Domingo 9am', hora: '09:00', minimo: 2 },
    { turnoId: 't-2', turno: 'Domingo 11am', hora: '11:00', minimo: 0 },
  ],
  candidatos: [
    { personaId: 'p-1', nombre: 'Ana Rivas' },
    { personaId: 'p-2', nombre: 'Bruno Díaz' },
  ],
}

function pintar(area: ConfiguracionArea = AREA, areas = [{ id: 'a-1', nombre: 'Producción' }]) {
  return render(<ConfiguracionAsistenciaClient areas={areas} area={area} />)
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('Quién pasa asistencia', () => {
  it('lists the designated people with «Quitar» and offers the active servers not designated yet', () => {
    pintar()
    const seccion = screen.getByRole('region', { name: 'Quién pasa asistencia' })
    expect(within(seccion).getByText('Ana Rivas')).toBeInTheDocument()
    expect(within(seccion).getByRole('button', { name: 'Quitar a Ana Rivas' })).toBeInTheDocument()
    const opciones = within(within(seccion).getByLabelText('Agregar a alguien del área')).getAllByRole('option')
    expect(opciones.map((o) => o.textContent)).toEqual(['Elige a alguien', 'Bruno Díaz'])
  })

  it('designates someone and shows them in the list', async () => {
    designar.mockResolvedValueOnce({ ok: true, data: { cambiado: true } })
    pintar()
    const seccion = screen.getByRole('region', { name: 'Quién pasa asistencia' })
    await userEvent.selectOptions(within(seccion).getByLabelText('Agregar a alguien del área'), 'p-2')
    await userEvent.click(within(seccion).getByRole('button', { name: 'Agregar' }))
    expect(designar).toHaveBeenCalledWith({ equipoId: 'a-1', usuarioId: 'p-2' })
    expect(await within(seccion).findByRole('button', { name: 'Quitar a Bruno Díaz' })).toBeInTheDocument()
  })

  it('removes someone', async () => {
    quitar.mockResolvedValueOnce({ ok: true, data: { cambiado: true } })
    pintar()
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana Rivas' }))
    expect(quitar).toHaveBeenCalledWith({ equipoId: 'a-1', usuarioId: 'p-1' })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Quitar a Ana Rivas' })).toBeNull())
  })

  it('a refused change keeps the list and says why', async () => {
    quitar.mockResolvedValueOnce({ ok: false, message: 'Solo la dirección o la coordinación del área elige quién pasa asistencia.' })
    pintar()
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana Rivas' }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Solo la dirección o la coordinación del área elige quién pasa asistencia.'))
    expect(screen.getByRole('button', { name: 'Quitar a Ana Rivas' })).toBeInTheDocument()
  })

  it('hidden from who cannot designate', () => {
    pintar({ ...AREA, permisos: { designar: false, minimo: false }, designados: null })
    expect(screen.queryByRole('region', { name: 'Quién pasa asistencia' })).toBeNull()
  })
})

describe('Mínimo por turno', () => {
  it('the área director sets the minimum of a turno', async () => {
    fijar.mockResolvedValueOnce({ ok: true, data: { minimo: 3 } })
    pintar()
    const seccion = screen.getByRole('region', { name: 'Mínimo por turno' })
    const campo = within(seccion).getByLabelText('Mínimo de Domingo 9am')
    await userEvent.clear(campo)
    await userEvent.type(campo, '3')
    await userEvent.click(within(seccion).getByRole('button', { name: 'Guardar mínimo de Domingo 9am' }))
    expect(fijar).toHaveBeenCalledWith({ equipoId: 'a-1', turnoId: 't-1', minimo: 3 })
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Mínimo guardado'))
  })

  it('a coordinator reads the minimums without editing them', () => {
    pintar({ ...AREA, permisos: { designar: true, minimo: false } })
    const seccion = screen.getByRole('region', { name: 'Mínimo por turno' })
    expect(within(seccion).queryByRole('spinbutton')).toBeNull()
    expect(within(seccion).queryByRole('button')).toBeNull()
    expect(within(seccion).getByTestId('minimo-t-1')).toHaveTextContent('2')
    expect(within(seccion).getByText(/Solo la dirección del área fija el mínimo/)).toBeInTheDocument()
  })

  it('an área without turnos of its own has nothing to set', () => {
    pintar({ ...AREA, turnos: [] })
    expect(screen.getByText(/no tiene turnos propios/)).toBeInTheDocument()
  })
})

it('choosing another área keeps it in the URL', async () => {
  pintar(AREA, [
    { id: 'a-1', nombre: 'Producción' },
    { id: 'a-2', nombre: 'Alabanza' },
  ])
  await userEvent.selectOptions(screen.getByLabelText('Área'), 'a-2')
  expect(replace).toHaveBeenCalledWith('/dream-team/asistencia/configuracion?area=a-2')
})

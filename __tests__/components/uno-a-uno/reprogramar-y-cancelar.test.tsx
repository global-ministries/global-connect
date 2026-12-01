/**
 * @jest-environment jsdom
 *
 * T4 (odd/tasks/uno-a-uno.md) — the reschedule panel and the cancel dialog.
 * T13d-2 (design/uno-a-uno-acuerdos/19): «Reprogramar 1 a 1 con …» starts from
 * the current Caracas date and time and says the reminder is sent again;
 * «¿Cancelar el 1 a 1 con …?» asks for an optional motivo and says what each
 * side will see. Both show the server's message and stay open on failure.
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const reprogramarMock = jest.fn()
const cancelarMock = jest.fn()

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  reprogramarUnoAUno: (...args: unknown[]) => reprogramarMock(...args),
  cancelarUnoAUno: (...args: unknown[]) => cancelarMock(...args),
}))

import { CancelarUnoAUno } from '@/components/uno-a-uno/cancelar-uno-a-uno'
import { ReprogramarUnoAUno } from '@/components/uno-a-uno/reprogramar-uno-a-uno'
import type { UnoAUno } from '@/lib/uno-a-uno/vista'

const AGENDADO: UnoAUno = {
  id: 'u-1',
  estado: 'agendado',
  fechaHora: '2026-10-21T01:15:00Z',
  lugar: 'Salón Waumba',
  miLado: 'lider',
  lideres: [{ id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }],
  dirigidos: [{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }],
  resumen: null,
  notaPrivada: null,
  motivoCancelacion: null,
  celebracion: null,
  acuerdosPendientes: 2,
}

const onAbiertoChange = jest.fn()

beforeEach(() => {
  reprogramarMock.mockReset()
  cancelarMock.mockReset()
  onAbiertoChange.mockReset()
})

describe('ReprogramarUnoAUno', () => {
  function abrir() {
    render(<ReprogramarUnoAUno abierto onAbiertoChange={onAbiertoChange} unoAUno={AGENDADO} />)
  }

  it('starts from the current Caracas date and time and submits the new ones', async () => {
    reprogramarMock.mockResolvedValue({ ok: true })
    abrir()
    const panel = screen.getByRole('dialog', { name: 'Reprogramar 1 a 1 con Luis Gómez' })
    expect(panel).toHaveTextContent('Martes 20 de octubre, 9:15 p. m.')
    expect(panel).toHaveTextContent('El recordatorio se vuelve a enviar.')
    expect(panel).toHaveTextContent('Los 2 acuerdos pendientes siguen igual.')
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-10-20')
    expect(screen.getByLabelText('Hora')).toHaveValue('21:15')
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2099-10-22' } })
    fireEvent.click(screen.getByRole('button', { name: /^reprogramar$/i }))
    await waitFor(() => expect(reprogramarMock).toHaveBeenCalledWith({ id: 'u-1', fecha: '2099-10-22', hora: '21:15' }))
    expect(reprogramarMock.mock.calls[0][0]).not.toHaveProperty('lugar')
    await waitFor(() => expect(onAbiertoChange).toHaveBeenCalledWith(false))
  })

  // T13d-5 (design 19): the place can change too; it is sent only when it changes.
  it('starts the place from the current one and sends it only when it changes', async () => {
    reprogramarMock.mockResolvedValue({ ok: true })
    abrir()
    const lugar = screen.getByLabelText('Lugar (opcional)')
    expect(lugar).toHaveValue('Salón Waumba')
    expect(lugar).toHaveAttribute('maxLength', '200')
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2099-10-22' } })
    fireEvent.change(lugar, { target: { value: '  Oficina de DPS ' } })
    fireEvent.click(screen.getByRole('button', { name: /^reprogramar$/i }))
    await waitFor(() =>
      expect(reprogramarMock).toHaveBeenCalledWith({ id: 'u-1', fecha: '2099-10-22', hora: '21:15', lugar: 'Oficina de DPS' }),
    )
  })

  it('sends an empty place to clear it', async () => {
    reprogramarMock.mockResolvedValue({ ok: true })
    abrir()
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2099-10-22' } })
    fireEvent.change(screen.getByLabelText('Lugar (opcional)'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: /^reprogramar$/i }))
    await waitFor(() => expect(reprogramarMock).toHaveBeenCalledWith({ id: 'u-1', fecha: '2099-10-22', hora: '21:15', lugar: '' }))
  })

  it('starts empty for a 1:1 without a place and sends nothing while it stays empty', async () => {
    reprogramarMock.mockResolvedValue({ ok: true })
    render(<ReprogramarUnoAUno abierto onAbiertoChange={onAbiertoChange} unoAUno={{ ...AGENDADO, lugar: null }} />)
    expect(screen.getByLabelText('Lugar (opcional)')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2099-10-22' } })
    fireEvent.click(screen.getByRole('button', { name: /^reprogramar$/i }))
    await waitFor(() => expect(reprogramarMock).toHaveBeenCalledWith({ id: 'u-1', fecha: '2099-10-22', hora: '21:15' }))
    expect(reprogramarMock.mock.calls[0][0]).not.toHaveProperty('lugar')
  })

  it('shows the server message and keeps the new date', async () => {
    reprogramarMock.mockResolvedValue({ ok: false, error: 'invalid-input', message: 'La fecha del 1 a 1 debe ser futura.' })
    abrir()
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2099-10-22' } })
    fireEvent.click(screen.getByRole('button', { name: /^reprogramar$/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La fecha del 1 a 1 debe ser futura.')
    expect(screen.getByLabelText('Fecha')).toHaveValue('2099-10-22')
    expect(onAbiertoChange).not.toHaveBeenCalledWith(false)
  })
})

describe('CancelarUnoAUno', () => {
  function abrir() {
    render(<CancelarUnoAUno abierto onAbiertoChange={onAbiertoChange} unoAUno={AGENDADO} />)
  }

  it('says what each side will see and submits the optional motivo', async () => {
    cancelarMock.mockResolvedValue({ ok: true })
    abrir()
    const dialogo = screen.getByRole('dialog', { name: '¿Cancelar el 1 a 1 con Luis Gómez?' })
    expect(dialogo).toHaveTextContent('Lo ve tu cadena de supervisión. Luis no lo ve.')
    const lados = within(dialogo).getByRole('list', { name: 'Qué verá cada lado' })
    expect(lados).toHaveTextContent('Luis lo ve como «Cancelado» en su historial, sin el motivo.')
    expect(lados).toHaveTextContent('Los 2 acuerdos pendientes siguen para el próximo 1 a 1.')
    fireEvent.change(screen.getByLabelText('Motivo (opcional)'), { target: { value: 'Viaje' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar 1 a 1' }))
    await waitFor(() => expect(cancelarMock).toHaveBeenCalledWith({ id: 'u-1', motivo: 'Viaje' }))
    await waitFor(() => expect(onAbiertoChange).toHaveBeenCalledWith(false))
  })

  it('shows the server message and keeps the motivo', async () => {
    cancelarMock.mockResolvedValue({ ok: false, error: 'forbidden', message: 'Solo quien lidera este 1 a 1 puede cambiarlo.' })
    abrir()
    fireEvent.change(screen.getByLabelText('Motivo (opcional)'), { target: { value: 'Viaje' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar 1 a 1' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Solo quien lidera este 1 a 1 puede cambiarlo.')
    expect(screen.getByLabelText('Motivo (opcional)')).toHaveValue('Viaje')
  })
})

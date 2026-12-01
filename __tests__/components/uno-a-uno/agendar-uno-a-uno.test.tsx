/**
 * @jest-environment jsdom
 *
 * T4 (odd/tasks/uno-a-uno.md) — «Agendar 1 a 1»: pick someone the user leads,
 * a date and a time (Caracas) and an optional place. T13d-2 (S13.18;
 * design/uno-a-uno-acuerdos/10, 17): a side panel; «Quiénes participan» only
 * for a couple the user leads, «en pareja» by default and the couple flag sent
 * only when it changes; a person chosen from a row comes preselected.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const agendarMock = jest.fn()

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  agendarUnoAUno: (...args: unknown[]) => agendarMock(...args),
}))

import { AgendarUnoAUno } from '@/components/uno-a-uno/agendar-uno-a-uno'
import { opcionesPersonas, personasPrimeraLinea } from '@/components/uno-a-uno/mis/modelo'

const opciones = opcionesPersonas(
  personasPrimeraLinea([
    { usuario_id: 'd-1', nombre: 'Luis', apellido: 'Gómez', conyuge_id: 'd-2', contextos: ['GDV: Norte'] },
    { usuario_id: 'd-2', nombre: 'María', apellido: 'Gómez', conyuge_id: 'd-1', contextos: ['GDV: Norte'] },
    { usuario_id: 'd-3', nombre: 'Pedro', apellido: 'Ruiz', conyuge_id: null, contextos: ['Dream Team: Sonido'] },
  ]),
)

const onAbiertoChange = jest.fn()

beforeEach(() => {
  agendarMock.mockReset()
  onAbiertoChange.mockReset()
})

function abrir(personaId?: string) {
  render(<AgendarUnoAUno abierto onAbiertoChange={onAbiertoChange} opciones={opciones} lista={[]} personaId={personaId} />)
}

function llenar(persona = /Pedro Ruiz/) {
  fireEvent.click(screen.getByRole('radio', { name: persona }))
  fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-20' } })
  fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '18:30' } })
  fireEvent.change(screen.getByLabelText('Lugar (opcional)'), { target: { value: 'Café Centro' } })
}

describe('AgendarUnoAUno', () => {
  it('shows nothing while closed', () => {
    render(<AgendarUnoAUno abierto={false} onAbiertoChange={onAbiertoChange} opciones={opciones} lista={[]} />)
    expect(screen.queryByLabelText('Fecha')).not.toBeInTheDocument()
  })

  it('opens with every person of the first line, a couple once', () => {
    abrir()
    expect(screen.getByRole('dialog', { name: 'Agendar 1 a 1' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      expect.stringContaining('Luis Gómez y María Gómez'),
      expect.stringContaining('Pedro Ruiz'),
    ])
  })

  it('keeps the submit disabled until person, date and time are set', () => {
    abrir()
    const enviar = screen.getByRole('button', { name: /^agendar$/i })
    expect(enviar).toBeDisabled()
    llenar()
    expect(enviar).toBeEnabled()
  })

  it('submits the chosen person, date, time and place without a couple flag, then closes', async () => {
    agendarMock.mockResolvedValue({ ok: true })
    abrir()
    llenar()
    expect(screen.queryByRole('group', { name: 'Quiénes participan' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^agendar$/i }))
    await waitFor(() =>
      expect(agendarMock).toHaveBeenCalledWith({ dirigidoId: 'd-3', fecha: '2026-12-20', hora: '18:30', lugar: 'Café Centro' }),
    )
    await waitFor(() => expect(onAbiertoChange).toHaveBeenCalledWith(false))
  })

  it('offers «Quiénes participan» for a couple and sends nothing extra while it stays «en pareja»', async () => {
    agendarMock.mockResolvedValue({ ok: true })
    abrir()
    llenar(/Luis Gómez y María Gómez/)
    const grupo = screen.getByRole('group', { name: 'Quiénes participan' })
    expect(screen.getByRole('radio', { name: /En pareja · por defecto/ })).toBeChecked()
    expect(grupo).toHaveTextContent('En pareja o no, cuenta como un solo 1 a 1.')
    fireEvent.click(screen.getByRole('button', { name: /^agendar$/i }))
    await waitFor(() =>
      expect(agendarMock).toHaveBeenCalledWith({ dirigidoId: 'd-1', fecha: '2026-12-20', hora: '18:30', lugar: 'Café Centro' }),
    )
  })

  it('sends the one spouse and the couple flag when changed from «en pareja»', async () => {
    agendarMock.mockResolvedValue({ ok: true })
    abrir()
    llenar(/Luis Gómez y María Gómez/)
    fireEvent.click(screen.getByRole('radio', { name: /Solo María/ }))
    fireEvent.click(screen.getByRole('button', { name: /^agendar$/i }))
    await waitFor(() =>
      expect(agendarMock).toHaveBeenCalledWith({
        dirigidoId: 'd-2',
        conConyugeDirigido: false,
        fecha: '2026-12-20',
        hora: '18:30',
        lugar: 'Café Centro',
      }),
    )
  })

  it('comes with the person chosen from a row (either spouse picks the couple)', () => {
    abrir('d-2')
    expect(screen.getByRole('radio', { name: /^Luis Gómez y María Gómez/ })).toBeChecked()
  })

  it('shows the server message, stays open and keeps the fields', async () => {
    agendarMock.mockResolvedValue({ ok: false, error: 'forbidden', message: 'No lideras a esta persona.' })
    abrir()
    llenar()
    fireEvent.click(screen.getByRole('button', { name: /^agendar$/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No lideras a esta persona.')
    expect(onAbiertoChange).not.toHaveBeenCalledWith(false)
    expect(screen.getByLabelText('Lugar (opcional)')).toHaveValue('Café Centro')
    expect(screen.getByRole('radio', { name: /Pedro Ruiz/ })).toBeChecked()
  })
})

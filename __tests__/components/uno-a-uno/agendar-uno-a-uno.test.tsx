/**
 * @jest-environment jsdom
 *
 * T4 (odd/tasks/uno-a-uno.md) — «Agendar 1 a 1»: pick someone the user leads,
 * a date and a time (Caracas) and an optional place. T13d-2 (S13.18;
 * design/uno-a-uno-acuerdos/10, 17): a side panel; «Quiénes participan» only
 * for a couple the user leads, «en pareja» by default and the couple flag sent
 * only when it changes; a person chosen from a row comes preselected.
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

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

  it('never shows «De tu lado» when the user\'s spouse would not join', () => {
    abrir()
    llenar(/Luis Gómez y María Gómez/)
    expect(screen.queryByRole('group', { name: 'De tu lado' })).not.toBeInTheDocument()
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

// T13d-5 (S13.18; design 16, 17a): «De tu lado» when the user's spouse also
// leads that person (mis_dirigidos.conyuge_lider), «en pareja» by default.
describe('AgendarUnoAUno — «De tu lado» (S13.18)', () => {
  const BLANCA = { id: 'yo-c', nombre: 'Blanca Raquel', apellido: 'Rojas' }
  const conConyuge = opcionesPersonas(
    personasPrimeraLinea([
      { usuario_id: 'c-1', nombre: 'Carlos', apellido: 'Torcate', conyuge_id: 'c-2', contextos: ['GDV'], conyuge_lider: BLANCA },
      // Blanca leads Carlos but not Carolina.
      { usuario_id: 'c-2', nombre: 'Carolina', apellido: 'de Torcate', conyuge_id: 'c-1', contextos: ['GDV'], conyuge_lider: null },
      { usuario_id: 'd-3', nombre: 'Pedro', apellido: 'Ruiz', conyuge_id: null, contextos: ['GDV'], conyuge_lider: BLANCA },
      { usuario_id: 'd-4', nombre: 'Rita', apellido: 'Paz', conyuge_id: null, contextos: ['GDV'], conyuge_lider: null },
    ]),
  )

  function abrirCon() {
    render(<AgendarUnoAUno abierto onAbiertoChange={onAbiertoChange} opciones={conConyuge} lista={[]} />)
  }

  it('offers «De tu lado» only for a person the spouse also leads, «en pareja» by default and nothing extra sent', async () => {
    agendarMock.mockResolvedValue({ ok: true })
    abrirCon()
    llenar(/^Rita Paz/)
    expect(screen.queryByRole('group', { name: 'Quiénes participan' })).not.toBeInTheDocument()
    llenar(/^Pedro Ruiz/)
    const grupo = screen.getByRole('group', { name: 'Quiénes participan' })
    expect(grupo).toHaveTextContent('Tú y Blanca Raquel sirven en pareja. Elige si este 1 a 1 es en pareja o solo contigo.')
    const lado = within(grupo).getByRole('group', { name: 'De tu lado' })
    expect(within(lado).getByRole('radio', { name: /En pareja · por defecto.*Tú y Blanca Raquel Rojas/ })).toBeChecked()
    expect(within(lado).getByRole('radio', { name: /Solo tú/ })).not.toBeChecked()
    expect(within(grupo).queryByRole('group', { name: 'Con' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^agendar$/i }))
    await waitFor(() =>
      expect(agendarMock).toHaveBeenCalledWith({ dirigidoId: 'd-3', fecha: '2026-12-20', hora: '18:30', lugar: 'Café Centro' }),
    )
  })

  it('sends conConyugeLider false for «Solo tú» and says what the spouse will see', async () => {
    agendarMock.mockResolvedValue({ ok: true })
    abrirCon()
    llenar(/^Pedro Ruiz/)
    fireEvent.click(screen.getByRole('radio', { name: /Solo tú/ }))
    expect(screen.getByRole('group', { name: 'De tu lado' })).toHaveTextContent(
      'Blanca Raquel verá que hubo 1 a 1 (fecha y estado), pero no el resumen, la nota ni los acuerdos.',
    )
    fireEvent.click(screen.getByRole('button', { name: /^agendar$/i }))
    await waitFor(() =>
      expect(agendarMock).toHaveBeenCalledWith({
        dirigidoId: 'd-3',
        conConyugeLider: false,
        fecha: '2026-12-20',
        hora: '18:30',
        lugar: 'Café Centro',
      }),
    )
  })

  it('offers both sides for a couple, one row per side, and sends both choices', async () => {
    agendarMock.mockResolvedValue({ ok: true })
    abrirCon()
    llenar(/^Carlos Torcate y Carolina de Torcate/)
    const grupo = screen.getByRole('group', { name: 'Quiénes participan' })
    expect(grupo).toHaveTextContent('Tú y Blanca Raquel sirven en pareja. Elige si este 1 a 1 es en pareja o solo con uno de cada lado.')
    const lado = within(grupo).getByRole('group', { name: 'De tu lado' })
    const con = within(grupo).getByRole('group', { name: 'Con' })
    expect(within(con).getByRole('radio', { name: /En pareja · por defecto/ })).toBeChecked()
    fireEvent.click(within(lado).getByRole('radio', { name: /Solo tú/ }))
    fireEvent.click(within(con).getByRole('radio', { name: /Solo Carlos/ }))
    fireEvent.click(screen.getByRole('button', { name: /^agendar$/i }))
    await waitFor(() =>
      expect(agendarMock).toHaveBeenCalledWith({
        dirigidoId: 'c-1',
        conConyugeDirigido: false,
        conConyugeLider: false,
        fecha: '2026-12-20',
        hora: '18:30',
        lugar: 'Café Centro',
      }),
    )
  })

  it('hides «De tu lado» and sends no leader flag when the chosen spouse is one the user\'s spouse does not lead', async () => {
    agendarMock.mockResolvedValue({ ok: true })
    abrirCon()
    llenar(/^Carlos Torcate y Carolina de Torcate/)
    fireEvent.click(screen.getByRole('radio', { name: /Solo tú/ }))
    fireEvent.click(screen.getByRole('radio', { name: /Solo Carolina/ }))
    expect(screen.queryByRole('group', { name: 'De tu lado' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^agendar$/i }))
    await waitFor(() =>
      expect(agendarMock).toHaveBeenCalledWith({
        dirigidoId: 'c-2',
        conConyugeDirigido: false,
        fecha: '2026-12-20',
        hora: '18:30',
        lugar: 'Café Centro',
      }),
    )
  })

  it('goes back to «en pareja» when the person changes', () => {
    abrirCon()
    llenar(/^Pedro Ruiz/)
    fireEvent.click(screen.getByRole('radio', { name: /Solo tú/ }))
    llenar(/^Carlos Torcate y Carolina de Torcate/)
    expect(within(screen.getByRole('group', { name: 'De tu lado' })).getByRole('radio', { name: /En pareja/ })).toBeChecked()
  })
})

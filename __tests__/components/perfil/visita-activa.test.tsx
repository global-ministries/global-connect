/**
 * The active visit on the parent's phone (odd/tasks/mis-hijos-unificado.md T4,
 * S5): salón, since when and the pickup code in large digits, only while the
 * visit is active; it refreshes when the page is visible again.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { VisitaActivaHijos } from '@/components/perfil/visita-activa'
import type { VisitaActiva } from '@/lib/platform/ninos/mis-hijos-visita'

const rpc = jest.fn()
jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))

const LUIS: VisitaActiva = { ninoId: 'n-1', nombre: 'Luis', salon: 'Preescolar II', entradaAt: '2026-12-06T13:05:00Z', estado: 'en_salon', codigo: '7301' }

beforeEach(() => rpc.mockReset())

describe('VisitaActivaHijos', () => {
  it('without an active visit shows nothing and reads nothing on load', () => {
    const { container } = render(<VisitaActivaHijos inicial={[]} />)
    expect(container).toBeEmptyDOMElement()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('shows the salón, the entrada and the pickup code, readable by a screen reader', () => {
    render(<VisitaActivaHijos inicial={[LUIS]} />)
    const tarjeta = screen.getByRole('region', { name: 'Luis está en Preescolar II' })
    expect(tarjeta).toHaveTextContent('En el salón · desde 09:05')
    expect(screen.getByTestId('codigo-retiro-n-1')).toHaveTextContent('7301')
    expect(screen.getByText('Código de retiro: 7 3 0 1')).toHaveClass('sr-only')
    expect(tarjeta).toHaveTextContent('Muéstralo en la mesa para retirar a Luis.')
  })

  it('hides the card when a refresh says the visit ended', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    render(<VisitaActivaHijos inicial={[LUIS]} />)
    await act(async () => {
      fireEvent(window, new Event('focus'))
    })
    expect(rpc).toHaveBeenCalledWith('mis_hijos_visita_activa')
    await waitFor(() => expect(screen.queryByTestId('codigo-retiro-n-1')).not.toBeInTheDocument())
  })

  it('keeps the card when a refresh fails', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    rpc.mockResolvedValue({ data: null, error: { code: '500', message: 'caído' } })
    render(<VisitaActivaHijos inicial={[LUIS]} />)
    await act(async () => {
      fireEvent(window, new Event('focus'))
    })
    expect(rpc).toHaveBeenCalled()
    expect(screen.getByTestId('codigo-retiro-n-1')).toHaveTextContent('7301')
    consola.mockRestore()
  })
})

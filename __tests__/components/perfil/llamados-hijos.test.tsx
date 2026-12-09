/**
 * The salón calls the parent inside the app (odd/tasks/mis-hijos-unificado.md
 * T5, S6): a prominent card «Te llaman del salón <X>: <motivo>» with «Voy en
 * camino». The SQL (mis_llamados) gives it only to that child's padre / tutor,
 * only during the active visit and never to a custody-restricted parent. No
 * push yet: it refreshes like the active visit (useRefrescoVisible).
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { LlamadosHijos } from '@/components/perfil/llamados-hijos'
import type { MiLlamado } from '@/lib/platform/ninos/llamados'

const rpc = jest.fn()
const atenderLlamado = jest.fn()
jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
jest.mock('@/lib/actions/ninos-llamados.actions', () => ({ atenderLlamado: (...a: unknown[]) => atenderLlamado(...a) }))

const LLAMADO: MiLlamado = {
  id: 'l-1', ninoId: 'n-1', nombre: 'Luis', salon: 'Preescolar II', motivo: 'panal', nota: 'Trae pañales',
  creadoAt: '2026-12-09T13:05:00Z', atendidoAt: null,
}
const fila = (over: Record<string, unknown> = {}) => ({
  llamado_id: 'l-1', nino_id: 'n-1', nombre: 'Luis', salon: 'Preescolar II', motivo: 'panal', nota: 'Trae pañales',
  created_at: '2026-12-09T13:05:00Z', atendido_at: null, ...over,
})

beforeEach(() => {
  rpc.mockReset()
  atenderLlamado.mockReset()
})

describe('LlamadosHijos', () => {
  it('without calls shows nothing and reads nothing on load', () => {
    const { container } = render(<LlamadosHijos inicial={[]} />)
    expect(container).toBeEmptyDOMElement()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('says which salón calls, why, for whom and since when, with the note and «Voy en camino»', () => {
    render(<LlamadosHijos inicial={[LLAMADO]} />)
    const tarjeta = screen.getByRole('region', { name: 'Te llaman del salón Preescolar II: Cambio de pañal' })
    expect(tarjeta).toHaveTextContent('Por Luis · a las 09:05')
    expect(tarjeta).toHaveTextContent('Trae pañales')
    expect(within(tarjeta).getByRole('button', { name: 'Voy en camino' })).toBeInTheDocument()
  })

  it('«Voy en camino» answers the call and then says so', async () => {
    atenderLlamado.mockResolvedValue({ ok: true, data: null })
    rpc.mockResolvedValue({ data: [fila({ atendido_at: '2026-12-09T13:07:00Z' })], error: null })
    render(<LlamadosHijos inicial={[LLAMADO]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Voy en camino' }))
    expect(atenderLlamado).toHaveBeenCalledWith('l-1')
    expect(await screen.findByText('Avisaste que vas en camino.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Voy en camino' })).not.toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('mis_llamados')
  })

  it('a refused answer shows the reason and keeps the button', async () => {
    atenderLlamado.mockResolvedValue({ ok: false, message: 'Este llamado ya se cerró.' })
    render(<LlamadosHijos inicial={[LLAMADO]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Voy en camino' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Este llamado ya se cerró.')
    expect(screen.getByRole('button', { name: 'Voy en camino' })).toBeInTheDocument()
  })

  it('an answered call shows that the parent is on the way, without the button', () => {
    render(<LlamadosHijos inicial={[{ ...LLAMADO, atendidoAt: '2026-12-09T13:07:00Z' }]} />)
    expect(screen.getByText('Avisaste que vas en camino.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Voy en camino' })).not.toBeInTheDocument()
  })

  it('a new call appears when the page is visible again, and leaves when it closes', async () => {
    rpc.mockResolvedValue({ data: [fila({ llamado_id: 'l-2', motivo: 'salud', nota: null })], error: null })
    render(<LlamadosHijos inicial={[]} />)
    await act(async () => {
      fireEvent(window, new Event('focus'))
    })
    expect(await screen.findByRole('region', { name: 'Te llaman del salón Preescolar II: Salud' })).toBeInTheDocument()
    rpc.mockResolvedValue({ data: [], error: null })
    await act(async () => {
      fireEvent(window, new Event('focus'))
    })
    await waitFor(() => expect(screen.queryByRole('region', { name: /Te llaman/ })).not.toBeInTheDocument())
  })

  it('keeps the card when a refresh fails', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    rpc.mockResolvedValue({ data: null, error: { code: '500', message: 'caído' } })
    render(<LlamadosHijos inicial={[LLAMADO]} />)
    await act(async () => {
      fireEvent(window, new Event('focus'))
    })
    expect(rpc).toHaveBeenCalled()
    expect(screen.getByRole('region', { name: 'Te llaman del salón Preescolar II: Cambio de pañal' })).toBeInTheDocument()
    consola.mockRestore()
  })
})

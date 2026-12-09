/**
 * Niños › Salón, «Llamar al padre» (odd/tasks/mis-hijos-unificado.md T5, S6):
 * whoever sees the salón calls the parent of a child inside today, from the
 * child sheet, with a motivo and an optional note; the row shows the open call
 * («Llamado: …» / «Viene en camino») and the sheet closes it. The database
 * decides who may and for which child (ninos_llamados_salon gives the
 * check-in only for children inside today, without the custody-restricted).
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { SalonClient } from '@/components/ninos/salon-client'
import type { TurnoFila } from '@/lib/platform/ninos/checkin'

const rpc = jest.fn()
const llamarPadre = jest.fn()
const cancelarLlamado = jest.fn()

jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: () => <header /> }))
jest.mock('@/lib/actions/ninos-llamados.actions', () => ({
  llamarPadre: (...a: unknown[]) => llamarPadre(...a),
  cancelarLlamado: (...a: unknown[]) => cancelarLlamado(...a),
}))

const turnos: TurnoFila[] = [{ id: 't9', nombre: 'Domingo 9:00', hora: '09:00:00', orden: 1 }]
const salones = [{ id: 's1', nombre: 'Sala A' }]

const nino = (n: number, nombre: string) => ({
  nino_id: `n${n}`, nombre, apellido: 'Pérez', fecha_nacimiento: '2023-01-01', grado: null, codigo: `48${n}0`,
  entrada_at: '2026-12-09T12:58:00Z', alergias: null, necesidades_especiales: null, habitos: null,
  puede_comer: null, cambio_panal: null, autoriza_imagen: null,
})

const estado = (puedeOperar = true) => ({
  salon_id: 's1', puede_operar: puedeOperar, puede_llegar: true, esperados: [], retirados: [], movimientos: [], destinos: [],
})

const sinLlamado = (n: number) => ({ checkin_id: `c${n}`, nino_id: `n${n}`, llamado_id: null, motivo: null, nota: null, llamado_at: null, atendido_at: null })
const conLlamado = (n: number, over: Record<string, unknown> = {}) => ({
  checkin_id: `c${n}`, nino_id: `n${n}`, llamado_id: `l${n}`, motivo: 'panal', nota: 'Trae pañales',
  llamado_at: '2026-12-09T13:05:00Z', atendido_at: null, ...over,
})

function responder(llamados: unknown[] | { error: unknown }, puedeOperar = true) {
  rpc.mockImplementation((nombre: string) => {
    if (nombre === 'ninos_lista_salon') return Promise.resolve({ data: [nino(1, 'Luis'), nino(2, 'Ana'), nino(3, 'Eva')], error: null })
    if (nombre === 'ninos_salon_estado') return Promise.resolve({ data: estado(puedeOperar), error: null })
    if (nombre === 'ninos_llamados_salon') {
      return Promise.resolve(Array.isArray(llamados) ? { data: llamados, error: null } : { data: null, error: llamados.error })
    }
    return Promise.resolve({ data: [], error: null })
  })
}

function renderSalon() {
  return render(
    <SalonClient salones={salones} turnos={turnos} servicio={{ turnoId: 't9', fecha: '2026-12-09' }} salonId="s1" puedeOperar={false} />,
  )
}

async function abrir(nombre: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Abrir ${nombre} Pérez` }))
  return screen.findByRole('dialog')
}

beforeEach(() => {
  rpc.mockReset()
  llamarPadre.mockReset()
  cancelarLlamado.mockReset()
})

describe('SalonClient · Llamar al padre', () => {
  it('reads the salón\'s calls and shows the open call on its row', async () => {
    responder([conLlamado(1), conLlamado(2, { motivo: 'salud', atendido_at: '2026-12-09T13:07:00Z' }), sinLlamado(3)])
    renderSalon()
    await waitFor(() => expect(within(screen.getByTestId('fila-n1')).getByText('Llamado: Cambio de pañal')).toBeInTheDocument())
    expect(rpc).toHaveBeenCalledWith('ninos_llamados_salon', { p_salon: 's1' })
    expect(within(screen.getByTestId('fila-n2')).getByText('Viene en camino')).toBeInTheDocument()
    expect(within(screen.getByTestId('fila-n3')).queryByText(/Llamado|Viene en camino/)).not.toBeInTheDocument()
  })

  it('a Líder who does not operate calls with a motivo and a note; the sheet closes and the list reloads', async () => {
    responder([sinLlamado(1), sinLlamado(2), sinLlamado(3)], false)
    llamarPadre.mockResolvedValue({ ok: true, data: { id: 'l1' } })
    renderSalon()
    const hoja = await abrir('Luis')
    fireEvent.click(within(hoja).getByRole('button', { name: /^Llamar al padre/ }))
    const llamar = within(hoja).getByRole('button', { name: 'Llamar' })
    expect(llamar).toBeDisabled()
    const motivos = within(hoja).getByRole('group', { name: 'Motivo' })
    expect(within(motivos).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Pasar a buscarlo', 'Cambio de pañal', 'Necesita consuelo', 'Salud', 'Otro motivo',
    ])
    fireEvent.click(within(motivos).getByRole('button', { name: 'Cambio de pañal' }))
    expect(within(motivos).getByRole('button', { name: 'Cambio de pañal' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(within(hoja).getByLabelText('Nota (opcional)'), { target: { value: 'Trae pañales' } })
    const antes = rpc.mock.calls.filter(([n]) => n === 'ninos_llamados_salon').length
    fireEvent.click(llamar)
    await waitFor(() => expect(llamarPadre).toHaveBeenCalledWith({ checkinId: 'c1', motivo: 'panal', nota: 'Trae pañales' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Llamaste al padre de Luis Pérez: lo verá en la app.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(rpc.mock.calls.filter(([n]) => n === 'ninos_llamados_salon').length).toBeGreaterThan(antes))
  })

  it('a refused call keeps the sheet open with the reason', async () => {
    responder([sinLlamado(1), sinLlamado(2), sinLlamado(3)])
    llamarPadre.mockResolvedValue({ ok: false, message: 'Este niño ya no está en el salón.' })
    renderSalon()
    const hoja = await abrir('Luis')
    fireEvent.click(within(hoja).getByRole('button', { name: /^Llamar al padre/ }))
    fireEvent.click(within(hoja).getByRole('button', { name: 'Salud' }))
    fireEvent.click(within(hoja).getByRole('button', { name: 'Llamar' }))
    expect(await within(hoja).findByRole('alert')).toHaveTextContent('Este niño ya no está en el salón.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('an open call shows its state in the sheet and «Cerrar llamado» closes it', async () => {
    responder([conLlamado(1), sinLlamado(2), sinLlamado(3)])
    cancelarLlamado.mockResolvedValue({ ok: true, data: null })
    renderSalon()
    const hoja = await abrir('Luis')
    const llamado = within(hoja).getByRole('region', { name: 'Llamado al padre' })
    expect(llamado).toHaveTextContent('Esperando respuesta · llamaste a las 09:05')
    expect(llamado).toHaveTextContent('Cambio de pañal · Trae pañales')
    expect(within(hoja).queryByRole('button', { name: /^Llamar al padre/ })).not.toBeInTheDocument()
    fireEvent.click(within(llamado).getByRole('button', { name: 'Cerrar llamado' }))
    await waitFor(() => expect(cancelarLlamado).toHaveBeenCalledWith('l1'))
    expect(await screen.findByRole('status')).toHaveTextContent('Cerraste el llamado de Luis Pérez.')
  })

  it('an answered call says the parent is on the way', async () => {
    responder([conLlamado(1, { atendido_at: '2026-12-09T13:07:00Z' }), sinLlamado(2), sinLlamado(3)])
    renderSalon()
    const hoja = await abrir('Luis')
    expect(within(hoja).getByRole('region', { name: 'Llamado al padre' })).toHaveTextContent('Viene en camino · avisó a las 09:07')
  })

  it('without the salón\'s calls (another day, refused or failed) there is no call action', async () => {
    responder({ error: { code: '42501', message: 'sin_autoridad' } })
    renderSalon()
    const hoja = await abrir('Luis')
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ninos_llamados_salon', { p_salon: 's1' }))
    expect(within(hoja).queryByRole('button', { name: /^Llamar al padre/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Llamado:/)).not.toBeInTheDocument()
  })
})

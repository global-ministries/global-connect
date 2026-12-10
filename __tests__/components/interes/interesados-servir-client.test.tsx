/**
 * `<InteresadosServirClient>` — /dream-team/interesados
 * (odd/tasks/recien-llegados.md T4, S5): the Dream Team director sends each
 * new «Quiero servir» request to DPS, Estudiantes or Niños; the leaders of
 * that ministry mark it «Contactado» or «Cerrar». «Por atender» (default)
 * lists what waits for the caller, «Todas» every open request they see. The
 * server actions are mocked. Every person is fictitious.
 */
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const enviarInteresServir = jest.fn()
const marcarContactadoInteresServir = jest.fn()
const cerrarInteresServir = jest.fn()
jest.mock('@/lib/actions/interes.actions', () => ({
  enviarInteresServir: (...a: unknown[]) => enviarInteresServir(...a),
  marcarContactadoInteresServir: (...a: unknown[]) => marcarContactadoInteresServir(...a),
  cerrarInteresServir: (...a: unknown[]) => cerrarInteresServir(...a),
}))
const exito = jest.fn()
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ success: exito, error: jest.fn(), info: jest.fn() }) }))
const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: jest.fn(), replace: jest.fn() }), usePathname: () => '/dream-team/interesados' }))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: () => null }))

import { InteresadosServirClient } from '@/components/interes/interesados-servir-client'
import type { BandejaServir, SolicitudServir } from '@/lib/platform/interes/servir'

const S1 = 'a0000000-0000-4000-8000-000000000021'
const S2 = 'a0000000-0000-4000-8000-000000000022'
const solicitud = (s: Partial<SolicitudServir>): SolicitudServir => ({
  id: S1,
  estado: 'nuevo',
  destino: null,
  comentario: 'Los domingos en la mañana',
  creadoAt: '2026-12-08T14:00:00+00:00',
  enviadoAt: null,
  contactadoAt: null,
  persona: { id: 'p-1', nombre: 'Luis', apellido: 'Mora', telefono: '04140000000', email: null },
  areas: [
    { id: 'a-1', nombre: 'Producción', destino: 'dps' },
    { id: 'a-2', nombre: 'Salones', destino: 'ninos' },
  ],
  ...s,
})
const NUEVA = solicitud({})
const ENVIADA_DPS = solicitud({ id: S2, estado: 'enviado', destino: 'dps', enviadoAt: '2026-12-09T10:00:00Z', persona: { id: 'p-2', nombre: 'Rosa', apellido: 'Gil', telefono: null, email: 'rosa@example.com' } })

const director: BandejaServir = { directorDreamTeam: true, destinos: [], solicitudes: [NUEVA, ENVIADA_DPS] }
const liderDps: BandejaServir = { directorDreamTeam: false, destinos: ['dps'], solicitudes: [ENVIADA_DPS] }

beforeEach(() => {
  for (const f of [enviarInteresServir, marcarContactadoInteresServir, cerrarInteresServir, exito, refresh]) f.mockReset()
})

const abrir = async (nombre: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Abrir la solicitud de ${nombre}` }))
  return screen.findByRole('dialog')
}

describe('the Dream Team director', () => {
  it('«Por atender» lists the new ones; «Todas» adds the ones already sent', () => {
    render(<InteresadosServirClient bandeja={director} error={null} />)
    const filas = () => within(screen.getByRole('table', { name: 'Interesados en servir' })).getAllByRole('row').slice(1)
    expect(filas()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Abrir la solicitud de Luis Mora' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Abrir la solicitud de Rosa Gil' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Por atender 1' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Todas 2' }))
    expect(filas()).toHaveLength(2)
    expect(filas()[1]).toHaveTextContent('Rosa Gil')
    expect(filas()[1]).toHaveTextContent('Enviada a DPS')
  })

  it('sends a new request to a ministry and refreshes', async () => {
    enviarInteresServir.mockResolvedValue({ ok: true, data: null })
    render(<InteresadosServirClient bandeja={director} error={null} />)
    const panel = await abrir('Luis Mora')
    expect(panel).toHaveTextContent('Producción')
    expect(panel).toHaveTextContent('Los domingos en la mañana')
    expect(within(panel).getByRole('link', { name: '04140000000' })).toHaveAttribute('href', 'tel:04140000000')
    expect(within(panel).queryByRole('button', { name: 'Contactado' })).toBeNull()

    fireEvent.click(within(panel).getByRole('button', { name: 'Enviar a Niños' }))
    await waitFor(() => expect(enviarInteresServir).toHaveBeenCalledWith({ id: S1, destino: 'ninos' }))
    expect(exito).toHaveBeenCalledWith('Enviada a Niños.')
    expect(refresh).toHaveBeenCalled()
  })

  it('offers DPS, Estudiantes and Niños, and may close a new one', async () => {
    cerrarInteresServir.mockResolvedValue({ ok: true, data: null })
    render(<InteresadosServirClient bandeja={director} error={null} />)
    const panel = await abrir('Luis Mora')
    expect(within(panel).getAllByRole('button', { name: /^Enviar a / }).map((b) => b.textContent)).toEqual(['Enviar a DPS', 'Enviar a Estudiantes', 'Enviar a Niños'])
    fireEvent.click(within(panel).getByRole('button', { name: 'Cerrar solicitud' }))
    await waitFor(() => expect(cerrarInteresServir).toHaveBeenCalledWith(S1))
  })
})

describe('a ministry leader', () => {
  it('marks a request sent to them as contacted', async () => {
    marcarContactadoInteresServir.mockResolvedValue({ ok: true, data: null })
    render(<InteresadosServirClient bandeja={liderDps} error={null} />)
    const panel = await abrir('Rosa Gil')
    expect(within(panel).queryByRole('button', { name: /^Enviar a / })).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'Contactado' }))
    await waitFor(() => expect(marcarContactadoInteresServir).toHaveBeenCalledWith(S2))
    expect(exito).toHaveBeenCalledWith('Rosa Gil quedó como contactada.')
    expect(refresh).toHaveBeenCalled()
  })

  it('shows the action error and does not refresh', async () => {
    marcarContactadoInteresServir.mockResolvedValue({ ok: false, message: 'Esta solicitud cambió. Recarga la página.', codigo: 'estado_invalido' })
    render(<InteresadosServirClient bandeja={liderDps} error={null} />)
    const panel = await abrir('Rosa Gil')
    fireEvent.click(within(panel).getByRole('button', { name: 'Contactado' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Esta solicitud cambió. Recarga la página.')
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('empty and failed', () => {
  it('nothing to attend has its empty state', () => {
    render(<InteresadosServirClient bandeja={{ directorDreamTeam: true, destinos: [], solicitudes: [] }} error={null} />)
    expect(screen.getByText('No hay solicitudes por atender')).toBeInTheDocument()
  })

  it('shows a load error', () => {
    render(<InteresadosServirClient bandeja={{ directorDreamTeam: false, destinos: [], solicitudes: [] }} error="No se pudieron cargar las solicitudes." />)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar las solicitudes.')
  })
})

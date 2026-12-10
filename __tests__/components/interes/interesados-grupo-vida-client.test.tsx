/**
 * `<InteresadosGrupoVidaClient>` — /grupos-vida/interesados
 * (odd/tasks/recien-llegados.md T4; S3, S4): the funnel (totals and by week)
 * for dirección and the director de etapa; the list with contact,
 * preferences, funnel status and «Ubicado» / «Descartado» only for dirección.
 * The server action is mocked. Without matchMedia the detail is the desktop
 * side panel. Every person is fictitious.
 */
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const marcarInteresGrupoVida = jest.fn()
jest.mock('@/lib/actions/interes.actions', () => ({ marcarInteresGrupoVida: (...a: unknown[]) => marcarInteresGrupoVida(...a) }))
const exito = jest.fn()
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ success: exito, error: jest.fn(), info: jest.fn() }) }))
const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: jest.fn(), replace: jest.fn() }), usePathname: () => '/grupos-vida/interesados' }))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: () => null }))

import { InteresadosGrupoVidaClient } from '@/components/interes/interesados-grupo-vida-client'
import type { InteresadoGrupoVida, MetricaEmbudo } from '@/lib/platform/interes/grupo-vida'

const METRICA: MetricaEmbudo = {
  totales: { interesados: 5, iniciaronCortoPlazo: 2, entraronGrupoVida: 1, sinAccion: 3 },
  porSemana: [
    { semana: '2026-12-07', interesados: 3, iniciaronCortoPlazo: 1, entraronGrupoVida: 0, sinAccion: 2 },
    { semana: '2026-11-30', interesados: 2, iniciaronCortoPlazo: 1, entraronGrupoVida: 1, sinAccion: 1 },
  ],
}

const I1 = 'a0000000-0000-4000-8000-000000000001'
const persona = (p: Partial<InteresadoGrupoVida>): InteresadoGrupoVida => ({
  id: I1,
  usuarioId: 'u-1',
  nombre: 'Ana',
  apellido: 'Pérez',
  telefono: '04141234567',
  email: 'ana@example.com',
  diaPreferido: 'Martes',
  zona: 'Zona Este',
  campusId: null,
  creadoAt: '2026-12-08T14:00:00+00:00',
  estado: 'abierto',
  inicioCortoPlazo: true,
  entroGrupoVida: false,
  ...p,
})
const ANA = persona({})
const LUIS = persona({ id: 'a0000000-0000-4000-8000-000000000002', nombre: 'Luis', apellido: 'Mora', estado: 'ubicado', inicioCortoPlazo: false, entroGrupoVida: true })

beforeEach(() => {
  marcarInteresGrupoVida.mockReset()
  exito.mockReset()
  refresh.mockReset()
})

describe('the funnel (S4)', () => {
  it('a director de etapa sees only the counts, totals and by week', () => {
    render(<InteresadosGrupoVidaClient metrica={METRICA} interesados={null} error={null} />)
    const embudo = screen.getByRole('group', { name: 'Embudo de interesados' })
    expect(embudo).toHaveTextContent('Interesados5')
    expect(embudo).toHaveTextContent('Iniciaron Corto Plazo2')
    expect(embudo).toHaveTextContent('Entraron a un Grupo de Vida1')
    expect(embudo).toHaveTextContent('Sin acción3')
    const semanas = within(screen.getByRole('region', { name: 'Por semana' })).getAllByRole('listitem')
    expect(semanas.map((s) => s.textContent)).toEqual([
      'Semana del 7 dic 20263 interesados · 1 Corto Plazo · 0 Grupo de Vida · 2 sin acción',
      'Semana del 30 nov 20262 interesados · 1 Corto Plazo · 1 Grupo de Vida · 1 sin acción',
    ])
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText(/Ana/)).toBeNull()
  })

  it('without weeks it says so', () => {
    render(<InteresadosGrupoVidaClient metrica={{ totales: { interesados: 0, iniciaronCortoPlazo: 0, entraronGrupoVida: 0, sinAccion: 0 }, porSemana: [] }} interesados={null} error={null} />)
    expect(screen.getByText('Nadie ha registrado su interés todavía.')).toBeInTheDocument()
  })

  it('shows a load error', () => {
    render(<InteresadosGrupoVidaClient metrica={null} interesados={null} error="No se pudieron cargar los interesados." />)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar los interesados.')
  })
})

describe('the list (S3)', () => {
  it('shows the open ones by default; «Todos» shows every estado', () => {
    render(<InteresadosGrupoVidaClient metrica={METRICA} interesados={[ANA, LUIS]} error={null} />)
    const filas = () => within(screen.getByRole('table', { name: 'Interesados en Grupos de Vida' })).getAllByRole('row').slice(1)
    expect(filas()).toHaveLength(1)
    expect(filas()[0]).toHaveTextContent('Ana Pérez')
    expect(screen.queryByRole('button', { name: 'Abrir el interés de Luis Mora' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Por ubicar 1' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Todos 2' }))
    expect(filas()).toHaveLength(2)
    expect(filas()[1]).toHaveTextContent('Luis Mora')
    expect(filas()[1]).toHaveTextContent('Ubicado')
  })

  it('the detail has contact, preferences and funnel; «Ubicado» marks it and refreshes', async () => {
    marcarInteresGrupoVida.mockResolvedValue({ ok: true, data: null })
    render(<InteresadosGrupoVidaClient metrica={METRICA} interesados={[ANA]} error={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir el interés de Ana Pérez' }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByRole('link', { name: '04141234567' })).toHaveAttribute('href', 'tel:04141234567')
    expect(within(panel).getByRole('link', { name: 'ana@example.com' })).toHaveAttribute('href', 'mailto:ana@example.com')
    expect(panel).toHaveTextContent('Martes')
    expect(panel).toHaveTextContent('Zona Este')
    expect(panel).toHaveTextContent('Inició Corto Plazo')

    fireEvent.click(within(panel).getByRole('button', { name: 'Ubicado' }))
    await waitFor(() => expect(marcarInteresGrupoVida).toHaveBeenCalledWith({ id: I1, estado: 'ubicado' }))
    expect(exito).toHaveBeenCalledWith('Ana Pérez quedó como ubicada.')
    expect(refresh).toHaveBeenCalled()
  })

  it('«Descartado» marks it too', async () => {
    marcarInteresGrupoVida.mockResolvedValue({ ok: true, data: null })
    render(<InteresadosGrupoVidaClient metrica={METRICA} interesados={[ANA]} error={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir el interés de Ana Pérez' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Descartado' }))
    await waitFor(() => expect(marcarInteresGrupoVida).toHaveBeenCalledWith({ id: I1, estado: 'descartado' }))
  })

  it('shows the action error and does not refresh', async () => {
    marcarInteresGrupoVida.mockResolvedValue({ ok: false, message: 'Este interés ya no existe. Recarga la página.', codigo: 'interes_no_encontrado' })
    render(<InteresadosGrupoVidaClient metrica={METRICA} interesados={[ANA]} error={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir el interés de Ana Pérez' }))
    const panel = await screen.findByRole('dialog')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ubicado' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Este interés ya no existe. Recarga la página.')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('a marked interest offers no action', async () => {
    render(<InteresadosGrupoVidaClient metrica={METRICA} interesados={[LUIS]} error={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Todos 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir el interés de Luis Mora' }))
    const panel = await screen.findByRole('dialog')
    expect(panel).toHaveTextContent('Entró a un Grupo de Vida')
    expect(within(panel).queryByRole('button', { name: 'Ubicado' })).toBeNull()
    expect(within(panel).queryByRole('button', { name: 'Descartado' })).toBeNull()
  })

  it('an empty list has its empty state', () => {
    render(<InteresadosGrupoVidaClient metrica={METRICA} interesados={[]} error={null} />)
    expect(screen.getByText('No hay interesados por ubicar')).toBeInTheDocument()
  })
})

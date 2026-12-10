/**
 * `<AsistenciaClient>` — «Pasar asistencia» for any Dream Team área
 * (odd/tasks/dream-team-asistencia.md, T4, S2-S5): the área · turno · fecha
 * picker from dream_team_asistencia_marcables, the planilla by sub-área with
 * Presente / Justificado / Ausente, «Avisó en DPS», the read-only view and
 * «Agregar a alguien que vino». The server actions are mocked; every person is
 * fictitious.
 */
import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { AsistenciaClient } from '@/components/dream-team/asistencia/asistencia-client'
import * as acciones from '@/lib/actions/dream-team-asistencia.actions'
import type { FilaAsistencia, Marcable, PlanillaAsistencia } from '@/lib/platform/dream-team/asistencia'

jest.mock('@/lib/actions/dream-team-asistencia.actions', () => ({
  cargarPlanillaAsistencia: jest.fn(),
  marcarAsistencia: jest.fn(),
  cargarCandidatosExtra: jest.fn(),
}))

const toastError = jest.fn()
jest.mock('@/hooks/use-notificaciones', () => ({
  useNotificaciones: () => ({ success: jest.fn(), error: toastError, info: jest.fn() }),
}))

const replace = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh: jest.fn(), push: jest.fn() }),
  usePathname: () => '/dream-team/asistencia',
}))

jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs }: { breadcrumbs?: React.ReactNode }) => <header>{breadcrumbs}</header>,
}))

const marcar = acciones.marcarAsistencia as jest.MockedFunction<typeof acciones.marcarAsistencia>
const cargar = acciones.cargarPlanillaAsistencia as jest.MockedFunction<typeof acciones.cargarPlanillaAsistencia>
const candidatos = acciones.cargarCandidatosExtra as jest.MockedFunction<typeof acciones.cargarCandidatosExtra>

const M1: Marcable = { equipoId: 'a-1', equipo: 'Producción', turnoId: 't-1', turno: 'Domingo 9am', hora: '09:00', campusId: 'c-1', campus: 'Central', fecha: '2026-12-06' }
const M2: Marcable = { ...M1, turnoId: 't-2', turno: 'Domingo 11am', hora: '11:00', fecha: '2026-11-29' }

const fila = (cambios: Partial<FilaAsistencia>): FilaAsistencia => ({
  servicioId: 's',
  personaId: 'p',
  nombre: 'Ana',
  apellido: 'Rivas',
  subareaId: 'e-1',
  subarea: 'Cámaras',
  esperado: true,
  estado: null,
  justificadoPorDps: false,
  marcadoAt: null,
  estadoEfectivo: null,
  ...cambios,
})

const PLANILLA: PlanillaAsistencia = {
  equipoId: 'a-1',
  equipo: 'Producción',
  turnoId: 't-1',
  turno: 'Domingo 9am',
  fecha: '2026-12-06',
  hoy: '2026-12-09',
  editable: true,
  servidores: [
    fila({ servicioId: 's-1', personaId: 'p-1', nombre: 'Ana' }),
    fila({ servicioId: 's-2', personaId: 'p-2', nombre: 'Bruno', justificadoPorDps: true, estadoEfectivo: 'justificado' }),
    fila({ servicioId: 's-3', personaId: 'p-3', nombre: 'Carla', subareaId: 'e-2', subarea: 'Sonido', estado: 'presente', estadoEfectivo: 'presente' }),
  ],
}

function pintar(cambios: Partial<React.ComponentProps<typeof AsistenciaClient>> = {}) {
  return render(
    <AsistenciaClient
      marcables={[M1, M2]}
      hoy="2026-12-09"
      elegida={M1}
      planilla={PLANILLA}
      error={null}
      puedeConfigurar={false}
      {...cambios}
    />,
  )
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('AsistenciaClient', () => {
  it('shows the picker, the summary and one band per sub-área with the three marks', () => {
    pintar()
    const selector = screen.getByLabelText('Turno')
    expect(within(selector).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Producción · Domingo 9am · Domingo 6 dic',
      'Producción · Domingo 11am · Domingo 29 nov',
    ])
    expect(screen.getByTestId('resumen-asistencia')).toHaveTextContent('1 presente · 1 justificado · 0 ausentes · 1 sin marcar')
    expect(screen.getByRole('heading', { name: 'Cámaras' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sonido' })).toBeInTheDocument()
    const ana = screen.getByRole('group', { name: 'Asistencia de Ana Rivas' })
    expect(within(ana).getByRole('button', { name: 'Presente: Ana Rivas' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(ana).getByRole('button', { name: 'Justificado: Ana Rivas' })).toBeInTheDocument()
    expect(within(ana).getByRole('button', { name: 'Ausente: Ana Rivas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Presente: Carla Rivas' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says «Avisó en DPS» for a DPS notice (S5)', () => {
    pintar()
    expect(screen.getByTestId('servidor-s-2')).toHaveTextContent('Avisó en DPS')
    expect(screen.getByTestId('servidor-s-1')).not.toHaveTextContent('Avisó en DPS')
  })

  it('marks at once and sends the área, turno, fecha, servicio and estado', async () => {
    marcar.mockResolvedValueOnce({ ok: true, data: { estado: 'presente', marcadoAt: '2026-12-06T13:00:00Z' } })
    pintar()
    await userEvent.click(screen.getByRole('button', { name: 'Presente: Ana Rivas' }))
    expect(screen.getByRole('button', { name: 'Presente: Ana Rivas' })).toHaveAttribute('aria-pressed', 'true')
    expect(marcar).toHaveBeenCalledWith({ equipoId: 'a-1', turnoId: 't-1', fecha: '2026-12-06', servicioId: 's-1', estado: 'presente' })
    expect(screen.getByTestId('resumen-asistencia')).toHaveTextContent('2 presentes · 1 justificado · 0 ausentes · 0 sin marcar')
  })

  it('tapping the active mark again does nothing (a mark is only changed, never cleared)', async () => {
    pintar()
    await userEvent.click(screen.getByRole('button', { name: 'Presente: Carla Rivas' }))
    expect(marcar).not.toHaveBeenCalled()
  })

  it('rolls back a failed mark and tells why', async () => {
    marcar.mockResolvedValueOnce({ ok: false, message: 'No puedes pasar asistencia en esta área.' })
    pintar()
    await userEvent.click(screen.getByRole('button', { name: 'Ausente: Ana Rivas' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ausente: Ana Rivas' })).toHaveAttribute('aria-pressed', 'false'))
    expect(toastError).toHaveBeenCalledWith('No puedes pasar asistencia en esta área.')
  })

  it('read-only outside the window: a notice and no marks', () => {
    pintar({ planilla: { ...PLANILLA, editable: false } })
    expect(screen.getByText(/de solo lectura/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Presente:/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Agregar a alguien que vino' })).toBeNull()
  })

  it('choosing another turno keeps it in the URL and loads its planilla', async () => {
    cargar.mockResolvedValueOnce({ ok: true, data: { ...PLANILLA, turnoId: 't-2', fecha: '2026-11-29', servidores: [] } })
    pintar()
    await userEvent.selectOptions(screen.getByLabelText('Turno'), 'a-1|t-2|2026-11-29')
    expect(replace).toHaveBeenCalledWith('/dream-team/asistencia?area=a-1&turno=t-2&fecha=2026-11-29', { scroll: false })
    expect(cargar).toHaveBeenCalledWith({ equipoId: 'a-1', turnoId: 't-2', fecha: '2026-11-29' })
    expect(await screen.findByText('Nadie esperado en este turno')).toBeInTheDocument()
  })

  it('«Agregar a alguien que vino»: an active server of the área not in the planilla, added as Presente', async () => {
    candidatos.mockResolvedValueOnce({
      ok: true,
      data: [
        { servicioId: 's-1', personaId: 'p-1', nombre: 'Ana Rivas', subarea: 'Cámaras' },
        { servicioId: 's-9', personaId: 'p-9', nombre: 'Zoe Ruiz', subarea: 'Sonido' },
      ],
    })
    marcar.mockResolvedValueOnce({ ok: true, data: { estado: 'presente', marcadoAt: '2026-12-06T13:00:00Z' } })
    cargar.mockResolvedValueOnce({ ok: true, data: PLANILLA })
    pintar()

    await userEvent.click(screen.getByRole('button', { name: 'Agregar a alguien que vino' }))
    const hoja = await screen.findByRole('dialog')
    expect(candidatos).toHaveBeenCalledWith({ equipoId: 'a-1' })
    await within(hoja).findByRole('button', { name: /Zoe Ruiz/ })
    expect(within(hoja).queryByRole('button', { name: /Ana Rivas/ })).toBeNull()

    await userEvent.click(within(hoja).getByRole('button', { name: /Zoe Ruiz/ }))
    await userEvent.click(within(hoja).getByRole('button', { name: 'Agregar como Presente' }))
    expect(marcar).toHaveBeenCalledWith({ equipoId: 'a-1', turnoId: 't-1', fecha: '2026-12-06', servicioId: 's-9', estado: 'presente' })
    await waitFor(() => expect(cargar).toHaveBeenCalledWith({ equipoId: 'a-1', turnoId: 't-1', fecha: '2026-12-06' }))
  })

  it('nothing to mark: an empty state', () => {
    pintar({ marcables: [], elegida: null, planilla: null })
    expect(screen.getByText('No tienes turnos para pasar asistencia')).toBeInTheDocument()
  })

  it('«Configurar» only for who configures some área', () => {
    pintar()
    expect(screen.queryByRole('link', { name: 'Configurar' })).toBeNull()
  })

  it('«Configurar» links to the área configuration', () => {
    pintar({ puedeConfigurar: true })
    expect(screen.getByRole('link', { name: 'Configurar' })).toHaveAttribute('href', '/dream-team/asistencia/configuracion?area=a-1')
  })

  it('shows the error of the first load', () => {
    pintar({ planilla: null, error: 'No puedes pasar asistencia en esta área.' })
    expect(screen.getByRole('alert')).toHaveTextContent('No puedes pasar asistencia en esta área.')
  })
})

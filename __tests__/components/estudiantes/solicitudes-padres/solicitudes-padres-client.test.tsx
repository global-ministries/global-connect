/**
 * `<SolicitudesPadresClient>` — the director's inbox of teen registrations
 * made by parents (odd/tasks/mis-hijos-unificado.md, T3, S3, L5). The server
 * action is mocked; each flow checks what the screen sends and shows. Without
 * matchMedia the detail is the desktop side panel. Every person is fictitious.
 */
import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { SolicitudesPadresClient } from '@/components/estudiantes/solicitudes-padres/solicitudes-padres-client'
import * as acciones from '@/lib/actions/estudiantes-registro-padre.actions'
import type { SolicitudPadre } from '@/lib/actions/estudiantes-registro-padre.actions'

jest.mock('@/lib/actions/estudiantes-registro-padre.actions', () => ({ decidirSolicitudPadre: jest.fn() }))

const exito = jest.fn()
jest.mock('@/hooks/use-notificaciones', () => ({
  useNotificaciones: () => ({ success: exito, error: jest.fn(), info: jest.fn() }),
}))

const refresh = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn(), refresh, push: jest.fn() }),
  usePathname: () => '/estudiantes/solicitudes-padres',
}))

jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs }: { breadcrumbs?: React.ReactNode }) => <header>{breadcrumbs}</header>,
}))

const decidir = (acciones as jest.Mocked<typeof acciones>).decidirSolicitudPadre

const S1 = 'a0000000-0000-4000-8000-000000000001'
const S2 = 'a0000000-0000-4000-8000-000000000002'
const E1 = 'a0000000-0000-4000-8000-000000000020'
const G1 = 'a0000000-0000-4000-8000-000000000031'
const G2 = 'a0000000-0000-4000-8000-000000000032'

const base = {
  genero: 'Femenino',
  fechaNacimiento: '2012-05-04',
  anioEtiqueta: '2do año',
  telefono: null,
  cedula: null,
  tipoRelacion: 'padre' as const,
  recibidaAt: '2026-12-08T14:00:00+00:00',
  campus: 'Barquisimeto',
  ambito: 'Transit',
  grupos: [
    { id: G1, nombre: '2do año · Chicas', subarea: 'Grupos de Chicas' },
    { id: G2, nombre: '1er año · Chicos', subarea: 'Grupos de Chicos' },
  ],
}

const CON_COINCIDENCIA: SolicitudPadre = {
  ...base,
  id: S1,
  nombre: 'Lucía',
  apellido: 'Mora',
  solicitante: { nombre: 'Pedro', apellido: 'Mora', telefono: '04140000000' },
  coincidencias: [{ id: E1, nombre: 'Lucia', apellido: 'Mora', fechaNacimiento: '2012-05-04', grupo: '2do año · Chicas', tienePadreOTutor: false, restringido: false }],
}

const S3 = 'a0000000-0000-4000-8000-000000000003'
const E2 = 'a0000000-0000-4000-8000-000000000021'

// H1: the parent matches an active custody restriction of the existing student.
const RESTRINGIDA: SolicitudPadre = {
  ...base,
  id: S3,
  nombre: 'Marco',
  apellido: 'Ruiz',
  genero: 'Masculino',
  solicitante: { nombre: 'Rita', apellido: 'Sol', telefono: null },
  coincidencias: [{ id: E2, nombre: 'Marco', apellido: 'Ruiz', fechaNacimiento: '2012-05-04', grupo: null, tienePadreOTutor: true, restringido: true }],
}

const NUEVA: SolicitudPadre = {
  ...base,
  id: S2,
  nombre: 'Tomás',
  apellido: 'Rivas',
  genero: 'Masculino',
  tipoRelacion: 'tutor',
  solicitante: { nombre: 'Rosa', apellido: 'Rivas', telefono: null },
  coincidencias: [],
}

function montar(solicitudes: SolicitudPadre[] = [CON_COINCIDENCIA, NUEVA], error: string | null = null) {
  return render(<SolicitudesPadresClient solicitudes={solicitudes} error={error} />)
}

async function abrir(usuario: ReturnType<typeof userEvent.setup>, nombre: string) {
  await usuario.click(screen.getByRole('button', { name: `Abrir la solicitud de ${nombre}` }))
  return screen.findByRole('dialog')
}

beforeEach(() => {
  decidir.mockReset()
  exito.mockReset()
  refresh.mockReset()
})

describe('SolicitudesPadresClient', () => {
  it('lists the pending requests with who asked and flags a possible match', () => {
    montar()
    const tabla = screen.getByRole('table', { name: 'Solicitudes de padres' })
    // ListaResponsiva keeps the desktop cells and the phone cell of each row in the DOM.
    expect(within(tabla).getAllByText('Lucía Mora').length).toBeGreaterThan(0)
    expect(within(tabla).getAllByText('Tomás Rivas').length).toBeGreaterThan(0)
    expect(within(tabla).getAllByText('Pedro Mora · Padre').length).toBeGreaterThan(0)
    expect(within(tabla).getAllByText('Rosa Rivas · Tutor').length).toBeGreaterThan(0)
    // Only Lucía's row (desktop cell and phone badge).
    expect(within(tabla).getAllByText('Posible coincidencia')).toHaveLength(2)
    expect(within(tabla).queryByText('Restricción de custodia')).toBeNull()
    expect(screen.getByText('2 solicitudes por decidir')).toBeInTheDocument()
  })

  it('shows an empty state without requests and the load error', () => {
    montar([], 'No se pudieron cargar las solicitudes.')
    expect(screen.getByText('No hay solicitudes por decidir')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar las solicitudes.')
  })

  it('asks to choose between the existing student and a new one before approving', async () => {
    const usuario = userEvent.setup()
    montar()
    const panel = await abrir(usuario, 'Lucía Mora')
    expect(within(panel).getByRole('radio', { name: /Vincular a Lucia Mora/ })).not.toBeChecked()
    expect(within(panel).getByRole('radio', { name: /Crear un estudiante nuevo/ })).not.toBeChecked()
    await usuario.click(within(panel).getByRole('button', { name: 'Aprobar' }))
    expect(within(panel).getByRole('alert')).toHaveTextContent('Elige si es el mismo estudiante o uno nuevo.')
    expect(decidir).not.toHaveBeenCalled()
  })

  it('links the existing student', async () => {
    decidir.mockResolvedValueOnce({ ok: true, data: { estado: 'aprobada', creado: false } })
    const usuario = userEvent.setup()
    montar()
    const panel = await abrir(usuario, 'Lucía Mora')
    expect(within(panel).getByText(/2do año · Chicas · Sin padre o tutor vinculado/)).toBeInTheDocument()
    await usuario.click(within(panel).getByRole('radio', { name: /Vincular a Lucia Mora/ }))
    expect(within(panel).queryByLabelText('Agregar a un grupo (opcional)')).not.toBeInTheDocument()
    await usuario.click(within(panel).getByRole('button', { name: 'Aprobar' }))
    await waitFor(() => expect(decidir).toHaveBeenCalledWith({ solicitudId: S1, decision: 'vincular', existenteId: E1 }))
    expect(exito).toHaveBeenCalledWith('Se vinculó a Lucía Mora con su padre o tutor.')
    expect(refresh).toHaveBeenCalled()
  })

  it('creates a new student in the chosen group', async () => {
    decidir.mockResolvedValueOnce({ ok: true, data: { estado: 'aprobada', creado: true } })
    const usuario = userEvent.setup()
    montar()
    const panel = await abrir(usuario, 'Lucía Mora')
    await usuario.click(within(panel).getByRole('radio', { name: /Crear un estudiante nuevo/ }))
    await usuario.selectOptions(within(panel).getByLabelText('Agregar a un grupo (opcional)'), G1)
    await usuario.click(within(panel).getByRole('button', { name: 'Aprobar' }))
    await waitFor(() => expect(decidir).toHaveBeenCalledWith({ solicitudId: S1, decision: 'crear', grupoId: G1 }))
    expect(exito).toHaveBeenCalledWith('Se registró a Lucía Mora en Estudiantes.')
  })

  it('approves a request without matches as a new student, with no group by default', async () => {
    decidir.mockResolvedValueOnce({ ok: true, data: { estado: 'aprobada', creado: true } })
    const usuario = userEvent.setup()
    montar()
    const panel = await abrir(usuario, 'Tomás Rivas')
    expect(within(panel).queryByRole('radio')).not.toBeInTheDocument()
    await usuario.click(within(panel).getByRole('button', { name: 'Aprobar' }))
    await waitFor(() => expect(decidir).toHaveBeenCalledWith({ solicitudId: S2, decision: 'crear', grupoId: null }))
  })

  it('rejects with a motivo, which is required', async () => {
    decidir.mockResolvedValueOnce({ ok: true, data: { estado: 'rechazada', creado: false } })
    const usuario = userEvent.setup()
    montar()
    const panel = await abrir(usuario, 'Tomás Rivas')
    await usuario.click(within(panel).getByRole('button', { name: 'Rechazar' }))
    await usuario.click(within(panel).getByRole('button', { name: 'Confirmar rechazo' }))
    expect(within(panel).getByText('Escribe el motivo del rechazo.')).toBeInTheDocument()
    expect(decidir).not.toHaveBeenCalled()
    await usuario.type(within(panel).getByLabelText('Motivo del rechazo'), 'No es de este campus')
    await usuario.click(within(panel).getByRole('button', { name: 'Confirmar rechazo' }))
    await waitFor(() => expect(decidir).toHaveBeenCalledWith({ solicitudId: S2, decision: 'rechazar', motivo: 'No es de este campus' }))
    expect(exito).toHaveBeenCalledWith('Solicitud de Tomás Rivas rechazada.')
  })

  it('flags a request whose parent is restricted from the match, in the list', () => {
    montar([RESTRINGIDA, NUEVA])
    const tabla = screen.getByRole('table', { name: 'Solicitudes de padres' })
    // Only Marco's row (desktop cell and phone badge).
    expect(within(tabla).getAllByText('Restricción de custodia')).toHaveLength(2)
  })

  it('with a custody restriction offers only the rejection: link, create and approve are disabled', async () => {
    decidir.mockResolvedValueOnce({ ok: true, data: { estado: 'rechazada', creado: false } })
    const usuario = userEvent.setup()
    montar([RESTRINGIDA])
    const panel = await abrir(usuario, 'Marco Ruiz')
    expect(within(panel).getByText(
      'Rita Sol coincide con una restricción de custodia de Marco Ruiz. No se puede vincular ni crear un estudiante nuevo; solo puedes rechazar la solicitud.',
    )).toBeInTheDocument()
    expect(within(panel).getByRole('radio', { name: /Vincular a Marco Ruiz/ })).toBeDisabled()
    expect(within(panel).getByRole('radio', { name: /Crear un estudiante nuevo/ })).toBeDisabled()
    expect(within(panel).queryByLabelText('Agregar a un grupo (opcional)')).not.toBeInTheDocument()
    const aprobar = within(panel).getByRole('button', { name: 'Aprobar' })
    expect(aprobar).toBeDisabled()
    await usuario.click(aprobar)
    expect(decidir).not.toHaveBeenCalled()

    await usuario.click(within(panel).getByRole('button', { name: 'Rechazar' }))
    await usuario.type(within(panel).getByLabelText('Motivo del rechazo'), 'Restricción de custodia')
    await usuario.click(within(panel).getByRole('button', { name: 'Confirmar rechazo' }))
    await waitFor(() => expect(decidir).toHaveBeenCalledWith({ solicitudId: S3, decision: 'rechazar', motivo: 'Restricción de custodia' }))
  })

  it('keeps the panel open with the reason when the decision fails', async () => {
    decidir.mockResolvedValueOnce({ ok: false, message: 'Esta solicitud ya fue decidida. Recarga la página.', codigo: 'solicitud_decidida' })
    const usuario = userEvent.setup()
    montar()
    const panel = await abrir(usuario, 'Tomás Rivas')
    await usuario.click(within(panel).getByRole('button', { name: 'Aprobar' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Esta solicitud ya fue decidida. Recarga la página.')
    expect(exito).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })
})

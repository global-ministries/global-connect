/**
 * Niños › Voluntarios, the salón of each volunteer (odd/tasks/ninos-checkin-pco.md,
 * T2c, L27; T5b moved it into the volunteer's detail panel): a «Salón» select
 * (the campus salones + «Anfitriones / mesa») sets the habitual salón; «Solo
 * hoy» writes the salón of this service instead. Without that data the panel
 * has no select and everyone is «Anfitriones / mesa».
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { VoluntariosClient } from '@/components/ninos/voluntarios-client'
import type { FilaVoluntario, TurnoVoluntarios } from '@/lib/platform/ninos/voluntarios'

const rpc = jest.fn()
const toastError = jest.fn()

jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }))
jest.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a), success: jest.fn(), info: jest.fn() } }))
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs, accionPrincipal }: { breadcrumbs?: React.ReactNode; accionPrincipal?: React.ReactNode }) => (
    <header>
      {breadcrumbs}
      {accionPrincipal}
    </header>
  ),
}))

const turnos: TurnoVoluntarios[] = [
  { id: 't9', nombre: 'Domingo 9:00', hora: '09:00:00', orden: 1, dia_semana: 0, campus_id: 'c1', campus: 'Campus Uno' },
]

function fila(servicio_id: string, nombre: string): FilaVoluntario {
  return {
    servicio_id, nombre, apellido: 'Prueba', area_id: 'aw', area: 'Waumba Land', equipo_id: 'em', equipo: 'Maternal',
    rol: 'Voluntario', esperado: true, sin_turno: false, estado: null,
  }
}

const planilla = {
  turno_id: 't9', turno: 'Domingo 9:00', fecha: '2026-11-08', hoy: '2026-11-08', editable: true,
  areas: [{ id: 'aw', nombre: 'Waumba Land' }],
  voluntarios: [fila('v1', 'Ana'), fila('v2', 'Luis'), fila('v3', 'María')],
}

const salones = {
  salones: [
    { id: 's1', nombre: 'Maternal' },
    { id: 's2', nombre: 'Preescolar I' },
  ],
  asignaciones: [
    { servicio_id: 'v1', salon_id: 's1', salon: 'Maternal', habitual_id: 's1', es_del_dia: false },
    { servicio_id: 'v2', salon_id: 's2', salon: 'Preescolar I', habitual_id: 's1', es_del_dia: true },
  ],
}

let respuestaAsignar: { data: unknown; error: unknown } = { data: {}, error: null }

function responder(datosSalones: unknown, errorSalones = false) {
  rpc.mockImplementation((nombre: string) => {
    if (nombre === 'ninos_voluntarios_planilla') return Promise.resolve({ data: planilla, error: null })
    if (nombre === 'ninos_voluntarios_salones') {
      return Promise.resolve(errorSalones ? { data: null, error: { message: 'sin_autoridad' } } : { data: datosSalones, error: null })
    }
    if (nombre === 'ninos_voluntario_salon_asignar') return Promise.resolve(respuestaAsignar)
    return Promise.resolve({ data: null, error: null })
  })
}

beforeEach(() => {
  rpc.mockReset()
  toastError.mockReset()
  respuestaAsignar = { data: {}, error: null }
  responder(salones)
})

function renderVoluntarios() {
  return render(<VoluntariosClient turnos={turnos} servicio={{ turnoId: 't9', fecha: '2026-11-08' }} hoy="2026-11-08" />)
}

const NOMBRES: Record<string, string> = { v1: 'Ana Prueba', v2: 'Luis Prueba', v3: 'María Prueba' }

/** Opens the detail panel of the volunteer (tap on the name). */
async function abrir(id: string) {
  const fila = await screen.findByTestId(`voluntario-${id}`)
  await waitFor(() => expect(rpc).toHaveBeenCalledWith('ninos_voluntarios_salones', expect.anything()))
  fireEvent.click(within(fila).getByRole('button', { name: (nombre) => nombre.startsWith(NOMBRES[id]) }))
  return screen.findByRole('dialog', { name: NOMBRES[id] })
}
const panel = () => screen.getByRole('dialog')
const select = () => within(panel()).getByLabelText('Salón') as HTMLSelectElement
const soloHoy = () => within(panel()).getByRole('checkbox', { name: 'Solo hoy' }) as HTMLInputElement

describe('VoluntariosClient · salón de cada voluntario', () => {
  it('the panel of a volunteer has a «Salón» select with the campus salones and «Anfitriones / mesa»', async () => {
    renderVoluntarios()
    await abrir('v1')
    expect(rpc).toHaveBeenCalledWith('ninos_voluntarios_salones', { p_turno_id: 't9', p_fecha: '2026-11-08' })
    expect([...select().options].map((o) => o.textContent)).toEqual(['Anfitriones / mesa', 'Maternal', 'Preescolar I'])
    expect(select().value).toBe('s1')
    expect(soloHoy().checked).toBe(false)
  })

  it('shows the salón set only for this service with «Solo hoy» ticked, and a volunteer without salón on mesa', async () => {
    renderVoluntarios()
    await abrir('v2')
    expect(select().value).toBe('s2')
    expect(soloHoy().checked).toBe(true)
    fireEvent.keyDown(panel(), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await abrir('v3')
    expect(select().value).toBe('')
  })

  it('changing the salón sets the habitual one and moves the row to that salón', async () => {
    renderVoluntarios()
    await abrir('v3')
    fireEvent.change(select(), { target: { value: 's2' } })
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('ninos_voluntario_salon_asignar', { p_servicio_id: 'v3', p_salon_id: 's2', p_turno_id: null, p_fecha: null }),
    )
    expect(select().value).toBe('s2')
    expect(within(screen.getByRole('region', { name: 'Preescolar I', hidden: true })).getByTestId('voluntario-v3')).toBeInTheDocument()
  })

  it('«Anfitriones / mesa» clears the habitual salón', async () => {
    renderVoluntarios()
    await abrir('v1')
    fireEvent.change(select(), { target: { value: '' } })
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('ninos_voluntario_salon_asignar', { p_servicio_id: 'v1', p_salon_id: null, p_turno_id: null, p_fecha: null }),
    )
  })

  it('with «Solo hoy» the change is only for this service', async () => {
    renderVoluntarios()
    await abrir('v1')
    fireEvent.click(soloHoy())
    expect(rpc).not.toHaveBeenCalledWith('ninos_voluntario_salon_asignar', expect.anything())
    fireEvent.change(select(), { target: { value: 's2' } })
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('ninos_voluntario_salon_asignar', { p_servicio_id: 'v1', p_salon_id: 's2', p_turno_id: 't9', p_fecha: '2026-11-08' }),
    )
  })

  it('unchecking «Solo hoy» goes back to the habitual salón for this service', async () => {
    renderVoluntarios()
    await abrir('v2')
    fireEvent.click(soloHoy())
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('ninos_voluntario_salon_asignar', { p_servicio_id: 'v2', p_salon_id: 's1', p_turno_id: 't9', p_fecha: '2026-11-08' }),
    )
    await waitFor(() => expect(select().value).toBe('s1'))
  })

  it('an error shows the HINT and puts the salón back', async () => {
    respuestaAsignar = { data: null, error: { message: 'sin_autoridad', hint: 'No tienes permiso para asignar el salón de este voluntario.' } }
    renderVoluntarios()
    await abrir('v1')
    fireEvent.change(select(), { target: { value: 's2' } })
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Error', { description: 'No tienes permiso para asignar el salón de este voluntario.' }))
    expect(select().value).toBe('s1')
  })

  it('without salón data everyone is «Anfitriones / mesa» and the panel has no select', async () => {
    responder(null, true)
    renderVoluntarios()
    await abrir('v1')
    expect(screen.getByRole('region', { name: 'Anfitriones / mesa', hidden: true })).toBeInTheDocument()
    expect(within(panel()).queryByLabelText('Salón')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

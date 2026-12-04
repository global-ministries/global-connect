/**
 * Niños › Voluntarios in the planning frame (odd/tasks/ninos-checkin-pco.md,
 * T5b, S11, S7; artboards design/ninos-checkin-pco/11 and 12, L7–L9): the
 * planilla grouped by salón plus «Anfitriones / mesa», Llegó · Avisó · Faltó
 * per row, «Marcar el resto como Faltó» per group, read-only after 14 days,
 * and «Vino sin estar convocado» instead of «Otros voluntarios» / «Sin turno
 * asignado».
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { VoluntariosClient } from '@/components/ninos/voluntarios-client'
import type { FilaVoluntario, TurnoVoluntarios } from '@/lib/platform/ninos/voluntarios'

const rpc = jest.fn()
const replace = jest.fn()
const toastError = jest.fn()

jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace, push: jest.fn() }) }))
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

function fila(parcial: Partial<FilaVoluntario> & Pick<FilaVoluntario, 'servicio_id' | 'nombre'>): FilaVoluntario {
  return {
    apellido: 'Prueba',
    area_id: 'aw',
    area: 'Waumba Land',
    equipo_id: 'em',
    equipo: 'Maternal',
    rol: 'Voluntario',
    esperado: true,
    sin_turno: false,
    estado: null,
    ...parcial,
  }
}

const voluntarios: FilaVoluntario[] = [
  fila({ servicio_id: 'v1', nombre: 'Ana' }),
  fila({ servicio_id: 'v2', nombre: 'Luis', estado: 'presente' }),
  fila({ servicio_id: 'v3', nombre: 'María', equipo_id: 'ep', equipo: 'Producción', rol: 'Coordinador' }),
  fila({ servicio_id: 'v4', nombre: 'José', esperado: false }),
  fila({ servicio_id: 'v5', nombre: 'Carla', esperado: false, sin_turno: true }),
  fila({ servicio_id: 'v6', nombre: 'Pedro', area_id: 'au', area: 'UpStreet', estado: 'justificado' }),
]

function planilla(extra: Record<string, unknown> = {}) {
  return {
    turno: 'Domingo 9:00',
    fecha: '2026-10-04',
    editable: true,
    areas: [
      { id: 'au', nombre: 'UpStreet' },
      { id: 'aw', nombre: 'Waumba Land' },
    ],
    voluntarios,
    ...extra,
  }
}

const salones = {
  salones: [
    { id: 's1', nombre: 'Maternal' },
    { id: 's2', nombre: 'Preescolar I' },
  ],
  asignaciones: [
    { servicio_id: 'v1', salon_id: 's1', habitual_id: 's1', es_del_dia: false },
    { servicio_id: 'v2', salon_id: 's1', habitual_id: 's1', es_del_dia: false },
    { servicio_id: 'v6', salon_id: 's2', habitual_id: 's2', es_del_dia: false },
  ],
}

let respuestaMarcar: { data: unknown; error: unknown } = { data: { cambiados: 1 }, error: null }

function responder(datosPlanilla: unknown = planilla()) {
  rpc.mockImplementation((nombre: string) => {
    if (nombre === 'ninos_voluntarios_planilla') return Promise.resolve({ data: datosPlanilla, error: null })
    if (nombre === 'ninos_voluntarios_salones') return Promise.resolve({ data: salones, error: null })
    if (nombre === 'ninos_voluntario_salon_asignar') return Promise.resolve({ data: {}, error: null })
    return Promise.resolve(respuestaMarcar)
  })
}

beforeEach(() => {
  rpc.mockReset()
  replace.mockReset()
  toastError.mockReset()
  respuestaMarcar = { data: { cambiados: 1 }, error: null }
  responder()
})

function renderVoluntarios() {
  return render(<VoluntariosClient turnos={turnos} servicio={{ turnoId: 't9', fecha: '2026-10-04' }} hoy="2026-10-10" />)
}

const filaDe = (id: string) => screen.getByTestId(`voluntario-${id}`)
const grupo = (nombre: string) => screen.getByRole('region', { name: nombre })
const marca = (id: string, nombre: string) => within(filaDe(id)).getByRole('button', { name: nombre })

async function cargado() {
  await screen.findByTestId('voluntario-v1')
  await waitFor(() => expect(screen.getByRole('region', { name: 'Maternal' })).toBeInTheDocument())
}

describe('VoluntariosClient', () => {
  it('uses the planning frame: «Niños / Voluntarios», the title and the summary with llegaron · avisaron · faltaron · sin marcar', async () => {
    renderVoluntarios()
    await cargado()
    expect(rpc).toHaveBeenCalledWith('ninos_voluntarios_planilla', { p_turno_id: 't9', p_fecha: '2026-10-04' })
    const migas = screen.getByRole('navigation', { name: 'Ubicación' })
    expect(within(migas).getByText('Niños')).toBeInTheDocument()
    expect(within(migas).getByText('Voluntarios')).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByRole('heading', { level: 1, name: 'Voluntarios' }).length).toBeGreaterThan(0)
    expect(screen.getByTestId('resumen-voluntarios')).toHaveTextContent('1 llegaron · 1 avisaron · 0 faltaron · 2 sin marcar')
  })

  it('groups the volunteers by their salón, «Anfitriones / mesa» last; who is neither called nor marked is not in the list', async () => {
    renderVoluntarios()
    await cargado()
    expect(within(grupo('Maternal')).getByTestId('voluntario-v1')).toBeInTheDocument()
    expect(within(grupo('Maternal')).getByTestId('voluntario-v2')).toBeInTheDocument()
    expect(within(grupo('Preescolar I')).getByTestId('voluntario-v6')).toBeInTheDocument()
    expect(within(grupo('Anfitriones / mesa')).getByTestId('voluntario-v3')).toBeInTheDocument()
    expect(grupo('Maternal')).toHaveTextContent('1/2')
    expect(screen.queryByTestId('voluntario-v4')).not.toBeInTheDocument()
    expect(screen.queryByTestId('voluntario-v5')).not.toBeInTheDocument()
    expect(screen.queryByText(/Otros voluntarios/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Sin turno asignado/)).not.toBeInTheDocument()
  })

  it('marks Llegó optimistically and sends the mark', async () => {
    renderVoluntarios()
    await cargado()
    fireEvent.click(marca('v1', 'Llegó: Ana Prueba'))
    expect(marca('v1', 'Llegó: Ana Prueba')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('resumen-voluntarios')).toHaveTextContent('2 llegaron')
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('ninos_voluntarios_marcar', {
        p_turno_id: 't9',
        p_fecha: '2026-10-04',
        p_servicio_ids: ['v1'],
        p_estado: 'presente',
        p_solo_sin_marcar: false,
      }),
    )
  })

  it('tapping the active mark clears it', async () => {
    renderVoluntarios()
    await cargado()
    fireEvent.click(marca('v2', 'Llegó: Luis Prueba'))
    expect(marca('v2', 'Llegó: Luis Prueba')).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('ninos_voluntarios_marcar', expect.objectContaining({ p_servicio_ids: ['v2'], p_estado: null })),
    )
  })

  it('rolls back and shows an error toast when the mark fails', async () => {
    respuestaMarcar = { data: null, error: { code: '42501', message: 'sin_autoridad' } }
    renderVoluntarios()
    await cargado()
    fireEvent.click(marca('v1', 'Avisó: Ana Prueba'))
    expect(marca('v1', 'Avisó: Ana Prueba')).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(marca('v1', 'Avisó: Ana Prueba')).toHaveAttribute('aria-pressed', 'false'))
    expect(toastError).toHaveBeenCalledWith('Error', { description: expect.stringMatching(/No tienes permiso/) })
  })

  it('«Marcar el resto como Faltó» marks only the unmarked expected volunteers of that salón', async () => {
    renderVoluntarios()
    await cargado()
    expect(within(grupo('Preescolar I')).queryByRole('button', { name: /Marcar el resto/ })).not.toBeInTheDocument()
    fireEvent.click(within(grupo('Maternal')).getByRole('button', { name: 'Marcar el resto como Faltó (1)' }))
    fireEvent.click(within(grupo('Maternal')).getByRole('button', { name: 'Sí, marcar' }))
    expect(marca('v1', 'Faltó: Ana Prueba')).toHaveAttribute('aria-pressed', 'true')
    expect(marca('v3', 'Faltó: María Prueba')).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('ninos_voluntarios_marcar', {
        p_turno_id: 't9',
        p_fecha: '2026-10-04',
        p_servicio_ids: ['v1'],
        p_estado: 'ausente',
        p_solo_sin_marcar: true,
      }),
    )
  })

  it('is read-only after 14 days: a plain notice, no mark buttons and no way to add someone', async () => {
    responder(planilla({ editable: false }))
    renderVoluntarios()
    await cargado()
    expect(screen.getByText(/Esta planilla es de solo lectura\. Solo se puede marcar hoy o hasta 14 días atrás\./)).toBeInTheDocument()
    expect(within(filaDe('v1')).queryByRole('button', { name: /Llegó|Avisó|Faltó/ })).not.toBeInTheDocument()
    expect(filaDe('v2')).toHaveTextContent('Llegó')
    expect(screen.queryByRole('button', { name: /Marcar el resto como Faltó/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Vino sin estar convocado' })).not.toBeInTheDocument()
  })

  it('«Vino sin estar convocado» adds who was not called (other turno or none) as Llegó in the chosen salón, for this service', async () => {
    renderVoluntarios()
    await cargado()
    fireEvent.click(screen.getAllByRole('button', { name: 'Vino sin estar convocado' })[0])
    const hoja = await screen.findByRole('dialog', { name: 'Vino sin estar convocado' })
    const quien = within(hoja).getByRole('group', { name: '¿Quién vino?' })
    expect(within(quien).getAllByRole('button').map((b) => b.textContent)).toEqual([
      expect.stringContaining('Carla Prueba'),
      expect.stringContaining('José Prueba'),
    ])
    const agregar = within(hoja).getByRole('button', { name: 'Agregar como Llegó' })
    expect(agregar).toBeDisabled()
    fireEvent.click(within(quien).getByRole('button', { name: /Carla Prueba/ }))
    fireEvent.click(within(within(hoja).getByRole('group', { name: '¿En qué salón sirvió?' })).getByRole('button', { name: 'Preescolar I' }))
    fireEvent.click(agregar)
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('ninos_voluntarios_marcar', {
        p_turno_id: 't9',
        p_fecha: '2026-10-04',
        p_servicio_ids: ['v5'],
        p_estado: 'presente',
        p_solo_sin_marcar: false,
      }),
    )
    expect(rpc).toHaveBeenCalledWith('ninos_voluntario_salon_asignar', { p_servicio_id: 'v5', p_salon_id: 's2', p_turno_id: 't9', p_fecha: '2026-10-04' })
    await waitFor(() => expect(within(grupo('Preescolar I')).getByTestId('voluntario-v5')).toBeInTheDocument())
    expect(within(filaDe('v5')).getByText(/Vino sin convocatoria/)).toBeInTheDocument()
  })

  it('filters by name', async () => {
    renderVoluntarios()
    await cargado()
    fireEvent.change(screen.getByLabelText('Buscar voluntario'), { target: { value: 'maria' } })
    expect(screen.getByTestId('voluntario-v3')).toBeInTheDocument()
    expect(screen.queryByTestId('voluntario-v1')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar voluntario'), { target: { value: 'carla' } })
    expect(screen.getByText(/Nadie coincide con «carla»/)).toBeInTheDocument()
  })

  it('explains a roster where nobody is called and points to «Vino sin estar convocado»', async () => {
    responder(planilla({ voluntarios: [fila({ servicio_id: 'v7', nombre: 'Rosa', esperado: false, sin_turno: true })] }))
    renderVoluntarios()
    expect(await screen.findByText(/Tus voluntarios todavía no tienen turno asignado/)).toBeInTheDocument()
    expect(screen.getByText(/La dirección o la coordinación de Atención al Voluntario asignan los turnos en Mi equipo\./)).toBeInTheDocument()
  })

  it('explains a date that is not a day of the service', async () => {
    rpc.mockImplementation(() => Promise.resolve({ data: null, error: { code: '22023', message: 'fecha_invalida' } }))
    renderVoluntarios()
    expect(await screen.findByRole('alert')).toHaveTextContent(/no es día de este servicio/)
  })

  it('keeps the service in the URL when it changes', async () => {
    renderVoluntarios()
    await cargado()
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-09-27' } })
    expect(replace).toHaveBeenLastCalledWith('/ninos/voluntarios?turno=t9&fecha=2026-09-27')
  })

  it('shows the hour of each mark and sets it when marking', async () => {
    responder(
      planilla({
        voluntarios: voluntarios.map((v) =>
          v.servicio_id === 'v2' ? { ...v, marcado_at: '2026-10-04T12:35:00+00:00' } : v.servicio_id === 'v6' ? { ...v, marcado_at: '2026-10-04T11:50:00+00:00' } : v,
        ),
      }),
    )
    renderVoluntarios()
    await cargado()
    expect(filaDe('v2')).toHaveTextContent('Llegó 08:35')
    expect(filaDe('v6')).toHaveTextContent('Avisó · 07:50')
    fireEvent.click(marca('v1', 'Llegó: Ana Prueba'))
    expect(filaDe('v1')).toHaveTextContent(/Llegó \d\d:\d\d/)
  })

  it('says «Faltan voluntarios · falta N» per salón with the salón rule, and updates it when someone arrives', async () => {
    responder(
      planilla({
        salones: [
          // 14 children, at most 6 per volunteer, minimum 2 → 3 needed; 2 arrived (one of another equipo).
          { id: 's1', nombre: 'Maternal', ninos_adentro: 14, ninos_por_voluntario: 6, min_voluntarios: 2, voluntarios_llegaron: 2 },
          { id: 's2', nombre: 'Preescolar I', ninos_adentro: 9, ninos_por_voluntario: null, min_voluntarios: 0, voluntarios_llegaron: 0 },
        ],
      }),
    )
    renderVoluntarios()
    await cargado()
    expect(grupo('Maternal')).toHaveTextContent('Faltan voluntarios · falta 1')
    expect(grupo('Preescolar I')).not.toHaveTextContent('Faltan voluntarios')
    fireEvent.click(marca('v1', 'Llegó: Ana Prueba'))
    expect(grupo('Maternal')).not.toHaveTextContent('Faltan voluntarios')
  })

  it('the metric cards filter the rows (Llegaron · Avisaron · Faltaron · Sin marcar); a second press clears it', async () => {
    renderVoluntarios()
    await cargado()
    const metricas = screen.getByRole('group', { name: 'Qué necesita atención' })
    const llegaron = within(metricas).getByRole('button', { name: /Llegaron/ })
    expect(llegaron).toHaveTextContent('1')
    expect(within(metricas).getByRole('button', { name: /Sin marcar/ })).toHaveTextContent('2')
    fireEvent.click(llegaron)
    expect(llegaron).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('voluntario-v2')).toBeInTheDocument()
    expect(screen.queryByTestId('voluntario-v1')).not.toBeInTheDocument()
    expect(screen.queryByTestId('voluntario-v6')).not.toBeInTheDocument()
    // The group count is still the whole group.
    expect(grupo('Maternal')).toHaveTextContent('1/2')
    fireEvent.click(within(metricas).getByRole('button', { name: /Faltaron/ }))
    expect(screen.getByText('Nadie con este filtro')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar todo' }))
    expect(screen.getByTestId('voluntario-v1')).toBeInTheDocument()
    fireEvent.click(within(metricas).getByRole('button', { name: /Sin marcar/ }))
    expect(screen.getByTestId('voluntario-v1')).toBeInTheDocument()
    expect(screen.getByTestId('voluntario-v3')).toBeInTheDocument()
    expect(screen.queryByTestId('voluntario-v2')).not.toBeInTheDocument()
    fireEvent.click(within(metricas).getByRole('button', { name: /Sin marcar/ }))
    expect(screen.getByTestId('voluntario-v2')).toBeInTheDocument()
  })

  it('filters by salón', async () => {
    renderVoluntarios()
    await cargado()
    const salon = screen.getByRole('group', { name: 'Salón' })
    fireEvent.click(within(salon).getByRole('button', { name: 'Preescolar I' }))
    expect(within(salon).getByRole('button', { name: 'Preescolar I' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('voluntario-v6')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Maternal' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Qué necesita atención' })).getByRole('button', { name: /Avisaron/ })).toHaveTextContent('1')
    fireEvent.click(within(salon).getByRole('button', { name: 'Todos' }))
    expect(grupo('Maternal')).toBeInTheDocument()
  })

  it('lists who is pending first inside each salón, and a mark does not reorder the rows', async () => {
    responder(
      planilla({
        voluntarios: voluntarios.map((v) => (v.servicio_id === 'v1' ? { ...v, estado: 'presente' } : v.servicio_id === 'v2' ? { ...v, estado: null } : v)),
      }),
    )
    renderVoluntarios()
    await cargado()
    const ids = () => within(grupo('Maternal')).getAllByTestId(/^voluntario-/).map((e) => e.dataset.testid)
    expect(ids()).toEqual(['voluntario-v2', 'voluntario-v1'])
    fireEvent.click(marca('v2', 'Llegó: Luis Prueba'))
    expect(ids()).toEqual(['voluntario-v2', 'voluntario-v1'])
  })

  it('refreshes when the window regains focus', async () => {
    renderVoluntarios()
    await cargado()
    const antes = rpc.mock.calls.length
    await act(async () => {
      fireEvent(window, new Event('focus'))
    })
    await waitFor(() => expect(rpc.mock.calls.length).toBeGreaterThan(antes))
  })
})

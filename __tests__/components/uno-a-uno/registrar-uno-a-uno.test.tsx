/**
 * @jest-environment jsdom
 *
 * T4 (odd/tasks/uno-a-uno.md) — registering a scheduled 1:1 and one that was
 * never scheduled. T7 (S7.3, S7.6): an optional celebración and who sees each
 * field. T13 (S13.1, S13.4, S13.6, S13.18; design/uno-a-uno-acuerdos/03, 17b):
 * the pending acuerdos with that person first (each tick saves), the guide
 * questions above the one resumen, acuerdos one by one with empty rows left
 * out, and «Quiénes participaron» for a couple, sent only when changed.
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const registrarMock = jest.fn()
const sinAgendaMock = jest.fn()
const marcarMock = jest.fn()

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  registrarUnoAUno: (...args: unknown[]) => registrarMock(...args),
  registrarSinAgenda: (...args: unknown[]) => sinAgendaMock(...args),
  marcarAcuerdo: (...args: unknown[]) => marcarMock(...args),
  editarAcuerdo: jest.fn(),
}))

import { opcionesPersonas, personasPrimeraLinea } from '@/components/uno-a-uno/mis/modelo'
import { RegistrarUnoAUno } from '@/components/uno-a-uno/registrar-uno-a-uno'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import type { UnoAUno } from '@/lib/uno-a-uno/vista'

const YO = { id: 'yo', nombre: 'Ana', apellido: 'Pérez' }
const LUIS = { id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }

const AGENDADO: UnoAUno = {
  id: 'u-1',
  estado: 'agendado',
  fechaHora: '2026-12-03T22:30:00Z',
  lugar: 'Salón Waumba',
  miLado: 'lider',
  lideres: [YO],
  dirigidos: [LUIS],
  resumen: null,
  notaPrivada: null,
  motivoCancelacion: null,
  celebracion: null,
}

function acuerdo(over: Partial<Acuerdo>): Acuerdo {
  return {
    id: 'a-1',
    unoAUnoId: 'u-0',
    fechaHora: '2026-11-20T22:00:00Z',
    miLado: 'lider',
    lideres: [YO],
    dirigidos: [LUIS],
    orden: 1,
    texto: 'Conseguir un líder de sonido',
    responsables: [LUIS],
    fechaLimite: null,
    estado: 'pendiente',
    vencido: false,
    editadoEn: null,
    editadoPor: null,
    cumplidoEn: null,
    descartadoEn: null,
    motivoDescarte: null,
    ...over,
  }
}

const onAbiertoChange = jest.fn()

beforeEach(() => {
  registrarMock.mockReset()
  sinAgendaMock.mockReset()
  marcarMock.mockReset()
  onAbiertoChange.mockReset()
})

describe('RegistrarUnoAUno — scheduled 1:1', () => {
  function abrir(acuerdos: Acuerdo[] = []) {
    render(<RegistrarUnoAUno abierto onAbiertoChange={onAbiertoChange} yoId="yo" acuerdos={acuerdos} unoAUno={AGENDADO} />)
  }

  it('opens with who and when, and no date fields', () => {
    abrir()
    const panel = screen.getByRole('dialog', { name: 'Registrar 1 a 1 con Luis Gómez' })
    expect(panel).toHaveTextContent('Jueves 3 de diciembre, 6:30 p. m. · Salón Waumba')
    expect(screen.queryByLabelText('Fecha')).not.toBeInTheDocument()
  })

  it('requires a resumen before saving', () => {
    abrir()
    const guardar = screen.getByRole('button', { name: /^guardar$/i })
    expect(guardar).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Resumen'), { target: { value: '   ' } })
    expect(guardar).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Resumen'), { target: { value: 'Hablamos de su familia.' } })
    expect(guardar).toBeEnabled()
  })

  it('shows the guide questions above the resumen (S13.6)', () => {
    abrir()
    const panel = screen.getByRole('dialog')
    for (const pregunta of [
      '¿Cómo estás tú? ¿Cómo está tu vida?',
      '¿Cómo está tu área de servicio?',
      '¿Qué temas vamos a resolver?',
    ]) {
      expect(panel).toHaveTextContent(pregunta)
    }
  })

  it('says who sees each field (S7.6, S13.3)', () => {
    abrir()
    const panel = screen.getByRole('dialog')
    expect(panel).toHaveTextContent('Lo ve tu cadena de supervisión. Luis no lo ve.')
    expect(panel).toHaveTextContent(
      'Los acuerdos los ven Luis, tú y tu cadena de supervisión. Solo tú los marcas como cumplidos.',
    )
    expect(panel).toHaveTextContent('Solo la ves tú (y tu cónyuge).')
    expect(panel).toHaveTextContent('La ve tu cadena de supervisión.')
  })

  it('caps the celebración at 500 characters', () => {
    abrir()
    expect(screen.getByLabelText('Celebración (opcional)')).toHaveAttribute('maxLength', '500')
  })

  it('lists the pending acuerdos with that person first and ticks one at once (S13.4)', async () => {
    marcarMock.mockResolvedValue({ ok: true })
    abrir([
      acuerdo({}),
      acuerdo({ id: 'a-2', texto: 'De otra persona', dirigidos: [{ id: 'd-9', nombre: 'Otro', apellido: null }] }),
      acuerdo({ id: 'a-3', texto: 'Ya cumplido', estado: 'cumplido' }),
    ])
    const lista = screen.getByRole('list', { name: 'Acuerdos pendientes' })
    expect(within(lista).getAllByRole('listitem')).toHaveLength(1)
    fireEvent.click(within(lista).getByRole('checkbox', { name: 'Cumplido: Conseguir un líder de sonido' }))
    await waitFor(() => expect(marcarMock).toHaveBeenCalledWith({ id: 'a-1', estado: 'cumplido' }))
  })

  it('sends the acuerdos one by one, leaving the empty ones out (S13.1)', async () => {
    registrarMock.mockResolvedValue({ ok: true })
    abrir()
    fireEvent.change(screen.getByLabelText('Resumen'), { target: { value: 'Hablamos de su familia.' } })
    fireEvent.change(screen.getByLabelText('Acuerdo 1'), { target: { value: '  Buscar líder de sonido  ' } })
    const [responsable1] = screen.getAllByLabelText('Responsable')
    fireEvent.change(responsable1, { target: { value: 'd-1' } })
    fireEvent.change(screen.getAllByLabelText('Para (opcional)')[0], { target: { value: '2027-01-31' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar acuerdo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar acuerdo' }))
    fireEvent.change(screen.getByLabelText('Acuerdo 3'), { target: { value: 'Orar juntos' } })
    fireEvent.change(screen.getAllByLabelText('Responsable')[2], { target: { value: 'd-1,yo' } })
    fireEvent.change(screen.getByLabelText('Nota privada (opcional)'), { target: { value: 'Orar por su trabajo' } })
    fireEvent.change(screen.getByLabelText('Celebración (opcional)'), { target: { value: 'Se bautizó' } })
    fireEvent.click(screen.getByRole('button', { name: /^guardar$/i }))
    await waitFor(() =>
      expect(registrarMock).toHaveBeenCalledWith({
        id: 'u-1',
        resumen: 'Hablamos de su familia.',
        notaPrivada: 'Orar por su trabajo',
        celebracion: 'Se bautizó',
        acuerdos: [
          { texto: 'Buscar líder de sonido', responsables: ['d-1'], fechaLimite: '2027-01-31' },
          { texto: 'Orar juntos', responsables: ['d-1', 'yo'], fechaLimite: null },
        ],
      }),
    )
    await waitFor(() => expect(onAbiertoChange).toHaveBeenCalledWith(false))
    expect(sinAgendaMock).not.toHaveBeenCalled()
  })

  it('removes an acuerdo row', () => {
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Agregar acuerdo' }))
    expect(screen.getByLabelText('Acuerdo 2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar el acuerdo 1' }))
    expect(screen.queryByLabelText('Acuerdo 2')).not.toBeInTheDocument()
  })

  it('shows the server message and keeps what was typed', async () => {
    registrarMock.mockResolvedValue({ ok: false, error: 'invalid-input', message: 'Este 1 a 1 ya no está agendado.' })
    abrir()
    fireEvent.change(screen.getByLabelText('Resumen'), { target: { value: 'Bien' } })
    fireEvent.change(screen.getByLabelText('Acuerdo 1'), { target: { value: 'Un acuerdo' } })
    fireEvent.click(screen.getByRole('button', { name: /^guardar$/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Este 1 a 1 ya no está agendado.')
    expect(screen.getByLabelText('Resumen')).toHaveValue('Bien')
    expect(screen.getByLabelText('Acuerdo 1')).toHaveValue('Un acuerdo')
    expect(onAbiertoChange).not.toHaveBeenCalledWith(false)
  })
})

describe('RegistrarUnoAUno — without a schedule', () => {
  const opciones = opcionesPersonas(
    personasPrimeraLinea([
      { usuario_id: 'd-3', nombre: 'Pedro', apellido: 'Ruiz', conyuge_id: null, contextos: ['GDV: Norte'] },
      { usuario_id: 'c-1', nombre: 'Carlos', apellido: 'Torcate', conyuge_id: 'c-2', contextos: ['GDV'] },
      { usuario_id: 'c-2', nombre: 'Carolina', apellido: 'de Torcate', conyuge_id: 'c-1', contextos: ['GDV'] },
    ]),
  )

  function abrir() {
    render(
      <RegistrarUnoAUno abierto onAbiertoChange={onAbiertoChange} yoId="yo" acuerdos={[]} opciones={opciones} lista={[]} />,
    )
  }

  function llenarCita(persona: RegExp) {
    fireEvent.click(screen.getByRole('radio', { name: persona }))
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-11-10' } })
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '09:00' } })
  }

  it('asks for the person, the date and the time as well', () => {
    abrir()
    expect(screen.getByRole('dialog', { name: 'Registrar 1 a 1 sin agenda' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Con quién' })).toBeInTheDocument()
    expect(screen.getByLabelText('Fecha')).toBeInTheDocument()
    expect(screen.getByLabelText('Hora')).toBeInTheDocument()
  })

  it('submits every field to registrarSinAgenda without a couple flag', async () => {
    sinAgendaMock.mockResolvedValue({ ok: true })
    abrir()
    const guardar = screen.getByRole('button', { name: /^guardar$/i })
    fireEvent.change(screen.getByLabelText('Resumen'), { target: { value: 'Bien' } })
    expect(guardar).toBeDisabled()
    llenarCita(/^Pedro Ruiz/)
    fireEvent.change(screen.getByLabelText('Lugar (opcional)'), { target: { value: 'Su casa' } })
    fireEvent.change(screen.getByLabelText('Celebración (opcional)'), { target: { value: 'Consiguió trabajo' } })
    fireEvent.click(guardar)
    await waitFor(() =>
      expect(sinAgendaMock).toHaveBeenCalledWith({
        dirigidoId: 'd-3',
        fecha: '2026-11-10',
        hora: '09:00',
        resumen: 'Bien',
        notaPrivada: '',
        celebracion: 'Consiguió trabajo',
        lugar: 'Su casa',
        acuerdos: [],
      }),
    )
    expect(registrarMock).not.toHaveBeenCalled()
  })

  it('offers «Quiénes participaron» for a couple and sends the flag only when changed (S13.18)', async () => {
    sinAgendaMock.mockResolvedValue({ ok: true })
    abrir()
    llenarCita(/^Carlos Torcate y Carolina de Torcate/)
    expect(screen.getByRole('group', { name: 'Quiénes participaron' })).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveTextContent('Lo ve tu cadena de supervisión. Carlos y Carolina no lo ven.')
    fireEvent.click(screen.getByRole('radio', { name: /Solo Carlos/ }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Lo ve tu cadena de supervisión. Carlos no lo ve.')
    fireEvent.change(screen.getByLabelText('Resumen'), { target: { value: 'Bien' } })
    fireEvent.click(screen.getByRole('button', { name: /^guardar$/i }))
    await waitFor(() =>
      expect(sinAgendaMock).toHaveBeenCalledWith(
        expect.objectContaining({ dirigidoId: 'c-1', conConyugeDirigido: false }),
      ),
    )
  })

  it('says how long each person has gone without a 1:1 in the words of the rest of the screen (T13e D4)', () => {
    const PEDRO = { id: 'd-3', nombre: 'Pedro', apellido: 'Ruiz' }
    const CARLOS = { id: 'c-1', nombre: 'Carlos', apellido: 'Torcate' }
    const realizado = (id: string, dirigido: typeof PEDRO, haceDias: number): UnoAUno => ({
      ...AGENDADO,
      id,
      estado: 'realizado',
      fechaHora: new Date(Date.now() - haceDias * 86_400_000).toISOString(),
      dirigidos: [dirigido],
    })
    render(
      <RegistrarUnoAUno
        abierto
        onAbiertoChange={onAbiertoChange}
        yoId="yo"
        acuerdos={[]}
        opciones={opciones}
        lista={[realizado('u-p', PEDRO, 0), realizado('u-c', CARLOS, 5)]}
      />,
    )
    expect(screen.getByRole('radio', { name: /^Pedro Ruiz/ })).toHaveAccessibleName(/último 1 a 1 hoy$/)
    expect(screen.getByRole('radio', { name: /^Carlos Torcate/ })).toHaveAccessibleName(/hace 5 días sin 1 a 1$/)
    expect(screen.queryByText(/hoy sin 1 a 1/)).not.toBeInTheDocument()
  })

  it('says «nunca han tenido 1 a 1» for someone with no 1:1 yet', () => {
    abrir()
    expect(screen.getByRole('radio', { name: /^Pedro Ruiz/ })).toHaveAccessibleName(/nunca han tenido 1 a 1$/)
  })

  it('offers the user and the people of this 1:1 as responsables', () => {
    abrir()
    llenarCita(/^Pedro Ruiz/)
    const opcionesResp = within(screen.getByLabelText('Responsable')).getAllByRole('option').map((o) => o.textContent)
    expect(opcionesResp).toEqual(['Tú', 'Pedro Ruiz', 'Las dos personas', 'Sin responsable'])
  })
})

// T13d-5 (S13.18; design 17b): «De tu lado» in the past tense when the
// user's spouse also leads that person; sent only when changed.
describe('RegistrarUnoAUno — without a schedule, «De tu lado» (S13.18)', () => {
  const BLANCA = { id: 'yo-c', nombre: 'Blanca Raquel', apellido: 'Rojas' }
  const opciones = opcionesPersonas(
    personasPrimeraLinea([
      { usuario_id: 'd-3', nombre: 'Pedro', apellido: 'Ruiz', conyuge_id: null, contextos: ['GDV'], conyuge_lider: BLANCA },
    ]),
  )

  function abrir() {
    render(
      <RegistrarUnoAUno abierto onAbiertoChange={onAbiertoChange} yoId="yo" acuerdos={[]} opciones={opciones} lista={[]} />,
    )
    fireEvent.click(screen.getByRole('radio', { name: /^Pedro Ruiz/ }))
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-11-10' } })
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '09:00' } })
    fireEvent.change(screen.getByLabelText('Resumen'), { target: { value: 'Bien' } })
  }

  it('asks «Quiénes participaron» with «De tu lado», «en pareja» by default, and sends no flag', async () => {
    sinAgendaMock.mockResolvedValue({ ok: true })
    abrir()
    const grupo = screen.getByRole('group', { name: 'Quiénes participaron' })
    expect(grupo).toHaveTextContent('Tú y Blanca Raquel sirven en pareja. Elige si este 1 a 1 fue en pareja o solo contigo.')
    expect(within(grupo).getByRole('radio', { name: /En pareja · por defecto/ })).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: /^guardar$/i }))
    await waitFor(() => expect(sinAgendaMock).toHaveBeenCalled())
    expect(sinAgendaMock.mock.calls[0][0]).not.toHaveProperty('conConyugeLider')
  })

  it('offers the spouse as a responsable while «en pareja», not for «Solo tú»', () => {
    abrir()
    const opcionesDe = () => within(screen.getByLabelText('Responsable')).getAllByRole('option').map((o) => o.textContent)
    expect(opcionesDe()).toEqual(['Tú', 'Blanca Raquel Rojas', 'Pedro Ruiz', 'Las 3 personas', 'Sin responsable'])
    fireEvent.click(screen.getByRole('radio', { name: /Solo tú/ }))
    expect(opcionesDe()).toEqual(['Tú', 'Pedro Ruiz', 'Las dos personas', 'Sin responsable'])
  })

  it('sends conConyugeLider false for «Solo tú»', async () => {
    sinAgendaMock.mockResolvedValue({ ok: true })
    abrir()
    fireEvent.click(screen.getByRole('radio', { name: /Solo tú/ }))
    expect(screen.getByRole('group', { name: 'De tu lado' })).toHaveTextContent(
      'Blanca Raquel verá que hubo 1 a 1 (fecha y estado), pero no el resumen, la nota ni los acuerdos.',
    )
    fireEvent.click(screen.getByRole('button', { name: /^guardar$/i }))
    await waitFor(() =>
      expect(sinAgendaMock).toHaveBeenCalledWith(expect.objectContaining({ dirigidoId: 'd-3', conConyugeLider: false })),
    )
    expect(sinAgendaMock.mock.calls[0][0]).not.toHaveProperty('conConyugeDirigido')
  })
})

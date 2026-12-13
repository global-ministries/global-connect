/**
 * The recesos screen (odd/tasks/recesos-y-temporadas.md T4, S1-S3; T3, S2) on
 * /grupos-vida/configuracion/recesos and /configuracion/recesos. The route
 * guard runs first; recesos_listar(p_ambito) decides, per ámbito, who reads
 * (sin_autoridad hides that ámbito; none readable sends to Inicio), who adds
 * (puede_editar), which receso each one edits (recesos[].puede_editar) and the
 * «Área» choices (equipos). The client island is real; the session, the RPCs
 * and the server actions are doubles.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const createSupabaseServerClient = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})
const refresh = jest.fn()
const replace = jest.fn()
let rutaActual = '/grupos-vida/configuracion/recesos'
jest.mock('next/navigation', () => ({
  redirect: (ruta: string) => redirect(ruta),
  useRouter: () => ({ refresh, push: jest.fn(), replace }),
  usePathname: () => rutaActual,
}))
const exigirAcceso = jest.fn(async (_ruta: string) => ({ roles: ['pastor'], supportCapabilities: [], snapshot: { authUserId: 'auth-1' } }))
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta), RUTA_SIN_ACCESO: '/dashboard?sin-acceso=1' }))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: () => null }))
const guardarReceso = jest.fn()
const eliminarReceso = jest.fn()
jest.mock('@/lib/actions/recesos.actions', () => ({
  guardarReceso: (...a: unknown[]) => guardarReceso(...a),
  eliminarReceso: (...a: unknown[]) => eliminarReceso(...a),
}))
const toastExito = jest.fn()
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ success: toastExito, error: jest.fn(), info: jest.fn() }) }))

import PaginaRecesos from '@/app/(auth)/grupos-vida/configuracion/recesos/page'
import PaginaDomingos from '@/app/(auth)/configuracion/recesos/page'

const RUTA = '/grupos-vida/configuracion/recesos'
const NEUTRA = '/configuracion/recesos'
const S1 = 'a0000000-0000-4000-8000-000000000001'
const C1 = 'b0000000-0000-4000-8000-000000000001'
const E1 = 'e0000000-0000-4000-8000-000000000001'
const E2 = 'e0000000-0000-4000-8000-000000000002'

type Ambito = 'grupos_vida' | 'dream_team' | 'ninos' | 'estudiantes'
type Respuesta = { data: unknown; error: unknown }

const SIN_AUTORIDAD: Respuesta = { data: null, error: { message: 'sin_autoridad', code: '42501' } }
const sinEquipo = { equipo_id: null, equipo: null }
const DICIEMBRE = { id: 'r-2', fecha_inicio: '2026-12-19', fecha_fin: '2026-12-31', motivo: 'Vacaciones de diciembre', segmento_id: null, segmento: null, campus_id: null, campus: null, ...sinEquipo, puede_editar: true }
const AGOSTO = { id: 'r-1', fecha_inicio: '2026-08-03', fecha_fin: '2026-08-16', motivo: 'Receso de agosto', segmento_id: S1, segmento: 'Mujeres', campus_id: C1, campus: 'Cabudare', ...sinEquipo, puede_editar: true }
const IGLESIA = { id: 'd-2', fecha_inicio: '2026-12-27', fecha_fin: '2026-12-27', motivo: 'Navidad sin servicio', segmento_id: null, segmento: null, campus_id: null, campus: null, ...sinEquipo, puede_editar: false }
const ALABANZA = { id: 'd-1', fecha_inicio: '2026-08-02', fecha_fin: '2026-08-02', motivo: 'Retiro de alabanza', segmento_id: null, segmento: null, campus_id: C1, campus: 'Cabudare', equipo_id: E1, equipo: 'Alabanza', puede_editar: true }

/** A chainable, awaitable query resolving to `data`. */
function consulta(data: unknown) {
  const q: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'order']) q[m] = jest.fn(() => q)
  q.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(resolve)
  return q
}

/** recesos_listar answers per ámbito; an ámbito left out is sin_autoridad. */
function cliente(respuestas: Partial<Record<Ambito, Respuesta>>) {
  const c = {
    rpc: jest.fn(async (_fn: string, args: { p_ambito: Ambito }) => respuestas[args.p_ambito] ?? SIN_AUTORIDAD),
    from: jest.fn((tabla: string) =>
      consulta(tabla === 'segmentos' ? [{ id: S1, nombre: 'Mujeres', campus_id: C1 }] : [{ id: C1, nombre: 'Cabudare' }]),
    ),
  }
  createSupabaseServerClient.mockResolvedValue(c)
  return c
}

const props = (ambito?: string) => ({ searchParams: Promise.resolve(ambito ? { ambito } : {}) })

async function pintar(respuestas: Partial<Record<Ambito, Respuesta>>, ambito?: string) {
  const c = cliente(respuestas)
  render(await PaginaRecesos(props(ambito)))
  return c
}

const lista = (ambito: Ambito, puedeEditar: boolean, recesos: unknown[], equipos: unknown[] = []): Respuesta => ({
  data: { ambito, puede_editar: puedeEditar, equipos, recesos },
  error: null,
})
const gdv = (puedeEditar: boolean, recesos: unknown[] = [DICIEMBRE, AGOSTO]) => ({ grupos_vida: lista('grupos_vida', puedeEditar, recesos) })
const dreamTeam = (recesos: unknown[] = [IGLESIA, ALABANZA]) =>
  lista('dream_team', true, recesos, [
    { id: E1, label: 'Alabanza' },
    { id: E2, label: 'Producción' },
  ])
const filas = () => within(screen.getByRole('table', { name: 'Recesos' })).getAllByRole('row').slice(1)
const pestana = (nombre: string) => screen.getByRole('tab', { name: nombre })

beforeEach(() => {
  jest.clearAllMocks()
  rutaActual = RUTA
})

describe('access', () => {
  it('asks the guard for its route and reads recesos_listar of every ámbito', async () => {
    const c = await pintar(gdv(false))
    expect(exigirAcceso).toHaveBeenCalledWith(RUTA)
    expect(c.rpc.mock.calls.map(([fn, args]) => `${fn}:${args.p_ambito}`)).toEqual([
      'recesos_listar:grupos_vida',
      'recesos_listar:dream_team',
      'recesos_listar:ninos',
      'recesos_listar:estudiantes',
    ])
  })

  it('sin_autoridad on every ámbito (a leader, a member) goes back to Inicio with the notice', async () => {
    cliente({})
    await expect(PaginaRecesos(props())).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })

  it('another failure shows the error state of that ámbito, not the list', async () => {
    await pintar({ grupos_vida: { data: null, error: { message: 'boom' } } })
    expect(screen.getByText('No pudimos cargar los recesos')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Recesos' })).not.toBeInTheDocument()
  })
})

describe('the ámbitos', () => {
  it('admin or pastor: the four tabs in order, Grupos de Vida first on its route, with the 4 of 7 rule only there', async () => {
    await pintar({ ...gdv(true), dream_team: dreamTeam(), ninos: lista('ninos', true, []), estudiantes: lista('estudiantes', true, []) })
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Grupos de Vida', 'Dream Team', 'Niños', 'Estudiantes'])
    expect(pestana('Grupos de Vida')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días')).toBeInTheDocument()

    fireEvent.mouseDown(pestana('Dream Team'), { button: 0 })
    expect(pestana('Dream Team')).toHaveAttribute('aria-selected', 'true')
    expect(replace).toHaveBeenCalledWith(`${RUTA}?ambito=dream_team`, { scroll: false })
    expect(screen.queryByText('Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días')).not.toBeInTheDocument()
    expect(screen.getByText('Un domingo sin servicio no cuenta en turnos sin cubrir, faltas ni reportes; se puede pasar asistencia igual')).toBeInTheDocument()
    const [iglesia, alabanza] = filas()
    expect(iglesia).toHaveTextContent('27 dic 2026')
    expect(iglesia).toHaveTextContent('Toda la iglesia')
    expect(alabanza).toHaveTextContent('Área Alabanza · Campus Cabudare')
  })

  it('only the ámbitos the caller reads: a Niños director gets Niños alone, without tabs', async () => {
    await pintar({ ninos: lista('ninos', true, []) })
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.getByText('Un domingo sin servicio no cuenta en turnos sin cubrir, faltas ni reportes; se puede pasar asistencia igual')).toBeInTheDocument()
    expect(screen.getByText('Sin domingos sin servicio cargados')).toBeInTheDocument()
  })

  it('?ambito= opens that ámbito when the caller reads it', async () => {
    await pintar({ ...gdv(true), ninos: lista('ninos', true, []), estudiantes: lista('estudiantes', true, []) }, 'estudiantes')
    expect(pestana('Estudiantes')).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tab', { name: 'Dream Team' })).not.toBeInTheDocument()
  })

  it('?ambito= of an ámbito the caller cannot read falls back to the first one', async () => {
    await pintar({ ...gdv(true), ninos: lista('ninos', true, []) }, 'dream_team')
    expect(pestana('Grupos de Vida')).toHaveAttribute('aria-selected', 'true')
  })
})

describe('the list', () => {
  it('fechas, motivo and alcance of each receso, and the rule of the week', async () => {
    await pintar(gdv(false))
    expect(screen.getByText('Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días')).toBeInTheDocument()
    const [dic, ago] = filas()
    expect(dic).toHaveTextContent('19 dic – 31 dic 2026')
    expect(dic).toHaveTextContent('Vacaciones de diciembre')
    expect(dic).toHaveTextContent('Toda la iglesia')
    expect(ago).toHaveTextContent('3 ago – 16 ago 2026')
    expect(ago).toHaveTextContent('Segmento Mujeres · Campus Cabudare')
  })

  it('a reader (director de etapa) gets no edit action and a read-only panel', async () => {
    const c = await pintar(gdv(false, [{ ...DICIEMBRE, puede_editar: false }, { ...AGOSTO, puede_editar: false }]))
    expect(c.from).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Nuevo receso' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Vacaciones de diciembre' }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByText('Toda la iglesia')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /Guardar|Eliminar/ })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('without recesos: the empty state', async () => {
    await pintar(gdv(true, []))
    expect(screen.getByText('Sin recesos cargados')).toBeInTheDocument()
  })
})

describe('per-row puede_editar', () => {
  it('a director adds in their ámbito, edits their área receso and only reads the whole-church one', async () => {
    await pintar({ dream_team: dreamTeam() })
    expect(screen.getAllByRole('button', { name: 'Nuevo receso' }).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Navidad sin servicio' }))
    const lectura = await screen.findByRole('dialog', { name: 'Navidad sin servicio' })
    expect(within(lectura).getByText('Toda la iglesia')).toBeInTheDocument()
    expect(within(lectura).queryByRole('button', { name: /Guardar|Eliminar/ })).not.toBeInTheDocument()
    fireEvent.keyDown(lectura, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Retiro de alabanza' }))
    const edicion = await screen.findByRole('dialog', { name: 'Editar receso' })
    expect(within(edicion).getByLabelText('Área')).toHaveValue(E1)
    expect(within(edicion).getByRole('button', { name: 'Eliminar' })).toBeInTheDocument()
  })

  it('in Grupos de Vida too: an editor reads a receso marked puede_editar false', async () => {
    await pintar(gdv(true, [{ ...DICIEMBRE, puede_editar: false }, AGOSTO]))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Vacaciones de diciembre' }))
    const panel = await screen.findByRole('dialog', { name: 'Vacaciones de diciembre' })
    expect(within(panel).queryByRole('button', { name: /Guardar|Eliminar/ })).not.toBeInTheDocument()
  })
})

describe('a domingo sin servicio (Dream Team, Niños, Estudiantes)', () => {
  it('the form scopes by área (its equipos) and campus, without segmento, and saves in its ámbito', async () => {
    guardarReceso.mockResolvedValue({ ok: true, id: 'd-3' })
    const c = await pintar({ dream_team: dreamTeam() })
    expect(c.from).toHaveBeenCalledWith('campus')
    expect(c.from).not.toHaveBeenCalledWith('segmentos')
    fireEvent.click(screen.getAllByRole('button', { name: 'Nuevo receso' })[0])
    const panel = await screen.findByRole('dialog', { name: 'Nuevo receso' })
    expect(within(panel).queryByLabelText('Segmento')).not.toBeInTheDocument()
    expect(within(within(panel).getByLabelText('Área')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todas las áreas', 'Alabanza', 'Producción'])
    expect(within(within(panel).getByLabelText('Campus')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todos los campus', 'Cabudare'])
    expect(within(panel).getByText('Sin área ni campus, vale para todo Dream Team en toda la iglesia: solo admin y pastor pueden cargarlo así.')).toBeInTheDocument()

    fireEvent.change(within(panel).getByLabelText('Desde'), { target: { value: '2026-12-27' } })
    fireEvent.change(within(panel).getByLabelText('Hasta'), { target: { value: '2026-12-27' } })
    fireEvent.change(within(panel).getByLabelText('Motivo'), { target: { value: 'Navidad' } })
    fireEvent.change(within(panel).getByLabelText('Área'), { target: { value: E2 } })
    fireEvent.change(within(panel).getByLabelText('Campus'), { target: { value: C1 } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar receso' }))

    await waitFor(() =>
      expect(guardarReceso).toHaveBeenCalledWith({ ambito: 'dream_team', id: null, fechaInicio: '2026-12-27', fechaFin: '2026-12-27', motivo: 'Navidad', segmentoId: null, campusId: C1, equipoId: E2 }),
    )
    await waitFor(() => expect(toastExito).toHaveBeenCalledWith('Receso guardado'))
  })

  it('an área no longer offered (inactive) stays as the receso\'s own choice', async () => {
    await pintar({ dream_team: dreamTeam([{ ...ALABANZA, equipo_id: 'e-viejo', equipo: 'Coro antiguo' }]) })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Retiro de alabanza' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    expect(within(panel).getByLabelText('Área')).toHaveValue('e-viejo')
    expect(within(within(panel).getByLabelText('Área')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todas las áreas', 'Coro antiguo', 'Alabanza', 'Producción'])
  })

  it('deletes in its ámbito (the error copy is the ámbito\'s)', async () => {
    eliminarReceso.mockResolvedValue({ ok: true, id: 'd-1' })
    await pintar({ dream_team: dreamTeam() })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Retiro de alabanza' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Eliminar' }))
    expect(within(panel).getByText('Esos días vuelven a contar en las estadísticas.')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(eliminarReceso).toHaveBeenCalledWith('d-1', 'dream_team'))
  })
})

describe('editing Grupos de Vida (puede_editar)', () => {
  it('creates one with past dates allowed and the hint, scoped to a segmento', async () => {
    guardarReceso.mockResolvedValue({ ok: true, id: 'r-3' })
    await pintar(gdv(true))
    fireEvent.click(screen.getAllByRole('button', { name: 'Nuevo receso' })[0])
    const panel = await screen.findByRole('dialog', { name: 'Nuevo receso' })
    expect(within(panel).getByText('Puedes cargar fechas pasadas: las estadísticas se recalculan solas')).toBeInTheDocument()
    expect(within(panel).getByLabelText('Desde')).not.toHaveAttribute('min')
    expect(within(panel).queryByLabelText('Área')).not.toBeInTheDocument()

    fireEvent.change(within(panel).getByLabelText('Desde'), { target: { value: '2026-08-03' } })
    fireEvent.change(within(panel).getByLabelText('Hasta'), { target: { value: '2026-08-16' } })
    fireEvent.change(within(panel).getByLabelText('Motivo'), { target: { value: 'Receso de agosto' } })
    fireEvent.change(within(panel).getByLabelText('Segmento'), { target: { value: S1 } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar receso' }))

    await waitFor(() =>
      expect(guardarReceso).toHaveBeenCalledWith({ ambito: 'grupos_vida', id: null, fechaInicio: '2026-08-03', fechaFin: '2026-08-16', motivo: 'Receso de agosto', segmentoId: S1, campusId: null, equipoId: null }),
    )
    await waitFor(() => expect(toastExito).toHaveBeenCalledWith('Receso guardado'))
    expect(refresh).toHaveBeenCalled()
  })

  it('the segmento and campus options come from their tables, with «Todos»', async () => {
    await pintar(gdv(true))
    fireEvent.click(screen.getAllByRole('button', { name: 'Nuevo receso' })[0])
    const panel = await screen.findByRole('dialog', { name: 'Nuevo receso' })
    expect(within(within(panel).getByLabelText('Segmento')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todos los segmentos', 'Mujeres · Cabudare'])
    expect(within(within(panel).getByLabelText('Campus')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todos los campus', 'Cabudare'])
  })

  it('an RPC error stays in the panel as its Spanish copy and nothing refreshes', async () => {
    guardarReceso.mockResolvedValue({ ok: false, mensaje: 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.' })
    await pintar(gdv(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Vacaciones de diciembre' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    expect(within(panel).getByLabelText('Motivo')).toHaveValue('Vacaciones de diciembre')
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar receso' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.')
    expect(guardarReceso).toHaveBeenCalledWith(expect.objectContaining({ ambito: 'grupos_vida', id: 'r-2', fechaInicio: '2026-12-19', fechaFin: '2026-12-31' }))
    expect(refresh).not.toHaveBeenCalled()
  })

  it('saves once while a save is running (a second click does not create it twice)', async () => {
    let responder: (r: unknown) => void = () => {}
    guardarReceso.mockImplementation(() => new Promise((r) => (responder = r)))
    await pintar(gdv(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Vacaciones de diciembre' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar receso' }))
    await waitFor(() => expect(guardarReceso).toHaveBeenCalledTimes(1))
    fireEvent.submit(within(panel).getByLabelText('Motivo').closest('form') as HTMLFormElement)
    responder({ ok: true, id: 'r-2' })
    await waitFor(() => expect(toastExito).toHaveBeenCalledWith('Receso guardado'))
    expect(guardarReceso).toHaveBeenCalledTimes(1)
  })

  it('while a save runs, Escape does not close the panel; it closes when the save ends', async () => {
    let responder: (r: unknown) => void = () => {}
    guardarReceso.mockImplementation(() => new Promise((r) => (responder = r)))
    await pintar(gdv(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Vacaciones de diciembre' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar receso' }))
    await waitFor(() => expect(guardarReceso).toHaveBeenCalledTimes(1))
    fireEvent.keyDown(panel, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: 'Editar receso' })).toBeInTheDocument()
    responder({ ok: true, id: 'r-2' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('while a delete runs, Escape does not close the panel', async () => {
    let responder: (r: unknown) => void = () => {}
    eliminarReceso.mockImplementation(() => new Promise((r) => (responder = r)))
    await pintar(gdv(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Receso de agosto' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(eliminarReceso).toHaveBeenCalledWith('r-1', 'grupos_vida'))
    fireEvent.keyDown(panel, { key: 'Escape' })
    expect(screen.getByText('Esas semanas vuelven a contar en las estadísticas.')).toBeInTheDocument()
    responder({ ok: true, id: 'r-1' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('a save that ends late does not close another panel opened afterwards', async () => {
    let responder: (r: unknown) => void = () => {}
    guardarReceso.mockImplementation(() => new Promise((r) => (responder = r)))
    await pintar(gdv(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Vacaciones de diciembre' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar receso' }))
    await waitFor(() => expect(guardarReceso).toHaveBeenCalledTimes(1))
    // The list sits behind the modal panel (hidden from the accessibility tree).
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Receso de agosto', hidden: true }))
    await waitFor(() => expect(screen.getByLabelText('Motivo')).toHaveValue('Receso de agosto'))
    responder({ ok: true, id: 'r-2' })
    await waitFor(() => expect(toastExito).toHaveBeenCalledWith('Receso guardado'))
    expect(screen.getByRole('dialog', { name: 'Editar receso' })).toBeInTheDocument()
    expect(screen.getByLabelText('Motivo')).toHaveValue('Receso de agosto')
  })

  it('deletes after confirming', async () => {
    eliminarReceso.mockResolvedValue({ ok: true, id: 'r-1' })
    await pintar(gdv(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Receso de agosto' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Eliminar' }))
    expect(eliminarReceso).not.toHaveBeenCalled()
    expect(within(panel).getByText('Esas semanas vuelven a contar en las estadísticas.')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(eliminarReceso).toHaveBeenCalledWith('r-1', 'grupos_vida'))
    await waitFor(() => expect(toastExito).toHaveBeenCalledWith('Receso eliminado'))
  })

  it('a delete error shows its copy', async () => {
    eliminarReceso.mockResolvedValue({ ok: false, mensaje: 'Este receso ya no existe: alguien lo eliminó. Recarga la página.' })
    await pintar(gdv(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Receso de agosto' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Este receso ya no existe: alguien lo eliminó. Recarga la página.')
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe(NEUTRA, () => {
  beforeEach(() => {
    rutaActual = NEUTRA
  })

  it('asks the guard for its own route and opens the first domingo ámbito the caller reads, Grupos de Vida last', async () => {
    cliente({ ...gdv(true), dream_team: dreamTeam(), ninos: lista('ninos', true, []) })
    render(await PaginaDomingos(props()))
    expect(exigirAcceso).toHaveBeenCalledWith(NEUTRA)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Grupos de Vida', 'Dream Team', 'Niños'])
    expect(pestana('Dream Team')).toHaveAttribute('aria-selected', 'true')
    fireEvent.mouseDown(pestana('Niños'), { button: 0 })
    expect(replace).toHaveBeenCalledWith(`${NEUTRA}?ambito=ninos`, { scroll: false })
  })

  it('a director of Grupos de Vida only lands on Grupos de Vida', async () => {
    cliente(gdv(true))
    render(await PaginaDomingos(props()))
    expect(screen.getByText('Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días')).toBeInTheDocument()
  })

  it('nothing readable: Inicio with the notice', async () => {
    cliente({})
    await expect(PaginaDomingos(props())).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })
})

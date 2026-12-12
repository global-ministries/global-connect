/**
 * /grupos-vida/configuracion/recesos — «Semanas sin Grupos de Vida»
 * (odd/tasks/recesos-y-temporadas.md T4, S1-S3). The route guard runs first;
 * recesos_listar('grupos_vida') decides who reads (admin, pastor, Dirección de
 * GdV, director general, director de etapa: sin_autoridad sends anyone else to
 * Inicio) and who edits (puede_editar). The client island is real; the session,
 * the RPCs and the server actions are doubles.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const createSupabaseServerClient = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})
const refresh = jest.fn()
jest.mock('next/navigation', () => ({
  redirect: (ruta: string) => redirect(ruta),
  useRouter: () => ({ refresh, push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grupos-vida/configuracion/recesos',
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

const RUTA = '/grupos-vida/configuracion/recesos'
const S1 = 'a0000000-0000-4000-8000-000000000001'
const C1 = 'b0000000-0000-4000-8000-000000000001'

const DICIEMBRE = { id: 'r-2', fecha_inicio: '2026-12-19', fecha_fin: '2026-12-31', motivo: 'Vacaciones de diciembre', segmento_id: null, segmento: null, campus_id: null, campus: null, equipo_id: null, equipo: null }
const AGOSTO = { id: 'r-1', fecha_inicio: '2026-08-03', fecha_fin: '2026-08-16', motivo: 'Receso de agosto', segmento_id: S1, segmento: 'Mujeres', campus_id: C1, campus: 'Cabudare', equipo_id: null, equipo: null }

/** A chainable, awaitable query resolving to `data`. */
function consulta(data: unknown) {
  const q: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'order']) q[m] = jest.fn(() => q)
  q.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(resolve)
  return q
}

function cliente(respuesta: { data: unknown; error: unknown }) {
  const c = {
    rpc: jest.fn(async () => respuesta),
    from: jest.fn((tabla: string) =>
      consulta(tabla === 'segmentos' ? [{ id: S1, nombre: 'Mujeres', campus_id: C1 }] : [{ id: C1, nombre: 'Cabudare' }]),
    ),
  }
  createSupabaseServerClient.mockResolvedValue(c)
  return c
}

async function pintar(respuesta: { data: unknown; error: unknown }) {
  const c = cliente(respuesta)
  render(await PaginaRecesos())
  return c
}

const lista = (puedeEditar: boolean, recesos = [DICIEMBRE, AGOSTO]) => ({ data: { ambito: 'grupos_vida', puede_editar: puedeEditar, recesos }, error: null })
const filas = () => within(screen.getByRole('table', { name: 'Recesos' })).getAllByRole('row').slice(1)

beforeEach(() => jest.clearAllMocks())

describe('access', () => {
  it('asks the guard for its route and reads recesos_listar of Grupos de Vida', async () => {
    const c = await pintar(lista(false))
    expect(exigirAcceso).toHaveBeenCalledWith(RUTA)
    expect(c.rpc).toHaveBeenCalledWith('recesos_listar', { p_ambito: 'grupos_vida' })
  })

  it('sin_autoridad (a leader, a member) goes back to Inicio with the notice', async () => {
    cliente({ data: null, error: { message: 'sin_autoridad', code: '42501' } })
    await expect(PaginaRecesos()).rejects.toThrow('redirect:/dashboard?sin-acceso=1')
  })

  it('another failure shows the error state, not the list', async () => {
    await pintar({ data: null, error: { message: 'boom' } })
    expect(screen.getByText('No pudimos cargar los recesos')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Recesos' })).not.toBeInTheDocument()
  })
})

describe('the list', () => {
  it('fechas, motivo and alcance of each receso, and the rule of the week', async () => {
    await pintar(lista(false))
    expect(screen.getByText('Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días')).toBeInTheDocument()
    const [dic, ago] = filas()
    expect(dic).toHaveTextContent('19 dic – 31 dic 2026')
    expect(dic).toHaveTextContent('Vacaciones de diciembre')
    expect(dic).toHaveTextContent('Toda la iglesia')
    expect(ago).toHaveTextContent('3 ago – 16 ago 2026')
    expect(ago).toHaveTextContent('Segmento Mujeres · Campus Cabudare')
  })

  it('a reader (director de etapa) gets no edit action and a read-only panel', async () => {
    const c = await pintar(lista(false))
    expect(c.from).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Nuevo receso' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Vacaciones de diciembre' }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByText('Toda la iglesia')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /Guardar|Eliminar/ })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('without recesos: the empty state', async () => {
    await pintar(lista(true, []))
    expect(screen.getByText('Sin recesos cargados')).toBeInTheDocument()
  })
})

describe('editing (puede_editar)', () => {
  it('creates one with past dates allowed and the hint, scoped to a segmento', async () => {
    guardarReceso.mockResolvedValue({ ok: true, id: 'r-3' })
    await pintar(lista(true))
    fireEvent.click(screen.getAllByRole('button', { name: 'Nuevo receso' })[0])
    const panel = await screen.findByRole('dialog', { name: 'Nuevo receso' })
    expect(within(panel).getByText('Puedes cargar fechas pasadas: las estadísticas se recalculan solas')).toBeInTheDocument()
    expect(within(panel).getByLabelText('Desde')).not.toHaveAttribute('min')

    fireEvent.change(within(panel).getByLabelText('Desde'), { target: { value: '2026-08-03' } })
    fireEvent.change(within(panel).getByLabelText('Hasta'), { target: { value: '2026-08-16' } })
    fireEvent.change(within(panel).getByLabelText('Motivo'), { target: { value: 'Receso de agosto' } })
    fireEvent.change(within(panel).getByLabelText('Segmento'), { target: { value: S1 } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar receso' }))

    await waitFor(() =>
      expect(guardarReceso).toHaveBeenCalledWith({ id: null, fechaInicio: '2026-08-03', fechaFin: '2026-08-16', motivo: 'Receso de agosto', segmentoId: S1, campusId: null }),
    )
    await waitFor(() => expect(toastExito).toHaveBeenCalledWith('Receso guardado'))
    expect(refresh).toHaveBeenCalled()
  })

  it('the segmento and campus options come from their tables, with «Todos»', async () => {
    await pintar(lista(true))
    fireEvent.click(screen.getAllByRole('button', { name: 'Nuevo receso' })[0])
    const panel = await screen.findByRole('dialog', { name: 'Nuevo receso' })
    expect(within(within(panel).getByLabelText('Segmento')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todos los segmentos', 'Mujeres · Cabudare'])
    expect(within(within(panel).getByLabelText('Campus')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todos los campus', 'Cabudare'])
  })

  it('an RPC error stays in the panel as its Spanish copy and nothing refreshes', async () => {
    guardarReceso.mockResolvedValue({ ok: false, mensaje: 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.' })
    await pintar(lista(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Vacaciones de diciembre' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    expect(within(panel).getByLabelText('Motivo')).toHaveValue('Vacaciones de diciembre')
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar receso' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.')
    expect(guardarReceso).toHaveBeenCalledWith(expect.objectContaining({ id: 'r-2', fechaInicio: '2026-12-19', fechaFin: '2026-12-31' }))
    expect(refresh).not.toHaveBeenCalled()
  })

  it('saves once while a save is running (a second click does not create it twice)', async () => {
    let responder: (r: unknown) => void = () => {}
    guardarReceso.mockImplementation(() => new Promise((r) => (responder = r)))
    await pintar(lista(true))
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
    await pintar(lista(true))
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
    await pintar(lista(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Receso de agosto' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(eliminarReceso).toHaveBeenCalledWith('r-1'))
    fireEvent.keyDown(panel, { key: 'Escape' })
    expect(screen.getByText('Esas semanas vuelven a contar en las estadísticas.')).toBeInTheDocument()
    responder({ ok: true, id: 'r-1' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('a save that ends late does not close another panel opened afterwards', async () => {
    let responder: (r: unknown) => void = () => {}
    guardarReceso.mockImplementation(() => new Promise((r) => (responder = r)))
    await pintar(lista(true))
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
    await pintar(lista(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Receso de agosto' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Eliminar' }))
    expect(eliminarReceso).not.toHaveBeenCalled()
    expect(within(panel).getByText('Esas semanas vuelven a contar en las estadísticas.')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(eliminarReceso).toHaveBeenCalledWith('r-1'))
    await waitFor(() => expect(toastExito).toHaveBeenCalledWith('Receso eliminado'))
  })

  it('a delete error shows its copy', async () => {
    eliminarReceso.mockResolvedValue({ ok: false, mensaje: 'Este receso ya no existe: alguien lo eliminó. Recarga la página.' })
    await pintar(lista(true))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Receso de agosto' }))
    const panel = await screen.findByRole('dialog', { name: 'Editar receso' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Este receso ya no existe: alguien lo eliminó. Recarga la página.')
    expect(refresh).not.toHaveBeenCalled()
  })
})

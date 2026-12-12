/**
 * The leader's notice when recording attendance in a receso week
 * (odd/tasks/recesos-y-temporadas.md T4, S1, S2): «Están en vacaciones: esta
 * asistencia se guarda pero no cuenta en las estadísticas», with the motivo,
 * on the register and edit pages of a Grupo de Vida for the week of the
 * meeting's date, read again when the leader picks another date. It never
 * blocks: the form is there either way. The receso reader (its own tests: any
 * failure is null), the action and the form are doubles (the form's own tests
 * pin onFechaCambio).
 */
import { act, fireEvent, render, screen } from '@testing-library/react'

const rpc = jest.fn()
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a), auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } } }) } }),
}))
jest.mock('next/navigation', () => ({ redirect: jest.fn(), useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }) }))
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: async () => ({ roles: ['lider'], supportCapabilities: [] }) }))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: () => null }))
jest.mock('@/lib/actions/configuracion-grupos-vida.actions', () => ({ obtenerConfiguracionGrupos: async () => ({ success: false }) }))
const formulario = jest.fn()
jest.mock('@/components/grupos/RegistroAsistenciaAvanzado.client', () => ({
  __esModule: true,
  default: (props: { initialData?: { fecha?: string }; onFechaCambio?: (fecha: string) => void }) => {
    formulario(props)
    return (
      <form aria-label="Registro de asistencia">
        <button type="button" onClick={() => props.onFechaCambio?.('2026-12-28')}>
          Elegir 28 dic
        </button>
        <button type="button" onClick={() => props.onFechaCambio?.('2026-11-26')}>
          Elegir 26 nov
        </button>
      </form>
    )
  },
}))
const leerRecesoSemanaGrupo = jest.fn()
jest.mock('@/lib/grupos-vida/recesos/semana-grupo', () => ({ leerRecesoSemanaGrupo: (...a: unknown[]) => leerRecesoSemanaGrupo(...a) }))
const obtenerRecesoSemanaGrupo = jest.fn()
jest.mock('@/lib/actions/asistencia-avanzada.actions', () => ({ obtenerRecesoSemanaGrupo: (...a: unknown[]) => obtenerRecesoSemanaGrupo(...a) }))

import RegistrarAsistenciaPage from '@/app/(auth)/grupos-vida/[id]/asistencia/page'
import EditarAsistenciaPage from '@/app/(auth)/grupos-vida/[id]/asistencia/editar/[eventoId]/page'

const AVISO = 'Están en vacaciones: esta asistencia se guarda pero no cuenta en las estadísticas'
const GRUPO = { nombre: 'Matrimonios 5', hora_reunion: '19:30', miembros: [{ id: 'u-1', nombre: 'Ana', apellido: 'Pérez', rol: 'Líder' }] }
const DICIEMBRE = { motivo: 'Vacaciones de diciembre' }

function respuestas(evento?: { fecha: string }) {
  rpc.mockImplementation(async (fn: string) => {
    if (fn === 'obtener_detalle_grupo') return { data: GRUPO, error: null }
    if (fn === 'puede_editar_grupo') return { data: true, error: null }
    if (fn === 'obtener_evento_grupo') return { data: evento ? [{ id: 'e-1', grupo_id: 'g-1', hora: null, tema: null, notas: null, ...evento }] : [], error: null }
    if (fn === 'obtener_asistencia_evento') return { data: [], error: null }
    return { data: null, error: null }
  })
}

const registrar = async () => render(await RegistrarAsistenciaPage({ params: Promise.resolve({ id: 'g-1' }) }))
const editar = async () => render(await EditarAsistenciaPage({ params: Promise.resolve({ id: 'g-1', eventoId: 'e-1' }) }))
const aviso = () => screen.queryByText(AVISO)
const formularioVisible = () => expect(screen.getByRole('form', { name: 'Registro de asistencia' })).toBeInTheDocument()

beforeEach(() => {
  jest.clearAllMocks()
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }).setSystemTime(new Date('2026-12-22T15:00:00Z'))
})
afterEach(() => jest.useRealTimers())

describe('registrar asistencia', () => {
  it('en una semana de receso: el aviso con el motivo, y el formulario sigue ahí', async () => {
    respuestas()
    leerRecesoSemanaGrupo.mockResolvedValue(DICIEMBRE)
    await registrar()

    expect(screen.getByRole('status')).toHaveTextContent(AVISO)
    expect(screen.getByRole('status')).toHaveTextContent('Motivo: Vacaciones de diciembre')
    formularioVisible()
    // The week of the date the form starts with, the same one it saves.
    expect(leerRecesoSemanaGrupo).toHaveBeenCalledWith(expect.anything(), 'g-1', '2026-12-22')
    expect(formulario).toHaveBeenCalledWith(expect.objectContaining({ grupoId: 'g-1', initialData: { fecha: '2026-12-22', hora: '19:30' } }))
  })

  it('la fecha inicial es la de Caracas: a las 01:30Z todavía es el día anterior', async () => {
    jest.setSystemTime(new Date('2026-12-23T01:30:00Z'))
    respuestas()
    leerRecesoSemanaGrupo.mockResolvedValue(null)
    await registrar()
    expect(leerRecesoSemanaGrupo).toHaveBeenCalledWith(expect.anything(), 'g-1', '2026-12-22')
    expect(formulario).toHaveBeenCalledWith(expect.objectContaining({ initialData: { fecha: '2026-12-22', hora: '19:30' } }))
  })

  it('fuera de receso: sin aviso', async () => {
    respuestas()
    leerRecesoSemanaGrupo.mockResolvedValue(null)
    await registrar()
    expect(aviso()).not.toBeInTheDocument()
    formularioVisible()
  })

  it('al elegir otra fecha lee esa semana: aparece en receso y se va fuera de él', async () => {
    respuestas()
    leerRecesoSemanaGrupo.mockResolvedValue(null)
    await registrar()

    obtenerRecesoSemanaGrupo.mockResolvedValue(DICIEMBRE)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Elegir 28 dic' })))
    expect(obtenerRecesoSemanaGrupo).toHaveBeenCalledWith('g-1', '2026-12-28')
    expect(screen.getByRole('status')).toHaveTextContent('Motivo: Vacaciones de diciembre')

    obtenerRecesoSemanaGrupo.mockResolvedValue(null)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Elegir 26 nov' })))
    expect(aviso()).not.toBeInTheDocument()
    formularioVisible()
  })

  it('una respuesta vieja no pisa la de la última fecha elegida', async () => {
    respuestas()
    leerRecesoSemanaGrupo.mockResolvedValue(null)
    await registrar()

    let responderVieja: (r: unknown) => void = () => {}
    obtenerRecesoSemanaGrupo.mockImplementationOnce(() => new Promise((r) => (responderVieja = r))).mockResolvedValueOnce(null)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Elegir 28 dic' })))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Elegir 26 nov' })))
    await act(async () => responderVieja(DICIEMBRE))
    expect(aviso()).not.toBeInTheDocument()
  })

  it('si falla la lectura al cambiar de fecha, se quita el aviso y no bloquea', async () => {
    respuestas()
    leerRecesoSemanaGrupo.mockResolvedValue(DICIEMBRE)
    await registrar()
    obtenerRecesoSemanaGrupo.mockRejectedValue(new Error('boom'))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Elegir 26 nov' })))
    expect(aviso()).not.toBeInTheDocument()
    formularioVisible()
  })
})

describe('editar asistencia', () => {
  it('lee la semana de la fecha del evento', async () => {
    respuestas({ fecha: '2026-12-24' })
    leerRecesoSemanaGrupo.mockResolvedValue(DICIEMBRE)
    await editar()
    expect(leerRecesoSemanaGrupo).toHaveBeenCalledWith(expect.anything(), 'g-1', '2026-12-24')
    expect(screen.getByRole('status')).toHaveTextContent(AVISO)
    formularioVisible()
    expect(formulario).toHaveBeenCalledWith(expect.objectContaining({ isEdit: true }))
  })

  it('fuera de receso: sin aviso', async () => {
    respuestas({ fecha: '2026-11-26' })
    leerRecesoSemanaGrupo.mockResolvedValue(null)
    await editar()
    expect(aviso()).not.toBeInTheDocument()
  })
})

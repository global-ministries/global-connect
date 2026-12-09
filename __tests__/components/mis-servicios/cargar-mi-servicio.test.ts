/**
 * The read of «Tu equipo» (odd/tasks/mi-servicio-dream-team.md, S3, S4):
 * dream_team_mi_servicio() with the person's client, mapped; null when it
 * cannot be read (fail closed), nothing asked with Dream Team off.
 */
import { cargarMiServicioDreamTeam } from '@/components/mis-servicios/cargar-mi-servicio'

const rpc = jest.fn()
const cliente = { rpc }
const flagOriginal = process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED

const FILA = {
  servicio_id: '11111111-1111-4111-8111-111111111111',
  equipo: { id: '22222222-2222-4222-8222-222222222222', nombre: 'Cámaras', ruta: ['Producción', 'Cámaras'] },
  rol: { nombre: 'Operador de cámara', nivel: 'voluntario' },
  turnos: [],
  companeros: [],
}

let consola: jest.SpyInstance

beforeEach(() => {
  jest.clearAllMocks()
  process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = 'true'
  consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => consola.mockRestore())
afterAll(() => {
  if (flagOriginal === undefined) delete process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED
  else process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED = flagOriginal
})

describe('cargarMiServicioDreamTeam', () => {
  it('reads the caller\'s servicios', async () => {
    rpc.mockResolvedValue({ data: [FILA, { roto: true }], error: null })

    const servicios = await cargarMiServicioDreamTeam(cliente)

    expect(rpc).toHaveBeenCalledWith('dream_team_mi_servicio')
    expect(servicios?.map((s) => s.equipo.nombre)).toEqual(['Cámaras'])
    expect(consola).not.toHaveBeenCalled()
  })

  it('is null when the read fails or throws', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'sin_autoridad' } })
    await expect(cargarMiServicioDreamTeam(cliente)).resolves.toBeNull()
    rpc.mockRejectedValueOnce(new Error('red caída'))
    await expect(cargarMiServicioDreamTeam(cliente)).resolves.toBeNull()
    expect(consola).toHaveBeenCalledTimes(2)
  })

  it('asks nothing with Dream Team off', async () => {
    delete process.env.NEXT_PUBLIC_DREAM_TEAM_ENABLED
    await expect(cargarMiServicioDreamTeam(cliente)).resolves.toEqual([])
    expect(rpc).not.toHaveBeenCalled()
  })
})

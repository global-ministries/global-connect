/**
 * «Próximos cumpleaños» of the people of the person's Grupos de Vida, current
 * and past (odd/tasks/gdv-lider-miembro.md T3, S4, S6): one call to
 * proximos_cumpleanos_mis_personas, which answers from auth.uid() with the
 * next birthday date (never the year), the tipo and whether the group is
 * current. The loader asks for every session, with or without current groups,
 * and lists each person once.
 */
import { cargarCumpleanosGrupos, etiquetaCumpleanos, unirCumpleanos, type Cumpleanos } from '@/lib/inicio/cargar-cumpleanos'
import type { PedidoGruposMiembro } from '@/lib/inicio/cargar-grupos-miembro'
import type { ClienteInicio } from '@/lib/inicio/cargar-hechos'

type Resultado = { data: unknown; error: unknown }

const ok = (data: unknown): Resultado => ({ data, error: null })
const fallo = (mensaje: string): Resultado => ({ data: null, error: { message: mensaje } })

const fila = (usuario_id: string, nombre: string, apellido: string, contexto: string, proxima: string, actual = true) => ({
  usuario_id,
  nombre,
  apellido,
  proxima,
  tipo: 'grupo_vida',
  contexto,
  actual,
})

const FILAS = [
  fila('u-2', 'Ana', 'Pérez', 'Matrimonios · Zona Este', '2026-11-10'),
  fila('u-7', 'Pedro', 'Rojas', 'Hombres +36', '2026-11-25', false),
  fila('u-3', 'Luis', 'Torres', 'Matrimonios · Zona Este', '2026-12-10'),
]

function cliente(respuesta: Resultado = ok(FILAS)) {
  return {
    rpc: jest.fn(() => Promise.resolve(respuesta)),
    from: jest.fn(),
  }
}

const PEDIDO: PedidoGruposMiembro = { authId: 'auth-1', usuarioId: 'u-1', hoy: '2026-11-10', grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios' }] }

const cargar = (c: ReturnType<typeof cliente>, pedido: Partial<PedidoGruposMiembro> = {}) =>
  cargarCumpleanosGrupos(c as unknown as ClienteInicio, { ...PEDIDO, ...pedido })

describe('cargarCumpleanosGrupos', () => {
  let consola: jest.SpyInstance

  beforeEach(() => {
    consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => consola.mockRestore())

  it('una sola llamada a la RPC nueva; actuales y anteriores, con tipo, grupo y sin el año', async () => {
    const c = cliente()

    await expect(cargar(c)).resolves.toEqual([
      { id: 'u-2', nombre: 'Ana Pérez', fecha: '2026-11-10', contexto: 'Matrimonios · Zona Este', tipo: 'grupo_vida', actual: true },
      { id: 'u-7', nombre: 'Pedro Rojas', fecha: '2026-11-25', contexto: 'Hombres +36', tipo: 'grupo_vida', actual: false },
      { id: 'u-3', nombre: 'Luis Torres', fecha: '2026-12-10', contexto: 'Matrimonios · Zona Este', tipo: 'grupo_vida', actual: true },
    ])
    expect(c.rpc).toHaveBeenCalledTimes(1)
    expect(c.rpc).toHaveBeenCalledWith('proximos_cumpleanos_mis_personas', { p_dias: 30 })
    expect(c.from).not.toHaveBeenCalled()
  })

  it('también consulta sin grupos actuales (solo grupos anteriores, o quien lidera)', async () => {
    const c = cliente()

    await expect(cargar(c, { grupos: [] })).resolves.toHaveLength(3)
    expect(c.rpc).toHaveBeenCalledWith('proximos_cumpleanos_mis_personas', { p_dias: 30 })
  })

  it('una persona repetida sale una vez, como actual', async () => {
    const c = cliente(ok([fila('u-3', 'Luis', 'Torres', 'Jóvenes', '2026-12-10', false), fila('u-3', 'Luis', 'Torres', 'Matrimonios', '2026-12-10')]))

    await expect(cargar(c)).resolves.toEqual([
      { id: 'u-3', nombre: 'Luis Torres', fecha: '2026-12-10', contexto: 'Matrimonios', tipo: 'grupo_vida', actual: true },
    ])
  })

  it('nunca lista a la persona ni filas incompletas; un tipo desconocido queda sin etiqueta', async () => {
    const c = cliente(
      ok([
        fila('u-1', 'Carlos', 'Mendoza', 'X', '2026-11-12'),
        { ...fila('u-4', 'Rosa', 'Díaz', '', '2026-11-20'), contexto: null, tipo: 'otro' },
        { ...fila('u-5', 'José', 'Rivas', 'X', '2026-11-21'), proxima: null },
        { ...fila('u-6', 'Marta', 'Gil', 'X', '2026-11-22'), usuario_id: null },
        null,
      ]),
    )

    await expect(cargar(c)).resolves.toEqual([{ id: 'u-4', nombre: 'Rosa Díaz', fecha: '2026-11-20', contexto: null, tipo: null, actual: true }])
  })

  it('estudiantes y voluntarios llegan con su tipo y su grupo o equipo (ninos-estudiantes-rol S6)', async () => {
    const c = cliente(
      ok([
        { ...fila('u-4', 'Sofía', 'Gil', 'Transit 1er año', '2026-11-12'), tipo: 'estudiante' },
        { ...fila('u-5', 'Mario', 'Paz', 'Alabanza', '2026-11-13'), tipo: 'voluntario' },
      ]),
    )

    await expect(cargar(c)).resolves.toEqual([
      { id: 'u-4', nombre: 'Sofía Gil', fecha: '2026-11-12', contexto: 'Transit 1er año', tipo: 'estudiante', actual: true },
      { id: 'u-5', nombre: 'Mario Paz', fecha: '2026-11-13', contexto: 'Alabanza', tipo: 'voluntario', actual: true },
    ])
  })

  it('quien llega por varios tipos sale una vez: Grupo de Vida, luego estudiante, luego voluntario', async () => {
    const c = cliente(
      ok([
        { ...fila('u-4', 'Sofía', 'Gil', 'Alabanza', '2026-11-12'), tipo: 'voluntario' },
        { ...fila('u-4', 'Sofía', 'Gil', 'Transit 1er año', '2026-11-12'), tipo: 'estudiante' },
        { ...fila('u-5', 'Mario', 'Paz', 'Alabanza', '2026-11-13'), tipo: 'voluntario' },
        fila('u-5', 'Mario', 'Paz', 'Matrimonios', '2026-11-13'),
        { ...fila('u-6', 'Rosa', 'Díaz', 'Alabanza', '2026-11-14'), tipo: 'voluntario' },
        fila('u-6', 'Rosa', 'Díaz', 'Jóvenes', '2026-11-14', false),
      ]),
    )

    await expect(cargar(c)).resolves.toEqual([
      { id: 'u-4', nombre: 'Sofía Gil', fecha: '2026-11-12', contexto: 'Transit 1er año', tipo: 'estudiante', actual: true },
      { id: 'u-5', nombre: 'Mario Paz', fecha: '2026-11-13', contexto: 'Matrimonios', tipo: 'grupo_vida', actual: true },
      // A past Grupo de Vida gives way to where the person is now.
      { id: 'u-6', nombre: 'Rosa Díaz', fecha: '2026-11-14', contexto: 'Alabanza', tipo: 'voluntario', actual: true },
    ])
  })

  it('si la RPC falla o lanza queda vacía y lo registra', async () => {
    await expect(cargar(cliente(fallo('permission denied')))).resolves.toEqual([])
    expect(consola).toHaveBeenCalled()

    const lanza = cliente()
    lanza.rpc.mockRejectedValue(new Error('red caída'))
    await expect(cargar(lanza)).resolves.toEqual([])
  })
})

describe('unirCumpleanos', () => {
  const c = (id: string, nombre: string, fecha: string, contexto: string | null, actual = true, tipo: Cumpleanos['tipo'] = 'grupo_vida'): Cumpleanos => ({
    id,
    nombre,
    fecha,
    contexto,
    tipo,
    actual,
  })

  it('junta las listas sin repetir personas, ordenadas por fecha y nombre (la primera fuente gana)', () => {
    const delTablero = [c('u-3', 'Luis Torres', '2026-11-12', 'Hombres +36'), c('u-8', 'Zoe Mora', '2026-11-11', 'Hombres +36')]
    const deGrupos = [c('u-3', 'Luis Torres', '2026-11-12', 'Matrimonios'), c('u-2', 'Ana Pérez', '2026-11-11', 'Matrimonios')]

    expect(unirCumpleanos(delTablero, deGrupos)).toEqual([
      c('u-2', 'Ana Pérez', '2026-11-11', 'Matrimonios'),
      c('u-8', 'Zoe Mora', '2026-11-11', 'Hombres +36'),
      c('u-3', 'Luis Torres', '2026-11-12', 'Hombres +36'),
    ])
  })

  it('prefiere a la persona como actual aunque la otra fuente llegue primero', () => {
    const anterior = c('u-3', 'Luis Torres', '2026-11-12', 'Jóvenes', false)
    const actual = c('u-3', 'Luis Torres', '2026-11-12', 'Matrimonios', true)

    expect(unirCumpleanos([anterior], [actual])).toEqual([actual])
    expect(unirCumpleanos([actual], [anterior])).toEqual([actual])
  })
})

describe('etiquetaCumpleanos', () => {
  it('Grupo de Vida, anterior cuando el grupo ya pasó, y nada sin tipo', () => {
    const base: Cumpleanos = { id: 'u-1', nombre: 'Ana', fecha: '2026-11-10', contexto: null, tipo: 'grupo_vida', actual: true }

    expect(etiquetaCumpleanos(base)).toBe('Grupo de Vida')
    expect(etiquetaCumpleanos({ ...base, actual: false })).toBe('Grupo de Vida · anterior')
    expect(etiquetaCumpleanos({ ...base, tipo: null })).toBeNull()
  })

  it('Estudiante y Voluntario (ninos-estudiantes-rol S6)', () => {
    const base: Cumpleanos = { id: 'u-1', nombre: 'Ana', fecha: '2026-11-10', contexto: null, tipo: 'estudiante', actual: true }

    expect(etiquetaCumpleanos(base)).toBe('Estudiante')
    expect(etiquetaCumpleanos({ ...base, tipo: 'voluntario' })).toBe('Voluntario')
  })
})

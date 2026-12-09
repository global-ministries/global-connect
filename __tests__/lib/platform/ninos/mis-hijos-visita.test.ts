/**
 * The parent's active visit with the pickup code (odd/tasks/mis-hijos-unificado.md
 * T4, S5) and «Tu hijo está en este salón» (S7): mis_hijos_visita_activa() and
 * ninos_mis_hijos_en_salon() (20261208240000) read with the caller's session.
 * A 42501 (minor, no person) is "nothing to show"; other failures are logged.
 */
import {
  codigoDeletreado,
  leerMisHijosEnSalon,
  leerVisitasActivas,
  parseVisitasActivas,
  textoEstadoVisita,
} from '@/lib/platform/ninos/mis-hijos-visita'

const FILA = { nino_id: 'n-1', nombre: 'Luis', salon: 'Preescolar II', entrada_at: '2026-12-06T13:05:00Z', estado: 'en_salon', codigo: '7301' }

type Respuesta = { data: unknown; error: { code?: string; message?: string } | null }
const cliente = (r: Respuesta | Error) => ({ rpc: jest.fn(() => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r))) })

let consola: jest.SpyInstance
beforeEach(() => {
  consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => consola.mockRestore())

describe('parseVisitasActivas', () => {
  it('lee cada visita activa', () => {
    expect(parseVisitasActivas([FILA])).toEqual([
      { ninoId: 'n-1', nombre: 'Luis', salon: 'Preescolar II', entradaAt: '2026-12-06T13:05:00Z', estado: 'en_salon', codigo: '7301' },
    ])
  })

  it('descarta filas sin niño o sin código y lo que no es una lista', () => {
    expect(parseVisitasActivas([{ ...FILA, nino_id: null }, { ...FILA, codigo: null }, 'x'])).toEqual([])
    expect(parseVisitasActivas(null)).toEqual([])
    expect(parseVisitasActivas({})).toEqual([])
  })
})

describe('leerVisitasActivas', () => {
  it('llama al RPC con la sesión y devuelve las visitas', async () => {
    const c = cliente({ data: [FILA], error: null })
    await expect(leerVisitasActivas(c as never)).resolves.toHaveLength(1)
    expect(c.rpc).toHaveBeenCalledWith('mis_hijos_visita_activa')
  })

  it('un 42501 (menor o sin persona) es una lista vacía, sin registrar error', async () => {
    await expect(leerVisitasActivas(cliente({ data: null, error: { code: '42501', message: 'sin_autoridad' } }) as never)).resolves.toEqual([])
    expect(consola).not.toHaveBeenCalled()
  })

  it('otro error o una excepción es null (no se sabe), y se registra', async () => {
    await expect(leerVisitasActivas(cliente({ data: null, error: { code: '42883', message: 'no existe' } }) as never)).resolves.toBeNull()
    await expect(leerVisitasActivas(cliente(new Error('red caída')) as never)).resolves.toBeNull()
    expect(consola).toHaveBeenCalledTimes(2)
  })
})

describe('leerMisHijosEnSalon', () => {
  it('pide los hijos propios en ese salón y fecha', async () => {
    const c = cliente({ data: [{ nino_id: 'n-1' }, { nino_id: 'n-2' }, { otro: 1 }], error: null })
    const ids = await leerMisHijosEnSalon(c as never, 's-1', '2026-12-06')
    expect(c.rpc).toHaveBeenCalledWith('ninos_mis_hijos_en_salon', { p_salon: 's-1', p_fecha: '2026-12-06' })
    expect([...ids]).toEqual(['n-1', 'n-2'])
  })

  it('cualquier falla es "ninguno"; solo el 42501 no se registra', async () => {
    await expect(leerMisHijosEnSalon(cliente({ data: null, error: { code: '42501' } }) as never, 's-1', '2026-12-06')).resolves.toEqual(new Set())
    expect(consola).not.toHaveBeenCalled()
    await expect(leerMisHijosEnSalon(cliente({ data: null, error: { code: '42883' } }) as never, 's-1', '2026-12-06')).resolves.toEqual(new Set())
    await expect(leerMisHijosEnSalon(cliente(new Error('red caída')) as never, 's-1', '2026-12-06')).resolves.toEqual(new Set())
    expect(consola).toHaveBeenCalledTimes(2)
  })
})

describe('textos', () => {
  it('el código se deletrea para el lector de pantalla', () => {
    expect(codigoDeletreado('7301')).toBe('7 3 0 1')
  })

  it('el estado en palabras', () => {
    expect(textoEstadoVisita('en_salon')).toBe('En el salón')
    expect(textoEstadoVisita('otro')).toBe('')
  })
})

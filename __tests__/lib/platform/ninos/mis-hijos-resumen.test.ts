/**
 * The unified children summary (odd/tasks/mis-hijos-unificado.md T2, S1, S2;
 * contract L3): mis_hijos_resumen() parsed into the answer and the linked
 * children. A 42501 (minor, no person) or any other failure is "nothing to
 * show": null, never a throw.
 */
import { hijosVinculados, leerResumenMisHijos, parseResumenMisHijos } from '@/lib/platform/ninos/mis-hijos-resumen'

const HIJO = { id: 'h-1', nombre: 'Sofía', apellido: 'Pérez', en_ninos: true, en_estudiantes: false }

describe('parseResumenMisHijos', () => {
  it('lee la respuesta y los hijos', () => {
    expect(
      parseResumenMisHijos({
        respuesta: 'si',
        hijos: [HIJO, { id: 'h-2', nombre: 'Mateo', apellido: 'Pérez', en_ninos: false, en_estudiantes: true }],
      }),
    ).toEqual({
      respuesta: 'si',
      hijos: [
        { id: 'h-1', nombre: 'Sofía', apellido: 'Pérez', enNinos: true, enEstudiantes: false },
        { id: 'h-2', nombre: 'Mateo', apellido: 'Pérez', enNinos: false, enEstudiantes: true },
      ],
    })
  })

  it('sin responder es null; una respuesta desconocida también', () => {
    expect(parseResumenMisHijos({ respuesta: null, hijos: [] })).toEqual({ respuesta: null, hijos: [] })
    expect(parseResumenMisHijos({ respuesta: 'tal vez', hijos: [] })).toEqual({ respuesta: null, hijos: [] })
  })

  it('descarta hijos sin id y no inventa ambientes', () => {
    expect(parseResumenMisHijos({ respuesta: 'no', hijos: [{ nombre: 'X' }, { id: 'h-3' }, 'basura'] })).toEqual({
      respuesta: 'no',
      hijos: [{ id: 'h-3', nombre: '', apellido: '', enNinos: false, enEstudiantes: false }],
    })
  })

  it('lo que no es el objeto del contrato es null', () => {
    expect(parseResumenMisHijos(null)).toBeNull()
    expect(parseResumenMisHijos([])).toBeNull()
    expect(parseResumenMisHijos('si')).toBeNull()
  })
})

describe('hijosVinculados', () => {
  it('cuenta solo los hijos que asisten a Niños o Estudiantes (L3)', () => {
    const resumen = parseResumenMisHijos({
      respuesta: null,
      hijos: [HIJO, { id: 'h-2', en_ninos: false, en_estudiantes: false }, { id: 'h-3', en_ninos: false, en_estudiantes: true }],
    })
    expect(hijosVinculados(resumen).map((h) => h.id)).toEqual(['h-1', 'h-3'])
    expect(hijosVinculados(null)).toEqual([])
  })
})

describe('leerResumenMisHijos', () => {
  let consola: jest.SpyInstance
  beforeEach(() => {
    consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => consola.mockRestore())

  type Respuesta = { data: unknown; error: { code?: string; message?: string } | null }
  const cliente = (r: Respuesta | Error) => ({ rpc: jest.fn(() => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r))) })

  it('llama al RPC con la sesión y devuelve el resumen', async () => {
    const c = cliente({ data: { respuesta: null, hijos: [HIJO] }, error: null })
    await expect(leerResumenMisHijos(c)).resolves.toEqual({
      respuesta: null,
      hijos: [{ id: 'h-1', nombre: 'Sofía', apellido: 'Pérez', enNinos: true, enEstudiantes: false }],
    })
    expect(c.rpc).toHaveBeenCalledWith('mis_hijos_resumen')
  })

  it('un 42501 (menor o sin persona) es nada que mostrar, sin registrar error', async () => {
    await expect(leerResumenMisHijos(cliente({ data: null, error: { code: '42501', message: 'sin_autoridad' } }))).resolves.toBeNull()
    expect(consola).not.toHaveBeenCalled()
  })

  it('otro error o una excepción también es null, y se registra', async () => {
    await expect(leerResumenMisHijos(cliente({ data: null, error: { code: '42883', message: 'no existe' } }))).resolves.toBeNull()
    await expect(leerResumenMisHijos(cliente(new Error('red caída')))).resolves.toBeNull()
    expect(consola).toHaveBeenCalledTimes(2)
  })
})

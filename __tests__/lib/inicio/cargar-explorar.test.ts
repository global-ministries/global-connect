/**
 * What the «Grupo de Vida» and «Quiero servir» tiles of Explorar need
 * (odd/tasks/recien-llegados.md T3; S1, S5), read only for the tiles present:
 * the person's open interest and the Corto Plazo talleres; their open
 * «Quiero servir» request and the áreas to pick. Each read degrades on its own.
 */
const cargarTalleresCortoPlazo = jest.fn()
jest.mock('@/lib/platform/interes/corto-plazo', () => ({ cargarTalleresCortoPlazo: (...a: unknown[]) => cargarTalleresCortoPlazo(...a) }))

import { cargarExplorar } from '@/lib/inicio/cargar-explorar'

type Resultado = { data: unknown; error: { message: string } | null }

function cliente(rpcs: Record<string, Resultado>) {
  return { rpc: jest.fn(async (nombre: string) => rpcs[nombre] ?? { data: null, error: { message: 'desconocida' } }) }
}

const ok = (data: unknown): Resultado => ({ data, error: null })
const MIO = { id: 'i-1', dia_preferido: 'Martes', zona: null, estado: 'abierto', created_at: '2026-12-08T10:00:00Z' }
const AREAS = [{ id: 'a-1', nombre: 'Producción', destino: 'dps', destino_nombre: 'DPS' }]
const TALLER = { id: 't-1', slug: 'parejas', nombre: 'Parejas', abierto: true }

let consola: jest.SpyInstance
beforeEach(() => {
  cargarTalleresCortoPlazo.mockReset()
  consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => consola.mockRestore())

describe('cargarExplorar', () => {
  it('Grupo de Vida: the open interest and the Corto Plazo talleres', async () => {
    cargarTalleresCortoPlazo.mockResolvedValue([TALLER])
    const c = cliente({ interes_grupo_vida_mio: ok(MIO) })
    await expect(cargarExplorar(c as never, ['talleres', 'grupo-vida'])).resolves.toEqual({
      grupoVida: { mio: { id: 'i-1', diaPreferido: 'Martes', zona: null, estado: 'abierto', creadoAt: '2026-12-08T10:00:00Z' }, cortoPlazo: [TALLER] },
      servir: null,
    })
    expect(c.rpc.mock.calls.map(([n]) => n)).toEqual(['interes_grupo_vida_mio'])
  })

  it('Quiero servir: the open request and the áreas', async () => {
    const c = cliente({ interes_servir_mio: ok(null), interes_servir_areas: ok(AREAS) })
    await expect(cargarExplorar(c as never, ['talleres', 'servir'])).resolves.toEqual({
      grupoVida: null,
      servir: { mia: null, areas: [{ id: 'a-1', nombre: 'Producción', destino: 'dps', destinoNombre: 'DPS' }] },
    })
    expect(cargarTalleresCortoPlazo).not.toHaveBeenCalled()
  })

  it('reads nothing for Talleres alone or for Quiero servir that goes to Próximo Paso', async () => {
    const c = cliente({})
    await expect(cargarExplorar(c as never, ['talleres', 'servir-proximo-paso'])).resolves.toEqual({ grupoVida: null, servir: null })
    expect(c.rpc).not.toHaveBeenCalled()
    expect(cargarTalleresCortoPlazo).not.toHaveBeenCalled()
  })

  it('each read degrades on its own', async () => {
    cargarTalleresCortoPlazo.mockRejectedValue(new Error('caído'))
    const c = cliente({ interes_grupo_vida_mio: { data: null, error: { message: 'boom' } }, interes_servir_mio: ok(null), interes_servir_areas: { data: null, error: { message: 'boom' } } })
    await expect(cargarExplorar(c as never, ['talleres', 'grupo-vida', 'servir'])).resolves.toEqual({
      grupoVida: { mio: null, cortoPlazo: [] },
      servir: { mia: null, areas: [] },
    })
  })
})

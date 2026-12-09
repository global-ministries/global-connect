/**
 * A person's own Grupos de Vida (odd/tasks/guardian-unico.md, S8): their
 * grupo_miembros rows split into the current groups and the earlier ones,
 * their history.
 */
import { aMisGruposVida, esLiderDeGrupoActual, lideraGrupoActual, tieneRolLiderazgoGruposVida } from '@/lib/navegacion/grupos-vida'

const HOY = '2026-12-08'

const temporada2026 = { nombre: 'Temporada 2026-2', fecha_inicio: '2026-09-01', fecha_fin: '2027-01-31' }
const temporadaPasada = { nombre: 'Temporada 2026-1', fecha_inicio: '2026-02-01', fecha_fin: '2026-07-31' }

const fila = (cambios: Record<string, unknown> = {}, grupo: Record<string, unknown> = {}) => ({
  rol: 'Miembro',
  estado: 'activo',
  fecha_asignacion: '2026-09-10T12:00:00+00:00',
  fecha_salida: null,
  ...cambios,
  grupo: { id: 'g-1', nombre: 'Jóvenes Norte', activo: true, eliminado: false, temporada: temporada2026, ...grupo },
})

describe('aMisGruposVida', () => {
  it('an active row in an active group of a running temporada is current, with its temporada and dates', () => {
    expect(aMisGruposVida([fila()], HOY)).toEqual([
      {
        id: 'g-1',
        nombre: 'Jóvenes Norte',
        rol: 'Miembro',
        temporada: 'Temporada 2026-2',
        temporadaInicio: '2026-09-01',
        temporadaFin: '2027-01-31',
        desde: '2026-09-10',
        hasta: null,
        actual: true,
      },
    ])
  })

  it.each([
    ['fecha_salida is set', fila({ fecha_salida: '2026-10-01T00:00:00+00:00' })],
    ['the row estado is not activo', fila({ estado: 'inactivo' })],
    ['the group is inactive', fila({}, { activo: false })],
    ['the temporada ended', fila({}, { temporada: temporadaPasada })],
  ])('a row is earlier (history) when %s', (_caso, entrada) => {
    expect(aMisGruposVida([entrada], HOY)).toEqual([expect.objectContaining({ id: 'g-1', actual: false })])
  })

  it('a null estado counts as activo, as the rest of the schema reads it', () => {
    expect(aMisGruposVida([fila({ estado: null })], HOY)[0].actual).toBe(true)
  })

  it('the temporada ending today is still current', () => {
    expect(aMisGruposVida([fila({}, { temporada: { ...temporada2026, fecha_fin: HOY } })], HOY)[0].actual).toBe(true)
  })

  it('leaves out deleted groups and rows whose group it cannot read', () => {
    expect(aMisGruposVida([fila({}, { eliminado: true }), { ...fila(), grupo: null }], HOY)).toEqual([])
  })

  it('keeps the leaving date of an earlier row', () => {
    expect(aMisGruposVida([fila({ fecha_salida: '2026-10-01T00:00:00+00:00' })], HOY)[0].hasta).toBe('2026-10-01')
  })

  it('reads a group without a temporada and tolerates what is not a list', () => {
    expect(aMisGruposVida([fila({}, { temporada: null })], HOY)[0]).toEqual(
      expect.objectContaining({ temporada: null, temporadaInicio: null, temporadaFin: null, actual: true }),
    )
    expect(aMisGruposVida(null, HOY)).toEqual([])
  })

  it('lists the current groups by name, then the earlier ones, most recent first', () => {
    const grupos = aMisGruposVida(
      [
        fila({}, { id: 'g-viejo', nombre: 'Matrimonios', activo: false, temporada: { ...temporadaPasada, fecha_fin: '2025-12-15' } }),
        fila({}, { id: 'g-b', nombre: 'Varones' }),
        fila({}, { id: 'g-reciente', nombre: 'Adultos', temporada: temporadaPasada }),
        fila({}, { id: 'g-a', nombre: 'Alabanza' }),
      ],
      HOY,
    )
    expect(grupos.map((g) => g.id)).toEqual(['g-a', 'g-b', 'g-reciente', 'g-viejo'])
  })
})

describe('lideraGrupoActual', () => {
  it('is true only for a Líder or Colíder of a current group', () => {
    expect(lideraGrupoActual(aMisGruposVida([fila({ rol: 'Colíder' })], HOY))).toBe(true)
    expect(lideraGrupoActual(aMisGruposVida([fila({ rol: 'Líder' })], HOY))).toBe(true)
    expect(lideraGrupoActual(aMisGruposVida([fila()], HOY))).toBe(false)
    expect(lideraGrupoActual(aMisGruposVida([fila({ rol: 'Colíder' }, { activo: false })], HOY))).toBe(false)
  })
})

describe('tieneRolLiderazgoGruposVida', () => {
  it.each(['admin', 'pastor', 'director-general', 'director-etapa', 'lider'])('%s leads or directs', (rol) => {
    expect(tieneRolLiderazgoGruposVida(['miembro', rol])).toBe(true)
  })

  it('a member does not', () => {
    expect(tieneRolLiderazgoGruposVida(['miembro'])).toBe(false)
    expect(tieneRolLiderazgoGruposVida([])).toBe(false)
  })
})

// odd/tasks/gdv-lider-miembro.md, S1 and decision D1: only the Líder of a current group leads; the Colíder stays read-only.
describe('esLiderDeGrupoActual', () => {
  const grupo = (rol: string, actual = true) => ({ ...aMisGruposVida([fila({ rol })], HOY)[0], actual })

  it('the Líder of a current group', () => {
    expect(esLiderDeGrupoActual([grupo('Miembro'), grupo('Líder')])).toBe(true)
  })

  it('not the Colíder nor the Miembro, nor the Líder of a past group', () => {
    expect(esLiderDeGrupoActual([grupo('Colíder'), grupo('Miembro'), grupo('Líder', false)])).toBe(false)
    expect(esLiderDeGrupoActual([])).toBe(false)
  })

  it('lideraGrupoActual keeps the Colíder (the list page reads it)', () => {
    expect(lideraGrupoActual([grupo('Colíder')])).toBe(true)
  })
})

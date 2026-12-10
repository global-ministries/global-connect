/**
 * Interés en Grupo de Vida (odd/tasks/recien-llegados.md T3, T4; S1, S3, S4):
 * the readers of interes_grupo_vida_mio, interes_grupo_vida_listado and
 * interes_grupo_vida_metrica (supabase/migrations/20261208370000) and the
 * funnel status of one interested person.
 */
import {
  DIAS_SEMANA,
  estadoEmbudo,
  leerInteresGrupoVidaMio,
  leerListadoInteresGrupoVida,
  leerMetricaEmbudo,
} from '@/lib/platform/interes/grupo-vida'

const ID = 'a0000000-0000-4000-8000-000000000001'
const USUARIO = 'a0000000-0000-4000-8000-000000000002'

describe('DIAS_SEMANA', () => {
  it('are the enum_dia_semana names the RPC accepts, Monday first', () => {
    expect(DIAS_SEMANA).toEqual(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'])
  })
})

describe('leerInteresGrupoVidaMio', () => {
  it('reads the open interest', () => {
    expect(
      leerInteresGrupoVidaMio({ id: ID, dia_preferido: 'Martes', zona: 'Zona Este', estado: 'abierto', created_at: '2026-12-08T14:00:00+00:00' }),
    ).toEqual({ id: ID, diaPreferido: 'Martes', zona: 'Zona Este', estado: 'abierto', creadoAt: '2026-12-08T14:00:00+00:00' })
  })

  it('reads optional preferences as null', () => {
    expect(leerInteresGrupoVidaMio({ id: ID, dia_preferido: null, zona: null, estado: 'abierto', created_at: '2026-12-08T14:00:00+00:00' })).toMatchObject({
      diaPreferido: null,
      zona: null,
    })
  })

  it.each([[null], [undefined], ['x'], [{ id: 3 }], [{ id: ID, estado: 'raro', created_at: 'x' }]])('%p is no open interest', (raw) => {
    expect(leerInteresGrupoVidaMio(raw)).toBeNull()
  })
})

const FILA = {
  id: ID,
  usuario_id: USUARIO,
  nombre: 'Ana',
  apellido: 'Pérez',
  telefono: '04141234567',
  email: 'ana@example.com',
  dia_preferido: 'Jueves',
  zona: 'Cabudare',
  campus_id: 'c-1',
  created_at: '2026-12-01T10:00:00+00:00',
  estado: 'abierto',
  inicio_corto_plazo: true,
  entro_grupo_vida: false,
}

describe('leerListadoInteresGrupoVida', () => {
  it('reads each row with contact, preferences, estado and funnel', () => {
    expect(leerListadoInteresGrupoVida([FILA])).toEqual([
      {
        id: ID,
        usuarioId: USUARIO,
        nombre: 'Ana',
        apellido: 'Pérez',
        telefono: '04141234567',
        email: 'ana@example.com',
        diaPreferido: 'Jueves',
        zona: 'Cabudare',
        campusId: 'c-1',
        creadoAt: '2026-12-01T10:00:00+00:00',
        estado: 'abierto',
        inicioCortoPlazo: true,
        entroGrupoVida: false,
      },
    ])
  })

  it('skips malformed rows and reads a non-list as empty', () => {
    expect(leerListadoInteresGrupoVida([{ id: 1 }, 'x', FILA]).map((f) => f.id)).toEqual([ID])
    expect(leerListadoInteresGrupoVida(null)).toEqual([])
  })
})

describe('estadoEmbudo', () => {
  const fila = leerListadoInteresGrupoVida([FILA])[0]
  it('entered a Grupo de Vida wins over Corto Plazo', () => {
    expect(estadoEmbudo({ ...fila, inicioCortoPlazo: true, entroGrupoVida: true })).toBe('grupo-vida')
  })
  it('started Corto Plazo', () => {
    expect(estadoEmbudo({ ...fila, inicioCortoPlazo: true, entroGrupoVida: false })).toBe('corto-plazo')
  })
  it('neither is sin acción', () => {
    expect(estadoEmbudo({ ...fila, inicioCortoPlazo: false, entroGrupoVida: false })).toBe('sin-accion')
  })
})

describe('leerMetricaEmbudo', () => {
  it('reads the totals and the weeks, newest first as the RPC sends them', () => {
    expect(
      leerMetricaEmbudo({
        totales: { interesados: 5, iniciaron_corto_plazo: 2, entraron_grupo_vida: 1, sin_accion: 3 },
        por_semana: [
          { semana: '2026-12-07', interesados: 3, iniciaron_corto_plazo: 1, entraron_grupo_vida: 0, sin_accion: 2 },
          { semana: '2026-11-30', interesados: 2, iniciaron_corto_plazo: 1, entraron_grupo_vida: 1, sin_accion: 1 },
        ],
      }),
    ).toEqual({
      totales: { interesados: 5, iniciaronCortoPlazo: 2, entraronGrupoVida: 1, sinAccion: 3 },
      porSemana: [
        { semana: '2026-12-07', interesados: 3, iniciaronCortoPlazo: 1, entraronGrupoVida: 0, sinAccion: 2 },
        { semana: '2026-11-30', interesados: 2, iniciaronCortoPlazo: 1, entraronGrupoVida: 1, sinAccion: 1 },
      ],
    })
  })

  it('reads an empty scope', () => {
    expect(leerMetricaEmbudo({ totales: { interesados: 0, iniciaron_corto_plazo: 0, entraron_grupo_vida: 0, sin_accion: 0 }, por_semana: [] })).toEqual({
      totales: { interesados: 0, iniciaronCortoPlazo: 0, entraronGrupoVida: 0, sinAccion: 0 },
      porSemana: [],
    })
  })

  it.each([[null], [[]], [{ por_semana: [] }], [{ totales: { interesados: 'x' }, por_semana: [] }]])('%p is unreadable', (raw) => {
    expect(leerMetricaEmbudo(raw)).toBeNull()
  })
})

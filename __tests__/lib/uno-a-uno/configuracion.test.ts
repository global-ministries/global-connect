/**
 * T13d-1 (odd/tasks/uno-a-uno.md) — the admin's configuration of the 1:1
 * (20261201110000_uno_a_uno_configuracion.sql): the expected days for
 * everybody and per dirección (S13.16), the caller's expected days, the
 * pastors and a pastor's direct line with its origin (S13.20).
 */

import {
  DIAS_ESPERADOS,
  parsearConfiguracion,
  parsearDiasEsperados,
  parsearLineaPastor,
  parsearPastores,
} from '@/lib/uno-a-uno/configuracion'

describe('parsearConfiguracion (uno_a_uno_config_leer)', () => {
  it('types the general value and every dirección with its own value or null', () => {
    expect(
      parsearConfiguracion({
        dias: 45,
        direcciones: [
          { direccion_id: 'd-exp', direccion: 'Experiencia', dias: 21 },
          { direccion_id: 'd-gdv', direccion: 'Grupos de Vida', dias: null },
        ],
      }),
    ).toEqual({
      dias: 45,
      direcciones: [
        { direccionId: 'd-exp', direccion: 'Experiencia', dias: 21 },
        { direccionId: 'd-gdv', direccion: 'Grupos de Vida', dias: null },
      ],
    })
  })

  it('drops malformed direcciones and reads a malformed dirección value as «uses the general»', () => {
    expect(
      parsearConfiguracion({
        dias: 30,
        direcciones: ['basura', { direccion: 'sin id' }, { direccion_id: 'd-1' }, { direccion_id: 'd-2', direccion: 'B', dias: '9' }],
      })?.direcciones,
    ).toEqual([{ direccionId: 'd-2', direccion: 'B', dias: null }])
  })

  it('defaults a missing or malformed general value to 30 and missing direcciones to none', () => {
    expect(parsearConfiguracion({ dias: 'x' })).toEqual({ dias: 30, direcciones: [] })
    expect(parsearConfiguracion({ dias: 7.5, direcciones: 'no' })).toEqual({ dias: 30, direcciones: [] })
  })

  it.each([[null], [undefined], ['texto'], [[1, 2]]])('returns null for %p (no session or garbage)', (data) => {
    expect(parsearConfiguracion(data)).toBeNull()
  })

  it('exposes the limits of the database', () => {
    expect(DIAS_ESPERADOS).toEqual({ minimo: 7, maximo: 365, porDefecto: 30 })
  })
})

describe('parsearDiasEsperados (mis_dias_esperados)', () => {
  it('reads the caller\'s expected days', () => {
    expect(parsearDiasEsperados(14)).toBe(14)
  })

  it.each([[null], [undefined], ['30'], [0], [12.5]])('defaults %p to 30', (data) => {
    expect(parsearDiasEsperados(data)).toBe(30)
  })
})

describe('parsearPastores (uno_a_uno_pastores)', () => {
  it('types each pastor and drops rows without id or name', () => {
    expect(
      parsearPastores([
        { usuario_id: 'p-1', nombre: 'Carlos', apellido: 'Díaz' },
        { usuario_id: 'p-2', nombre: 'Elena', apellido: null },
        { usuario_id: null, nombre: 'X' },
        { usuario_id: 'p-3' },
      ]),
    ).toEqual([
      { id: 'p-1', nombre: 'Carlos', apellido: 'Díaz' },
      { id: 'p-2', nombre: 'Elena', apellido: null },
    ])
  })

  it('returns an empty list for null', () => {
    expect(parsearPastores(null)).toEqual([])
  })
})

describe('parsearLineaPastor (uno_a_uno_linea_pastor_leer)', () => {
  it('types each person with their context, origin and whether they are included, removed people too', () => {
    expect(
      parsearLineaPastor([
        { persona_id: 'x-1', nombre: 'Ana', apellido: 'Pérez', contexto: 'Director: Experiencia', origen: 'defecto', incluido: true },
        { persona_id: 'x-2', nombre: 'Beto', apellido: null, contexto: null, origen: 'agregado', incluido: true },
        { persona_id: 'x-3', nombre: 'Clara', apellido: 'Ruiz', contexto: 'Director general: Adultos', origen: 'defecto', incluido: false },
      ]),
    ).toEqual([
      { personaId: 'x-1', nombre: 'Ana', apellido: 'Pérez', contexto: 'Director: Experiencia', origen: 'defecto', incluido: true },
      { personaId: 'x-2', nombre: 'Beto', apellido: null, contexto: null, origen: 'agregado', incluido: true },
      { personaId: 'x-3', nombre: 'Clara', apellido: 'Ruiz', contexto: 'Director general: Adultos', origen: 'defecto', incluido: false },
    ])
  })

  it('drops rows without id or name, with an unknown origin or without a boolean incluido', () => {
    expect(
      parsearLineaPastor([
        { persona_id: null, nombre: 'A', origen: 'defecto', incluido: true },
        { persona_id: 'x', origen: 'defecto', incluido: true },
        { persona_id: 'x', nombre: 'A', origen: 'otro', incluido: true },
        { persona_id: 'x', nombre: 'A', origen: 'defecto', incluido: 'true' },
      ]),
    ).toEqual([])
    expect(parsearLineaPastor(undefined)).toEqual([])
  })
})

/**
 * T4 (odd/tasks/uno-a-uno.md) — pure view helpers for "Mis 1 a 1": parsing
 * mis_uno_a_uno() rows, splitting them into sections and building the
 * dirigido picker (couples shown once). T7: the celebración and the
 * supervision rows (uno_a_uno_supervision, uno_a_uno_supervision_lideres).
 * T9: each leader's places in the Dream Team tree (`ubicaciones`, S9.3).
 */

import {
  agruparUnoAUno,
  nombresDe,
  opcionesDirigidos,
  parsearLideresSupervision,
  parsearMisLideres,
  parsearSupervision,
  parsearUnoAUno,
  vistaUnoAUno,
} from '@/lib/uno-a-uno/vista'

function fila(over: Record<string, unknown>) {
  return {
    id: 'u-1',
    estado: 'agendado',
    fecha_hora: '2026-10-20T14:00:00Z',
    lugar: null,
    mi_lado: 'lider',
    lideres: [{ id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }],
    dirigidos: [{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }],
    resumen: null,
    nota_privada: null,
    motivo_cancelacion: null,
    realizado_en: null,
    cancelado_en: null,
    celebracion: null,
    ...over,
  }
}

describe('parsearUnoAUno', () => {
  it('keeps the well-formed people and drops malformed jsonb entries', () => {
    const [u] = parsearUnoAUno([
      fila({ dirigidos: [{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }, 'basura', { nombre: 'sin id' }] }),
    ])
    expect(u.dirigidos).toEqual([{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }])
    expect(u.miLado).toBe('lider')
  })

  it('drops rows with an unknown estado or lado', () => {
    expect(parsearUnoAUno([fila({ estado: 'raro' }), fila({ mi_lado: 'otro' })])).toEqual([])
  })

  it('returns an empty list for null', () => {
    expect(parsearUnoAUno(null)).toEqual([])
  })

  // S7.3: the celebración as mis_uno_a_uno sends it (leader side only).
  it('reads the celebración', () => {
    const [u] = parsearUnoAUno([fila({ estado: 'realizado', mi_lado: 'lider', celebracion: 'Se bautizó' })])
    expect(u.celebracion).toBe('Se bautizó')
  })

  it('leaves the celebración null when there is none', () => {
    expect(parsearUnoAUno([fila({})])[0].celebracion).toBeNull()
  })
})

function filaSupervision(over: Record<string, unknown>) {
  return {
    id: 's-1',
    estado: 'realizado',
    fecha_hora: '2026-10-10T14:00:00Z',
    lugar: 'Café Centro',
    lideres: [{ id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }],
    dirigidos: [{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }],
    resumen: 'Hablamos de su familia.',
    celebracion: 'Se bautizó',
    motivo_cancelacion: null,
    realizado_en: '2026-10-10T15:00:00Z',
    cancelado_en: null,
    ...over,
  }
}

// S7.2: who with whom, date, place, estado, resumen, celebración, motivo; never the private note.
describe('parsearSupervision', () => {
  it('types every visible field', () => {
    expect(parsearSupervision([filaSupervision({})])).toEqual([
      {
        id: 's-1',
        estado: 'realizado',
        fechaHora: '2026-10-10T14:00:00Z',
        lugar: 'Café Centro',
        lideres: [{ id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }],
        dirigidos: [{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }],
        resumen: 'Hablamos de su familia.',
        celebracion: 'Se bautizó',
        motivoCancelacion: null,
      },
    ])
  })

  it('never carries a nota_privada, even if a row had one', () => {
    const [u] = parsearSupervision([filaSupervision({ nota_privada: 'Secreto pastoral' })])
    expect(u).not.toHaveProperty('notaPrivada')
    expect(JSON.stringify(u)).not.toContain('Secreto pastoral')
  })

  it('keeps the database order and drops rows with an unknown estado', () => {
    const lista = parsearSupervision([
      filaSupervision({ id: 'b', fecha_hora: '2026-10-01T14:00:00Z' }),
      filaSupervision({ id: 'x', estado: 'raro' }),
      filaSupervision({ id: 'a', fecha_hora: '2026-10-09T14:00:00Z' }),
    ])
    expect(lista.map((u) => u.id)).toEqual(['b', 'a'])
  })

  it('returns an empty list for null', () => {
    expect(parsearSupervision(null)).toEqual([])
  })
})

// S7.4: per leader of the chain, in the database order (longest without a 1:1 first).
describe('parsearLideresSupervision', () => {
  it('types each leader and keeps the database order', () => {
    const lista = parsearLideresSupervision([
      {
        usuario_id: 'l-2',
        nombre: 'Pedro',
        apellido: 'Ruiz',
        contextos: ['GDV: Norte'],
        dirigidos: 3,
        realizados: 0,
        agendados: 1,
        ultimo_realizado: null,
      },
      {
        usuario_id: 'l-1',
        nombre: 'Ana',
        apellido: null,
        contextos: null,
        dirigidos: 2,
        realizados: 4,
        agendados: 0,
        ultimo_realizado: '2026-10-20T19:30:00Z',
      },
    ])
    expect(lista).toEqual([
      {
        usuarioId: 'l-2',
        nombre: 'Pedro',
        apellido: 'Ruiz',
        contextos: ['GDV: Norte'],
        dirigidos: 3,
        realizados: 0,
        agendados: 1,
        ultimoRealizado: null,
        ubicaciones: [],
        pareja: [{ id: 'l-2', nombre: 'Pedro', apellido: 'Ruiz' }],
        rango: 4,
        rol: 'Líder',
      },
      {
        usuarioId: 'l-1',
        nombre: 'Ana',
        apellido: null,
        contextos: [],
        dirigidos: 2,
        realizados: 4,
        agendados: 0,
        ultimoRealizado: '2026-10-20T19:30:00Z',
        ubicaciones: [],
        pareja: [{ id: 'l-1', nombre: 'Ana', apellido: null }],
        rango: 4,
        rol: 'Líder',
      },
    ])
  })

  // S13.31: the ids of the overdue acuerdos a row counts, so totals over rows count each once.
  it('reads acuerdos_vencidos_ids, and leaves it out when the row does not carry a list', () => {
    const [conIds, vacia, sinColumna, malFormada] = parsearLideresSupervision([
      { usuario_id: 'l-1', nombre: 'Ana', acuerdos_vencidos: 2, acuerdos_vencidos_ids: ['ac-1', 7, 'ac-2'] },
      { usuario_id: 'l-2', nombre: 'Beto', acuerdos_vencidos: 0, acuerdos_vencidos_ids: [] },
      { usuario_id: 'l-3', nombre: 'Carla', acuerdos_vencidos: 1 },
      { usuario_id: 'l-4', nombre: 'Dina', acuerdos_vencidos: 1, acuerdos_vencidos_ids: null },
    ])
    expect(conIds.acuerdosVencidosIds).toEqual(['ac-1', 'ac-2'])
    expect(vacia.acuerdosVencidosIds).toEqual([])
    expect(sinColumna).not.toHaveProperty('acuerdosVencidosIds')
    expect(malFormada).not.toHaveProperty('acuerdosVencidosIds')
  })

  // S12.1: the highest role of the row, as the database ranks it.
  it('reads the rango and rol of a row', () => {
    const [fila] = parsearLideresSupervision([
      { usuario_id: 'l-1', nombre: 'Eduardo', apellido: 'Durán', rango: 1, rol: 'Director general' },
    ])
    expect([fila.rango, fila.rol]).toEqual([1, 'Director general'])
  })

  // S11.2/S11.4: a couple who lead the same thing is one row with both people.
  it('reads the couple of a row from pareja', () => {
    const [fila] = parsearLideresSupervision([
      {
        usuario_id: 'l-1',
        nombre: 'Alfredo',
        apellido: 'Gomez',
        pareja: [
          { id: 'l-1', nombre: 'Alfredo', apellido: 'Gomez' },
          { id: 'l-9', nombre: 'Blanca', apellido: 'Rojas' },
          { id: 7, nombre: 'mal formado' },
        ],
      },
    ])
    expect(fila.pareja).toEqual([
      { id: 'l-1', nombre: 'Alfredo', apellido: 'Gomez' },
      { id: 'l-9', nombre: 'Blanca', apellido: 'Rojas' },
    ])
  })

  it('drops rows without an id or a name', () => {
    expect(parsearLideresSupervision([{ usuario_id: null, nombre: 'X' }, { usuario_id: 'l-1' }])).toEqual([])
  })

  // S9.3: {direccion_id, direccion, area_id, area, equipo_id, equipo}, área and equipo nullable.
  it('types every place of a leader, with or without área and equipo', () => {
    const [lider] = parsearLideresSupervision([
      {
        usuario_id: 'l-1',
        nombre: 'Ana',
        ubicaciones: [
          { direccion_id: 'd-gdv', direccion: 'Dirección de Grupos de Vida', area_id: 'a-adu', area: 'Adultos', equipo_id: 'g-norte', equipo: 'Norte' },
          { direccion_id: 'd-exp', direccion: 'Dirección de Experiencia', area_id: 'a-alab', area: 'Alabanza', equipo_id: null, equipo: null },
          { direccion_id: 'd-con', direccion: 'Dirección de Conexión', area_id: null, area: null, equipo_id: null, equipo: null },
        ],
      },
    ])
    expect(lider.ubicaciones).toEqual([
      { direccionId: 'd-gdv', direccion: 'Dirección de Grupos de Vida', areaId: 'a-adu', area: 'Adultos', equipoId: 'g-norte', equipo: 'Norte' },
      { direccionId: 'd-exp', direccion: 'Dirección de Experiencia', areaId: 'a-alab', area: 'Alabanza', equipoId: null, equipo: null },
      { direccionId: 'd-con', direccion: 'Dirección de Conexión', areaId: null, area: null, equipoId: null, equipo: null },
    ])
  })

  it('drops malformed places and keeps an área or equipo only with both its id and its name', () => {
    const [lider] = parsearLideresSupervision([
      {
        usuario_id: 'l-1',
        nombre: 'Ana',
        ubicaciones: [
          'basura',
          null,
          { direccion: 'Sin id' },
          { direccion_id: 'd-sin-nombre' },
          { direccion_id: 7, direccion: 'Id numérico' },
          { direccion_id: 'd-gdv', direccion: 'Dirección de Grupos de Vida', area_id: 'a-adu', area: null, equipo_id: 'g-norte', equipo: 3 },
        ],
      },
    ])
    expect(lider.ubicaciones).toEqual([
      { direccionId: 'd-gdv', direccion: 'Dirección de Grupos de Vida', areaId: null, area: null, equipoId: null, equipo: null },
    ])
  })

  it.each([[undefined], [null], [[]], ['no es arreglo'], [{ direccion_id: 'd-1' }]])(
    'has no places for ubicaciones = %p',
    (ubicaciones) => {
      const [lider] = parsearLideresSupervision([{ usuario_id: 'l-1', nombre: 'Ana', ubicaciones }])
      expect(lider.ubicaciones).toEqual([])
    },
  )
})

// S7.1: the supervision view only for whoever supervises.
describe('vistaUnoAUno', () => {
  it('opens supervision when asked and the user supervises', () => {
    expect(vistaUnoAUno('supervision', true)).toBe('supervision')
    expect(vistaUnoAUno(['supervision', 'mis'], true)).toBe('supervision')
  })

  it.each([
    ['supervision', false],
    [undefined, true],
    ['otra', true],
  ] as const)('falls back to "mis" for %p (supervisa=%p)', (param, supervisa) => {
    expect(vistaUnoAUno(param, supervisa)).toBe('mis')
  })
})

describe('agruparUnoAUno', () => {
  it('sorts próximos ascending and realizados / cancelados descending', () => {
    const lista = parsearUnoAUno([
      fila({ id: 'a2', fecha_hora: '2026-10-22T14:00:00Z' }),
      fila({ id: 'a1', fecha_hora: '2026-10-21T14:00:00Z' }),
      fila({ id: 'r1', estado: 'realizado', fecha_hora: '2026-10-01T14:00:00Z' }),
      fila({ id: 'r2', estado: 'realizado', fecha_hora: '2026-10-05T14:00:00Z' }),
      fila({ id: 'c1', estado: 'cancelado', fecha_hora: '2026-09-01T14:00:00Z' }),
      fila({ id: 'c2', estado: 'cancelado', fecha_hora: '2026-09-09T14:00:00Z' }),
    ])
    const grupos = agruparUnoAUno(lista)
    expect(grupos.proximos.map((u) => u.id)).toEqual(['a1', 'a2'])
    expect(grupos.realizados.map((u) => u.id)).toEqual(['r2', 'r1'])
    expect(grupos.cancelados.map((u) => u.id)).toEqual(['c2', 'c1'])
  })
})

describe('nombresDe', () => {
  it('joins a couple with "y"', () => {
    expect(
      nombresDe([
        { id: '1', nombre: 'Ana', apellido: 'Pérez' },
        { id: '2', nombre: 'Luis', apellido: 'Gómez' },
      ]),
    ).toBe('Ana Pérez y Luis Gómez')
  })

  it('handles a missing apellido', () => {
    expect(nombresDe([{ id: '1', nombre: 'Ana', apellido: null }])).toBe('Ana')
  })
})

// T13d-5 (S13.5, S13.7): who leads the user today, from mis_lideres().
describe('parsearMisLideres', () => {
  it('types each leader with their contextos and the spouse who also leads the user', () => {
    expect(
      parsearMisLideres([
        { usuario_id: 'l-1', nombre: 'Ana', apellido: 'Pérez', contextos: ['GDV: Norte'], conyuge_id: 'l-2' },
        { usuario_id: 'l-2', nombre: 'Beto', apellido: null, contextos: ['GDV: Norte', 'Dream Team: Sonido'], conyuge_id: 'l-1' },
        { usuario_id: 'l-3', nombre: 'Carla', apellido: 'Díaz', contextos: ['Pastor'], conyuge_id: null },
      ]),
    ).toEqual([
      { id: 'l-1', nombre: 'Ana', apellido: 'Pérez', contextos: ['GDV: Norte'], conyugeId: 'l-2' },
      { id: 'l-2', nombre: 'Beto', apellido: null, contextos: ['GDV: Norte', 'Dream Team: Sonido'], conyugeId: 'l-1' },
      { id: 'l-3', nombre: 'Carla', apellido: 'Díaz', contextos: ['Pastor'], conyugeId: null },
    ])
  })

  it('drops rows without id or nombre and repeated leaders; malformed contextos and spouse are none', () => {
    expect(
      parsearMisLideres([
        { usuario_id: null, nombre: 'Sin id' },
        { usuario_id: 'l-9', nombre: 7 },
        { usuario_id: 'l-1', nombre: 'Ana', apellido: 'Pérez', contextos: 'GDV', conyuge_id: 4 },
        { usuario_id: 'l-1', nombre: 'Ana otra vez', apellido: null, contextos: [], conyuge_id: null },
      ]),
    ).toEqual([{ id: 'l-1', nombre: 'Ana', apellido: 'Pérez', contextos: [], conyugeId: null }])
  })

  it('returns an empty list for null', () => {
    expect(parsearMisLideres(null)).toEqual([])
  })
})

describe('opcionesDirigidos', () => {
  it('shows a couple once, with both names and every context', () => {
    const opciones = opcionesDirigidos([
      { usuario_id: 'd-1', nombre: 'Luis', apellido: 'Gómez', conyuge_id: 'd-2', contextos: ['GDV: Norte'] },
      { usuario_id: 'd-2', nombre: 'María', apellido: 'Gómez', conyuge_id: 'd-1', contextos: ['Dream Team: Sonido'] },
      { usuario_id: 'd-3', nombre: 'Pedro', apellido: 'Ruiz', conyuge_id: null, contextos: ['GDV: Norte'] },
    ])
    expect(opciones).toEqual([
      { valor: 'd-1', etiqueta: 'Luis Gómez y María Gómez — Dream Team: Sonido, GDV: Norte' },
      { valor: 'd-3', etiqueta: 'Pedro Ruiz — GDV: Norte' },
    ])
  })

  it('lists a dirigido whose spouse is not led on their own', () => {
    expect(
      opcionesDirigidos([{ usuario_id: 'd-1', nombre: 'Luis', apellido: 'Gómez', conyuge_id: 'x-9', contextos: [] }]),
    ).toEqual([{ valor: 'd-1', etiqueta: 'Luis Gómez' }])
  })
})

// T13d-1 (S13.4, S13.19, S13.16, S13.20): the columns T13a / T13b added at
// the end of mis_uno_a_uno, uno_a_uno_supervision and
// uno_a_uno_supervision_lideres. Without them a row parses as before.
describe('the acuerdo and frequency columns (T13a, T13b)', () => {
  it('reads acuerdos_total and acuerdos_pendientes of mis_uno_a_uno, both sides', () => {
    const [lider, dirigido] = parsearUnoAUno([
      fila({ acuerdos_total: 3, acuerdos_pendientes: 1 }),
      fila({ id: 'u-2', mi_lado: 'dirigido', acuerdos_total: 2, acuerdos_pendientes: 2 }),
    ])
    expect([lider.acuerdosTotal, lider.acuerdosPendientes]).toEqual([3, 1])
    expect([dirigido.acuerdosTotal, dirigido.acuerdosPendientes]).toEqual([2, 2])
  })

  it('defaults malformed acuerdo counts to 0', () => {
    const [u] = parsearUnoAUno([fila({ acuerdos_total: 'x', acuerdos_pendientes: null })])
    expect([u.acuerdosTotal, u.acuerdosPendientes]).toEqual([0, 0])
  })

  it('leaves a mis_uno_a_uno row without the new columns as before', () => {
    const [u] = parsearUnoAUno([fila({})])
    expect(u).not.toHaveProperty('acuerdosTotal')
    expect(u).not.toHaveProperty('acuerdosPendientes')
  })

  it('reads the acuerdos of a supervised 1:1 in their order, dropping malformed ones', () => {
    const [u] = parsearSupervision([
      filaSupervision({
        acuerdos: [
          {
            texto: 'Buscar líder de sonido',
            responsables: [{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }, 'basura'],
            fecha_limite: '2026-11-15',
            estado: 'pendiente',
            vencido: true,
          },
          { texto: 'Orar juntos', responsables: [], fecha_limite: null, estado: 'cumplido', vencido: false },
          { texto: 'Sin estado válido', estado: 'raro' },
          { estado: 'pendiente' },
          'basura',
        ],
      }),
    ])
    expect(u.acuerdos).toEqual([
      {
        texto: 'Buscar líder de sonido',
        responsables: [{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }],
        fechaLimite: '2026-11-15',
        estado: 'pendiente',
        vencido: true,
      },
      { texto: 'Orar juntos', responsables: [], fechaLimite: null, estado: 'cumplido', vencido: false },
    ])
  })

  it('leaves a supervised 1:1 without the acuerdos column as before, and malformed acuerdos as none', () => {
    expect(parsearSupervision([filaSupervision({})])[0]).not.toHaveProperty('acuerdos')
    expect(parsearSupervision([filaSupervision({ acuerdos: 'no' })])[0].acuerdos).toEqual([])
  })

  it('reads the acuerdo counts, the expected days and atrasado of a leader row', () => {
    const [fila1] = parsearLideresSupervision([
      {
        usuario_id: 'l-1',
        nombre: 'Ana',
        acuerdos_pendientes: 4,
        acuerdos_vencidos: 1,
        dias_esperados: 21,
        atrasado: true,
      },
    ])
    expect(fila1).toMatchObject({ acuerdosPendientes: 4, acuerdosVencidos: 1, diasEsperados: 21, atrasado: true })
  })

  it('defaults malformed counts to 0, malformed days to null and a non-true atrasado to false', () => {
    const [fila1] = parsearLideresSupervision([
      { usuario_id: 'l-1', nombre: 'Ana', acuerdos_pendientes: 'x', acuerdos_vencidos: null, dias_esperados: 'y', atrasado: 'si' },
    ])
    expect(fila1).toMatchObject({ acuerdosPendientes: 0, acuerdosVencidos: 0, diasEsperados: null, atrasado: false })
  })

  it('leaves a leader row without the new columns as before', () => {
    const [fila1] = parsearLideresSupervision([{ usuario_id: 'l-1', nombre: 'Ana' }])
    for (const campo of ['acuerdosPendientes', 'acuerdosVencidos', 'diasEsperados', 'atrasado']) {
      expect(fila1).not.toHaveProperty(campo)
    }
  })

  // T13b: a pastor with a line is a row with rango 0 and rol «Pastor».
  it('reads the pastor row, rango 0', () => {
    const [fila1] = parsearLideresSupervision([
      { usuario_id: 'p-1', nombre: 'Carlos', apellido: 'Díaz', rango: 0, rol: 'Pastor' },
    ])
    expect([fila1.rango, fila1.rol]).toEqual([0, 'Pastor'])
  })
})

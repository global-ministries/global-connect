/**
 * T13d-1 (odd/tasks/uno-a-uno.md) — the acuerdos of the 1:1s the user takes
 * part in, from mis_acuerdos() (20261201100000_uno_a_uno_acuerdos.sql):
 * typed rows (S13.1, S13.3), grouped by 1:1 and by the other side so a
 * screen shows «acuerdos por líder» and «acuerdos por persona» (S13.4,
 * S13.5), pending first, the vencido flag and the counts (S13.19).
 */

import {
  acuerdosPorContraparte,
  acuerdosPorUnoAUno,
  contarAcuerdos,
  parsearAcuerdos,
  type Acuerdo,
} from '@/lib/uno-a-uno/acuerdos'

const ANA = { id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }
const BETO = { id: 'l-2', nombre: 'Beto', apellido: 'Rojas' }
const LUIS = { id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }
const MARIA = { id: 'd-2', nombre: 'María', apellido: 'Gómez' }

function fila(over: Record<string, unknown>) {
  return {
    id: 'a-1',
    uno_a_uno_id: 'u-1',
    fecha_hora: '2026-11-20T14:00:00Z',
    mi_lado: 'lider',
    lideres: [ANA],
    dirigidos: [LUIS],
    orden: 1,
    texto: 'Buscar un nuevo líder de sonido',
    responsables: [LUIS],
    fecha_limite: '2026-12-15',
    estado: 'pendiente',
    vencido: false,
    editado_en: null,
    cumplido_en: null,
    descartado_en: null,
    motivo_descarte: null,
    editado_por: null,
    ...over,
  }
}

describe('parsearAcuerdos', () => {
  it('types every field of a mis_acuerdos row', () => {
    expect(
      parsearAcuerdos([
        fila({
          estado: 'descartado',
          editado_en: '2026-11-21T10:00:00Z',
          editado_por: 'l-1',
          descartado_en: '2026-11-22T10:00:00Z',
          motivo_descarte: 'Ya no aplica',
        }),
      ]),
    ).toEqual([
      {
        id: 'a-1',
        unoAUnoId: 'u-1',
        fechaHora: '2026-11-20T14:00:00Z',
        miLado: 'lider',
        lideres: [ANA],
        dirigidos: [LUIS],
        orden: 1,
        texto: 'Buscar un nuevo líder de sonido',
        responsables: [LUIS],
        fechaLimite: '2026-12-15',
        estado: 'descartado',
        vencido: false,
        editadoEn: '2026-11-21T10:00:00Z',
        editadoPor: 'l-1',
        cumplidoEn: null,
        descartadoEn: '2026-11-22T10:00:00Z',
        motivoDescarte: 'Ya no aplica',
      },
    ])
  })

  it('drops rows without id, 1:1, date or text, or with an unknown estado or lado', () => {
    expect(
      parsearAcuerdos([
        fila({ id: null }),
        fila({ uno_a_uno_id: 7 }),
        fila({ fecha_hora: undefined }),
        fila({ texto: null }),
        fila({ estado: 'raro' }),
        fila({ mi_lado: 'otro' }),
      ]),
    ).toEqual([])
  })

  it('defaults malformed parts: people dropped, orden 0, vencido only when true, no fecha límite', () => {
    const [a] = parsearAcuerdos([
      fila({ responsables: [LUIS, 'basura', { nombre: 'sin id' }], orden: 'x', vencido: 'true', fecha_limite: 3 }),
    ])
    expect(a.responsables).toEqual([LUIS])
    expect(a.orden).toBe(0)
    expect(a.vencido).toBe(false)
    expect(a.fechaLimite).toBeNull()
  })

  it('reads vencido when the database says so', () => {
    expect(parsearAcuerdos([fila({ vencido: true })])[0].vencido).toBe(true)
  })

  it('returns an empty list for null', () => {
    expect(parsearAcuerdos(null)).toEqual([])
  })
})

// T13d-5 (S13.2): «reabierto · quién · cuándo», read by both sides like editado.
describe('parsearAcuerdos — reabierto (T13d-5)', () => {
  it('reads who reopened an acuerdo and when, on either side', () => {
    const [lider, dirigido] = parsearAcuerdos([
      fila({ reabierto_en: '2026-12-01T14:00:00Z', reabierto_por: 'l-2' }),
      fila({ id: 'a-2', mi_lado: 'dirigido', reabierto_en: '2026-12-01T14:00:00Z', reabierto_por: 'l-2' }),
    ])
    expect([lider.reabiertoEn, lider.reabiertoPor]).toEqual(['2026-12-01T14:00:00Z', 'l-2'])
    expect([dirigido.reabiertoEn, dirigido.reabiertoPor]).toEqual(['2026-12-01T14:00:00Z', 'l-2'])
  })

  it('reads a never reopened acuerdo as null and malformed values as null', () => {
    const [nunca, raro] = parsearAcuerdos([
      fila({ reabierto_en: null, reabierto_por: null }),
      fila({ id: 'a-2', reabierto_en: 5, reabierto_por: {} }),
    ])
    expect([nunca.reabiertoEn, nunca.reabiertoPor]).toEqual([null, null])
    expect([raro.reabiertoEn, raro.reabiertoPor]).toEqual([null, null])
  })

  it('leaves a row without the columns as before', () => {
    const [a] = parsearAcuerdos([fila({})])
    expect(a).not.toHaveProperty('reabiertoEn')
    expect(a).not.toHaveProperty('reabiertoPor')
  })
})

describe('contarAcuerdos', () => {
  it('counts total, pendientes (vencidos included), vencidos, cumplidos and descartados', () => {
    const lista = parsearAcuerdos([
      fila({ id: '1', estado: 'pendiente', vencido: true }),
      fila({ id: '2', estado: 'pendiente' }),
      fila({ id: '3', estado: 'cumplido' }),
      fila({ id: '4', estado: 'descartado' }),
      fila({ id: '5', estado: 'cumplido' }),
    ])
    expect(contarAcuerdos(lista)).toEqual({ total: 5, pendientes: 2, vencidos: 1, cumplidos: 2, descartados: 1 })
  })

  it('counts nothing for an empty list', () => {
    expect(contarAcuerdos([])).toEqual({ total: 0, pendientes: 0, vencidos: 0, cumplidos: 0, descartados: 0 })
  })
})

describe('acuerdosPorUnoAUno', () => {
  it('groups by 1:1 in the database order (newest first) with each one in its orden', () => {
    const lista = parsearAcuerdos([
      fila({ id: 'n2', uno_a_uno_id: 'nuevo', fecha_hora: '2026-11-25T14:00:00Z', orden: 2, estado: 'cumplido' }),
      fila({ id: 'n1', uno_a_uno_id: 'nuevo', fecha_hora: '2026-11-25T14:00:00Z', orden: 1 }),
      fila({ id: 'v1', uno_a_uno_id: 'viejo', fecha_hora: '2026-10-01T14:00:00Z', orden: 1, vencido: true }),
    ])
    const grupos = acuerdosPorUnoAUno(lista)
    expect(grupos.map((g) => [g.unoAUnoId, g.fechaHora, g.acuerdos.map((a) => a.id)])).toEqual([
      ['nuevo', '2026-11-25T14:00:00Z', ['n1', 'n2']],
      ['viejo', '2026-10-01T14:00:00Z', ['v1']],
    ])
    expect(grupos[0]).toMatchObject({ miLado: 'lider', lideres: [ANA], dirigidos: [LUIS] })
    expect(grupos[0].conteo).toEqual({ total: 2, pendientes: 1, vencidos: 0, cumplidos: 1, descartados: 0 })
    expect(grupos[1].conteo.vencidos).toBe(1)
  })
})

describe('acuerdosPorContraparte', () => {
  // S13.5: a person led by two leaders sees the acuerdos apart per leader.
  it('groups the acuerdos «por líder» on the dirigido side, by name', () => {
    const lista = parsearAcuerdos([
      fila({ id: 'b', mi_lado: 'dirigido', lideres: [BETO], uno_a_uno_id: 'u-b' }),
      fila({ id: 'a1', mi_lado: 'dirigido', lideres: [ANA], uno_a_uno_id: 'u-a1' }),
      fila({ id: 'a2', mi_lado: 'dirigido', lideres: [ANA], uno_a_uno_id: 'u-a2' }),
      fila({ id: 'x', mi_lado: 'lider' }),
    ])
    const grupos = acuerdosPorContraparte(lista, 'dirigido')
    expect(grupos.map((g) => [g.personas.map((p) => p.id), g.acuerdos.map((a) => a.id)])).toEqual([
      [['l-1'], ['a1', 'a2']],
      [['l-2'], ['b']],
    ])
    expect(grupos.every((g) => g.miLado === 'dirigido')).toBe(true)
  })

  // S13.4: the living list per leader–dirigido pair, both sides.
  it('groups the acuerdos «por persona» on the leader side, a couple being one group', () => {
    const lista = parsearAcuerdos([
      fila({ id: 'luis', dirigidos: [LUIS] }),
      fila({ id: 'pareja', dirigidos: [LUIS, MARIA] }),
      fila({ id: 'pareja2', dirigidos: [MARIA, LUIS], uno_a_uno_id: 'u-2' }),
    ])
    const grupos = acuerdosPorContraparte(lista, 'lider')
    expect(grupos.map((g) => g.acuerdos.map((a) => a.id))).toEqual([['luis'], ['pareja', 'pareja2']])
  })

  it('puts the pendientes first, then cumplidos, then descartados, keeping the database order inside each', () => {
    const lista = parsearAcuerdos([
      fila({ id: 'c1', estado: 'cumplido' }),
      fila({ id: 'd1', estado: 'descartado' }),
      fila({ id: 'p1', estado: 'pendiente' }),
      fila({ id: 'c2', estado: 'cumplido' }),
      fila({ id: 'p2', estado: 'pendiente', vencido: true }),
    ])
    const [grupo] = acuerdosPorContraparte(lista, 'lider')
    expect(grupo.acuerdos.map((a) => a.id)).toEqual(['p1', 'p2', 'c1', 'c2', 'd1'])
    expect(grupo.conteo).toEqual({ total: 5, pendientes: 2, vencidos: 1, cumplidos: 2, descartados: 1 })
  })

  it('keeps both sides apart without a lado and does not change the list it receives', () => {
    const lista: Acuerdo[] = parsearAcuerdos([
      fila({ id: 'yo-lidero', mi_lado: 'lider', dirigidos: [LUIS] }),
      fila({ id: 'me-lideran', mi_lado: 'dirigido', lideres: [ANA] }),
    ])
    const copia = [...lista]
    const grupos = acuerdosPorContraparte(lista)
    expect(grupos.map((g) => [g.miLado, g.acuerdos.map((a) => a.id)])).toEqual([
      ['dirigido', ['me-lideran']],
      ['lider', ['yo-lidero']],
    ])
    expect(lista).toEqual(copia)
  })
})

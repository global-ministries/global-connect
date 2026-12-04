/**
 * Niños › Voluntarios grouped by salón (odd/tasks/ninos-checkin-pco.md, T5b,
 * S11, L8, L9, L27): the planilla shows the expected volunteers and whoever
 * is already marked, under their salón of the service or «Anfitriones /
 * mesa»; the rest are only candidates of «Vino sin estar convocado».
 */
import {
  agruparPorSalon,
  candidatosSinConvocar,
  faltanVoluntarios,
  filtrarGrupos,
  leerPlanillaNinos,
  llegaronPorSalon,
  textoMarca,
} from '@/lib/platform/ninos/voluntarios-salones'
import type { SalonesPlanilla } from '@/lib/platform/ninos/salon-voluntarios'
import type { FilaVoluntario } from '@/lib/platform/ninos/voluntarios'

function fila(servicio_id: string, nombre: string, parcial: Partial<FilaVoluntario> = {}): FilaVoluntario {
  return {
    servicio_id, nombre, apellido: null, area_id: 'aw', area: 'Waumba Land', equipo_id: 'em', equipo: 'Maternal',
    rol: 'Voluntario', esperado: true, sin_turno: false, estado: null, ...parcial,
  }
}

const salones: SalonesPlanilla = {
  salones: [
    { id: 's1', nombre: 'Maternal' },
    { id: 's2', nombre: 'Preescolar I' },
    { id: 's3', nombre: 'Preescolar II' },
  ],
  porServicio: new Map([
    ['v1', { salonId: 's2', habitualId: 's2', esDelDia: false }],
    ['v2', { salonId: 's2', habitualId: 's1', esDelDia: true }],
    ['v3', { salonId: 'inactivo', habitualId: 'inactivo', esDelDia: false }],
    ['v5', { salonId: 's1', habitualId: 's1', esDelDia: false }],
  ]),
}

const filas = [
  fila('v1', 'Luis', { estado: 'presente' }),
  fila('v2', 'Ana'),
  fila('v3', 'Rosa', { estado: 'ausente' }),
  fila('v4', 'Pedro'),
  fila('v5', 'José', { esperado: false }),
  fila('v6', 'Carla', { esperado: false, sin_turno: true, estado: 'presente' }),
  fila('v7', 'Bea', { esperado: false, sin_turno: true }),
]

describe('agruparPorSalon', () => {
  it('groups by the salón of the service in salón order, «Anfitriones / mesa» last, names sorted, empty salones left out', () => {
    const grupos = agruparPorSalon(filas, salones)
    expect(grupos.map((g) => [g.id, g.nombre, g.filas.map((f) => f.servicio_id)])).toEqual([
      ['s2', 'Preescolar I', ['v2', 'v1']],
      ['', 'Anfitriones / mesa', ['v6', 'v4', 'v3']],
    ])
  })

  it('counts the marked rows and lists the expected ones still unmarked («Marcar el resto como Faltó»)', () => {
    const [preescolar, mesa] = agruparPorSalon(filas, salones)
    expect(preescolar).toMatchObject({ marcados: 1, pendientes: ['v2'] })
    // Carla came without being called: marked, never pending.
    expect(mesa).toMatchObject({ marcados: 2, pendientes: ['v4'] })
  })

  it('without salón data everyone is «Anfitriones / mesa»', () => {
    expect(agruparPorSalon(filas, null).map((g) => [g.nombre, g.filas.length])).toEqual([['Anfitriones / mesa', 5]])
  })
})

describe('candidatosSinConvocar', () => {
  it('lists who is neither expected nor marked, sorted by name', () => {
    expect(candidatosSinConvocar(filas).map((f) => f.servicio_id)).toEqual(['v7', 'v5'])
  })
})

// ── T5b2 (S11, S7): hour of each mark, «Faltan voluntarios», filters, pending first ──

describe('agruparPorSalon with the rows pending at load', () => {
  it('puts the rows pending at load first, then the rest, each by name', () => {
    const [preescolar, mesa] = agruparPorSalon(filas, salones, new Set(['v2', 'v4']))
    expect(preescolar.filas.map((f) => f.servicio_id)).toEqual(['v2', 'v1'])
    expect(mesa.filas.map((f) => f.servicio_id)).toEqual(['v4', 'v6', 'v3'])
  })

  it('keeps that order after a mark: the order comes from the load, not from the current estado', () => {
    const marcadas = filas.map((f) => (f.servicio_id === 'v4' ? { ...f, estado: 'presente' as const } : f))
    const [, mesa] = agruparPorSalon(marcadas, salones, new Set(['v4']))
    expect(mesa.filas.map((f) => f.servicio_id)).toEqual(['v4', 'v6', 'v3'])
  })
})

describe('leerPlanillaNinos', () => {
  it('adds the hour of each mark and the salones with children and volunteers who arrived', () => {
    const p = leerPlanillaNinos({
      turno: 'Domingo 9:00',
      fecha: '2026-11-08',
      editable: true,
      areas: [],
      voluntarios: [
        { servicio_id: 'v1', nombre: 'Luis', estado: 'presente', marcado_at: '2026-11-08T13:05:00+00:00' },
        { servicio_id: 'v2', nombre: 'Ana', estado: null, marcado_at: null },
      ],
      salones: [
        { id: 's1', nombre: 'Maternal', ninos_adentro: 14, ninos_por_voluntario: 6, min_voluntarios: 2, voluntarios_llegaron: 2 },
        { id: 's2', nombre: 'Preescolar I', ninos_adentro: 0, ninos_por_voluntario: null, min_voluntarios: 0, voluntarios_llegaron: 0 },
        { nombre: 'sin id' },
      ],
    })
    expect(p.voluntarios.map((f) => [f.servicio_id, f.marcado_at])).toEqual([
      ['v1', '2026-11-08T13:05:00+00:00'],
      ['v2', null],
    ])
    expect(p.salones).toEqual([
      { id: 's1', nombre: 'Maternal', ninosAdentro: 14, ninosPorVoluntario: 6, minVoluntarios: 2, voluntariosLlegaron: 2 },
      { id: 's2', nombre: 'Preescolar I', ninosAdentro: 0, ninosPorVoluntario: null, minVoluntarios: 0, voluntariosLlegaron: 0 },
    ])
    expect(p.turno).toBe('Domingo 9:00')
  })

  it('without the new keys: no hour and no salones', () => {
    const p = leerPlanillaNinos({ voluntarios: [{ servicio_id: 'v1', nombre: 'Luis' }] })
    expect(p.voluntarios[0].marcado_at).toBeNull()
    expect(p.salones).toEqual([])
  })
})

describe('textoMarca', () => {
  it('says the mark with its hour in Caracas', () => {
    const hora = '2026-11-08T13:05:00+00:00'
    expect(textoMarca(fila('v1', 'Luis', { estado: 'presente', marcado_at: hora }))).toBe('Llegó 09:05')
    expect(textoMarca(fila('v1', 'Luis', { estado: 'justificado', marcado_at: hora }))).toBe('Avisó · 09:05')
    expect(textoMarca(fila('v1', 'Luis', { estado: 'ausente', marcado_at: hora }))).toBe('Faltó · marcado 09:05')
    expect(textoMarca(fila('v1', 'Luis'))).toBe('Sin marcar')
  })

  it('without an hour, only the mark', () => {
    expect(textoMarca(fila('v1', 'Luis', { estado: 'presente' }))).toBe('Llegó')
    expect(textoMarca(fila('v1', 'Luis', { estado: 'ausente', marcado_at: null }))).toBe('Faltó')
  })
})

describe('llegaronPorSalon', () => {
  it('counts the rows marked Llegó by their salón of the service, «Anfitriones / mesa» under its id', () => {
    expect([...llegaronPorSalon(filas, salones)].sort()).toEqual([
      ['', 1],
      ['s2', 1],
    ])
  })
})

describe('faltanVoluntarios', () => {
  const salon = { id: 's1', nombre: 'Maternal', ninosAdentro: 14, ninosPorVoluntario: 6, minVoluntarios: 2, voluntariosLlegaron: 0 }

  it('uses the salón rule: max(minimum, children / per volunteer rounded up) minus who arrived', () => {
    expect(faltanVoluntarios(salon, 2)).toBe(1)
    expect(faltanVoluntarios(salon, 3)).toBe(0)
    expect(faltanVoluntarios({ ...salon, ninosAdentro: 0 }, 1)).toBe(1)
  })

  it('a salón without a rule never lacks volunteers', () => {
    expect(faltanVoluntarios({ ...salon, ninosPorVoluntario: null, minVoluntarios: 0 }, 0)).toBe(0)
  })
})

describe('filtrarGrupos', () => {
  const grupos = agruparPorSalon(filas, salones)

  it('filters the rows by metric and keeps the group counts', () => {
    const r = filtrarGrupos(grupos, { metrica: 'sin-marcar', salonId: null, busqueda: '' })
    expect(r.map((g) => [g.id, g.visibles.map((f) => f.servicio_id), g.marcados])).toEqual([
      ['s2', ['v2'], 1],
      ['', ['v4'], 2],
    ])
    expect(filtrarGrupos(grupos, { metrica: 'llegaron', salonId: null, busqueda: '' }).map((g) => g.visibles.map((f) => f.servicio_id))).toEqual([
      ['v1'],
      ['v6'],
    ])
    expect(filtrarGrupos(grupos, { metrica: 'faltaron', salonId: null, busqueda: '' }).map((g) => g.id)).toEqual([''])
    expect(filtrarGrupos(grupos, { metrica: 'avisaron', salonId: null, busqueda: '' })).toEqual([])
  })

  it('keeps one salón and filters by name', () => {
    expect(filtrarGrupos(grupos, { metrica: null, salonId: 's2', busqueda: '' }).map((g) => g.id)).toEqual(['s2'])
    expect(filtrarGrupos(grupos, { metrica: null, salonId: null, busqueda: 'rosa' }).map((g) => g.visibles.map((f) => f.servicio_id))).toEqual([['v3']])
  })
})

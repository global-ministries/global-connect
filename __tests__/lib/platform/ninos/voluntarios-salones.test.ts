/**
 * Niños › Voluntarios grouped by salón (odd/tasks/ninos-checkin-pco.md, T5b,
 * S11, L8, L9, L27): the planilla shows the expected volunteers and whoever
 * is already marked, under their salón of the service or «Anfitriones /
 * mesa»; the rest are only candidates of «Vino sin estar convocado».
 */
import { agruparPorSalon, candidatosSinConvocar } from '@/lib/platform/ninos/voluntarios-salones'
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

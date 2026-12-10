/**
 * Probes of Mi servicio de Dream Team (odd/tasks/mi-servicio-dream-team.md, S2, S3, S5):
 * the mapper keeps no contact field and survives malformed input, the next
 * dates of a biweekly and a dated turno, and the Pendientes count.
 */
import { mapMiServicio, proximasFechas, type TurnoMiServicio } from '@/lib/platform/dream-team/mi-servicio'
import { contarPendientes, type ResumenPendientes } from '@/lib/platform/dream-team/pendientes'

const S1 = '00000000-0000-4000-8000-000000000001'
const E1 = '00000000-0000-4000-8000-0000000000e1'
const T1 = '00000000-0000-4000-8000-0000000000a1'
const P1 = '00000000-0000-4000-8000-0000000000b1'

describe('mapMiServicio', () => {
  it('keeps only persona, name and rol of a teammate, dropping any contact field', () => {
    const [servicio] = mapMiServicio([
      {
        servicio_id: S1,
        equipo: { id: E1, nombre: 'Cámaras', ruta: ['Cámaras'] },
        rol: { nombre: 'Operador de cámara', nivel: 'voluntario' },
        turnos: [],
        companeros: [{
          persona_id: P1, nombre: 'Ana', apellido: 'Pérez', rol: 'Coordinador',
          telefono: '04140000000', email: 'ana@example.test', cedula: '12345678',
        }],
      },
    ])
    expect(Object.keys(servicio.companeros[0]).sort()).toEqual(['apellido', 'nombre', 'personaId', 'rol'])
  })

  it.each([null, undefined, 'x', 42, {}, { servicio_id: S1 }])('reads %p as no servicios', (entrada) => {
    expect(mapMiServicio(entrada)).toEqual([])
  })

  it('drops malformed rows of a list', () => {
    expect(mapMiServicio([null, 'x', { servicio_id: 'no-uuid' }, { servicio_id: S1, equipo: {}, rol: {} }])).toEqual([])
  })
})

const semanal = (cambios: Partial<TurnoMiServicio> = {}): TurnoMiServicio => ({
  id: T1,
  nombre: 'Domingo 9:00',
  diaSemana: 0,
  hora: '09:00',
  tipo: 'semanal',
  frecuencia: { frecuencia: 'semanal', fechaAncla: null },
  fechas: [],
  ...cambios,
})

describe('proximasFechas', () => {
  it('serves a biweekly turno every other Sunday from its anchor', () => {
    const quincenal = semanal({ frecuencia: { frecuencia: 'quincenal', fechaAncla: '2026-01-04' } })
    expect(proximasFechas([quincenal], '2026-12-08', 3).map((f) => f.fecha)).toEqual(['2026-12-20', '2027-01-03', '2027-01-17'])
  })

  it('drops the past dates of a dated turno', () => {
    const fechas = semanal({
      tipo: 'fechas',
      fechas: [{ fecha: '2026-12-01', hora: '19:00' }, { fecha: '2026-12-08', hora: '19:00' }, { fecha: '2026-12-15', hora: '18:30' }],
    })
    expect(proximasFechas([fechas], '2026-12-08', 5).map((f) => [f.fecha, f.hora])).toEqual([
      ['2026-12-08', '19:00'],
      ['2026-12-15', '18:30'],
    ])
  })

  it('returns nothing for n = 0', () => {
    expect(proximasFechas([semanal()], '2026-12-08', 0)).toEqual([])
  })
})

describe('contarPendientes (S5)', () => {
  it('sums only urgentes and por activar', () => {
    const resumen: ResumenPendientes = {
      areasSinServidores: 1, areasTotal: 9, sinCedula: 2, fechaNacimiento: 3, sinTelefono: 4, generoEstadoCivil: 5,
      fichasIncompletas: 6, sinCuenta: 7, invitacionesVencidas: 8, porActivar: 10, sinTurno: 11, solicitudes: 12,
      urgentes: 20, urgentesTurnos: 0, personasTotal: 30, personasEnOrden: 13, porcentaje: 43,
    }
    expect(contarPendientes(resumen)).toBe(30)
  })
})

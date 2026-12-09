/**
 * Niños and Estudiantes on the home per role (odd/tasks/ninos-estudiantes-rol.md
 * T4, S1-S5): decidirSecciones gives each role exactly its blocks, nothing to
 * whoever has no role, and «Niños hoy» goes after «Mis servicios» and before
 * «Mis hijos».
 */
import { decidirSecciones, type SeccionInicio } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'
import type { GrupoLideradoEstudiantes, MiGrupoEstudiante, ResumenEstudiantesInicio } from '@/lib/platform/estudiantes/inicio'
import type { ResumenNinosInicio, SalonNinosHoy } from '@/lib/platform/ninos/inicio'

const hechos = (h: Partial<HechosInicio> = {}): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', hizoProximoPaso: true, ...h })
const ids = (h: HechosInicio) => decidirSecciones(h).map((s) => s.id)
const seccion = <I extends SeccionInicio['id']>(h: HechosInicio, id: I) =>
  decidirSecciones(h).find((s): s is Extract<SeccionInicio, { id: I }> => s.id === id)
const cargos = (h: HechosInicio) => seccion(h, 'a-cargo')?.cargos ?? []

const SALON: SalonNinosHoy = {
  salonId: 's-1',
  salon: 'Exploradores',
  campusId: 'c-1',
  turnoId: 't-1',
  turno: 'Primer servicio',
  hora: '09:00:00',
  ninosDentro: 12,
  conAlertas: 2,
  precheckLlegando: 3,
  voluntariosEsperados: 5,
  voluntariosPresentes: 4,
}
const OPERADOR: ResumenNinosInicio['operador'] = { prechecks: [{ campusId: 'c-1', turnoId: 't-1', turno: 'Primer servicio', hora: '09:00:00', pendientes: 6 }] }
const COORDINADOR: ResumenNinosInicio['coordinador'] = {
  enVivo: [{ campusId: 'c-1', turnoId: 't-1', turno: 'Primer servicio', hora: '09:00:00', adentro: 40, salieron: 5, esperados: 7, voluntariosFaltantes: 2 }],
  turnosSinCubrir: 3,
}

const GRUPO_LIDERADO: GrupoLideradoEstudiantes = { grupoId: 'ge-1', nombre: 'Varones 1er año', horario: [], miembros: 14, visitantes: 3, visitantesPorConfirmar: 2 }
const SUBAREA: NonNullable<ResumenEstudiantesInicio['subarea']> = { enVivo: [], voluntarios: [], totales: [] }
const MI_GRUPO: MiGrupoEstudiante = { id: 'ge-9', nombre: 'Chicas 2do año', subarea: 'Inside Out', zona: 'Salón 3', horario: [], lideres: [{ nombre: 'Ana', apellido: 'Rojas' }] }

const servicio = { servicioId: 'sv-1', equipoId: 'eq-1', nivel: 'voluntario' }

describe('decidirSecciones · sin roles de Niños ni Estudiantes', () => {
  it('no agrega ningún bloque', () => {
    const lista = ids(hechos())
    expect(lista).not.toContain('ninos-hoy')
    expect(lista).not.toContain('grupo-estudiantes')
    expect(lista).not.toContain('a-cargo')
    expect(lista).not.toContain('para-responder')
  })

  it('un líder de salón sin servicio hoy (salones vacíos) no ve «Niños hoy»', () => {
    expect(ids(hechos({ ninos: { salones: [] } }))).not.toContain('ninos-hoy')
  })
})

describe('decidirSecciones · Niños hoy (S2, S3)', () => {
  it('líder de salón: solo sus salones', () => {
    expect(seccion(hechos({ ninos: { salones: [SALON] } }), 'ninos-hoy')).toEqual({ id: 'ninos-hoy', salones: [SALON], operador: null, coordinador: null })
  })

  it('operador: atajos y pre-checks, sin la lista de salones que ve por operar', () => {
    expect(seccion(hechos({ ninos: { salones: [SALON], operador: OPERADOR } }), 'ninos-hoy')).toEqual({
      id: 'ninos-hoy',
      salones: [],
      operador: OPERADOR?.prechecks,
      coordinador: null,
    })
  })

  it('coordinador: En vivo y turnos sin cubrir, sin la lista de salones', () => {
    expect(seccion(hechos({ ninos: { salones: [SALON], operador: OPERADOR, coordinador: COORDINADOR } }), 'ninos-hoy')).toEqual({
      id: 'ninos-hoy',
      salones: [],
      operador: OPERADOR?.prechecks,
      coordinador: COORDINADOR,
    })
  })

  it('va después de Mis servicios y antes de Mis hijos', () => {
    const h = hechos({ serviciosActivos: [servicio], hijos: 1, ninos: { coordinador: COORDINADOR } })
    expect(ids(h).slice(0, 3)).toEqual(['mis-servicios', 'ninos-hoy', 'mis-hijos'])
  })

  it('el voluntario raso con su salón de hoy no ve «Niños hoy»: su salón va en Mis servicios (S1)', () => {
    const h = hechos({ serviciosActivos: [servicio], ninosHoy: [{ turnoId: 't-1', turno: 'Primer servicio', hora: '09:00:00', salonId: 's-1', salon: 'Bebés', rol: null }] })
    expect(ids(h)).toContain('mis-servicios')
    expect(ids(h)).not.toContain('ninos-hoy')
  })
})

describe('decidirSecciones · Estudiantes (S5)', () => {
  it('estudiante: «Tu grupo» por cada grupo propio, sin cargo', () => {
    const h = hechos({ gruposEstudiantes: [MI_GRUPO] })
    expect(seccion(h, 'grupo-estudiantes')).toEqual({ id: 'grupo-estudiantes', grupo: MI_GRUPO })
    expect(ids(h)).not.toContain('a-cargo')
  })

  it('líder de grupo: una tarjeta en «A tu cargo» por grupo', () => {
    expect(cargos(hechos({ estudiantes: { lidera: [GRUPO_LIDERADO] } }))).toEqual([{ tipo: 'grupo-estudiantes', grupo: GRUPO_LIDERADO }])
  })

  it('visitantes por confirmar en «Para responder» solo cuando hay', () => {
    expect(seccion(hechos({ pendientes: { ...HECHOS_VACIOS.pendientes, visitantesPorConfirmar: 2 } }), 'para-responder')?.items).toEqual([
      { tipo: 'visitantes-por-confirmar', cantidad: 2 },
    ])
    expect(ids(hechos({ estudiantes: { lidera: [{ ...GRUPO_LIDERADO, visitantesPorConfirmar: 0 }] } }))).not.toContain('para-responder')
  })

  it('entrenador / director: el bloque de su sub-área, sin coordinación', () => {
    expect(cargos(hechos({ estudiantes: { subarea: SUBAREA } }))).toEqual([{ tipo: 'estudiantes-subarea', subarea: SUBAREA, coordinacion: null }])
  })

  it('coordinador: el bloque de su sub-área con grupos sin líder y promoción pendiente', () => {
    const coordinacion = { gruposSinLider: 2, promocionPendiente: 1 }
    expect(cargos(hechos({ estudiantes: { subarea: SUBAREA, coordinacion } }))).toEqual([{ tipo: 'estudiantes-subarea', subarea: SUBAREA, coordinacion }])
  })

  it('los cargos de Estudiantes van después de los de Grupos de Vida', () => {
    const h = hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres', rol: 'Líder' }], estudiantes: { lidera: [GRUPO_LIDERADO], subarea: SUBAREA } })
    expect(cargos(h).map((c) => c.tipo)).toEqual(['grupo-lider', 'grupo-estudiantes', 'estudiantes-subarea'])
  })
})

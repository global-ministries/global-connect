/**
 * The readers of the copiloto RPCs (odd/tasks/copiloto.md T3/T4; payloads of
 * supabase/migrations/20261208410000_copiloto_resumenes.sql): counts only, a
 * malformed payload reads as null so its block shows its error state.
 */
import {
  embudoUltimasSemanas,
  leerDreamTeam,
  leerSaludGdv,
  leerSerieEstudiantes,
  leerSerieNinos,
  leerSoporte,
  leerTalleres,
  leerUnoAUno,
  tendencia,
} from '@/lib/copiloto/datos'

describe('leerSaludGdv', () => {
  it('lee los totales y las semanas, de la más antigua a la más reciente', () => {
    const salud = leerSaludGdv({
      alcance: 'iglesia',
      totales: { grupos: 62, sanos: 47, requieren_atencion: 10, en_riesgo: 5 },
      por_semana: [
        { semana: '2026-11-30', porcentaje: 76, presentes: 486, grupos_con_reporte: 52, grupos_activos: 62 },
        // A week with no group running: porcentaje NULL, grupos_activos 0.
        { semana: '2026-11-23', porcentaje: null, presentes: 0, grupos_con_reporte: 0, grupos_activos: 0 },
      ],
    })
    expect(salud).toEqual({
      grupos: 62,
      sanos: 47,
      requierenAtencion: 10,
      enRiesgo: 5,
      porSemana: [
        { semana: '2026-11-23', porcentaje: null, presentes: 0, gruposConReporte: 0, gruposActivos: 0, enReceso: 0, reunidosEnReceso: 0 },
        { semana: '2026-11-30', porcentaje: 76, presentes: 486, gruposConReporte: 52, gruposActivos: 62, enReceso: 0, reunidosEnReceso: 0 },
      ],
    })
  })

  it('lee los grupos en receso de cada semana y los que se reunieron igual (recesos T4, S1)', () => {
    const salud = leerSaludGdv({
      totales: { grupos: 62, sanos: 47, requieren_atencion: 10, en_riesgo: 5 },
      por_semana: [
        // Every running group in receso: no %, grupos_activos 0.
        { semana: '2026-12-21', porcentaje: null, presentes: 0, grupos_con_reporte: 0, grupos_activos: 0, en_receso: 62, reunidos_en_receso: 3 },
        { semana: '2026-12-14', porcentaje: 71, presentes: 400, grupos_con_reporte: 50, grupos_activos: 58, en_receso: 4, reunidos_en_receso: 0 },
      ],
    })
    expect(salud?.porSemana).toEqual([
      { semana: '2026-12-14', porcentaje: 71, presentes: 400, gruposConReporte: 50, gruposActivos: 58, enReceso: 4, reunidosEnReceso: 0 },
      { semana: '2026-12-21', porcentaje: null, presentes: 0, gruposConReporte: 0, gruposActivos: 0, enReceso: 62, reunidosEnReceso: 3 },
    ])
  })

  it('sin totales es null', () => {
    expect(leerSaludGdv({ alcance: 'iglesia', por_semana: [] })).toBeNull()
    expect(leerSaludGdv(null)).toBeNull()
  })
})

describe('leerDreamTeam', () => {
  it('lee servidores activos, % en orden, pendientes por tipo (mayor primero, sin ceros) y turnos sin cubrir', () => {
    const dt = leerDreamTeam({
      alcance: 'iglesia',
      servidores_activos: 268,
      personas: 270,
      personas_en_orden: 219,
      porcentaje_en_orden: 81,
      pendientes: {
        areas_sin_servidores: 3,
        sin_cedula: 14,
        fecha_nacimiento: 11,
        sin_telefono: 9,
        genero_estado_civil: 17,
        sin_cuenta: 22,
        invitaciones_vencidas: 0,
        por_activar: 0,
        sin_turno: 6,
        solicitudes: 2,
      },
      turnos_sin_cubrir: 7,
    })
    expect(dt).toMatchObject({ servidoresActivos: 268, personas: 270, personasEnOrden: 219, porcentajeEnOrden: 81, turnosSinCubrir: 7 })
    expect(dt?.pendientes).toEqual([
      { tipo: 'sin_cuenta', etiqueta: 'Sin cuenta', cantidad: 22 },
      { tipo: 'genero_estado_civil', etiqueta: 'Género o estado civil', cantidad: 17 },
      { tipo: 'sin_cedula', etiqueta: 'Sin cédula', cantidad: 14 },
      { tipo: 'fecha_nacimiento', etiqueta: 'Fecha de nacimiento', cantidad: 11 },
      { tipo: 'sin_telefono', etiqueta: 'Sin teléfono', cantidad: 9 },
      { tipo: 'sin_turno', etiqueta: 'Sin turno', cantidad: 6 },
      { tipo: 'area_sin_servidores', etiqueta: 'Puestos sin servidores', cantidad: 3 },
      { tipo: 'solicitud_cambio_area', etiqueta: 'Solicitudes de cambio de área', cantidad: 2 },
    ])
  })

  it('sin servidores activos es null', () => {
    expect(leerDreamTeam({ alcance: 'iglesia', pendientes: {} })).toBeNull()
  })
})

describe('series por domingo', () => {
  it('Niños: niños distintos por domingo, del más antiguo al más reciente', () => {
    expect(
      leerSerieNinos({ alcance: 'iglesia', domingos: [{ fecha: '2026-12-06', ninos: 162, checkins: 170 }, { fecha: '2026-11-29', ninos: 151, checkins: 151 }] }),
    ).toEqual([
      { fecha: '2026-11-29', valor: 151 },
      { fecha: '2026-12-06', valor: 162 },
    ])
  })

  it('Estudiantes: presentes por domingo', () => {
    expect(leerSerieEstudiantes({ alcance: 'iglesia', domingos: [{ fecha: '2026-12-06', presentes: 88, por_turno: [] }] })).toEqual([{ fecha: '2026-12-06', valor: 88 }])
  })

  // S6: a student in two turnos is in both por_turno rows; the day uses its distinct presentes.
  it('Estudiantes: el presentes del día aunque los turnos sumen más', () => {
    const raw = { domingos: [{ fecha: '2026-12-06', presentes: 88, por_turno: [{ turno_id: 't1', turno: '9', presentes: 60 }, { turno_id: 't2', turno: '11', presentes: 40 }] }] }
    expect(leerSerieEstudiantes(raw)).toEqual([{ fecha: '2026-12-06', valor: 88 }])
  })

  it('Niños: niños distintos, nunca los check-ins (filas)', () => {
    expect(leerSerieNinos({ domingos: [{ fecha: '2026-12-06', ninos: 162, checkins: 170 }] })).toEqual([{ fecha: '2026-12-06', valor: 162 }])
  })

  it('sin domingos es null', () => {
    expect(leerSerieNinos({ alcance: 'iglesia' })).toBeNull()
    expect(leerSerieEstudiantes({ alcance: 'iglesia', domingos: null })).toBeNull()
  })
})

describe('Talleres, Soporte y 1 a 1', () => {
  it('lee los conteos', () => {
    expect(
      leerTalleres({ alcance: 'iglesia', ediciones_abiertas: 4, inscritos_activos: 226, inscripciones_por_aprobar: 12, aprobados_sin_grupo: 5, certificados_del_mes: 9 }),
    ).toEqual({ edicionesAbiertas: 4, inscritosActivos: 226, inscripcionesPorAprobar: 12, aprobadosSinGrupo: 5, certificadosDelMes: 9 })
    expect(leerSoporte({ alcance: 'iglesia', abiertos: 3, sin_asignar: 1 })).toEqual({ abiertos: 3, sinAsignar: 1 })
    expect(leerUnoAUno({ alcance: 'cadena', lideres: 52, al_dia: 48, atrasados: 4 })).toEqual({ lideres: 52, alDia: 48, atrasados: 4 })
  })

  it('un conteo que falta es null', () => {
    expect(leerTalleres({ alcance: 'iglesia', ediciones_abiertas: 4 })).toBeNull()
    expect(leerSoporte({ alcance: 'iglesia', abiertos: 'x', sin_asignar: 1 })).toBeNull()
    expect(leerUnoAUno({})).toBeNull()
  })
})

describe('embudoUltimasSemanas', () => {
  const metrica = {
    totales: { interesados: 60, iniciaronCortoPlazo: 25, entraronGrupoVida: 16, sinAccion: 19 },
    porSemana: [
      { semana: '2026-12-07', interesados: 4, iniciaronCortoPlazo: 1, entraronGrupoVida: 0, sinAccion: 3 },
      { semana: '2026-09-21', interesados: 42, iniciaronCortoPlazo: 20, entraronGrupoVida: 14, sinAccion: 8 },
      // 12 weeks before the week of 2026-12-11 begin on 2026-09-21; this one is older.
      { semana: '2026-09-14', interesados: 14, iniciaronCortoPlazo: 4, entraronGrupoVida: 2, sinAccion: 8 },
    ],
  }

  it('suma las últimas 12 semanas y cuenta por ubicar a quienes aún no entraron a un grupo', () => {
    expect(embudoUltimasSemanas(metrica, '2026-12-11')).toEqual({ interesados: 46, cortoPlazo: 21, grupoVida: 14, porUbicar: 32 })
  })
})

describe('tendencia', () => {
  it('estable por debajo de 3, sube o baja si no', () => {
    expect(tendencia(76, 74)).toEqual({ direccion: 'estable', diferencia: 2 })
    expect(tendencia(162, 152)).toEqual({ direccion: 'sube', diferencia: 10 })
    expect(tendencia(70, 76)).toEqual({ direccion: 'baja', diferencia: 6 })
    expect(tendencia(70, null)).toBeNull()
  })
})

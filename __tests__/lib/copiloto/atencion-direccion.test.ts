/**
 * «Requiere atención hoy» of a dirección (odd/tasks/copiloto.md T5, S4;
 * artboards 06-11): one row per queue with something pending, most urgent
 * first, each to the page that resolves it; counts only. What the person's
 * «Para responder» had for the dirección comes here (PENDIENTES_DE_LA_DIRECCION),
 * so nothing repeats in «Lo tuyo» and nothing is lost.
 */
import { itemsAtencionDireccion, PENDIENTES_DE_LA_DIRECCION } from '@/lib/copiloto/atencion-direccion'
import { direccionSinLeer, type DatosDireccion } from '@/lib/copiloto/cargar-direccion'
import { HECHOS_VACIOS, type Direccion, type PendientesInicio } from '@/lib/inicio/hechos'

const ok = <T,>(datos: T) => ({ estado: 'ok' as const, datos })
const ERROR = { estado: 'error' as const }

const area = (equipoId: string, padreId: string | null, equipo: string, nivel: number, turnosSinCubrir: number | null, porActivar: number) => ({
  equipoId,
  padreId,
  equipo,
  nivel,
  servidoresActivos: 10,
  personas: 10,
  personasEnOrden: 8,
  porcentajeEnOrden: 80,
  sinCuenta: 1,
  porActivar,
  porActivarSinProximoPaso: 0,
  turnosSinCubrir,
  puestos: 10,
  puestosCubiertos: 9,
  porcentajeCobertura: 90,
})

const DREAM_TEAM = ok({
  servidoresActivos: 219,
  personas: 230,
  personasEnOrden: 186,
  porcentajeEnOrden: 81,
  pendientes: [
    { tipo: 'sin_cuenta' as const, etiqueta: 'Sin cuenta', cantidad: 17 },
    { tipo: 'sin_turno' as const, etiqueta: 'Sin turno', cantidad: 5 },
    { tipo: 'por_activar' as const, etiqueta: 'Por activar', cantidad: 9 },
    { tipo: 'solicitud_cambio_area' as const, etiqueta: 'Solicitudes de cambio de área', cantidad: 2 },
  ],
  turnosSinCubrir: 6,
})

const EXPERIENCIA: DatosDireccion = {
  ...direccionSinLeer('experiencia'),
  unoAUno: ok({ lideres: 13, alDia: 11, atrasados: 2 }),
  dreamTeam: DREAM_TEAM,
  areas: ok([
    area('eq-exp', null, 'Dirección de Experiencia', 0, 6, 9),
    area('eq-dps', 'eq-exp', 'DPS', 1, 3, 4),
    area('eq-ninos', 'eq-exp', 'Niños', 1, 2, 3),
    area('eq-est', 'eq-exp', 'Estudiantes', 1, 1, 0),
    area('eq-gm', 'eq-exp', 'Global Music', 1, 0, 2),
  ]),
  ninos: ok([]),
  estudiantes: ok([]),
  proximoPaso: ok({ ediciones: [], terminados30Dias: 0, voluntariosSinMarca: 0 }),
}

const pendientes = (p: Partial<PendientesInicio> = {}): PendientesInicio => ({ ...HECHOS_VACIOS.pendientes, ...p })
const ids = (d: DatosDireccion, p = pendientes()) => itemsAtencionDireccion(d, p).items.map((i) => i.id)

describe('itemsAtencionDireccion · Experiencia (06, 07)', () => {
  it('lo de su Dream Team y sus 1 a 1, por urgencia, con el desglose por área', () => {
    const { items, sinLeer } = itemsAtencionDireccion(EXPERIENCIA, pendientes({ interesServir: 6 }))

    expect(items.map((i) => [i.id, i.cantidad])).toEqual([
      ['turnos-sin-cubrir', 6],
      ['servidores-sin-turno', 5],
      ['interes-servir', 6],
      ['postulados', 9],
      ['servidores-sin-cuenta', 17],
      ['lideres-atrasados', 2],
      ['cambios-de-area', 2],
    ])
    expect(items[0].detalle).toBe('Próximos 7 días · DPS 3 · Niños 2 · Estudiantes 1')
    expect(items.find((i) => i.id === 'postulados')?.detalle).toBe('DPS 4 · Niños 3 · Global Music 2')
    expect(sinLeer).toEqual([])
  })

  it('sin pendientes no hay filas; un bloque que no se leyó se nombra (nunca «al día»)', () => {
    const vacio: DatosDireccion = { ...EXPERIENCIA, dreamTeam: ok({ ...DREAM_TEAM.datos, pendientes: [], turnosSinCubrir: 0 }), unoAUno: ok({ lideres: 1, alDia: 1, atrasados: 0 }) }
    expect(itemsAtencionDireccion(vacio, pendientes())).toEqual({ items: [], sinLeer: [] })

    const caido = itemsAtencionDireccion({ ...EXPERIENCIA, dreamTeam: ERROR, unoAUno: ERROR }, pendientes())
    expect(caido.items).toEqual([])
    expect(caido.sinLeer).toEqual(['Dream Team', '1 a 1'])
  })

  // S6: a person postulado in DPS and Niños is in both área rows; the count is the RPC's distinct total, the áreas only detail.
  it('la cantidad es el total del RPC aunque el desglose por área sume más', () => {
    const dt = { ...DREAM_TEAM.datos, pendientes: [{ tipo: 'por_activar' as const, etiqueta: 'Por activar', cantidad: 8 }] }
    const { items } = itemsAtencionDireccion({ ...EXPERIENCIA, dreamTeam: ok(dt) }, pendientes())
    const postulados = items.find((i) => i.id === 'postulados')
    expect(postulados?.cantidad).toBe(8)
    expect(postulados?.detalle).toBe('DPS 4 · Niños 3 · Global Music 2')
  })

  it('sin el desglose por área, los turnos sin cubrir siguen con su total', () => {
    const { items } = itemsAtencionDireccion({ ...EXPERIENCIA, areas: ERROR }, pendientes())
    expect(items[0]).toMatchObject({ id: 'turnos-sin-cubrir', cantidad: 6, detalle: 'Próximos 7 días' })
  })
})

const COBERTURA_NINOS = ok({
  fecha: '2026-12-13',
  puestos: 28,
  puestosCubiertos: 26,
  porcentaje: 93,
  turnosSinCubrir: 1,
  areas: [
    {
      areaId: 'eq-w',
      area: 'Waumba Land',
      turnoId: 't1',
      turno: 'Primer servicio',
      hora: '09:00',
      minimo: 20,
      esperados: 18,
      faltan: 2,
      // Two salones short: detail, the área is one turno sin cubrir (S6).
      salones: [
        { salonId: 's-1', salon: 'Bebés', minimo: 12, esperados: 10, faltan: 2 },
        { salonId: 's-2', salon: 'Caminantes', minimo: 8, esperados: 7, faltan: 1 },
      ],
    },
  ],
})

describe('itemsAtencionDireccion · Niños (10, 11)', () => {
  it('turnos sin cubrir de su cobertura propia: el conteo del RPC, nunca sus salones', () => {
    const ninos: DatosDireccion = { ...direccionSinLeer('ninos'), unoAUno: ok({ lideres: 7, alDia: 7, atrasados: 0 }), dreamTeam: ok({ ...DREAM_TEAM.datos, pendientes: [], turnosSinCubrir: 0 }), areas: ok([]), ninos: ok([]), programasNinos: ok([]), coberturaNinos: COBERTURA_NINOS }
    const { items } = itemsAtencionDireccion(ninos, pendientes())
    expect(items).toEqual([{ id: 'turnos-sin-cubrir', titulo: 'Turnos sin cubrir', detalle: 'Domingo 13 dic · Waumba Land 9:00 am', cantidad: 1, tono: 'danger', href: '/ninos/voluntarios' }])

    const caida = itemsAtencionDireccion({ ...ninos, coberturaNinos: ERROR }, pendientes())
    expect(caida).toEqual({ items: [], sinLeer: ['Cobertura de Niños'] })
  })

  it('lo que estaba en su «Para responder» pasa aquí: Quiero servir y Marcar Próximo Paso', () => {
    const ninos: DatosDireccion = { ...direccionSinLeer('ninos'), unoAUno: ok({ lideres: 7, alDia: 6, atrasados: 1 }), dreamTeam: DREAM_TEAM, areas: ok([]), ninos: ok([]), programasNinos: ok([]), coberturaNinos: COBERTURA_NINOS }
    expect(ids(ninos, pendientes({ interesServir: 3, marcarProximoPaso: 3 }))).toEqual([
      'turnos-sin-cubrir',
      'servidores-sin-turno',
      'interes-servir',
      'postulados',
      'marcar-proximo-paso',
      'servidores-sin-cuenta',
      'lideres-atrasados',
      'cambios-de-area',
    ])
  })
})

describe('itemsAtencionDireccion · Conexión (08)', () => {
  it('sus talleres por aprobar, sin grupo, retiros y reportes por revisar, más su Dream Team', () => {
    const conexion: DatosDireccion = {
      ...direccionSinLeer('conexion'),
      unoAUno: ok({ lideres: 15, alDia: 14, atrasados: 1 }),
      dreamTeam: ok({ ...DREAM_TEAM.datos, pendientes: [{ tipo: 'sin_cuenta', etiqueta: 'Sin cuenta', cantidad: 5 }], turnosSinCubrir: 1 }),
      areas: ok([]),
      talleres: ok({ edicionesAbiertas: 4, inscritosActivos: 226, inscripcionesPorAprobar: 12, aprobadosSinGrupo: 5, certificadosDelMes: 0 }),
      talleresPorTaller: ok({ asistencia: 82, talleres: [] }),
    }
    const { items } = itemsAtencionDireccion(conexion, pendientes({ inscripcionesTaller: 12, aprobadosSinGrupoTaller: 5, retirosTaller: 1, reportesTallerPorRevisar: 4 }))
    expect(items.map((i) => [i.id, i.cantidad])).toEqual([
      ['turnos-sin-cubrir', 1],
      ['inscripciones-taller', 12],
      ['aprobados-sin-grupo-taller', 5],
      ['servidores-sin-cuenta', 5],
      ['lideres-atrasados', 1],
      ['retiros-taller', 1],
      ['reportes-taller-por-revisar', 4],
    ])
  })
})

describe('itemsAtencionDireccion · Dirección de Grupos de Vida (09)', () => {
  it('grupos sin reporte, en riesgo, solicitudes, 1 a 1 atrasados, casas y grupos sin casa', () => {
    const gdv: DatosDireccion = {
      ...direccionSinLeer('grupos-vida'),
      unoAUno: ok({ lideres: 52, alDia: 48, atrasados: 4 }),
      gruposVida: ok({ grupos: 62, sanos: 47, requierenAtencion: 9, enRiesgo: 5, porSemana: [{ semana: '2026-11-30', porcentaje: 76, presentes: 486, gruposConReporte: 52, gruposActivos: 62 }] }),
      segmentos: ok([]),
      unoAUnoSegmentos: ok([]),
    }
    const { items } = itemsAtencionDireccion(gdv, pendientes({ solicitudesGrupo: 5, casasPorRevisar: 2, gruposSinCasa: 3 }))
    expect(items.map((i) => [i.id, i.cantidad])).toEqual([
      ['grupos-sin-reporte', 9],
      ['grupos-en-riesgo', 5],
      ['solicitudes-grupo', 5],
      ['lideres-atrasados', 4],
      ['casas-por-revisar', 2],
      ['grupos-sin-casa', 3],
    ])
    expect(items[0]).toMatchObject({ titulo: '9 grupos sin reporte', detalle: 'Semana del 30 nov al 6 dic', tono: 'warning', href: '/grupos-vida/reportes/asistencia-semanal' })
  })
})

describe('PENDIENTES_DE_LA_DIRECCION · nada se pierde', () => {
  // Every «Para responder» item the dirección takes out of «Lo tuyo» shows as a row here when it has a count.
  const LLENOS: Record<Direccion, DatosDireccion> = {
    experiencia: EXPERIENCIA,
    dps: { ...direccionSinLeer('dps'), unoAUno: EXPERIENCIA.unoAUno, dreamTeam: DREAM_TEAM, areas: ok([]), proximoPaso: EXPERIENCIA.proximoPaso },
    ninos: { ...direccionSinLeer('ninos'), unoAUno: EXPERIENCIA.unoAUno, dreamTeam: DREAM_TEAM, areas: ok([]), ninos: ok([]), programasNinos: ok([]), coberturaNinos: COBERTURA_NINOS },
    estudiantes: { ...direccionSinLeer('estudiantes'), unoAUno: EXPERIENCIA.unoAUno, dreamTeam: DREAM_TEAM, areas: ok([]), estudiantes: ok([]) },
    conexion: {
      ...direccionSinLeer('conexion'),
      unoAUno: EXPERIENCIA.unoAUno,
      dreamTeam: DREAM_TEAM,
      areas: ok([]),
      talleres: ok({ edicionesAbiertas: 4, inscritosActivos: 1, inscripcionesPorAprobar: 1, aprobadosSinGrupo: 1, certificadosDelMes: 0 }),
      talleresPorTaller: ok({ asistencia: null, talleres: [] }),
    },
    'grupos-vida': {
      ...direccionSinLeer('grupos-vida'),
      unoAUno: EXPERIENCIA.unoAUno,
      gruposVida: ok({ grupos: 1, sanos: 0, requierenAtencion: 1, enRiesgo: 0, porSemana: [] }),
      segmentos: ok([]),
      unoAUnoSegmentos: ok([]),
    },
  }
  const TODOS = pendientes({
    lideresSinReporte: 1,
    marcarProximoPaso: 1,
    solicitudesGrupo: 1,
    casasPorRevisar: 1,
    gruposSinCasa: 1,
    dreamTeam: 1,
    interesServir: 1,
    inscripcionesTaller: 1,
    retirosTaller: 1,
    aprobadosSinGrupoTaller: 1,
    reportesTallerPorRevisar: 1,
    edicionesAbiertasTaller: 1,
  })
  // Shown by a block instead of a row: Dream Team pendientes (its card and rows), ediciones abiertas (Talleres),
  // líderes sin reporte («Grupos sin reporte»).
  const EN_BLOQUE: Record<string, string> = { 'dream-team': 'turnos-sin-cubrir', 'ediciones-abiertas-taller': '', 'lideres-sin-reporte': 'grupos-sin-reporte' }

  it.each(Object.keys(LLENOS) as Direccion[])('%s', (direccion) => {
    const filas = ids(LLENOS[direccion], TODOS)
    for (const tipo of PENDIENTES_DE_LA_DIRECCION[direccion]) {
      const fila = tipo in EN_BLOQUE ? EN_BLOQUE[tipo] : tipo
      if (fila) expect(filas).toContain(fila)
    }
  })
})

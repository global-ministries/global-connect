/**
 * «Requiere atención hoy», «En vivo» and the pantalla grande's data
 * (odd/tasks/copiloto.md T4, S1-S3; artboards 01-05).
 */
import { datosPantalla, enVivo, itemsAtencion } from '@/lib/copiloto/atencion'
import type { DatosCopiloto } from '@/lib/copiloto/cargar'
import { HECHOS_VACIOS, type PendientesInicio } from '@/lib/inicio/hechos'

const ok = <T,>(datos: T) => ({ estado: 'ok' as const, datos })
const ERROR = { estado: 'error' as const }

const IGLESIA: DatosCopiloto = {
  alcance: 'iglesia',
  gruposVida: ok({
    grupos: 62,
    sanos: 47,
    requierenAtencion: 9,
    enRiesgo: 5,
    porSemana: [{ semana: '2026-11-30', porcentaje: 76, presentes: 486, gruposConReporte: 53, gruposActivos: 62 }],
  }),
  unoAUno: ok({ lideres: 52, alDia: 48, atrasados: 4 }),
  interesados: ok({ interesados: 46, cortoPlazo: 21, grupoVida: 14, porUbicar: 32 }),
  dreamTeam: ok({ servidoresActivos: 268, personas: 270, personasEnOrden: 219, porcentajeEnOrden: 81, pendientes: [], turnosSinCubrir: 7 }),
  ninos: ok([{ fecha: '2026-12-06', valor: 162 }]),
  estudiantes: ok([{ fecha: '2026-12-06', valor: 88 }]),
  talleres: ok({ edicionesAbiertas: 4, inscritosActivos: 226, inscripcionesPorAprobar: 12, aprobadosSinGrupo: 5, certificadosDelMes: 9 }),
  soporte: ok({ abiertos: 3, sinAsignar: 1 }),
}

const pendientes = (p: Partial<PendientesInicio>): PendientesInicio => ({ ...HECHOS_VACIOS.pendientes, ...p })

describe('itemsAtencion', () => {
  it('pastor/admin: lo que pide acción en toda la iglesia, lo más urgente primero', () => {
    const { items, sinLeer } = itemsAtencion(IGLESIA, pendientes({ solicitudesGrupo: 5, casasPorRevisar: 2, interesServir: 1, lideresSinReporte: 8, ticketsAbiertos: 3 }))

    expect(items.map((i) => [i.titulo, i.cantidad, i.tono])).toEqual([
      ['Turnos sin cubrir', 7, 'danger'],
      ['9 grupos sin reporte', 9, 'warning'],
      ['Inscripciones por aprobar', 12, 'warning'],
      ['Solicitudes para unirse a un grupo', 5, 'warning'],
      ['Líderes atrasados con sus 1 a 1', 4, 'warning'],
      ['Casas anfitrionas por revisar', 2, 'warning'],
      ['Personas que quieren servir', 1, 'warning'],
      ['Tickets de soporte abiertos', 3, 'info'],
    ])
    // S8 (L24): every group should report; the ones that did not are an alert, to their list (recesos-y-temporadas T6, S6).
    expect(items.find((i) => i.id === 'grupos-sin-reporte')).toMatchObject({ detalle: 'Semana del 30 nov al 6 dic', href: '/grupos-vida/reportes/sin-reporte' })
    expect(items.find((i) => i.id === 'lideres-atrasados')).toMatchObject({
      detalle: 'Pasaron más días de los esperados para su cargo sin hacer 1 a 1 con alguien de su equipo',
      href: '/mis-uno-a-uno?vista=supervision',
    })
    expect(sinLeer).toEqual([])
  })

  it('un solo grupo sin reporte se nombra en singular', () => {
    const uno: DatosCopiloto = { ...IGLESIA, gruposVida: ok({ grupos: 62, sanos: 56, requierenAtencion: 1, enRiesgo: 5, porSemana: [{ semana: '2026-11-30', porcentaje: 76, presentes: 486, gruposConReporte: 61, gruposActivos: 62 }] }) }
    expect(itemsAtencion(uno, pendientes({})).items.find((i) => i.id === 'grupos-sin-reporte')).toMatchObject({ titulo: '1 grupo sin reporte', cantidad: 1, tono: 'warning' })
  })

  it('sin pendientes no hay filas', () => {
    const vacio: DatosCopiloto = {
      ...IGLESIA,
      gruposVida: ok({ grupos: 1, sanos: 1, requierenAtencion: 0, enRiesgo: 0, porSemana: [] }),
      unoAUno: ok({ lideres: 1, alDia: 1, atrasados: 0 }),
      dreamTeam: ok({ servidoresActivos: 1, personas: 1, personasEnOrden: 1, porcentajeEnOrden: 100, pendientes: [], turnosSinCubrir: 0 }),
      talleres: ok({ edicionesAbiertas: 0, inscritosActivos: 0, inscripcionesPorAprobar: 0, aprobadosSinGrupo: 0, certificadosDelMes: 0 }),
      soporte: ok({ abiertos: 0, sinAsignar: 0 }),
    }
    expect(itemsAtencion(vacio, pendientes({}))).toEqual({ items: [], sinLeer: [] })
  })

  it('un bloque que no se pudo leer se nombra en vez de darlo por al día', () => {
    const { items, sinLeer } = itemsAtencion({ ...IGLESIA, dreamTeam: ERROR, soporte: ERROR }, pendientes({}))

    expect(items.map((i) => i.id)).not.toContain('turnos-sin-cubrir')
    expect(sinLeer).toEqual(['Dream Team', 'Soporte'])
  })

  it('director general: su segmento, con grupos en riesgo y sin Dream Team, Talleres ni Soporte', () => {
    const dg: DatosCopiloto = { ...IGLESIA, alcance: 'director-general', dreamTeam: null, ninos: null, estudiantes: null, talleres: null, soporte: null }

    const { items } = itemsAtencion(dg, pendientes({ solicitudesGrupo: 2, casasPorRevisar: 1, interesServir: 4, ticketsAbiertos: 9 }))

    expect(items.map((i) => [i.titulo, i.cantidad])).toEqual([
      ['9 grupos sin reporte', 9],
      ['Grupos en riesgo', 5],
      ['Solicitudes para unirse a un grupo', 2],
      ['Líderes atrasados con sus 1 a 1', 4],
      ['Casas anfitrionas por revisar', 1],
    ])
  })
})

describe('enVivo', () => {
  const ninos = {
    coordinador: {
      turnosSinCubrir: 0,
      enVivo: [
        { campusId: 'c', turnoId: 't1', turno: 'Primer servicio', hora: '09:00', adentro: 0, salieron: 40, esperados: 0, voluntariosFaltantes: 0 },
        { campusId: 'c', turnoId: 't2', turno: 'Segundo servicio', hora: '11:00', adentro: 121, salieron: 0, esperados: 130, voluntariosFaltantes: 2 },
      ],
    },
    operador: { prechecks: [{ campusId: 'c', turnoId: 't2', turno: 'Segundo servicio', hora: '11:00', pendientes: 14 }] },
  }

  it('solo mientras hay un turno en curso: niños adentro, llegando, voluntarios faltantes y estudiantes', () => {
    const estudiantes = {
      subarea: {
        enVivo: [
          { ambitoId: 'a', ambito: null, campusId: null, campus: null, turnoId: 't2', turno: 'Segundo servicio', hora: '11:00', fecha: null, grupos: 6, presentes: 61, ausentes: 3, visitantes: 2, sinMarcar: 0 },
        ],
        voluntarios: [],
        totales: [],
      },
    }
    expect(enVivo({ ninos, estudiantes })).toEqual({ hora: '11:00', ninosAdentro: 121, llegando: 14, voluntariosFaltantes: 2, estudiantesPresentes: 61 })
  })

  // S6: a child or student who stays for both services is in two turno rows; the numbers are one service's.
  it('cuenta un solo servicio, nunca la suma de los turnos', () => {
    const dosTurnos = {
      coordinador: {
        turnosSinCubrir: 0,
        enVivo: [
          { campusId: 'c', turnoId: 't1', turno: 'Primer servicio', hora: '09:00', adentro: 30, salieron: 10, esperados: 40, voluntariosFaltantes: 1 },
          { campusId: 'c', turnoId: 't2', turno: 'Segundo servicio', hora: '11:00', adentro: 121, salieron: 0, esperados: 130, voluntariosFaltantes: 2 },
        ],
      },
      operador: {
        prechecks: [
          { campusId: 'c', turnoId: 't1', turno: 'Primer servicio', hora: '09:00', pendientes: 5 },
          { campusId: 'c', turnoId: 't2', turno: 'Segundo servicio', hora: '11:00', pendientes: 14 },
        ],
      },
    }
    const fila = (hora: string, presentes: number) => ({ ambitoId: 'a', ambito: null, campusId: null, campus: null, turnoId: `t-${hora}`, turno: null, hora, fecha: null, grupos: 6, presentes, ausentes: 0, visitantes: 0, sinMarcar: 0 })
    const estudiantes = { subarea: { enVivo: [fila('09:00', 20), fila('11:00', 61)], voluntarios: [], totales: [] } }

    expect(enVivo({ ninos: dosTurnos, estudiantes })).toEqual({ hora: '11:00', ninosAdentro: 121, llegando: 14, voluntariosFaltantes: 2, estudiantesPresentes: 61 })
  })

  it('fuera de un turno (nadie adentro ni presente) no se muestra', () => {
    expect(enVivo({ ninos: {}, estudiantes: {} })).toBeNull()
    const sinNadie = { coordinador: { turnosSinCubrir: 0, enVivo: [{ ...ninos.coordinador.enVivo[0] }] } }
    expect(enVivo({ ninos: sinNadie, estudiantes: {} })).toBeNull()
  })
})

describe('datosPantalla (S3: solo conteos, nunca nombres)', () => {
  // Every string the pantalla grande receives: ISO dates, the fixed keys and labels of the blocks, never free text.
  function textos(valor: unknown): string[] {
    if (typeof valor === 'string') return [valor]
    if (Array.isArray(valor)) return valor.flatMap(textos)
    if (valor && typeof valor === 'object') return Object.values(valor).flatMap(textos)
    return []
  }

  it('lleva números, fechas y etiquetas fijas; ni enlaces ni nombres', () => {
    const atencion = itemsAtencion(IGLESIA, pendientes({ solicitudesGrupo: 5 }))
    const datos = datosPantalla(IGLESIA, { personas: 1214, nuevos: 38 }, atencion, 3)

    expect(datos).toMatchObject({ personas: 1214, nuevos: 38, gruposSinCasa: 3 })
    expect(datos.atencion[0]).toEqual({ id: 'turnos-sin-cubrir', titulo: 'Turnos sin cubrir', detalle: 'Próximos 7 días · Dream Team', cantidad: 7, tono: 'danger' })
    const permitidos = new Set([
      'ok',
      'error',
      ...atencion.items.flatMap((i) => [i.id, i.titulo, i.detalle, i.tono]),
    ])
    for (const texto of textos(datos)) {
      expect(/^\d{4}-\d{2}-\d{2}$/.test(texto) || permitidos.has(texto)).toBe(true)
    }
  })
})

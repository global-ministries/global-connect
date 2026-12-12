/**
 * Readers of the directors' copiloto RPCs (odd/tasks/copiloto.md T5, S4;
 * payloads in supabase/migrations/20261208420000_copiloto_direcciones.sql
 * and 20261208430000_copiloto_direcciones_2.sql). Pure and client-safe, the
 * conventions of datos.ts: counts, ISO dates, ids and the labels of equipos,
 * segmentos and talleres, never a person (S3). Only the keys named here are
 * read, so a name in a payload never reaches the screen. A payload without
 * the counts its block needs reads as null (its error state); a malformed
 * item of a list is left out.
 */
import { conteo, conteos, fecha, objeto, porFecha, type Registro } from './datos'

/** One equipo of dream_team_areas_resumen; each counts its whole subtree. Coverage is null outside the Dream Team coverage rule (Niños, Estudiantes). */
export type AreaDreamTeam = {
  equipoId: string
  /** null: a top of the caller's scope. */
  padreId: string | null
  equipo: string
  nivel: number
  servidoresActivos: number
  personas: number
  personasEnOrden: number
  porcentajeEnOrden: number | null
  sinCuenta: number
  porActivar: number
  porActivarSinProximoPaso: number
  turnosSinCubrir: number | null
  puestos: number | null
  puestosCubiertos: number | null
  porcentajeCobertura: number | null
}

export type CoberturaAlcance = { puestos: number; cubiertos: number; porcentaje: number }

export type EdicionProximoPaso = { edicionId: string; fechaInicio: string; inscritos: number }

/** proximo_paso_resumen: ediciones and terminados are null when the taller is not the caller's (not DPS / Experiencia). */
export type ResumenProximoPaso = { ediciones: EdicionProximoPaso[] | null; terminados30Dias: number | null; voluntariosSinMarca: number }

/** One Sunday of ninos_programas_serie: distinct children per program and the first-timers of the day. */
export type DomingoProgramas = { fecha: string; primeraVez: number; waumba: number; upstreet: number }

export type SegmentoGdv = { segmentoId: string; segmento: string; grupos: number; porcentaje: number | null }

export type SegmentoUnoAUno = { segmentoId: string; segmento: string; lideres: number; alDia: number; atrasados: number }

export type UnoAUnoSegmentos = { totales: { lideres: number; alDia: number; atrasados: number }; segmentos: SegmentoUnoAUno[] }

export type TallerCortoPlazo = { tallerId: string; taller: string; grupos: number; participantes: number; asistencia: number | null }

export type TalleresPorTaller = { asistencia: number | null; talleres: TallerCortoPlazo[] }

/** One salón under an área and turno of ninos_cobertura_resumen: detail only, never in a total (S6). */
export type SalonCoberturaNinos = { salonId: string; salon: string; minimo: number; esperados: number; faltan: number }

/** One área and turno with a minimum: the rows the totals come from. */
export type AreaCoberturaNinos = {
  areaId: string
  area: string
  turnoId: string
  turno: string | null
  hora: string | null
  minimo: number
  esperados: number
  faltan: number
  salones: SalonCoberturaNinos[]
}

/** ninos_cobertura_resumen (20261208440000, L20): the next Sunday's coverage, totals as the RPC gives them. */
export type CoberturaNinos = { fecha: string; puestos: number; puestosCubiertos: number; porcentaje: number | null; turnosSinCubrir: number; areas: AreaCoberturaNinos[] }

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const porcentaje = (v: unknown): number | null => {
  const n = conteo(v)
  return n !== null && n <= 100 ? n : null
}

/** The items of `lista` that `leer` accepts; null when it is not a list. */
function lista<T>(raw: unknown, leer: (r: Registro) => T | null): T[] | null {
  if (!Array.isArray(raw)) return null
  return raw.flatMap((x) => {
    const r = objeto(x)
    const item = r && leer(r)
    return item ? [item] : []
  })
}

export function leerAreasDreamTeam(raw: unknown): AreaDreamTeam[] | null {
  return lista(objeto(raw)?.equipos, (r) => {
    const equipoId = texto(r.equipo_id)
    const equipo = texto(r.equipo)
    const nivel = conteo(r.nivel)
    const c = conteos(r, {
      servidoresActivos: 'servidores_activos',
      personas: 'personas',
      personasEnOrden: 'personas_en_orden',
      sinCuenta: 'sin_cuenta',
      porActivar: 'por_activar',
      porActivarSinProximoPaso: 'por_activar_sin_proximo_paso',
    })
    if (!equipoId || !equipo || nivel === null || !c) return null
    return {
      equipoId,
      padreId: texto(r.padre_id),
      equipo,
      nivel,
      ...c,
      porcentajeEnOrden: porcentaje(r.porcentaje_en_orden),
      turnosSinCubrir: conteo(r.turnos_sin_cubrir),
      puestos: conteo(r.puestos),
      puestosCubiertos: conteo(r.puestos_cubiertos),
      porcentajeCobertura: porcentaje(r.porcentaje_cobertura),
    }
  })
}

const cabezas = (areas: readonly AreaDreamTeam[]) => areas.filter((a) => a.padreId === null)

/** The rows of «Por área»: with one top (Experiencia, Niños) its children; with several (an equipo-level director), the tops. */
export function areasVisibles(areas: readonly AreaDreamTeam[]): AreaDreamTeam[] {
  const tops = cabezas(areas)
  return tops.length === 1 ? areas.filter((a) => a.padreId === tops[0].equipoId) : tops
}

/**
 * «Cobertura del domingo» of the whole scope (S6): the single top's own row, which already counts its subtree;
 * never a sum of rows. With several tops there is no row for the whole scope: null (the screen keeps the
 * RPC's turnos sin cubrir). null without puestos.
 */
export function coberturaDelAlcance(areas: readonly AreaDreamTeam[]): CoberturaAlcance | null {
  const tops = cabezas(areas)
  const top = tops.length === 1 ? tops[0] : null
  if (!top || !top.puestos || top.puestosCubiertos === null || top.porcentajeCobertura === null) return null
  return { puestos: top.puestos, cubiertos: top.puestosCubiertos, porcentaje: top.porcentajeCobertura }
}

export function leerProximoPaso(raw: unknown): ResumenProximoPaso | null {
  const f = objeto(raw)
  const voluntariosSinMarca = conteo(f?.voluntarios_sin_marca)
  if (!f || voluntariosSinMarca === null) return null
  const ediciones = lista(f.ediciones, (r): EdicionProximoPaso | null => {
    const edicionId = texto(r.edicion_id)
    const fechaInicio = fecha(r.fecha_inicio)
    const inscritos = conteo(r.inscritos)
    return edicionId && fechaInicio && inscritos !== null ? { edicionId, fechaInicio, inscritos } : null
  })
  return { ediciones: ediciones && [...ediciones].sort((a, b) => (a.fechaInicio < b.fechaInicio ? -1 : 1)), terminados30Dias: conteo(f.terminados_30_dias), voluntariosSinMarca }
}

export function leerProgramasNinos(raw: unknown): DomingoProgramas[] | null {
  const domingos = lista(objeto(raw)?.domingos, (r): DomingoProgramas | null => {
    const dia = fecha(r.fecha)
    if (!dia) return null
    const programas = Array.isArray(r.por_programa) ? r.por_programa.map(objeto) : []
    const ninos = (programa: string) => conteo(programas.find((p) => p?.programa === programa)?.ninos) ?? 0
    return { fecha: dia, primeraVez: conteo(r.primera_vez) ?? 0, waumba: ninos('waumba'), upstreet: ninos('upstreet') }
  })
  return domingos && domingos.sort(porFecha)
}

export function leerSegmentosGdv(raw: unknown): SegmentoGdv[] | null {
  return lista(objeto(raw)?.segmentos, (r) => {
    const segmentoId = texto(r.segmento_id)
    const segmento = texto(r.segmento)
    const grupos = conteo(r.grupos)
    return segmentoId && segmento && grupos !== null ? { segmentoId, segmento, grupos, porcentaje: porcentaje(r.porcentaje) } : null
  })
}

const UNO_A_UNO = { lideres: 'lideres', alDia: 'al_dia', atrasados: 'atrasados' } as const

/** uno_a_uno_segmentos_resumen: counts only (S3), never who. */
export function leerUnoAUnoSegmentos(raw: unknown): UnoAUnoSegmentos | null {
  const f = objeto(raw)
  const totales = conteos(objeto(f?.totales), UNO_A_UNO)
  const segmentos = lista(f?.segmentos, (r) => {
    const segmentoId = texto(r.segmento_id)
    const segmento = texto(r.segmento)
    const c = conteos(r, UNO_A_UNO)
    return segmentoId && segmento && c ? { segmentoId, segmento, ...c } : null
  })
  return totales && segmentos ? { totales, segmentos } : null
}

/**
 * The totals are the RPC's (puestos and cubiertos of the área rows, distinct people); the área rows are the
 * breakdown and each salón row goes under its área and turno as detail. Nothing here adds rows up (S6).
 */
export function leerCoberturaNinos(raw: unknown): CoberturaNinos | null {
  const f = objeto(raw)
  const dia = fecha(f?.fecha)
  const totales = conteos(f, { puestos: 'puestos', puestosCubiertos: 'puestos_cubiertos', turnosSinCubrir: 'turnos_sin_cubrir' })
  const filas = lista(f?.filas, (r) => {
    const areaId = texto(r.area_id)
    const area = texto(r.area)
    const turnoId = texto(r.turno_id)
    const c = conteos(r, { minimo: 'minimo', esperados: 'esperados', faltan: 'faltan' })
    const tipo = r.tipo === 'area' || r.tipo === 'salon' ? r.tipo : null
    return areaId && area && turnoId && c && tipo ? { tipo, areaId, area, turnoId, turno: texto(r.turno), hora: texto(r.hora), salonId: texto(r.salon_id), salon: texto(r.salon), ...c } : null
  })
  if (!f || !dia || !totales || !filas) return null
  const areas = filas
    .filter((x) => x.tipo === 'area')
    .map(({ areaId, area, turnoId, turno, hora, minimo, esperados, faltan }): AreaCoberturaNinos => ({
      areaId,
      area,
      turnoId,
      turno,
      hora,
      minimo,
      esperados,
      faltan,
      salones: filas.flatMap((s) =>
        s.tipo === 'salon' && s.areaId === areaId && s.turnoId === turnoId && s.salonId && s.salon
          ? [{ salonId: s.salonId, salon: s.salon, minimo: s.minimo, esperados: s.esperados, faltan: s.faltan }]
          : [],
      ),
    }))
  return { fecha: dia, ...totales, porcentaje: porcentaje(f.porcentaje_cobertura), areas }
}

export function leerTalleresPorTaller(raw: unknown): TalleresPorTaller | null {
  const f = objeto(raw)
  const talleres = lista(f?.talleres, (r) => {
    const tallerId = texto(r.taller_id)
    const taller = texto(r.taller)
    const c = conteos(r, { grupos: 'grupos', participantes: 'participantes' })
    return tallerId && taller && c ? { tallerId, taller, ...c, asistencia: porcentaje(r.asistencia) } : null
  })
  return talleres ? { asistencia: porcentaje(f?.asistencia), talleres } : null
}

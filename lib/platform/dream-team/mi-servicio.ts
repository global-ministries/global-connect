/**
 * Mi servicio de Dream Team (odd/tasks/mi-servicio-dream-team.md, T1, S2):
 * what a servidor sees of their own service.
 *
 * The database answers only about the caller
 * (dream_team_mi_servicio(), 20261208150000_dream_team_mi_servicio.sql): one
 * entry per active servicio with its equipo and the route of áreas from the
 * root, its rol and nivel, its turnos (weekly with their frequency, or dated
 * with the caller's assigned dates from today) and the teammates of the
 * equipo (name and rol only, never contact data). This module maps that
 * answer, dropping malformed rows, and computes the next service dates.
 *
 * Dates are ISO "YYYY-MM-DD" calendar days computed in UTC, as
 * frecuencia-turno.ts does, so a timezone never shifts a day.
 *
 * rutaAsistencia (odd/tasks/feedback-engels.md, S3): the attendance planilla
 * of a date already reached, for who directs or coordinates the equipo.
 */
import { esUuid } from './alta-persona'
import { FRECUENCIA_SEMANAL, sirveEnDomingo, validarFrecuencia, type FrecuenciaTurno } from './frecuencia-turno'
import { esNivelRol } from './nivel-rol'
import type { TipoTurno } from './turno-fechas'
import type { DreamTeamNivelRol } from './types'

export interface FechaAsignada {
  /** "YYYY-MM-DD". */
  readonly fecha: string
  /** "HH:MM": the date's own hour, or the turno's. */
  readonly hora: string
}

export interface TurnoMiServicio {
  readonly id: string
  readonly nombre: string
  /** 0 = domingo … 6 = sábado; a reference only on a dated turno. */
  readonly diaSemana: number
  /** "HH:MM". */
  readonly hora: string
  readonly tipo: TipoTurno
  /** Weekly turnos only; a dated turno reads `semanal`. */
  readonly frecuencia: FrecuenciaTurno
  /** Dated turnos only: the caller's assigned dates from today, soonest first. */
  readonly fechas: readonly FechaAsignada[]
}

export interface CompaneroEquipo {
  readonly personaId: string
  readonly nombre: string
  readonly apellido: string
  readonly rol: string
}

export interface MiServicioDreamTeam {
  readonly servicioId: string
  readonly equipo: {
    readonly id: string
    readonly nombre: string
    /** Labels from the root down to the equipo. */
    readonly ruta: readonly string[]
  }
  readonly rol: { readonly nombre: string; readonly nivel: DreamTeamNivelRol }
  readonly turnos: readonly TurnoMiServicio[]
  readonly companeros: readonly CompaneroEquipo[]
}

export interface ProximaFecha {
  readonly turnoId: string
  readonly turnoNombre: string
  /** "YYYY-MM-DD". */
  readonly fecha: string
  /** "HH:MM". */
  readonly hora: string
}

type Objeto = Record<string, unknown>

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/
const DIA_MS = 86_400_000

const objeto = (v: unknown): Objeto | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Objeto) : null)
const texto = (v: unknown): string => (typeof v === 'string' ? v : '')
const leerVarios = <T>(v: unknown, leer: (x: unknown) => T | null): T[] =>
  (Array.isArray(v) ? v : []).map(leer).filter((x): x is T => x !== null)

/** Days since the epoch of an ISO calendar day, or null when it is not a real day. */
function diaDe(iso: string): number | null {
  const partes = ISO.exec(iso)
  if (!partes) return null
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])]
  const fecha = new Date(Date.UTC(anio, mes - 1, dia))
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null
  return fecha.getTime() / DIA_MS
}

const isoDe = (dia: number): string => new Date(dia * DIA_MS).toISOString().slice(0, 10)

// ── Mapper ───────────────────────────────────────────────────────────────

function leerFecha(v: unknown): FechaAsignada | null {
  const f = objeto(v)
  if (!f || typeof f.fecha !== 'string' || diaDe(f.fecha) === null || !HORA.test(texto(f.hora))) return null
  return { fecha: f.fecha, hora: texto(f.hora) }
}

function leerTurno(v: unknown): TurnoMiServicio | null {
  const t = objeto(v)
  if (!t || !esUuid(t.id) || !HORA.test(texto(t.hora))) return null
  if (typeof t.dia_semana !== 'number' || !Number.isInteger(t.dia_semana) || t.dia_semana < 0 || t.dia_semana > 6) return null
  const frecuencia = validarFrecuencia({ frecuencia: t.frecuencia, fechaAncla: t.fecha_ancla })
  const tipo: TipoTurno = t.tipo === 'fechas' ? 'fechas' : 'semanal'
  return {
    id: t.id,
    nombre: texto(t.nombre),
    diaSemana: t.dia_semana,
    hora: texto(t.hora),
    tipo,
    frecuencia: frecuencia.ok ? frecuencia.valor : FRECUENCIA_SEMANAL,
    fechas: tipo === 'fechas' ? leerVarios(t.fechas, leerFecha).sort((a, b) => a.fecha.localeCompare(b.fecha)) : [],
  }
}

function leerCompanero(v: unknown): CompaneroEquipo | null {
  const c = objeto(v)
  if (!c || !esUuid(c.persona_id)) return null
  return { personaId: c.persona_id, nombre: texto(c.nombre), apellido: texto(c.apellido), rol: texto(c.rol) }
}

function leerServicio(v: unknown): MiServicioDreamTeam | null {
  const s = objeto(v)
  const equipo = objeto(s?.equipo)
  const rol = objeto(s?.rol)
  if (!s || !esUuid(s.servicio_id) || !equipo || !esUuid(equipo.id) || !rol || texto(rol.nombre) === '') return null
  return {
    servicioId: s.servicio_id,
    equipo: {
      id: equipo.id,
      nombre: texto(equipo.nombre),
      ruta: Array.isArray(equipo.ruta) ? equipo.ruta.filter((x): x is string => typeof x === 'string') : [],
    },
    rol: { nombre: texto(rol.nombre), nivel: esNivelRol(rol.nivel) ? rol.nivel : 'voluntario' },
    turnos: leerVarios(s.turnos, leerTurno),
    companeros: leerVarios(s.companeros, leerCompanero),
  }
}

/** Reads dream_team_mi_servicio(); anything but a list reads as no servicios. */
export function mapMiServicio(data: unknown): MiServicioDreamTeam[] {
  return leerVarios(data, leerServicio)
}

// ── Next dates ───────────────────────────────────────────────────────────

/** Up to `n` dates of a weekly turno from `desde` (a day number), honouring its frequency. */
function fechasSemanales(turno: TurnoMiServicio, desde: number, n: number): ProximaFecha[] {
  const primero = desde + ((turno.diaSemana - new Date(desde * DIA_MS).getUTCDay() + 7) % 7)
  const fechas: ProximaFecha[] = []
  // A biweekly turno serves every other week: 2n weeks always hold n dates.
  for (let semana = 0; fechas.length < n && semana < 2 * n; semana++) {
    const fecha = isoDe(primero + 7 * semana)
    if (sirveEnDomingo(turno.frecuencia, fecha)) {
      fechas.push({ turnoId: turno.id, turnoNombre: turno.nombre, fecha, hora: turno.hora })
    }
  }
  return fechas
}

/**
 * The next `n` service dates of these turnos from `hoy` (included), soonest
 * first and by hour: a weekly turno on its weekday every week, or every other
 * week from its anchor when biweekly (the rule of frecuencia-turno.ts); a dated
 * turno only on its assigned dates. Nothing for an invalid `hoy` or `n` < 1.
 */
export function proximasFechas(turnos: readonly TurnoMiServicio[], hoy: string, n: number): ProximaFecha[] {
  const desde = diaDe(hoy)
  if (desde === null || !Number.isInteger(n) || n < 1) return []
  const todas = turnos.flatMap((turno) =>
    turno.tipo === 'fechas'
      ? turno.fechas
          .filter((f) => f.fecha >= hoy)
          .map((f) => ({ turnoId: turno.id, turnoNombre: turno.nombre, fecha: f.fecha, hora: f.hora }))
      : fechasSemanales(turno, desde, n),
  )
  return todas
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora) || a.turnoNombre.localeCompare(b.turnoNombre, 'es'))
    .slice(0, n)
}

// ── Attendance ───────────────────────────────────────────────────────────

/** The levels that take the attendance of their equipo (dream-team-asistencia: direction and coordination). */
const NIVELES_ASISTENCIA: ReadonlySet<DreamTeamNivelRol> = new Set<DreamTeamNivelRol>(['director', 'coordinador'])

/**
 * /dream-team/asistencia at this equipo, turno and date when the date is
 * today or past (`hoy` in Caracas) and the rol directs or coordinates; null
 * otherwise (a future date stays information). The page and its RPCs decide
 * again who may mark.
 */
export function rutaAsistencia(
  servicio: Pick<MiServicioDreamTeam, 'equipo' | 'rol'>,
  fecha: Pick<ProximaFecha, 'turnoId' | 'fecha'>,
  hoy: string,
): string | null {
  if (!NIVELES_ASISTENCIA.has(servicio.rol.nivel) || fecha.fecha > hoy) return null
  const consulta = new URLSearchParams({ area: servicio.equipo.id, turno: fecha.turnoId, fecha: fecha.fecha })
  return `/dream-team/asistencia?${consulta.toString()}`
}

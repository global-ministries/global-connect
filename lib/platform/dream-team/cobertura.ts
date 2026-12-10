/**
 * Dream Team — coverage of the áreas a director or coordinator follows
 * (odd/tasks/dream-team-asistencia.md, T5, S6, S7): the typed loader of
 * dream_team_cobertura_resumen() (20261208350000, contract in L6).
 *
 * The database decides scope (the dream_team_pendientes scope without Niños
 * and Estudiantes, whose servers have their own screens) and what counts:
 * the turnos of hoy .. hoy + 6 below their área's minimum (faltan N), who
 * missed each turno's last occurrence, and `urgentes_turnos`, the uncovered
 * turnos that add to the Pendientes counter as urgent (S6). This module maps
 * the jsonb; malformed entries are dropped and any failed read is the empty
 * coverage, like the other Pendientes reads.
 */
import type { Database } from '@/lib/supabase/database.types'

export interface TurnoSinCubrir {
  readonly areaId: string
  readonly area: string
  /** The equipo holding the minimum; the área itself when the minimum is on it. */
  readonly subareaId: string
  readonly subarea: string
  readonly turnoId: string
  readonly turno: string
  /** `HH:MM:SS`, the planned date's when set. */
  readonly hora: string | null
  /** `YYYY-MM-DD`, within hoy .. hoy + 6. */
  readonly fecha: string
  readonly esperados: number
  readonly minimo: number
  readonly faltan: number
}

export interface PersonaFalta {
  readonly personaId: string
  /** Nombre and apellido. */
  readonly nombre: string
  readonly subareaId: string
  readonly subarea: string
}

/** The ausentes of one turno's last past occurrence in one área. */
export interface FaltaUltimoTurno {
  readonly areaId: string
  readonly area: string
  readonly turnoId: string
  readonly turno: string
  readonly hora: string | null
  readonly fecha: string
  /** The people listed. */
  readonly ausentes: number
  readonly personas: readonly PersonaFalta[]
}

export interface CoberturaSubarea {
  readonly areaId: string
  readonly area: string
  readonly subareaId: string
  readonly subarea: string
  readonly turnosSinCubrir: number
  readonly faltas: number
}

export interface CoberturaDreamTeam {
  readonly turnosSinCubrir: readonly TurnoSinCubrir[]
  readonly faltasUltimoTurno: readonly FaltaUltimoTurno[]
  readonly porSubarea: readonly CoberturaSubarea[]
  /** S6: the uncovered turnos, urgent in the Pendientes counter. */
  readonly urgentesTurnos: number
}

export const COBERTURA_VACIA: CoberturaDreamTeam = { turnosSinCubrir: [], faltasUltimoTurno: [], porSubarea: [], urgentesTurnos: 0 }

type Fila = Record<string, unknown>

const objeto = (v: unknown): Fila | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Fila) : null)
const filas = (v: unknown): Fila[] => (Array.isArray(v) ? v.map(objeto).filter((f): f is Fila => f !== null) : [])
const id = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const texto = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const entero = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)

function mapTurno(f: Fila): TurnoSinCubrir[] {
  const areaId = id(f.area_id)
  const subareaId = id(f.subarea_id)
  const turnoId = id(f.turno_id)
  const fecha = id(f.fecha)
  const faltan = entero(f.faltan)
  if (!areaId || !subareaId || !turnoId || !fecha || faltan === 0) return []
  return [
    {
      areaId,
      area: texto(f.area),
      subareaId,
      subarea: texto(f.subarea),
      turnoId,
      turno: texto(f.turno),
      hora: id(f.hora),
      fecha,
      esperados: entero(f.esperados),
      minimo: entero(f.minimo),
      faltan,
    },
  ]
}

function mapPersona(f: Fila): PersonaFalta[] {
  const personaId = id(f.persona_id)
  const subareaId = id(f.subarea_id)
  if (!personaId || !subareaId) return []
  const nombre = [texto(f.nombre), texto(f.apellido)].filter(Boolean).join(' ')
  return [{ personaId, nombre: nombre || 'Persona sin nombre', subareaId, subarea: texto(f.subarea) }]
}

function mapFalta(f: Fila): FaltaUltimoTurno[] {
  const areaId = id(f.area_id)
  const turnoId = id(f.turno_id)
  const fecha = id(f.fecha)
  const personas = filas(f.personas).flatMap(mapPersona)
  if (!areaId || !turnoId || !fecha || personas.length === 0) return []
  return [{ areaId, area: texto(f.area), turnoId, turno: texto(f.turno), hora: id(f.hora), fecha, ausentes: personas.length, personas }]
}

function mapSubarea(f: Fila): CoberturaSubarea[] {
  const areaId = id(f.area_id)
  const subareaId = id(f.subarea_id)
  if (!areaId || !subareaId) return []
  return [{ areaId, area: texto(f.area), subareaId, subarea: texto(f.subarea), turnosSinCubrir: entero(f.turnos_sin_cubrir), faltas: entero(f.faltas) }]
}

/** The answer of dream_team_cobertura_resumen(); `{}` (no scope) or anything else unreadable is the empty coverage. */
export function mapCobertura(data: unknown): CoberturaDreamTeam {
  const c = objeto(data)
  if (!c) return COBERTURA_VACIA
  return {
    turnosSinCubrir: filas(c.turnos_sin_cubrir).flatMap(mapTurno),
    faltasUltimoTurno: filas(c.faltas_ultimo_turno).flatMap(mapFalta),
    porSubarea: filas(c.por_subarea).flatMap(mapSubarea),
    urgentesTurnos: entero(c.urgentes_turnos),
  }
}

/** Grouped by área, then sub-área (S7); the order inside each group is kept. */
export function ordenarPorSubarea<T extends { readonly area: string; readonly subarea: string }>(lista: readonly T[]): T[] {
  return [...lista].sort((a, b) => a.area.localeCompare(b.area, 'es') || a.subarea.localeCompare(b.subarea, 'es'))
}

type RpcCobertura = (
  fn: 'dream_team_cobertura_resumen',
) => PromiseLike<{ data: Database['public']['Functions']['dream_team_cobertura_resumen']['Returns'] | null; error: unknown }>

/** The caller's coverage; the empty one when the read fails. */
export async function fetchCobertura(supabase: { rpc?: unknown }): Promise<CoberturaDreamTeam> {
  if (typeof supabase.rpc !== 'function') return COBERTURA_VACIA
  try {
    const { data, error } = await (supabase.rpc as RpcCobertura).call(supabase, 'dream_team_cobertura_resumen')
    return error ? COBERTURA_VACIA : mapCobertura(data)
  } catch {
    return COBERTURA_VACIA
  }
}

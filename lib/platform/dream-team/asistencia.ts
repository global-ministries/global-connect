/**
 * Dream Team — attendance of the servers of any área
 * (odd/tasks/dream-team-asistencia.md, T4, S2-S5), over the T1 / T2 RPCs
 * (supabase/migrations/20261208330000_dream_team_asistencia_config.sql,
 * 20261208340000_dream_team_asistencia_general.sql):
 *
 * - reading dream_team_asistencia_marcables (the área · turno · fecha picker,
 *   newest first) and dream_team_asistencia_planilla (who was expected, the
 *   extras already marked, the mark, the DPS notice and the estado efectivo);
 * - the counts, the sub-área groups and who can still be added as an extra;
 * - the Spanish sentence of every RPC error, 42501 included;
 * - two reads with the caller's client: the active servers of an área (the
 *   extras and the people one may designate; RLS scopes the servicios and
 *   dream_team_resolver_nombres the names) and what the caller may configure
 *   on an área (the capability checks of the T1 RPCs).
 *
 * The database decides who may mark, the window and who was expected; this
 * module only reads and words what it says.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/supabase/database.types'

import { fetchPartesNombresPersonas } from './personas'
import { etiquetaFecha } from './turno-fechas'
import type { PersonaId } from './types'

type DbClient = SupabaseClient<Database, 'public'>

export type EstadoAsistencia = 'presente' | 'justificado' | 'ausente'

export const ESTADOS_ASISTENCIA: readonly EstadoAsistencia[] = ['presente', 'justificado', 'ausente']

export const RUTA_ASISTENCIA = '/dream-team/asistencia'
export const RUTA_CONFIGURACION_ASISTENCIA = '/dream-team/asistencia/configuracion'

const texto = (valor: unknown): string => (typeof valor === 'string' ? valor : '')
const textoONulo = (valor: unknown): string | null => (typeof valor === 'string' ? valor : null)
const estado = (valor: unknown): EstadoAsistencia | null =>
  ESTADOS_ASISTENCIA.includes(valor as EstadoAsistencia) ? (valor as EstadoAsistencia) : null
const registro = (valor: unknown): Record<string, unknown> =>
  valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {}

// ── The picker ───────────────────────────────────────────────────────

/** One área · turno · fecha the caller may take attendance for. */
export interface Marcable {
  readonly equipoId: string
  readonly equipo: string
  readonly turnoId: string
  readonly turno: string
  /** HH:MM. */
  readonly hora: string
  readonly campusId: string
  readonly campus: string
  readonly fecha: string
}

/** The rows of dream_team_asistencia_marcables, in its order (newest date first). */
export function leerMarcables(data: unknown): Marcable[] {
  if (!Array.isArray(data)) return []
  return data.flatMap((fila) => {
    const r = registro(fila)
    const equipoId = texto(r.equipo_id)
    const turnoId = texto(r.turno_id)
    const fecha = texto(r.fecha)
    if (!equipoId || !turnoId || !fecha) return []
    return [
      {
        equipoId,
        equipo: texto(r.equipo),
        turnoId,
        turno: texto(r.turno),
        hora: texto(r.hora).slice(0, 5),
        campusId: texto(r.campus_id),
        campus: texto(r.campus),
        fecha,
      },
    ]
  })
}

/** The value of a picker option. */
export const claveMarcable = (m: Pick<Marcable, 'equipoId' | 'turnoId' | 'fecha'>): string => `${m.equipoId}|${m.turnoId}|${m.fecha}`

/** The one of the URL (`?area&turno&fecha`), else the most recent; null when there is none. */
export function elegirMarcable(
  marcables: readonly Marcable[],
  { area, turno, fecha }: { readonly area?: string; readonly turno?: string; readonly fecha?: string },
): Marcable | null {
  return marcables.find((m) => m.equipoId === area && m.turnoId === turno && m.fecha === fecha) ?? marcables[0] ?? null
}

/** «Producción · Domingo 9am · Domingo 6 dic»; the campus after the turno when the list spans several. */
export function etiquetaMarcable(m: Marcable, hoy: string, conCampus = false): string {
  const turno = conCampus && m.campus ? `${m.turno} (${m.campus})` : m.turno
  return `${m.equipo} · ${turno} · ${etiquetaFecha(m.fecha, hoy)}`
}

export function urlAsistencia(m: Pick<Marcable, 'equipoId' | 'turnoId' | 'fecha'>): string {
  const q = new URLSearchParams({ area: m.equipoId, turno: m.turnoId, fecha: m.fecha })
  return `${RUTA_ASISTENCIA}?${q.toString()}`
}

// ── The planilla ─────────────────────────────────────────────────────

export interface FilaAsistencia {
  readonly servicioId: string
  readonly personaId: string
  readonly nombre: string
  readonly apellido: string | null
  readonly subareaId: string
  readonly subarea: string
  /** false: an extra (came without being expected, S4). */
  readonly esperado: boolean
  /** The stored mark. */
  readonly estado: EstadoAsistencia | null
  /** DPS has a notice of not coming for that date (S5). */
  readonly justificadoPorDps: boolean
  readonly marcadoAt: string | null
  /** The mark; else justificado by a DPS notice; else ausente once the window closed (S3); else null. */
  readonly estadoEfectivo: EstadoAsistencia | null
}

export interface PlanillaAsistencia {
  readonly equipoId: string
  readonly equipo: string
  readonly turnoId: string
  readonly turno: string
  readonly fecha: string
  readonly hoy: string
  /** Inside the window: the same day up to 14 days after. */
  readonly editable: boolean
  readonly servidores: readonly FilaAsistencia[]
}

export function leerPlanillaAsistencia(data: unknown): PlanillaAsistencia {
  const r = registro(data)
  const servidores = Array.isArray(r.servidores) ? r.servidores : []
  return {
    equipoId: texto(r.equipo_id),
    equipo: texto(r.equipo),
    turnoId: texto(r.turno_id),
    turno: texto(r.turno),
    fecha: texto(r.fecha),
    hoy: texto(r.hoy),
    editable: r.editable === true,
    servidores: servidores.map((s) => {
      const v = registro(s)
      return {
        servicioId: texto(v.servicio_id),
        personaId: texto(v.persona_id),
        nombre: texto(v.nombre),
        apellido: textoONulo(v.apellido),
        subareaId: texto(v.subarea_id),
        subarea: texto(v.subarea),
        esperado: v.esperado === true,
        estado: estado(v.estado),
        justificadoPorDps: v.justificado_por_dps === true,
        marcadoAt: textoONulo(v.marcado_at),
        estadoEfectivo: estado(v.estado_efectivo),
      }
    }),
  }
}

export const nombreFila = (f: Pick<FilaAsistencia, 'nombre' | 'apellido'>): string => [f.nombre, f.apellido].filter(Boolean).join(' ')

export interface ConteoAsistencia {
  readonly presentes: number
  readonly justificados: number
  readonly ausentes: number
  readonly sinMarcar: number
}

/** By the estado efectivo: a DPS notice counts as justificado, an unmarked row after the window as ausente. */
export function contarAsistencia(filas: readonly FilaAsistencia[]): ConteoAsistencia {
  const c = { presentes: 0, justificados: 0, ausentes: 0, sinMarcar: 0 }
  for (const f of filas) {
    if (f.estadoEfectivo === 'presente') c.presentes++
    else if (f.estadoEfectivo === 'justificado') c.justificados++
    else if (f.estadoEfectivo === 'ausente') c.ausentes++
    else c.sinMarcar++
  }
  return c
}

export interface GrupoSubarea {
  readonly id: string
  readonly nombre: string
  readonly filas: readonly FilaAsistencia[]
}

/** One group per sub-área, in the order the planilla comes (by sub-área, then name). */
export function agruparPorSubarea(filas: readonly FilaAsistencia[]): GrupoSubarea[] {
  const grupos = new Map<string, { id: string; nombre: string; filas: FilaAsistencia[] }>()
  for (const f of filas) {
    const g = grupos.get(f.subareaId) ?? { id: f.subareaId, nombre: f.subarea, filas: [] }
    g.filas.push(f)
    grupos.set(f.subareaId, g)
  }
  return [...grupos.values()]
}

/** The row with a new mark: the stored estado, its effective one and the time. */
export function conMarca(f: FilaAsistencia, nuevo: EstadoAsistencia, marcadoAt: string | null): FilaAsistencia {
  return { ...f, estado: nuevo, estadoEfectivo: nuevo, marcadoAt }
}

// ── Extras and people to designate ───────────────────────────────────

/** An active servicio of the área (or a sub-área) with the person's name. */
export interface ServidorActivo {
  readonly servicioId: string
  readonly personaId: string
  readonly nombre: string
  readonly subarea: string
}

/** Who may be added as an extra: the active servers not in the planilla. */
export function candidatosExtra(activos: readonly ServidorActivo[], filas: readonly FilaAsistencia[]): ServidorActivo[] {
  const enPlanilla = new Set(filas.map((f) => f.servicioId))
  return activos.filter((a) => !enPlanilla.has(a.servicioId))
}

const ES = 'es'
const PROFUNDIDAD_MAXIMA = 16

/**
 * The active servicios of the área and its active sub-áreas the caller can
 * read (RLS on dream_team_servicios: the área's direction and coordination see
 * them all), with the names dream_team_resolver_nombres gives; a servicio
 * whose name the caller cannot resolve is left out. By name.
 */
export async function servidoresActivosDeArea(client: DbClient, equipoId: string): Promise<ServidorActivo[]> {
  const { data: equipos, error: errorEquipos } = await client.from('dream_team_equipos').select('id, parent_equipo_id, label, activo')
  if (errorEquipos) throw errorEquipos
  const filas = (equipos ?? []) as { id: string; parent_equipo_id: string | null; label: string; activo: boolean }[]
  const etiquetas = new Map<string, string>()
  let nivel = filas.filter((e) => e.id === equipoId && e.activo)
  for (let profundidad = 0; nivel.length > 0 && profundidad <= PROFUNDIDAD_MAXIMA; profundidad++) {
    for (const e of nivel) etiquetas.set(e.id, e.label)
    const padres = new Set(nivel.map((e) => e.id))
    nivel = filas.filter((e) => e.activo && e.parent_equipo_id !== null && padres.has(e.parent_equipo_id) && !etiquetas.has(e.id))
  }
  if (etiquetas.size === 0) return []

  const { data: servicios, error } = await client
    .from('dream_team_servicios')
    .select('id, persona_id, equipo_id')
    .in('equipo_id', [...etiquetas.keys()])
    .eq('estado', 'activo')
  if (error) throw error
  const lista = (servicios ?? []) as { id: string; persona_id: string; equipo_id: string }[]
  const nombres = await fetchPartesNombresPersonas(client, lista.map((s) => s.persona_id as PersonaId))

  return lista
    .flatMap((s) => {
      const partes = nombres.get(s.persona_id as PersonaId)
      const nombre = partes ? [partes.nombre, partes.apellido].filter(Boolean).join(' ').trim() : ''
      return nombre ? [{ servicioId: s.id, personaId: s.persona_id, nombre, subarea: etiquetas.get(s.equipo_id) ?? '' }] : []
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, ES))
}

// ── Configuration ────────────────────────────────────────────────────

export interface PermisosConfiguracion {
  /** Designate / remove who takes attendance: the área's director or coordinator (T1). */
  readonly designar: boolean
  /** Fix the minimum per turno: the área's director only (T1). */
  readonly minimo: boolean
}

const CAPACIDADES_MINIMO = ['dream_team.direct', 'dream_team.director.coordinate', 'dream_team.org.manage'] as const
const CAPACIDADES_DESIGNAR = [...CAPACIDADES_MINIMO, 'dream_team.coordinate'] as const

/**
 * What the caller may configure on the área: the checks of
 * dream_team_turno_minimo_fijar and dream_team_asistencia_designar
 * (auth_has_dream_team_capability_in_tree on the área). A failed read is no.
 */
export async function permisosConfiguracion(client: DbClient, equipoId: string): Promise<PermisosConfiguracion> {
  const respuestas = await Promise.all(
    CAPACIDADES_DESIGNAR.map(async (clave) => {
      try {
        const { data, error } = await client.rpc('auth_has_dream_team_capability_in_tree', { p_capability_key: clave, p_equipo_id: equipoId })
        return !error && data === true
      } catch {
        return false
      }
    }),
  )
  const tiene = new Map(CAPACIDADES_DESIGNAR.map((clave, i) => [clave, respuestas[i]] as const))
  return {
    designar: CAPACIDADES_DESIGNAR.some((clave) => tiene.get(clave)),
    minimo: CAPACIDADES_MINIMO.some((clave) => tiene.get(clave)),
  }
}

export interface AreaConfigurable {
  readonly id: string
  readonly nombre: string
  readonly permisos: PermisosConfiguracion
}

/**
 * The áreas of the picker the caller configures (designates in, at least), by
 * name. An área's director or coordinator always takes attendance there, so
 * the picker's áreas are where to look.
 */
export async function areasConfigurables(client: DbClient, marcables: readonly Marcable[]): Promise<AreaConfigurable[]> {
  const areas = new Map(marcables.map((m) => [m.equipoId, m.equipo] as const))
  const conPermisos = await Promise.all(
    [...areas].map(async ([id, nombre]) => ({ id, nombre, permisos: await permisosConfiguracion(client, id) })),
  )
  return conPermisos.filter((a) => a.permisos.designar).sort((a, b) => a.nombre.localeCompare(b.nombre, ES))
}

export interface Designado {
  readonly usuarioId: string
  readonly nombre: string
}

/** dream_team_asistencia_designados, by name. */
export function leerDesignados(data: unknown): Designado[] {
  if (!Array.isArray(data)) return []
  return data.flatMap((fila) => {
    const r = registro(fila)
    const usuarioId = texto(r.usuario_id)
    return usuarioId ? [{ usuarioId, nombre: [texto(r.nombre), texto(r.apellido)].filter(Boolean).join(' ') }] : []
  })
}

/** A turno of the área's own (a dream_team_equipo_turnos row) with its minimum. */
export interface TurnoMinimo {
  readonly turnoId: string
  readonly turno: string
  /** HH:MM. */
  readonly hora: string
  readonly minimo: number
}

/** The área's own turnos (an área that lists none serves every turno of its campus and has no row to hold a minimum). */
export async function turnosConMinimo(client: DbClient, equipoId: string): Promise<TurnoMinimo[]> {
  const { data, error } = await client.from('dream_team_equipo_turnos').select('turno_id, min_servidores').eq('equipo_id', equipoId)
  if (error) throw error
  const filas = (data ?? []) as { turno_id: string; min_servidores: number }[]
  if (filas.length === 0) return []
  const { data: turnos, error: errorTurnos } = await client
    .from('dream_team_turnos')
    .select('id, nombre, hora, orden')
    .in('id', filas.map((f) => f.turno_id))
    .order('orden')
  if (errorTurnos) throw errorTurnos
  const minimos = new Map(filas.map((f) => [f.turno_id, f.min_servidores] as const))
  return ((turnos ?? []) as { id: string; nombre: string; hora: string | null }[]).map((t) => ({
    turnoId: t.id,
    turno: t.nombre,
    hora: (t.hora ?? '').slice(0, 5),
    minimo: minimos.get(t.id) ?? 0,
  }))
}

// ── Errors ───────────────────────────────────────────────────────────

export type AccionAsistencia = 'planilla' | 'marcar' | 'designar' | 'quitar' | 'designados' | 'minimo' | 'servidores'

type ErrorRpc = { readonly code?: string; readonly message?: string } | null | undefined

const SIN_AUTORIDAD: Record<AccionAsistencia, string> = {
  planilla: 'No puedes pasar asistencia en esta área.',
  marcar: 'No puedes pasar asistencia en esta área.',
  servidores: 'No puedes pasar asistencia en esta área.',
  designar: 'Solo la dirección o la coordinación del área elige quién pasa asistencia.',
  quitar: 'Solo la dirección o la coordinación del área elige quién pasa asistencia.',
  designados: 'Solo la dirección o la coordinación del área elige quién pasa asistencia.',
  minimo: 'Solo la dirección del área fija el mínimo por turno.',
}

const GENERICO: Record<AccionAsistencia, string> = {
  planilla: 'No se pudo cargar la asistencia.',
  marcar: 'No se pudo guardar la asistencia. Intenta de nuevo.',
  servidores: 'No se pudo cargar la lista de servidores del área.',
  designar: 'No se pudo guardar el cambio. Intenta de nuevo.',
  quitar: 'No se pudo guardar el cambio. Intenta de nuevo.',
  designados: 'No se pudo cargar quién pasa asistencia.',
  minimo: 'No se pudo guardar el cambio. Intenta de nuevo.',
}

/** The Spanish sentence of an error of the T1 / T2 RPCs for that action. */
export function mensajeErrorAsistencia(error: ErrorRpc, accion: AccionAsistencia): string {
  const m = error?.message ?? ''
  if (error?.code === '42501' || m.includes('sin_autoridad')) return SIN_AUTORIDAD[accion]
  if (m.includes('fecha_invalida')) {
    return accion === 'marcar' ? 'La asistencia se pasa el mismo día y hasta 14 días después.' : 'Ese turno no se da en esa fecha.'
  }
  if (m.includes('turno_invalido')) return accion === 'minimo' ? 'Ese turno no está entre los turnos del área.' : 'Ese turno ya no es del área.'
  if (m.includes('equipo_invalido')) return 'El área no está activa.'
  if (m.includes('area_con_asistencia_propia')) return 'Niños y Estudiantes pasan asistencia de sus servidores en sus propias pantallas.'
  if (m.includes('servicio_invalido')) return 'Esa persona ya no sirve activa en el área. Actualiza la página.'
  if (m.includes('no_es_servidor')) return 'Solo puedes designar a alguien que sirve activo en el área.'
  if (m.includes('minimo_invalido')) return 'El mínimo por turno va de 0 a 100.'
  return GENERICO[accion]
}

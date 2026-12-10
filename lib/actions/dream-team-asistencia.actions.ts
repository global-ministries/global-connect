'use server'

/**
 * Dream Team — server actions of the attendance of any área
 * (odd/tasks/dream-team-asistencia.md, T4, S1-S4): load the planilla, mark a
 * server Presente / Justificado / Ausente, list the active servers of the área
 * (to add an extra), designate or remove who takes attendance and fix the
 * minimum per turno. The client applies every change in place, so nothing is
 * revalidated.
 *
 * Gate: an authenticated session only. Who may do what, the window and who was
 * expected are decided by the T1 / T2 RPCs
 * (supabase/migrations/20261208330000_dream_team_asistencia_config.sql,
 * 20261208340000_dream_team_asistencia_general.sql); their errors come back in
 * Spanish (lib/platform/dream-team/asistencia.ts, mensajeErrorAsistencia).
 */

import { createSupabaseServerClient } from '@/lib/supabase/server'
import {
  ESTADOS_ASISTENCIA,
  leerPlanillaAsistencia,
  mensajeErrorAsistencia,
  servidoresActivosDeArea,
  type EstadoAsistencia,
  type PlanillaAsistencia,
  type ServidorActivo,
} from '@/lib/platform/dream-team/asistencia'

export type ResultadoAsistencia<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly message: string }

const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const DATOS_INVALIDOS = 'Revisa los datos e inténtalo de nuevo.'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/

const esUuid = (valor: unknown): valor is string => typeof valor === 'string' && UUID_RE.test(valor)
const esFecha = (valor: unknown): valor is string =>
  typeof valor === 'string' && FECHA_RE.test(valor) && !Number.isNaN(Date.parse(`${valor}T00:00:00Z`))

async function clienteConSesion() {
  const cliente = await createSupabaseServerClient()
  const {
    data: { user },
  } = await cliente.auth.getUser()
  return user ? cliente : null
}

export interface TurnoAsistenciaInput {
  readonly equipoId: string
  readonly turnoId: string
  readonly fecha: string
}

const turnoValido = (input: TurnoAsistenciaInput | null | undefined): boolean =>
  esUuid(input?.equipoId) && esUuid(input?.turnoId) && esFecha(input?.fecha)

/** The planilla of the área on that turno and date. */
export async function cargarPlanillaAsistencia(input: TurnoAsistenciaInput): Promise<ResultadoAsistencia<PlanillaAsistencia>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!turnoValido(input)) return { ok: false, message: DATOS_INVALIDOS }

  const { data, error } = await cliente.rpc('dream_team_asistencia_planilla', {
    p_equipo: input.equipoId,
    p_turno: input.turnoId,
    p_fecha: input.fecha,
  })
  if (error) return { ok: false, message: mensajeErrorAsistencia(error, 'planilla') }
  return { ok: true, data: leerPlanillaAsistencia(data) }
}

export interface MarcarAsistenciaInput extends TurnoAsistenciaInput {
  readonly servicioId: string
  /** A mark is only changed, never cleared (T2). */
  readonly estado: EstadoAsistencia
}

/** Marks one server (expected, or an active server of the área as an extra). */
export async function marcarAsistencia(
  input: MarcarAsistenciaInput,
): Promise<ResultadoAsistencia<{ readonly estado: EstadoAsistencia; readonly marcadoAt: string | null }>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!turnoValido(input) || !esUuid(input.servicioId) || !ESTADOS_ASISTENCIA.includes(input.estado)) {
    return { ok: false, message: DATOS_INVALIDOS }
  }

  const { data, error } = await cliente.rpc('dream_team_asistencia_marcar', {
    p_equipo: input.equipoId,
    p_turno: input.turnoId,
    p_fecha: input.fecha,
    p_servicio: input.servicioId,
    p_estado: input.estado,
  })
  if (error) return { ok: false, message: mensajeErrorAsistencia(error, 'marcar') }
  const fila = (data ?? {}) as { estado?: unknown; marcado_at?: unknown }
  return {
    ok: true,
    data: {
      estado: ESTADOS_ASISTENCIA.includes(fila.estado as EstadoAsistencia) ? (fila.estado as EstadoAsistencia) : input.estado,
      marcadoAt: typeof fila.marcado_at === 'string' ? fila.marcado_at : null,
    },
  }
}

/**
 * The active servers of the área (dream_team_asistencia_candidatos, for whoever may take attendance there): who may
 * be added as an extra.
 */
export async function cargarCandidatosExtra(input: { readonly equipoId: string }): Promise<ResultadoAsistencia<ServidorActivo[]>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!esUuid(input?.equipoId)) return { ok: false, message: DATOS_INVALIDOS }
  try {
    return { ok: true, data: await servidoresActivosDeArea(cliente, input.equipoId) }
  } catch (error) {
    return { ok: false, message: mensajeErrorAsistencia(error as { code?: string; message?: string }, 'servidores') }
  }
}

export interface DesignadoInput {
  readonly equipoId: string
  readonly usuarioId: string
}

/** Designates an active server of the área to take attendance; `cambiado` false = already designated. */
export async function designarAsistencia(input: DesignadoInput): Promise<ResultadoAsistencia<{ readonly cambiado: boolean }>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!esUuid(input?.equipoId) || !esUuid(input?.usuarioId)) return { ok: false, message: DATOS_INVALIDOS }

  const { data, error } = await cliente.rpc('dream_team_asistencia_designar', { p_equipo: input.equipoId, p_usuario: input.usuarioId })
  if (error) return { ok: false, message: mensajeErrorAsistencia(error, 'designar') }
  return { ok: true, data: { cambiado: data === true } }
}

/** Removes a designated attendance taker; `cambiado` false = was not designated. */
export async function quitarDesignadoAsistencia(input: DesignadoInput): Promise<ResultadoAsistencia<{ readonly cambiado: boolean }>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!esUuid(input?.equipoId) || !esUuid(input?.usuarioId)) return { ok: false, message: DATOS_INVALIDOS }

  const { data, error } = await cliente.rpc('dream_team_asistencia_quitar_designado', {
    p_equipo: input.equipoId,
    p_usuario: input.usuarioId,
  })
  if (error) return { ok: false, message: mensajeErrorAsistencia(error, 'quitar') }
  return { ok: true, data: { cambiado: data === true } }
}

export interface MinimoTurnoInput {
  readonly equipoId: string
  readonly turnoId: string
  /** 0 to 100 (0 = no minimum). */
  readonly minimo: number
}

/** Fixes the minimum of servers of the área on one of its turnos; returns the stored one. */
export async function fijarMinimoTurno(input: MinimoTurnoInput): Promise<ResultadoAsistencia<{ readonly minimo: number }>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!esUuid(input?.equipoId) || !esUuid(input?.turnoId) || !Number.isInteger(input.minimo) || input.minimo < 0 || input.minimo > 100) {
    return { ok: false, message: DATOS_INVALIDOS }
  }

  const { data, error } = await cliente.rpc('dream_team_turno_minimo_fijar', {
    p_equipo: input.equipoId,
    p_turno: input.turnoId,
    p_minimo: input.minimo,
  })
  if (error) return { ok: false, message: mensajeErrorAsistencia(error, 'minimo') }
  return { ok: true, data: { minimo: typeof data === 'number' ? data : input.minimo } }
}

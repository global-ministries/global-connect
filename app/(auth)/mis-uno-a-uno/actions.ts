'use server'

/**
 * T4 (odd/tasks/uno-a-uno.md) — server actions for /mis-uno-a-uno: schedule,
 * register (scheduled or not), reschedule and cancel a 1:1.
 *
 * Gate: an authenticated session only. Who may act is decided in the
 * database: every uno_a_uno_* function checks the caller against
 * mis_dirigidos() or the 1:1's leader side and raises 42501 / 22023 / P0002
 * (supabase/migrations/20261015120000_uno_a_uno_modelo.sql), mapped to
 * Spanish by lib/uno-a-uno/errores.ts. Dates arrive as a Caracas date and
 * time and are turned into a timestamptz here, never trusted pre-built.
 * T7: both register actions take an optional celebración
 * (20261024120000_uno_a_uno_supervision.sql).
 * T13d-1: both register actions take the acuerdos (S13.1); agendar and
 * registrar sin agenda take the couple choice (S13.18); the leader side marks
 * and edits an acuerdo (S13.2, S13.19); the admin saves the expected
 * frequency (S13.16) and adjusts a pastor's line (S13.20)
 * (20261201100000_uno_a_uno_acuerdos.sql, 20261201110000_uno_a_uno_configuracion.sql).
 * T13d-5: reprogramar takes an optional new place (20261201120000_uno_a_uno_cierres.sql).
 * T13j: the data of one leader panel of «Supervisión», read when it opens
 * (S13.26, 20261202100000_uno_a_uno_supervision_personas.sql).
 * The limits mirror the database's, so a bad input never reaches it.
 */

import { revalidatePath } from 'next/cache'

import type { Json } from '@/lib/supabase/database.types'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { diasValidos } from '@/lib/uno-a-uno/configuracion'
import { LIMITES_UNO_A_UNO, MENSAJE_SIN_SESION, traducirErrorUnoAUno } from '@/lib/uno-a-uno/errores'
import { esFechaReal, fechaHoraCaracasAIso } from '@/lib/uno-a-uno/fecha'
import { parsearPanelLider, type PanelLiderDatos } from '@/lib/uno-a-uno/panel-lider'
import { DIAS_SUPERVISION_LIDERES, ESTADOS_ACUERDO, type EstadoAcuerdo } from '@/lib/uno-a-uno/vista'

export type UnoAUnoActionResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: string; readonly message: string }

type Cliente = Awaited<ReturnType<typeof createSupabaseServerClient>>

const RUTA = '/mis-uno-a-uno'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A fila of «Supervisión» (T13l): the id of one person, or of a couple joined by '+'.
function esFila(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const ids = value.split('+')
  return ids.length <= 2 && ids.every((id) => UUID_RE.test(id))
}

class EntradaInvalida extends Error {}

function invalido(message: string): never {
  throw new EntradaInvalida(message)
}

function uuid(value: unknown, message: string): string {
  return typeof value === 'string' && UUID_RE.test(value) ? value : invalido(message)
}

function fechaHora(fecha: unknown, hora: unknown): string {
  if (typeof fecha !== 'string' || typeof hora !== 'string' || !fecha.trim() || !hora.trim()) {
    return invalido('Elige la fecha y la hora.')
  }
  return fechaHoraCaracasAIso(fecha.trim(), hora.trim()) ?? invalido('La fecha o la hora no son válidas.')
}

/**
 * Trimmed text, undefined when blank; rejects anything over `max`. Undefined
 * leaves the RPC argument out, so the function's DEFAULT NULL applies.
 */
function opcional(value: unknown, max: number, campo: string): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') return invalido(`${campo} no es válido.`)
  const trimmed = value.trim()
  if (trimmed.length > max) return invalido(`${campo} admite hasta ${max} caracteres.`)
  return trimmed || undefined
}

function resumen(value: unknown): string {
  return opcional(value, LIMITES_UNO_A_UNO.resumen, 'El resumen') ?? invalido('El resumen es obligatorio.')
}

function celebracion(value: unknown): string | undefined {
  return opcional(value, LIMITES_UNO_A_UNO.celebracion, 'La celebración')
}

/** One acuerdo as the form sends it (S13.1). */
export interface AcuerdoNuevoInput {
  readonly texto: string
  /** People of the 1:1; none = sin responsable. */
  readonly responsables?: readonly string[] | null
  /** YYYY-MM-DD; blank or null = sin fecha límite. */
  readonly fechaLimite?: string | null
}

function textoAcuerdo(value: unknown): string {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) return invalido('Cada acuerdo necesita un texto.')
  if (trimmed.length > LIMITES_UNO_A_UNO.acuerdo) return invalido('Un acuerdo no puede superar 300 caracteres.')
  return trimmed
}

function responsables(value: unknown): string[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) return invalido('Los responsables de un acuerdo deben ser una lista.')
  return value.map((id) => uuid(id, 'El responsable de un acuerdo debe ser una persona de este 1 a 1.'))
}

function fechaLimite(value: unknown): string | null {
  if (value === undefined || value === null) return null
  const trimmed = typeof value === 'string' ? value.trim() : invalido('La fecha límite de un acuerdo no es válida.')
  if (!trimmed) return null
  return esFechaReal(trimmed) ? trimmed : invalido('La fecha límite de un acuerdo no es válida.')
}

/** The acuerdos as p_acuerdos; undefined (left out, the function defaults to []) when there are none. */
function acuerdos(value: unknown): Json | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) return invalido('Los acuerdos deben ser una lista.')
  if (value.length > LIMITES_UNO_A_UNO.acuerdos) return invalido('Puedes registrar hasta 20 acuerdos.')
  if (value.length === 0) return undefined
  return value.map((item: AcuerdoNuevoInput | null) => ({
    texto: textoAcuerdo(item?.texto),
    responsables: responsables(item?.responsables),
    fecha_limite: fechaLimite(item?.fechaLimite),
  }))
}

/** «En pareja» (true) or only one person of that side (false); undefined = the function's default (S13.18). */
function conConyuge(value: unknown): boolean | undefined {
  if (value === undefined || value === null) return undefined
  return typeof value === 'boolean' ? value : invalido('La elección de pareja no es válida.')
}

/**
 * Session gate, input parsing and error mapping shared by every action.
 * `parse` throws EntradaInvalida for bad input; `run` calls the RPC.
 */
async function ejecutar<T>(
  parse: () => T,
  run: (client: Cliente, input: T) => PromiseLike<{ error: { code?: string; message?: string } | null }>,
  fallback: string,
): Promise<UnoAUnoActionResult> {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthorized', message: MENSAJE_SIN_SESION }

  let input: T
  try {
    input = parse()
  } catch (err) {
    if (err instanceof EntradaInvalida) return { ok: false, error: 'invalid-input', message: err.message }
    throw err
  }

  const { error } = await run(supabase, input)
  if (error) {
    const traducido = traducirErrorUnoAUno(error, fallback)
    return { ok: false, error: traducido.error, message: traducido.message }
  }

  revalidatePath(RUTA)
  return { ok: true }
}

export interface AgendarUnoAUnoInput {
  readonly dirigidoId: string
  readonly fecha: string
  readonly hora: string
  readonly lugar?: string | null
  /** S13.18: omitted = the spouses join as today. */
  readonly conConyugeLider?: boolean | null
  readonly conConyugeDirigido?: boolean | null
}

export async function agendarUnoAUno(input: AgendarUnoAUnoInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => ({
      p_dirigido_id: uuid(input.dirigidoId, 'Elige a la persona.'),
      p_fecha_hora: fechaHora(input.fecha, input.hora),
      p_lugar: opcional(input.lugar, LIMITES_UNO_A_UNO.lugar, 'El lugar'),
      p_con_conyuge_lider: conConyuge(input.conConyugeLider),
      p_con_conyuge_dirigido: conConyuge(input.conConyugeDirigido),
    }),
    (client, args) => client.rpc('uno_a_uno_agendar', args),
    'No se pudo agendar el 1 a 1.',
  )
}

export interface RegistrarUnoAUnoInput {
  readonly id: string
  readonly resumen: string
  readonly notaPrivada?: string | null
  readonly celebracion?: string | null
  readonly acuerdos?: readonly AcuerdoNuevoInput[] | null
}

export async function registrarUnoAUno(input: RegistrarUnoAUnoInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => ({
      p_id: uuid(input.id, 'No encontramos este 1 a 1.'),
      p_resumen: resumen(input.resumen),
      p_nota_privada: opcional(input.notaPrivada, LIMITES_UNO_A_UNO.notaPrivada, 'La nota privada'),
      p_celebracion: celebracion(input.celebracion),
      p_acuerdos: acuerdos(input.acuerdos),
    }),
    (client, args) => client.rpc('uno_a_uno_registrar', args),
    'No se pudo registrar el 1 a 1.',
  )
}

export interface RegistrarSinAgendaInput {
  readonly dirigidoId: string
  readonly fecha: string
  readonly hora: string
  readonly resumen: string
  readonly notaPrivada?: string | null
  readonly celebracion?: string | null
  readonly lugar?: string | null
  readonly acuerdos?: readonly AcuerdoNuevoInput[] | null
  /** S13.18: omitted = the spouses join as today. */
  readonly conConyugeLider?: boolean | null
  readonly conConyugeDirigido?: boolean | null
}

export async function registrarSinAgenda(input: RegistrarSinAgendaInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => ({
      p_dirigido_id: uuid(input.dirigidoId, 'Elige a la persona.'),
      p_fecha_hora: fechaHora(input.fecha, input.hora),
      p_resumen: resumen(input.resumen),
      p_nota_privada: opcional(input.notaPrivada, LIMITES_UNO_A_UNO.notaPrivada, 'La nota privada'),
      p_lugar: opcional(input.lugar, LIMITES_UNO_A_UNO.lugar, 'El lugar'),
      p_celebracion: celebracion(input.celebracion),
      p_acuerdos: acuerdos(input.acuerdos),
      p_con_conyuge_lider: conConyuge(input.conConyugeLider),
      p_con_conyuge_dirigido: conConyuge(input.conConyugeDirigido),
    }),
    (client, args) => client.rpc('uno_a_uno_registrar_sin_agenda', args),
    'No se pudo registrar el 1 a 1.',
  )
}

export interface ReprogramarUnoAUnoInput {
  readonly id: string
  readonly fecha: string
  readonly hora: string
  /** T13d-5: omitted or null keeps the place; blank clears it; any other text replaces it. */
  readonly lugar?: string | null
}

/** The new place of a reschedule: undefined (left out, kept), '' (cleared) or the trimmed text. */
function lugarNuevo(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') return invalido('El lugar no es válido.')
  const trimmed = value.trim()
  if (trimmed.length > LIMITES_UNO_A_UNO.lugar) return invalido(`El lugar admite hasta ${LIMITES_UNO_A_UNO.lugar} caracteres.`)
  return trimmed
}

export async function reprogramarUnoAUno(input: ReprogramarUnoAUnoInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => ({
      p_id: uuid(input.id, 'No encontramos este 1 a 1.'),
      p_fecha_hora: fechaHora(input.fecha, input.hora),
      p_lugar: lugarNuevo(input.lugar),
    }),
    (client, args) => client.rpc('uno_a_uno_reprogramar', args),
    'No se pudo reprogramar el 1 a 1.',
  )
}

export interface CancelarUnoAUnoInput {
  readonly id: string
  readonly motivo?: string | null
}

export async function cancelarUnoAUno(input: CancelarUnoAUnoInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => ({
      p_id: uuid(input.id, 'No encontramos este 1 a 1.'),
      p_motivo: opcional(input.motivo, LIMITES_UNO_A_UNO.motivo, 'El motivo'),
    }),
    (client, args) => client.rpc('uno_a_uno_cancelar', args),
    'No se pudo cancelar el 1 a 1.',
  )
}

export interface MarcarAcuerdoInput {
  readonly id: string
  /** cumplido or descartado from pendiente; pendiente reopens (S13.19). */
  readonly estado: EstadoAcuerdo
  /** Only for descartado. */
  readonly motivo?: string | null
}

export async function marcarAcuerdo(input: MarcarAcuerdoInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => {
      const id = uuid(input.id, 'No encontramos este acuerdo.')
      const estado =
        typeof input.estado === 'string' && ESTADOS_ACUERDO.has(input.estado)
          ? input.estado
          : invalido('El estado de un acuerdo debe ser pendiente, cumplido o descartado.')
      const motivo = opcional(input.motivo, LIMITES_UNO_A_UNO.motivoDescarte, 'El motivo')
      if (motivo && estado !== 'descartado') return invalido('Solo un acuerdo descartado lleva motivo.')
      return { p_id: id, p_estado: estado, p_motivo: motivo }
    },
    (client, args) => client.rpc('uno_a_uno_acuerdo_estado', args),
    'No se pudo actualizar el acuerdo.',
  )
}

export interface EditarAcuerdoInput {
  readonly id: string
  readonly texto: string
  readonly responsables?: readonly string[] | null
  /** YYYY-MM-DD; blank or null = sin fecha límite. */
  readonly fechaLimite?: string | null
}

export async function editarAcuerdo(input: EditarAcuerdoInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => ({
      p_id: uuid(input.id, 'No encontramos este acuerdo.'),
      p_texto: textoAcuerdo(input.texto),
      p_responsables: responsables(input.responsables),
      // No defaults in the function: a cleared date is sent as null.
      p_fecha_limite: fechaLimite(input.fechaLimite),
    }),
    // Generated types cannot mark a SQL arg nullable; null clears the date.
    (client, args) => client.rpc('uno_a_uno_acuerdo_editar', args as typeof args & { p_fecha_limite: string }),
    'No se pudo editar el acuerdo.',
  )
}

export interface GuardarConfiguracionInput {
  /** For everybody, 7 to 365. */
  readonly dias: number
  /** Every active dirección; dias null = uses the general value (S13.16). */
  readonly direcciones: readonly { readonly direccionId: string; readonly dias: number | null }[]
}

function diasEsperados(value: unknown): number {
  return diasValidos(value) ?? invalido('Los días esperados deben estar entre 7 y 365.')
}

export async function guardarConfiguracion(input: GuardarConfiguracionInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => {
      const dias = diasEsperados(input.dias)
      if (!Array.isArray(input.direcciones)) return invalido('Las direcciones deben ser una lista.')
      const vistas = new Set<string>()
      const direcciones = input.direcciones.map((d: GuardarConfiguracionInput['direcciones'][number] | null) => {
        const id = uuid(d?.direccionId, 'Esa dirección no existe.')
        if (vistas.has(id)) return invalido('Cada dirección puede aparecer una sola vez.')
        vistas.add(id)
        return { direccion_id: id, dias: d?.dias === null ? null : diasEsperados(d?.dias) }
      })
      return { p_dias: dias, p_direcciones: direcciones }
    },
    (client, args) => client.rpc('uno_a_uno_config_guardar', args),
    'No se pudo guardar la configuración.',
  )
}

export interface AjustarLineaPastorInput {
  readonly pastorId: string
  readonly personaId: string
  /** true adds the person, false removes them, null returns them to the default rule (S13.20). */
  readonly incluido: boolean | null
}

export type PanelLiderResult =
  | { readonly ok: true; readonly panel: PanelLiderDatos | null }
  | { readonly ok: false; readonly error: string; readonly message: string }

/**
 * The data of one leader panel of «Supervisión» over the 30 days of the table
 * (S13.26). Read-only: uno_a_uno_supervision_lider decides who may read it
 * and returns no row otherwise, so `panel: null` is a leader not to show.
 * T13l: with filaId, the panel of that fila (row) of the leader.
 */
export async function leerPanelLider(liderId: string, filaId?: string): Promise<PanelLiderResult> {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthorized', message: MENSAJE_SIN_SESION }
  if (typeof liderId !== 'string' || !UUID_RE.test(liderId) || (filaId !== undefined && !esFila(filaId))) {
    return { ok: false, error: 'invalid-input', message: 'No encontramos a este líder.' }
  }

  const { data, error } = await supabase.rpc('uno_a_uno_supervision_lider', {
    p_lider: liderId,
    p_dias: DIAS_SUPERVISION_LIDERES,
    ...(filaId === undefined ? {} : { p_fila: filaId }),
  })
  if (error) return { ok: false, error: 'unknown', message: 'No pudimos cargar los datos de este líder.' }
  return { ok: true, panel: parsearPanelLider(data) }
}

export async function ajustarLineaPastor(input: AjustarLineaPastorInput): Promise<UnoAUnoActionResult> {
  return ejecutar(
    () => ({
      p_pastor: uuid(input.pastorId, 'Elige al pastor.'),
      p_persona: uuid(input.personaId, 'Elige a la persona.'),
      p_incluido:
        input.incluido === null || typeof input.incluido === 'boolean' ? input.incluido : invalido('El ajuste no es válido.'),
    }),
    // Generated types cannot mark a SQL arg nullable; null resets the override.
    (client, args) => client.rpc('uno_a_uno_linea_pastor_ajustar', args as typeof args & { p_incluido: boolean }),
    'No se pudo ajustar la línea del pastor.',
  )
}

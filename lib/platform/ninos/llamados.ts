/**
 * Calls from the salón to the parent inside the app (odd/tasks/mis-hijos-unificado.md
 * T5, S6, S5), read with the caller's session from 20261208260000:
 * - ninos_llamados_salon(): each child inside the salón today with its open
 *   call; whoever does not see the salón gets 42501.
 * - mis_llamados(): the open calls of my children. Only padre / tutor, only
 *   during the active visit, never for a custody-restricted parent: the SQL
 *   decides.
 * A 42501 means "nothing to show", without logging. The writes are server
 * actions (lib/actions/ninos-llamados.actions.ts). No push yet: the screens
 * refresh while visible.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

import type { ErrorRpc } from './custodia'

type Cliente = Pick<SupabaseClient, 'rpc'>

export const MOTIVOS_LLAMADO = [
  { valor: 'recoger', etiqueta: 'Pasar a buscarlo' },
  { valor: 'panal', etiqueta: 'Cambio de pañal' },
  { valor: 'consolar', etiqueta: 'Necesita consuelo' },
  { valor: 'salud', etiqueta: 'Salud' },
  { valor: 'otro', etiqueta: 'Otro motivo' },
] as const

export type MotivoLlamado = (typeof MOTIVOS_LLAMADO)[number]['valor']

/** The column check of ninos_llamados.nota. */
export const NOTA_LLAMADO_MAX = 200

const esMotivoLlamado = (v: unknown): v is MotivoLlamado => MOTIVOS_LLAMADO.some((m) => m.valor === v)

/** The motivo in words; an unknown one reads «Otro motivo». */
export function textoMotivo(motivo: string): string {
  return MOTIVOS_LLAMADO.find((m) => m.valor === motivo)?.etiqueta ?? 'Otro motivo'
}

/** The sentence of the first invalid field, or null (the SQL checks the same). */
export function validarLlamado(motivo: unknown, nota: string): string | null {
  if (!esMotivoLlamado(motivo)) return 'Elige el motivo del llamado.'
  if (nota.trim().length > NOTA_LLAMADO_MAX) return `La nota es muy larga (máximo ${NOTA_LLAMADO_MAX} caracteres).`
  return null
}

export type LlamadoAbierto = {
  id: string
  motivo: string
  nota: string | null
  /** ISO instant of the call. */
  llamadoAt: string
  /** ISO instant of «Voy en camino», null while unanswered. */
  atendidoAt: string | null
}

/** A child inside the salón today: the check-in to call about and its open call. */
export type LlamadoSalon = { checkinId: string; llamado: LlamadoAbierto | null }

/** By child id. */
export type LlamadosSalon = Readonly<Record<string, LlamadoSalon>>

export type MiLlamado = {
  id: string
  ninoId: string
  nombre: string
  salon: string
  motivo: string
  nota: string | null
  creadoAt: string
  atendidoAt: string | null
}

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string => (typeof v === 'string' ? v : '')
const textoONull = (v: unknown): string | null => (typeof v === 'string' ? v : null)

export function parseLlamadosSalon(data: unknown): Record<string, LlamadoSalon> {
  const r: Record<string, LlamadoSalon> = {}
  if (!Array.isArray(data)) return r
  for (const f of data) {
    if (!esObjeto(f) || typeof f.checkin_id !== 'string' || typeof f.nino_id !== 'string') continue
    r[f.nino_id] = {
      checkinId: f.checkin_id,
      llamado:
        typeof f.llamado_id === 'string'
          ? { id: f.llamado_id, motivo: texto(f.motivo), nota: textoONull(f.nota), llamadoAt: texto(f.llamado_at), atendidoAt: textoONull(f.atendido_at) }
          : null,
    }
  }
  return r
}

export function parseMisLlamados(data: unknown): MiLlamado[] {
  if (!Array.isArray(data)) return []
  return data
    .filter((f): f is Objeto => esObjeto(f) && typeof f.llamado_id === 'string' && typeof f.nino_id === 'string')
    .map((f) => ({
      id: f.llamado_id as string,
      ninoId: f.nino_id as string,
      nombre: texto(f.nombre),
      salon: texto(f.salon),
      motivo: texto(f.motivo),
      nota: textoONull(f.nota),
      creadoAt: texto(f.created_at),
      atendidoAt: textoONull(f.atendido_at),
    }))
}

/** Logs a failure, except the expected 42501. */
function registrar(rpc: string, causa: unknown) {
  if (esObjeto(causa) && causa.code === '42501') return
  console.error(`${rpc}:`, causa instanceof Error ? causa.message : esObjeto(causa) ? (causa.code ?? causa.message ?? 'sin código') : causa)
}

/** The salón's children inside today with their open call; {} on any failure (no call action). */
export async function leerLlamadosSalon(cliente: Cliente, salonId: string): Promise<LlamadosSalon> {
  try {
    const { data, error } = await (cliente as SupabaseClient).rpc('ninos_llamados_salon', { p_salon: salonId })
    if (error) {
      registrar('ninos_llamados_salon', error)
      return {}
    }
    return parseLlamadosSalon(data)
  } catch (error) {
    registrar('ninos_llamados_salon', error)
    return {}
  }
}

/** My children's open calls; [] for a minor or no person; null when it could not be read (keep what is shown). */
export async function leerMisLlamados(cliente: Cliente): Promise<MiLlamado[] | null> {
  try {
    const { data, error } = await (cliente as SupabaseClient).rpc('mis_llamados')
    if (error) {
      registrar('mis_llamados', error)
      return error.code === '42501' ? [] : null
    }
    return parseMisLlamados(data)
  } catch (error) {
    registrar('mis_llamados', error)
    return null
  }
}

const MENSAJES: Record<string, string> = {
  sin_autoridad: 'No tienes permiso para este llamado.',
  motivo_invalido: 'Elige el motivo del llamado.',
  nota_larga: `La nota es muy larga (máximo ${NOTA_LLAMADO_MAX} caracteres).`,
  visita_terminada: 'Este niño ya no está en el salón.',
  llamado_abierto: 'Ya llamaste al padre de este niño.',
  llamado_cerrado: 'Este llamado ya se cerró.',
}

export const ERROR_LLAMADO = 'No pudimos completar el llamado. Inténtalo de nuevo.'

/** The Spanish sentence of an RPC error: its HINT as is, else a known code, else a generic one. */
export function mensajeErrorLlamado(error: ErrorRpc | null | undefined): string {
  const hint = error?.hint?.trim()
  if (hint) return hint
  return MENSAJES[error?.message ?? ''] ?? ERROR_LLAMADO
}

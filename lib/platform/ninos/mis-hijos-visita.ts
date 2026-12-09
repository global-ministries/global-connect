/**
 * The parent's view of their children's check-ins (odd/tasks/mis-hijos-unificado.md
 * T4), read with the caller's session from 20261208240000:
 * - S5 mis_hijos_visita_activa(): each child of mine inside a salón today, with
 *   the salón, since when and the pickup code. Only padre / tutor, never for a
 *   custody-restricted parent: the SQL decides.
 * - S7 ninos_mis_hijos_en_salon(): which children of a salón are mine, for
 *   «Tu hijo está en este salón».
 * A 42501 (a minor, no person) means "nothing to show", without logging.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

type Cliente = Pick<SupabaseClient, 'rpc'>

export type VisitaActiva = {
  ninoId: string
  nombre: string
  salon: string
  /** ISO instant of the check-in. */
  entradaAt: string
  estado: string
  codigo: string
}

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string => (typeof v === 'string' ? v : '')

export function parseVisitasActivas(data: unknown): VisitaActiva[] {
  if (!Array.isArray(data)) return []
  return data
    .filter((v): v is Objeto => esObjeto(v) && typeof v.nino_id === 'string' && typeof v.codigo === 'string')
    .map((v) => ({
      ninoId: v.nino_id as string,
      nombre: texto(v.nombre),
      salon: texto(v.salon),
      entradaAt: texto(v.entrada_at),
      estado: texto(v.estado),
      codigo: v.codigo as string,
    }))
}

/** Logs a failure, except the expected 42501. */
function registrar(rpc: string, causa: unknown) {
  if (esObjeto(causa) && causa.code === '42501') return
  console.error(`${rpc}:`, causa instanceof Error ? causa.message : esObjeto(causa) ? (causa.code ?? causa.message ?? 'sin código') : causa)
}

/** My children's active visits; [] for a minor or no person; null when it could not be read (keep what is shown). */
export async function leerVisitasActivas(cliente: Cliente): Promise<VisitaActiva[] | null> {
  try {
    const { data, error } = await (cliente as SupabaseClient).rpc('mis_hijos_visita_activa')
    if (error) {
      registrar('mis_hijos_visita_activa', error)
      return error.code === '42501' ? [] : null
    }
    return parseVisitasActivas(data)
  } catch (error) {
    registrar('mis_hijos_visita_activa', error)
    return null
  }
}

/** The ids of my own children inside that salón on that date; empty on any failure. */
export async function leerMisHijosEnSalon(cliente: Cliente, salonId: string, fecha: string): Promise<Set<string>> {
  try {
    const { data, error } = await (cliente as SupabaseClient).rpc('ninos_mis_hijos_en_salon', { p_salon: salonId, p_fecha: fecha })
    if (error) {
      registrar('ninos_mis_hijos_en_salon', error)
      return new Set()
    }
    return new Set(
      (Array.isArray(data) ? data : [])
        .filter((f): f is Objeto => esObjeto(f) && typeof f.nino_id === 'string')
        .map((f) => f.nino_id as string),
    )
  } catch (error) {
    registrar('ninos_mis_hijos_en_salon', error)
    return new Set()
  }
}

/** "7 3 0 1": a screen reader reads the digits one by one, not as a number. */
export function codigoDeletreado(codigo: string): string {
  return codigo.split('').join(' ')
}

/** The visit state in words; '' for one this screen does not know. */
export function textoEstadoVisita(estado: string): string {
  return estado === 'en_salon' ? 'En el salón' : ''
}

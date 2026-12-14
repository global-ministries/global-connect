'use server'

/**
 * Niños — the volunteer minimum per área and turno (odd/tasks/copiloto.md,
 * T5, S4, S6; L16), set by the Niños director at /ninos/salones through
 * ninos_cobertura_minimo_fijar (supabase/migrations/20261208440000_ninos_cobertura.sql;
 * 0..100, 0 = no minimum; null removes the saved minimum, so the sum of the
 * área's salones counts again: odd/tasks/pendientes-tecnicos.md T3, S4). It feeds the Niños coverage of the copilot, so on
 * success /ninos/salones and /dashboard are revalidated.
 *
 * Gate: an authenticated session only; who may write (ninos_puede_configurar
 * on the área) is checked by the RPC. Each RPC error becomes one Spanish
 * sentence. The RPC is not in database.types.ts yet: untyped client.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'

import type { Resultado } from '@/lib/platform/ninos/eventos'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const DATOS_INVALIDOS = 'Revisa los datos e inténtalo de nuevo.'
const MINIMO_INVALIDO = 'El mínimo por turno va de 0 a 100.'
const ERROR_GENERICO = 'No se pudo guardar el mínimo. Inténtalo de nuevo.'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MENSAJES: Record<string, string> = {
  sin_autoridad: 'Solo la dirección o la coordinación de Niños fija el mínimo por turno.',
  minimo_invalido: MINIMO_INVALIDO,
  turno_invalido: 'Ese turno ya no está activo o no es de esta área. Recarga la página.',
  equipo_invalido: 'Esa área no es de Niños en el campus del turno. Recarga la página.',
  equipo_no_es_area: 'El mínimo se fija por área de Niños (Waumba Land, UpStreet), no por sub-área.',
}

const esUuid = (valor: unknown): valor is string => typeof valor === 'string' && UUID_RE.test(valor)

/** Saves the minimum of a Niños área on one of its turnos (null removes it); returns the stored value. */
export async function fijarMinimoCobertura(input: {
  areaId: string
  turnoId: string
  minimo: number | null
}): Promise<Resultado<{ minimo: number | null }>> {
  const cliente = await createSupabaseServerClient()
  const {
    data: { user },
  } = await cliente.auth.getUser()
  if (!user) return { ok: false, message: SIN_SESION }
  if (!esUuid(input?.areaId) || !esUuid(input.turnoId)) return { ok: false, message: DATOS_INVALIDOS }
  const minimo = input.minimo
  if (minimo !== null && (!Number.isInteger(minimo) || minimo < 0 || minimo > 100)) return { ok: false, message: MINIMO_INVALIDO }

  const { data, error } = await (cliente as unknown as SupabaseClient).rpc('ninos_cobertura_minimo_fijar', {
    p_equipo: input.areaId,
    p_turno: input.turnoId,
    p_minimo: minimo,
  })
  if (error) return { ok: false, message: MENSAJES[error.message] ?? ERROR_GENERICO }

  revalidatePath('/ninos/salones')
  revalidatePath('/dashboard')
  return { ok: true, data: { minimo: minimo === null ? null : typeof data === 'number' ? data : minimo } }
}

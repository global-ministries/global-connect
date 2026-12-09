'use server'

/**
 * The children question of the home (odd/tasks/mis-hijos-unificado.md T2,
 * S1): stores the caller's own answer with mis_hijos_responder
 * (20261208220000) through the session client, so the database decides who
 * may answer (42501 for a minor or no person). Only the answer is persisted;
 * the onboarding steps live on the client.
 *
 * Revalidates /perfil (its «Mis hijos» tab follows a «Sí»), not /dashboard:
 * a revalidation of the page in view re-renders it at once and would drop the
 * onboarding before its last card; the card refreshes the home when closed.
 */
import { revalidatePath } from 'next/cache'

import type { RespuestaHijos } from '@/lib/platform/ninos/mis-hijos-resumen'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export type ResultadoRespuestaHijos = { ok: true; respuesta: RespuestaHijos } | { ok: false; message: string }

const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const DATOS_INVALIDOS = 'Revisa los datos e inténtalo de nuevo.'
const NO_APLICA = 'Esta pregunta no aplica a tu cuenta.'
const NO_GUARDADO = 'No pudimos guardar tu respuesta. Inténtalo de nuevo.'

export async function responderPreguntaHijos(respuesta: RespuestaHijos): Promise<ResultadoRespuestaHijos> {
  if (respuesta !== 'si' && respuesta !== 'no') return { ok: false, message: DATOS_INVALIDOS }

  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, message: SIN_SESION }

  try {
    const { error } = await supabase.rpc('mis_hijos_responder', { p_respuesta: respuesta })
    if (error) {
      if (error.code === '42501') return { ok: false, message: NO_APLICA }
      console.error('mis_hijos_responder:', error.code ?? error.message)
      return { ok: false, message: NO_GUARDADO }
    }
  } catch (error) {
    console.error('mis_hijos_responder:', error instanceof Error ? error.message : error)
    return { ok: false, message: NO_GUARDADO }
  }
  revalidatePath('/perfil')
  return { ok: true, respuesta }
}

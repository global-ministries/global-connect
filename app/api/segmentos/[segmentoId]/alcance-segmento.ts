/**
 * Segment scope of the /api/segmentos/[segmentoId] routes, which read and write
 * with the service client after a global role check.
 *
 * Same rule as the segments screen (lib/platform/grupos-vida/segmentos-datos.ts):
 * admin and pastor reach every segment; a director general the segments they
 * hold (director_general_segmentos); a director de etapa the segments where they
 * are director de etapa (segmento_lideres). Server-side only.
 */
import type { createSupabaseAdminClient } from '@/lib/supabase/admin'

type ClienteServicio = ReturnType<typeof createSupabaseAdminClient>

/** `todos` for admin and pastor; the capacity that reaches the segment otherwise; null when none does. */
export type AlcanceSegmento = 'todos' | 'director-general' | 'director-etapa' | null

export const MENSAJE_FUERA_DE_ALCANCE = 'Segmento fuera de tu alcance'

/** Throws when a lookup fails, so a failure is never read as "out of scope" nor as "in scope". */
export async function alcanceEnSegmento(
  adminDb: ClienteServicio,
  authId: string,
  roles: readonly string[],
  segmentoId: string,
): Promise<AlcanceSegmento> {
  if (roles.some((rol) => rol === 'admin' || rol === 'pastor')) return 'todos'
  const esGeneral = roles.includes('director-general')
  const esEtapa = roles.includes('director-etapa')
  if (!esGeneral && !esEtapa) return null

  const { data: usuario, error: usuarioError } = await adminDb
    .from('usuarios')
    .select('id')
    .eq('auth_id', authId)
    .maybeSingle()
  if (usuarioError) throw new Error('No se pudo verificar el alcance del segmento')
  if (!usuario) return null

  if (esGeneral) {
    const { data, error } = await adminDb
      .from('director_general_segmentos')
      .select('segmento_id')
      .eq('usuario_id', usuario.id)
      .eq('segmento_id', segmentoId)
      .limit(1)
    if (error) throw new Error('No se pudo verificar el alcance del segmento')
    if (data && data.length > 0) return 'director-general'
  }

  if (esEtapa) {
    const { data, error } = await adminDb
      .from('segmento_lideres')
      .select('id')
      .eq('usuario_id', usuario.id)
      .eq('segmento_id', segmentoId)
      .eq('tipo_lider', 'director_etapa')
      .limit(1)
    if (error) throw new Error('No se pudo verificar el alcance del segmento')
    if (data && data.length > 0) return 'director-etapa'
  }

  return null
}

/** Admin, pastor and a director general who holds the segment manage all of it. */
export function gestionaSegmento(alcance: AlcanceSegmento): boolean {
  return alcance === 'todos' || alcance === 'director-general'
}

/**
 * The read of «Tu equipo» (odd/tasks/mi-servicio-dream-team.md, S3, S4) for
 * Inicio and /mis-servicios: dream_team_mi_servicio() with the person's own
 * client (it answers only about the caller), mapped by mapMiServicio. Only
 * when Dream Team is on, as cargarMisServiciosPanel. `null` when it cannot be
 * read, so each caller fails closed (no card, or the page's error state).
 */
import { mapMiServicio, type MiServicioDreamTeam } from '@/lib/platform/dream-team/mi-servicio'
import { isDreamTeamEnabled } from '@/lib/platform/dream-team/route-access'
import type { createSupabaseServerClient } from '@/lib/supabase/server'

type ClienteMiServicio = Pick<Awaited<ReturnType<typeof createSupabaseServerClient>>, 'rpc'>

export async function cargarMiServicioDreamTeam(supabase: ClienteMiServicio): Promise<MiServicioDreamTeam[] | null> {
  if (!isDreamTeamEnabled()) return []
  try {
    const { data, error } = await supabase.rpc('dream_team_mi_servicio')
    if (error) {
      console.error('Tu equipo: no se pudo leer dream_team_mi_servicio:', error.message)
      return null
    }
    return mapMiServicio(data)
  } catch (error) {
    console.error('Tu equipo: no se pudo leer dream_team_mi_servicio:', error)
    return null
  }
}

/**
 * Whether a Grupo de Vida's week is in receso, for the leader's notice when
 * recording attendance (odd/tasks/recesos-y-temporadas.md T4, S1, S2).
 *
 * gdv_receso_semana(p_grupo uuid, p_fecha date) → jsonb {en_receso, motivo,
 * fecha_inicio, fecha_fin}: the Monday–Sunday week of the date under the
 * receso rule (gdv_semana_en_receso), for whoever sees the group (sin_autoridad
 * otherwise). Any error, a throw or an unreadable answer is «no notice»: the
 * notice never blocks recording.
 */
import { objeto } from '@/lib/copiloto/datos'
import type { createSupabaseServerClient } from '@/lib/supabase/server'

export type RecesoSemanaGrupo = { motivo: string | null }

type Cliente = Pick<Awaited<ReturnType<typeof createSupabaseServerClient>>, 'rpc'>

// Not in the generated types until `pnpm gen:types` runs after the migration (as lib/copiloto/cargar.ts).
type Rpc = (fn: 'gdv_receso_semana', args: { p_grupo: string; p_fecha: string }) => PromiseLike<{ data: unknown; error: unknown }>

export async function leerRecesoSemanaGrupo(supabase: Cliente, grupoId: string, fecha: string): Promise<RecesoSemanaGrupo | null> {
  try {
    const rpc = supabase.rpc.bind(supabase) as unknown as Rpc
    const { data, error } = await rpc('gdv_receso_semana', { p_grupo: grupoId, p_fecha: fecha })
    const r = objeto(data)
    if (error || r?.en_receso !== true) return null
    return { motivo: typeof r.motivo === 'string' && r.motivo.trim() !== '' ? r.motivo : null }
  } catch {
    return null
  }
}

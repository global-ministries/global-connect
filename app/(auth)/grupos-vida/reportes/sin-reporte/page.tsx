/**
 * Grupos de Vida — /grupos-vida/reportes/sin-reporte (RSC;
 * odd/tasks/recesos-y-temporadas.md T6, S6): the active groups that did not
 * report the last complete week, with their leaders and how many of the last
 * 4 weeks they missed.
 *
 * The route guard runs first (exigirAcceso: the gv-reportes rule, director de
 * etapa and above). gdv_grupos_sin_reporte scopes the list: admin, pastor and
 * the Dirección de GdV the whole church, a director general and a director de
 * etapa their own groups. Reached from the copiloto's «N grupos sin reporte»
 * (lib/copiloto/atencion.ts) and from the weekly report.
 */
import { GruposSinReporteClient } from '@/components/grupos-vida/reportes/grupos-sin-reporte'
import { leerGruposSinReporte, SEMANAS_SIN_REPORTE } from '@/lib/grupos-vida/sin-reporte/datos'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const metadata = { title: 'Grupos sin reporte — Grupos de Vida' }

// Not in the generated types until `pnpm gen:types` runs after the migration (as lib/copiloto/cargar.ts).
type Rpc = (fn: 'gdv_grupos_sin_reporte', args: { p_semanas: number }) => PromiseLike<{ data: unknown; error: unknown }>

export default async function PaginaGruposSinReporte() {
  await exigirAcceso('/grupos-vida/reportes/sin-reporte')
  const supabase = await createSupabaseServerClient()
  const rpc = supabase.rpc.bind(supabase) as unknown as Rpc
  const { data, error } = await rpc('gdv_grupos_sin_reporte', { p_semanas: SEMANAS_SIN_REPORTE })
  return <GruposSinReporteClient datos={error ? null : leerGruposSinReporte(data)} />
}

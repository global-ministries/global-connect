/**
 * Grupos de Vida — /grupos-vida/planificar/nueva (RSC), the new-season
 * assistant (artboard 10, T8b of odd/tasks/planner-gdv.md; S18–S20). Seasons
 * are created from the planner by admin, pastor and director general (S20,
 * A10). A director de etapa never sees the assistant (S18): like anyone else
 * it is denied by the guard (Inicio with the notice). planner_temporadas
 * gives the seasons (cohort, origin) and puede_crear_temporada, read with the
 * session client; planner_crear_temporada checks the role again.
 */
import { redirect } from 'next/navigation'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { permiteRuta } from '@/lib/navegacion/registro'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { leerTemporadas } from '@/lib/platform/grupos-vida/planner'
import { comoClientePlanner, mensajeErrorPlanner } from '@/lib/platform/grupos-vida/planner/datos'
import { AsistenteTemporada } from '@/components/grupos-vida/planner/asistente-temporada'
import { PlannerError } from '@/components/grupos-vida/planner/estado-planner'

export const metadata = { title: 'Nueva temporada | Grupos de Vida' }

const RUTA_PLANIFICAR = '/grupos-vida/planificar'

/** Today in the church's time zone, 'YYYY-MM-DD'. */
const hoyEnCaracas = (): string => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Caracas' }).format(new Date())

export default async function NuevaTemporadaPage() {
  // Admin, pastor and director general: the registry rule of the route (lib/navegacion/registro.ts).
  const credenciales = await exigirAcceso('/grupos-vida/planificar/nueva')
  const verTemporadas = permiteRuta('/grupos-vida/temporadas', credenciales)
  const supabase = await createSupabaseServerClient()

  const { data, error } = await comoClientePlanner(supabase).rpc('planner_temporadas')
  if (error) {
    if (error.code === '42501') redirect('/dashboard')
    return <PlannerError mensaje={mensajeErrorPlanner(error)} verTemporadas={verTemporadas} />
  }
  const capacidades = leerTemporadas(data)
  if (!capacidades) return <PlannerError mensaje="No se pudo cargar el planificador. Recarga la página." verTemporadas={verTemporadas} />
  if (!capacidades.puede_crear_temporada) redirect(RUTA_PLANIFICAR)

  return <AsistenteTemporada capacidades={capacidades} hoy={hoyEnCaracas()} verTemporadas={verTemporadas} />
}

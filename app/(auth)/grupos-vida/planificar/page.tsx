/**
 * Grupos de Vida — /grupos-vida/planificar (RSC), the season planner (T5a of
 * odd/tasks/planner-gdv.md; artboards 01, 03 and 08 of design/planner-gdv).
 *
 * Admin, pastor, director general and director de etapa only; any other role
 * goes to the dashboard, as in the other Grupos de Vida pages. The data loads
 * here with the session client (lib/platform/grupos-vida/planner/datos.ts):
 * the planner RPCs check the role again and scope the groups by segment (S10);
 * the bank is everyone (S11). The client island
 * (components/grupos-vida/planner/planner-client.tsx) renders the board;
 * changes stay in the browser until "Guardar", which saves them all with a
 * server action of ./actions.ts (S24). The latest steps of planner_historial
 * come along for "Deshacer último guardado".
 *
 * `?vista=lado` opens the Lado a lado view (T7); `?alertas=1` opens the
 * alerts panel (the publish review links here, T8a). `?temporada=<id>` opens
 * that season; without it, the most recent season in planning. With none in
 * planning: an empty state that sends the director general to the new-season
 * assistant (T8).
 */
import { redirect } from 'next/navigation'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { permiteRuta } from '@/lib/navegacion/registro'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { cargarPlanner, comoClientePlanner } from '@/lib/platform/grupos-vida/planner/datos'
import { ultimosPasos } from '@/lib/platform/grupos-vida/planner/acciones'
import { PlannerClient } from '@/components/grupos-vida/planner/planner-client'
import { PlannerError, PlannerSinTemporada } from '@/components/grupos-vida/planner/estado-planner'

export const metadata = {
  title: 'Planificar temporada | Grupos de Vida',
  description: 'Planificador de temporadas de Grupos de Vida: grupos por segmento, banco de personas y alertas antes de publicar',
}

export interface PlanificarPageProps {
  readonly searchParams?: Promise<Readonly<Record<string, string | readonly string[] | undefined>>>
}

const primero = (valor: string | readonly string[] | undefined): string | null =>
  (typeof valor === 'string' ? valor : valor?.[0]) ?? null

export default async function PlanificarPage({ searchParams }: PlanificarPageProps = {}) {
  // The roles of planner_alcance_actor() (supabase/migrations/20261107100000_planner_lecturas.sql):
  // the registry rule of the route (lib/navegacion/registro.ts).
  const credenciales = await exigirAcceso('/grupos-vida/planificar')
  // The breadcrumb links Temporadas only for whoever opens it (direction; not a director de etapa).
  const verTemporadas = permiteRuta('/grupos-vida/temporadas', credenciales)
  const supabase = await createSupabaseServerClient()

  const parametros = (await searchParams) ?? {}
  const cliente = comoClientePlanner(supabase)
  const resultado = await cargarPlanner(cliente, primero(parametros.temporada))

  if (resultado.tipo === 'sin_acceso') redirect('/dashboard')
  if (resultado.tipo === 'error') return <PlannerError mensaje={resultado.mensaje} verTemporadas={verTemporadas} />
  if (resultado.tipo === 'sin_temporada') {
    return <PlannerSinTemporada puedeCrearTemporada={resultado.capacidades.puede_crear_temporada} verTemporadas={verTemporadas} />
  }
  // Without the history the board still opens; Deshacer then says it could not read it.
  const pasos = await ultimosPasos(cliente, { temporadaId: resultado.datos.temporada.id })
  const vista = primero(parametros.vista) === 'lado' ? 'lado' : 'tablero'
  return (
    <PlannerClient
      datos={resultado.datos}
      pasos={pasos.ok ? pasos.datos : null}
      vistaInicial={vista}
      alertasIniciales={primero(parametros.alertas) === '1'}
      verTemporadas={verTemporadas}
    />
  )
}

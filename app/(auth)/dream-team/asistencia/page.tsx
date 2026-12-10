/**
 * Dream Team — /dream-team/asistencia (RSC), «Pasar asistencia» for any área
 * (odd/tasks/dream-team-asistencia.md, T4, S2-S5).
 *
 * For whoever may take attendance in some área (exigirAcceso,
 * dreamTeam.asistencia: dream_team_asistencia_puede_pasar_alguna): the
 * área's direction or coordination and whoever they designate; an área whose
 * servers have no turno opens the page to an empty picker. The picker is
 * dream_team_asistencia_marcables (today and the last 14 days, newest first);
 * the planilla and every mark go through the T2 RPCs, which decide who may
 * mark, who was expected and the window. «Configurar» shows for who
 * configures some área of the picker (the T1 capability checks).
 * Query: ?area=&turno=&fecha= (default: the most recent).
 */
import { notFound } from 'next/navigation'

import { AsistenciaClient } from '@/components/dream-team/asistencia/asistencia-client'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import {
  areasConfigurables,
  elegirMarcable,
  leerMarcables,
  leerPlanillaAsistencia,
  mensajeErrorAsistencia,
} from '@/lib/platform/dream-team/asistencia'
import { isDreamTeamEnabled } from '@/lib/platform/dream-team/route-access'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const metadata = { title: 'Asistencia — Dream Team' }

type Props = {
  readonly searchParams: Promise<{ readonly area?: string; readonly turno?: string; readonly fecha?: string }>
}

export default async function DreamTeamAsistenciaPage({ searchParams }: Props) {
  if (!isDreamTeamEnabled()) notFound()
  await exigirAcceso('/dream-team/asistencia')
  const supabase = await createSupabaseServerClient()

  const [query, lectura] = await Promise.all([searchParams, supabase.rpc('dream_team_asistencia_marcables')])
  const marcables = lectura.error ? [] : leerMarcables(lectura.data)
  const elegida = elegirMarcable(marcables, query)

  const [planilla, configurables] = await Promise.all([
    elegida
      ? supabase.rpc('dream_team_asistencia_planilla', { p_equipo: elegida.equipoId, p_turno: elegida.turnoId, p_fecha: elegida.fecha })
      : Promise.resolve(null),
    areasConfigurables(supabase, marcables),
  ])
  const errorRpc = lectura.error ?? planilla?.error ?? null

  return (
    <AsistenciaClient
      marcables={marcables}
      hoy={hoyEnCaracas()}
      elegida={elegida}
      planilla={planilla && !planilla.error ? leerPlanillaAsistencia(planilla.data) : null}
      error={errorRpc ? mensajeErrorAsistencia(errorRpc, 'planilla') : null}
      puedeConfigurar={configurables.length > 0}
    />
  )
}

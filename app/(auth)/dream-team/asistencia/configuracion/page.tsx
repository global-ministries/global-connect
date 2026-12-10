/**
 * Dream Team — /dream-team/asistencia/configuracion (RSC), the área's
 * attendance configuration (odd/tasks/dream-team-asistencia.md, T4, S1, S2).
 *
 * Same rule as Asistencia (exigirAcceso, dreamTeam.asistencia). The áreas are
 * those of the attendance picker the person configures (director or
 * coordinator: dream_team_asistencia_designar's check); for the chosen one
 * (?area=, default the first) it reads who is designated
 * (dream_team_asistencia_designados), the área's own turnos with their
 * minimum (dream_team_equipo_turnos.min_servidores) and its active servers
 * (who may be designated). Each write goes through the T1 RPCs, which decide.
 */
import { notFound } from 'next/navigation'

import { ConfiguracionAsistenciaClient, type ConfiguracionArea } from '@/components/dream-team/asistencia/configuracion-client'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import {
  areasConfigurables,
  leerDesignados,
  leerMarcables,
  servidoresActivosDeArea,
  turnosConMinimo,
} from '@/lib/platform/dream-team/asistencia'
import { isDreamTeamEnabled } from '@/lib/platform/dream-team/route-access'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const metadata = { title: 'Configuración de asistencia — Dream Team' }

type Props = {
  readonly searchParams: Promise<{ readonly area?: string }>
}

export default async function ConfiguracionAsistenciaPage({ searchParams }: Props) {
  if (!isDreamTeamEnabled()) notFound()
  await exigirAcceso('/dream-team/asistencia/configuracion')
  const supabase = await createSupabaseServerClient()

  const [query, lectura] = await Promise.all([searchParams, supabase.rpc('dream_team_asistencia_marcables')])
  const areas = lectura.error ? [] : await areasConfigurables(supabase, leerMarcables(lectura.data))
  const elegida = areas.find((a) => a.id === query.area) ?? areas[0] ?? null

  let area: ConfiguracionArea | null = null
  if (elegida) {
    const [designados, turnos, activos] = await Promise.all([
      supabase.rpc('dream_team_asistencia_designados', { p_equipo: elegida.id }).then(({ data, error }) => (error ? null : leerDesignados(data))),
      turnosConMinimo(supabase, elegida.id),
      servidoresActivosDeArea(supabase, elegida.id).catch(() => []),
    ])
    // One entry per person: someone may serve in two sub-áreas.
    const candidatos = [...new Map(activos.map((s) => [s.personaId, { personaId: s.personaId, nombre: s.nombre }] as const)).values()]
    area = { ...elegida, designados, turnos, candidatos }
  }

  return <ConfiguracionAsistenciaClient areas={areas.map(({ id, nombre }) => ({ id, nombre }))} area={area} />
}

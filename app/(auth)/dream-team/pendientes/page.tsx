/**
 * /dream-team/pendientes moved to the Dream Team section of Pendientes,
 * /pendientes/dream-team (odd/tasks/talleres-rol.md, S5, T5). Old links land
 * there with their query (?grupo=).
 */
import { redirect } from 'next/navigation'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { RUTAS_MOVIDAS } from '@/lib/navegacion/registro'
import { conConsulta } from '@/components/pendientes/secciones-pendientes'

interface PendientesPageProps {
  readonly searchParams: Promise<Readonly<Record<string, string | readonly string[] | undefined>>>
}

export default async function DreamTeamPendientesRedirect({ searchParams }: PendientesPageProps): Promise<never> {
  // Its rule still applies (dt-pendientes), as on every guarded page (guardian-unico S2).
  await exigirAcceso('/dream-team/pendientes')
  redirect(conConsulta(RUTAS_MOVIDAS['/dream-team/pendientes'], await searchParams))
}

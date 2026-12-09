/**
 * DPS — /dps, the root of the "DPS" menu section (odd/tasks/dps-asistencia-pco.md,
 * T9, L29; T10): planners open the plan del domingo, whoever passes
 * attendance opens it, everyone else the plan (rutaInicioDps). Whoever sees
 * DPS opens it (exigirAcceso, dps.ver); the facts are the guard's credentials.
 */
import { redirect } from 'next/navigation'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { rutaInicioDps } from '@/lib/platform/dps/acceso'

export default async function DpsPage(): Promise<never> {
  const { platformSession, dps } = await exigirAcceso('/dps')
  redirect(rutaInicioDps(platformSession, dps))
}

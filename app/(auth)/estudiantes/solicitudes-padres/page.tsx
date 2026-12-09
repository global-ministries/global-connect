/**
 * Estudiantes — /estudiantes/solicitudes-padres (RSC): the director's inbox of
 * teen registrations made by parents (odd/tasks/mis-hijos-unificado.md, T3,
 * S3, L5).
 *
 * The route guard runs first (exigirAcceso). Who decides is the database's
 * rule: level 3 on every small-group sub-área of the request's ámbito in its
 * campus (estudiantes_registro_padre_pendientes); whoever decides none —
 * a group leader, a director de grupo of one sub-área only — gets the app's
 * not-found state. The client island
 * (components/estudiantes/solicitudes-padres/solicitudes-padres-client.tsx)
 * decides through lib/actions/estudiantes-registro-padre.actions.ts. Menu:
 * «Solicitudes de padres» under Estudiantes for whoever manages it
 * (lib/platform/estudiantes/acceso.ts), the same fact as the route rule.
 */
import { notFound } from 'next/navigation'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { listarSolicitudesPadres } from '@/lib/actions/estudiantes-registro-padre.actions'
import { SolicitudesPadresClient } from '@/components/estudiantes/solicitudes-padres/solicitudes-padres-client'

export const metadata = { title: 'Solicitudes de padres — Estudiantes' }

export default async function SolicitudesPadresPage() {
  await exigirAcceso('/estudiantes/solicitudes-padres')

  const resultado = await listarSolicitudesPadres()
  if (!resultado.ok && resultado.codigo === 'sin_autoridad') notFound()

  return <SolicitudesPadresClient solicitudes={resultado.ok ? resultado.data : []} error={resultado.ok ? null : resultado.message} />
}

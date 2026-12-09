/**
 * Dream Team — /dream-team (RSC), the Equipo tab's root page
 * (odd/tasks/sistema-diseno-v2.md, L21): on phone the "Más" sheet has no
 * Dream Team submenu, so this page lists every Dream Team page the user can
 * open (components/navegacion/accesos-seccion.tsx, from the same navigation
 * entries as the sidebar).
 *
 * Same rule as /dream-team/mi-equipo (dreamTeam.miEquipo, through
 * exigirAcceso): Mi equipo access or somewhere to register people.
 */
import { notFound } from 'next/navigation'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { isDreamTeamEnabled } from '@/lib/platform/dream-team/route-access'
import { AccesosSeccion } from '@/components/navegacion/accesos-seccion'
import { PaginaSistema } from '@/components/ui/sistema-diseno'

export const metadata = { title: 'Dream Team' }

export default async function DreamTeamPage() {
  if (!isDreamTeamEnabled()) notFound()
  await exigirAcceso('/dream-team')

  return (
    <PaginaSistema titulo="Dream Team">
      <AccesosSeccion seccion="dream-team" />
    </PaginaSistema>
  )
}

/**
 * Personas — /admin/personas/fusionar (RSC).
 *
 * «Fusionar personas» (odd/tasks/dream-team-estructura-correcciones.md, T5,
 * S6c): when someone was registered twice, the ficha with the account keeps
 * the whole history of the other one. Admin and pastor only — the same rule
 * the RPCs enforce (es_admin_o_pastor; personas_fusionar and its helpers
 * refuse anyone else with 42501). Merging is global (any two people of any
 * campus), so a campus-level dream_team.org.manage does not open it. The
 * page asks exigirAcceso (the registry rule of its route, admin and pastor).
 *
 * Linked from the Administración section of the navigation («Fusionar
 * personas», admin and pastor only).
 */
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { PaginaSistema } from '@/components/ui/sistema-diseno'
import { FusionarPersonas } from '@/components/personas/fusionar-personas'

export const metadata = { title: 'Fusionar personas' }

export default async function FusionarPersonasPage() {
  await exigirAcceso('/admin/personas/fusionar')

  return (
    <PaginaSistema
      titulo="Fusionar personas"
      descripcion="Cuando alguien quedó registrado dos veces: la ficha con cuenta se queda con todo el historial de la otra, que se borra."
    >
      <FusionarPersonas />
    </PaginaSistema>
  )
}

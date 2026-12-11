/**
 * Grupos de Vida — /grupos-vida/interesados (RSC; odd/tasks/recien-llegados.md
 * T4, S3, S4): who registered «Me interesa» in a Grupo de Vida and the funnel.
 *
 * The route guard runs first (exigirAcceso: admin, pastor, director general
 * and director de etapa, the gv-interesados rule). The funnel
 * (interes_grupo_vida_metrica) is for all of them, each in their scope; the
 * list with contact and the «Ubicado» / «Descartado» marks
 * (interes_grupo_vida_listado) only for dirección, so a director de etapa
 * never reads it. Whoever the database gives no funnel (a director-etapa role
 * without an etapa) gets the app's not-found state. The client island is
 * components/interes/interesados-grupo-vida-client.tsx; the menu entry is
 * «Interesados» under Grupos de Vida (lib/navegacion/registro.ts).
 */
import { notFound } from 'next/navigation'

import { InteresadosGrupoVidaClient } from '@/components/interes/interesados-grupo-vida-client'
import { leerMetricaInteresGrupoVida, listarInteresGrupoVida } from '@/lib/actions/interes.actions'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { ROLES_DIRECCION } from '@/lib/navegacion/registro'

export const metadata = { title: 'Interesados — Grupos de Vida' }

export default async function PaginaInteresadosGrupoVida() {
  const { roles } = await exigirAcceso('/grupos-vida/interesados')
  const direccion = roles.some((rol) => ROLES_DIRECCION.includes(rol))

  const [metrica, listado] = await Promise.all([leerMetricaInteresGrupoVida(), direccion ? listarInteresGrupoVida() : Promise.resolve(null)])
  if (!metrica.ok && metrica.codigo === 'sin_autoridad') notFound()

  const error = (!metrica.ok ? metrica.message : null) ?? (listado && !listado.ok ? listado.message : null)
  return (
    <InteresadosGrupoVidaClient
      metrica={metrica.ok ? metrica.data : null}
      interesados={listado === null ? null : listado.ok ? listado.data : []}
      error={error}
    />
  )
}

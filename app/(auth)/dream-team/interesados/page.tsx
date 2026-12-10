/**
 * Dream Team — /dream-team/interesados (RSC; odd/tasks/recien-llegados.md T4,
 * S5): the «Quiero servir» requests. The Dream Team director sends each new
 * one to DPS, Estudiantes or Niños; their leaders mark it contactado or close
 * it.
 *
 * The route guard runs first (exigirAcceso: dreamTeam.interesServir, resolved
 * once per request in lib/navegacion/acceso.ts). interes_servir_bandeja is the
 * database's rule of who sees what; whoever it gives no inbox (neither the
 * director nor a leader of a ministry) gets the app's not-found state. The
 * client island is components/interes/interesados-servir-client.tsx; the menu
 * entry is «Interesados en servir» under Dream Team
 * (components/navegacion/use-entradas-navegacion.ts).
 */
import { notFound } from 'next/navigation'

import { InteresadosServirClient } from '@/components/interes/interesados-servir-client'
import { leerBandejaInteresServir } from '@/lib/actions/interes.actions'
import { exigirAcceso } from '@/lib/navegacion/acceso'

export const metadata = { title: 'Interesados en servir — Dream Team' }

const SIN_BANDEJA = { directorDreamTeam: false, destinos: [], solicitudes: [] }

export default async function PaginaInteresadosServir() {
  await exigirAcceso('/dream-team/interesados')

  const resultado = await leerBandejaInteresServir()
  if (!resultado.ok) {
    if (resultado.codigo === 'sin_autoridad') notFound()
    return <InteresadosServirClient bandeja={SIN_BANDEJA} error={resultado.message} />
  }
  if (!resultado.data.directorDreamTeam && resultado.data.destinos.length === 0) notFound()
  return <InteresadosServirClient bandeja={resultado.data} error={null} />
}

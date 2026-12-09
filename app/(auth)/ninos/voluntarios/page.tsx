/**
 * Niños — /ninos/voluntarios (RSC), odd/tasks/ninos-asistencia-voluntarios.md V3.
 *
 * Volunteer attendance for whoever may mark someone
 * (ninos_puede_marcar_voluntarios_algun_area: team and area coordinators,
 * Atención al Voluntario, the Directora de Niños, admin and pastor; exigirAcceso,
 * ninos.marcarVoluntarios). Everyone else goes back to Inicio. The services come from ninos_voluntarios_turnos (a team
 * coordinator cannot read ninos_salones); the roster and every mark go through
 * the definer RPCs, which check authority per servicio. The screen draws its
 * own planning frame (odd/tasks/ninos-checkin-pco.md T5b).
 * Query: ?turno=&fecha= (default: the first service, its last date).
 */

import { VoluntariosClient } from '@/components/ninos/voluntarios-client'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { leerTurnosVoluntarios, resolverServicioVoluntarios } from '@/lib/platform/ninos/voluntarios'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const metadata = { title: 'Voluntarios — Niños' }

type Props = {
  readonly searchParams: Promise<{ readonly turno?: string; readonly fecha?: string }>
}

export default async function NinosVoluntariosPage({ searchParams }: Props) {
  await exigirAcceso('/ninos/voluntarios')
  const supabase = await createSupabaseServerClient()

  const [query, { data: turnos }] = await Promise.all([searchParams, supabase.rpc('ninos_voluntarios_turnos')])
  const hoy = hoyEnCaracas()
  const lista = leerTurnosVoluntarios(turnos)
  const servicio = resolverServicioVoluntarios({ turno: query.turno, fecha: query.fecha }, lista, hoy)

  return <VoluntariosClient turnos={lista} servicio={servicio} hoy={hoy} />
}

/**
 * /configuracion/recesos — «Domingos sin servicio» (RSC; odd/tasks/recesos-y-temporadas.md
 * T3, S2): the recesos screen for the Dream Team, Niños and Estudiantes
 * directors, who cannot open Grupos de Vida's configuración. Same screen and
 * authority as /grupos-vida/configuracion/recesos (recesos_listar per ámbito;
 * the route rule 'recesos' is open to any session); the first domingo ámbito
 * the caller reads opens first, Grupos de Vida last.
 */
import { paginaRecesos, type BusquedaRecesos } from '@/components/grupos-vida/recesos/pagina-recesos'
import { exigirAcceso } from '@/lib/navegacion/acceso'

export const metadata = { title: 'Domingos sin servicio' }

export default async function PaginaDomingosSinServicio({ searchParams }: { searchParams: BusquedaRecesos }) {
  await exigirAcceso('/configuracion/recesos')
  return paginaRecesos({
    searchParams,
    preferencia: ['dream_team', 'ninos', 'estudiantes', 'grupos_vida'],
  })
}

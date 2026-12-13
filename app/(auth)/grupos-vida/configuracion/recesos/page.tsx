/**
 * Grupos de Vida — /grupos-vida/configuracion/recesos, «Semanas sin Grupos de
 * Vida» and, for whoever reads them, the domingos sin servicio of Dream Team,
 * Niños and Estudiantes (RSC; odd/tasks/recesos-y-temporadas.md T4, S1-S3;
 * T3, S2).
 *
 * The route guard runs first (gv-recesos: any session). recesos_listar of each
 * ámbito decides who reads it (Grupos de Vida: admin, pastor, the Dirección de
 * GdV, director general, director de etapa; the others: admin, pastor and the
 * directors of an área), who adds (puede_editar) and who edits each receso
 * (recesos[].puede_editar); nobody reading any goes to Inicio with the notice.
 * Grupos de Vida opens first (components/grupos-vida/recesos/pagina-recesos.tsx).
 */
import { paginaRecesos, type BusquedaRecesos } from '@/components/grupos-vida/recesos/pagina-recesos'
import { exigirAcceso } from '@/lib/navegacion/acceso'

export const metadata = { title: 'Semanas sin Grupos de Vida — Grupos de Vida' }

export default async function PaginaRecesos({ searchParams }: { searchParams: BusquedaRecesos }) {
  await exigirAcceso('/grupos-vida/configuracion/recesos')
  return paginaRecesos({
    searchParams,
    preferencia: ['grupos_vida', 'dream_team', 'ninos', 'estudiantes'],
    regreso: { href: '/grupos-vida', texto: 'Grupos de Vida' },
  })
}

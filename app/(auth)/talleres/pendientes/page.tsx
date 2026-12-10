/**
 * /talleres/pendientes moved to the Talleres section of Pendientes,
 * /pendientes/talleres (odd/tasks/talleres-rol.md, S5, T5). Old links (the
 * catálogo's tab, lib/platform/talleres/rutas.ts) land there with their query
 * (?atencion=, ?taller=, ?q=, ?item=).
 */
import { redirect } from 'next/navigation'

import { RUTAS_MOVIDAS } from '@/lib/navegacion/registro'
import { conConsulta } from '@/components/pendientes/secciones-pendientes'

interface PendientesPageProps {
  readonly searchParams: Promise<Readonly<Record<string, string | readonly string[] | undefined>>>
}

export default async function TalleresPendientesRedirect({ searchParams }: PendientesPageProps): Promise<never> {
  redirect(conConsulta(RUTAS_MOVIDAS['/talleres/pendientes'], await searchParams))
}

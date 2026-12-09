/**
 * /pendientes — one place for what is waiting on the viewer in Dream Team and
 * Talleres (odd/tasks/talleres-rol.md, S5, T5). Its route rule admits whoever
 * may open one of the sections; it opens the first of them. The sections are
 * the existing screens at /pendientes/dream-team and /pendientes/talleres, each
 * under its own rule, with a switch between them for whoever sees both.
 */
import { redirect } from 'next/navigation'

import { exigirAcceso, RUTA_SIN_ACCESO } from '@/lib/navegacion/acceso'
import { RUTA_PENDIENTES, seccionesVisibles } from '@/components/pendientes/secciones-pendientes'

export const metadata = { title: 'Pendientes' }

export default async function PendientesPage(): Promise<never> {
  const credenciales = await exigirAcceso(RUTA_PENDIENTES)
  const [primera] = seccionesVisibles(credenciales)
  redirect(primera?.href ?? RUTA_SIN_ACCESO)
}

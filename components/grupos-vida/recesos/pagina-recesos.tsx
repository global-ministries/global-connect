/**
 * The server half of the recesos screen (odd/tasks/recesos-y-temporadas.md T4,
 * S1-S3; T3, S2), shared by its two routes: /grupos-vida/configuracion/recesos
 * (Grupos de Vida first) and /configuracion/recesos («Domingos sin servicio»
 * for the Dream Team, Niños and Estudiantes directors who cannot open Grupos de
 * Vida's configuración; Grupos de Vida last). Each page runs the route guard
 * with its own route first (both are open to any session); recesos_listar of
 * each ámbito decides who reads it: none readable goes to Inicio with the notice.
 */
import type { ReactElement } from 'react'
import { redirect } from 'next/navigation'

import { RecesosClient } from '@/components/grupos-vida/recesos/recesos-client'
import { ambitoInicial, cargarPantallaRecesos } from '@/lib/grupos-vida/recesos/cargar'
import type { AmbitoReceso } from '@/lib/grupos-vida/recesos/datos'
import { RUTA_SIN_ACCESO } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export type BusquedaRecesos = Promise<{ ambito?: string | string[] }>

export async function paginaRecesos({
  searchParams,
  preferencia,
  regreso,
}: {
  readonly searchParams: BusquedaRecesos
  /** Which readable ámbito opens when ?ambito= names none. */
  readonly preferencia: readonly AmbitoReceso[]
  readonly regreso?: { href: string; texto: string }
}): Promise<ReactElement> {
  const [supabase, busqueda] = await Promise.all([createSupabaseServerClient(), searchParams])
  const pantalla = await cargarPantallaRecesos(supabase)
  if (!pantalla) redirect(RUTA_SIN_ACCESO)
  const inicial = ambitoInicial(
    pantalla.ambitos.map((a) => a.ambito),
    busqueda.ambito,
    preferencia,
  )
  return <RecesosClient ambitos={pantalla.ambitos} inicial={inicial} segmentos={pantalla.segmentos} campus={pantalla.campus} regreso={regreso} />
}

/**
 * Niños — /ninos/en-vivo (RSC), odd/tasks/ninos-checkin-pco.md T5c (S11,
 * S9.1, S9.2, S7; artboard design/ninos-checkin-pco/04-admin-en-vivo.html):
 * every salón of a campus during a service, for coordinación / dirección.
 *
 * Same gate as /ninos/eventos, /ninos/salones and /ninos/etiquetas:
 * ninos_puede_configurar_algun_area, else 404 (anfitriones do not see it).
 * Campuses: those with active salones where the caller configures some area.
 * The service is picked like the desk (cargarTurnosDelServicio +
 * resolverServicio). Reads, as the user: ninos_en_vivo (which checks the
 * campus again) and ninos_impresion_estaciones (filtered to the campus) for
 * the printers without connection. Query: ?campus=&turno=&fecha=. These RPCs
 * are not in database.types.ts yet: untyped client.
 */
import { notFound } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'

import { EnVivoClient } from '@/components/ninos/en-vivo/en-vivo-client'
import { resolverServicio } from '@/lib/platform/ninos/checkin'
import { cargarEnVivo, type EnVivo } from '@/lib/platform/ninos/en-vivo'
import { consultarPermiso } from '@/lib/platform/ninos/eventos'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { leerEstaciones } from '@/lib/platform/ninos/impresion-vista'
import { cargarTurnosDelServicio } from '@/lib/platform/ninos/turnos-servicio'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const metadata = { title: 'En vivo — Niños' }

type Props = {
  readonly searchParams: Promise<{ readonly campus?: string; readonly turno?: string; readonly fecha?: string }>
}

export default async function NinosEnVivoPage({ searchParams }: Props) {
  const supabase = await createSupabaseServerClient()
  const { data: puede } = await supabase.rpc('ninos_puede_configurar_algun_area')
  if (puede !== true) notFound()

  const cliente = supabase as unknown as SupabaseClient
  const [query, { data: activos }] = await Promise.all([
    searchParams,
    supabase.from('ninos_salones').select('campus_id').eq('activo', true),
  ])
  const ids = [...new Set((activos ?? []).map((s) => s.campus_id))]
  const permitidos = (
    await Promise.all(ids.map(async (id) => ((await consultarPermiso(cliente, 'ninos_puede_configurar_algun_area_campus', id)) ? id : null)))
  ).filter((id): id is string => id !== null)
  const { data: campusFilas } = permitidos.length
    ? await supabase.from('campus').select('id, nombre').in('id', permitidos).order('nombre')
    : { data: [] as { id: string; nombre: string }[] }
  const campus = (campusFilas ?? []).map((c) => ({ id: c.id, nombre: c.nombre }))
  const actual = campus.find((c) => c.id === query.campus) ?? campus[0] ?? null
  const hoy = hoyEnCaracas()

  const { turnos, fecha } = await cargarTurnosDelServicio(cliente, actual ? [actual.id] : [], query.fecha, hoy)
  const servicio = resolverServicio({ turno: query.turno, fecha }, turnos, hoy)

  let datos: EnVivo | null = null
  let errorLectura: string | null = null
  let estaciones: ReturnType<typeof leerEstaciones> = []
  if (actual && servicio.turnoId) {
    const [vivo, estacionesR] = await Promise.all([
      cargarEnVivo((n, a) => cliente.rpc(n, a), actual.id, { turnoId: servicio.turnoId, fecha: servicio.fecha }),
      cliente.rpc('ninos_impresion_estaciones', {}),
    ])
    if (vivo.ok) datos = vivo.data
    else errorLectura = vivo.message
    estaciones = leerEstaciones(estacionesR.data).filter((e) => e.campusId === actual.id)
  }

  return (
    <EnVivoClient
      campus={campus}
      campusId={actual?.id ?? null}
      turnos={turnos}
      servicio={servicio}
      datos={datos}
      estaciones={estaciones}
      errorLectura={errorLectura}
    />
  )
}

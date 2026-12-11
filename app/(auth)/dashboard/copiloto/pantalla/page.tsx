/**
 * «Modo reunión» of the copiloto (odd/tasks/copiloto.md T4; S1, S3; L6;
 * artboards 03 and 05): the pantalla grande for the pastor's and the admin's
 * team meetings. Guarded by its registry rule (copiloto-pantalla: admin and
 * pastor), it reads the church's counts as the home does (cargarCopiloto,
 * each block on its own; the attention rows with the home's pendientes) and
 * hands the client screen only counts and fixed labels (datosPantalla). The
 * screen refreshes it every 60 s (router.refresh).
 */
import { redirect } from 'next/navigation'

import { PantallaGrande } from '@/components/copiloto/pantalla-grande'
import { datosPantalla, itemsAtencion } from '@/lib/copiloto/atencion'
import { cargarCopiloto } from '@/lib/copiloto/cargar'
import { cargarHechosInicio } from '@/lib/inicio/cargar-hechos'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { cargarTablero, personasDelTablero } from '../../tablero'

export const dynamic = 'force-dynamic'

export default async function PaginaPantallaGrande() {
  const credenciales = await exigirAcceso('/dashboard/copiloto/pantalla')
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const hoy = hoyEnCaracas()
  const [datos, hechos, tablero] = await Promise.all([cargarCopiloto(supabase, 'iglesia', hoy), cargarHechosInicio(supabase, user, credenciales), cargarTablero()])
  const pantalla = datosPantalla(datos, personasDelTablero(tablero), itemsAtencion(datos, hechos.pendientes), hechos.pendientes.gruposSinCasa)

  return <PantallaGrande datos={pantalla} actualizado={new Date().toISOString()} hoy={hoy} />
}

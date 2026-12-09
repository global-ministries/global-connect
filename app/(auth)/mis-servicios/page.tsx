/**
 * /mis-servicios (RSC) — «Mi servicio» (odd/tasks/mi-servicio-dream-team.md,
 * S4): the person's own service page, no longer a redirect to Inicio.
 *   - the DPS card «Mis servicios» (cargarMisServiciosPanel, as Inicio:
 *     convocations, answers, notices and blocked dates; T15c of
 *     odd/tasks/dps-asistencia-pco.md);
 *   - «Tu equipo»: per active Dream Team servicio its equipo, route, rol and
 *     up to 8 next dates, and the compañeros by name and rol, read only
 *     (dream_team_mi_servicio, cargarMiServicioDreamTeam);
 *   - an empty state for whoever has neither.
 * Open to any session (the registry's RUTAS_ABIERTAS): it shows only the
 * caller's own data. /mis-servicios/[planId] and /mis-servicios/fechas are
 * unchanged.
 */
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CalendarX, HandHeart } from 'lucide-react'

import { cargarMiServicioDreamTeam } from '@/components/mis-servicios/cargar-mi-servicio'
import { cargarMisServiciosPanel } from '@/components/mis-servicios/cargar-mis-servicios'
import { TarjetaMisServicios } from '@/components/mis-servicios/tarjeta-mis-servicios'
import { CompanerosEquipo, TarjetaTuEquipo } from '@/components/mis-servicios/tu-equipo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { BotonSistema, PaginaSistema } from '@/components/ui/sistema-diseno'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { isDreamTeamEnabled } from '@/lib/platform/dream-team/route-access'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const metadata = { title: 'Mi servicio' }

export default async function MisServiciosPage() {
  if (!isDreamTeamEnabled()) notFound()
  await exigirAcceso('/mis-servicios')

  const supabase = await createSupabaseServerClient()
  const hoy = hoyEnCaracas()
  const [dps, servicios] = await Promise.all([cargarMisServiciosPanel(), cargarMiServicioDreamTeam(supabase)])
  const sinServicio = !dps && servicios !== null && servicios.length === 0

  return (
    <PaginaSistema breadcrumbs={<span aria-current="page">Mi servicio</span>}>
      <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em] md:text-2xl md:font-[650] md:tracking-[-0.02em]">Mi servicio</h1>
      {dps && <TarjetaMisServicios inicial={dps} hoy={hoy} />}
      {servicios === null ? (
        <EstadoVacioSistema icono={CalendarX} titulo="No se pudo cargar tu equipo" subtitulo="Intenta de nuevo en unos minutos." />
      ) : (
        servicios.length > 0 && (
          <div className="grid grid-cols-1 gap-[22px] *:min-w-0 md:gap-7 lg:grid-cols-12 lg:gap-x-6">
            <TarjetaTuEquipo servicios={servicios} hoy={hoy} fechas={8} className="lg:col-span-7" />
            <CompanerosEquipo servicios={servicios} className="lg:col-span-5" />
          </div>
        )
      )}
      {sinServicio && (
        <EstadoVacioSistema
          icono={HandHeart}
          titulo="Todavía no sirves en un equipo"
          subtitulo="Cuando te sumen a un equipo de Dream Team, aquí verás tu rol, tus turnos y tus compañeros."
          accion={
            <BotonSistema asChild variante="outline">
              <Link href="/dashboard">Volver a Inicio</Link>
            </BotonSistema>
          }
        />
      )}
    </PaginaSistema>
  )
}

/**
 * Grupos de Vida — /grupos-vida/planificar/diagnostico (RSC), "Diagnóstico
 * de cierre" of a planner season (artboard 10 `#diagnostico`; T8b of
 * odd/tasks/planner-gdv.md; S18): the diagnosis of the season the current
 * one closes when published (for 2026-II, 2025 - II), with the same component
 * as the new-season assistant. Opened from the season switcher of the board.
 *
 * Every planner role (admin, pastor, director general, director de etapa);
 * anyone else goes to the dashboard. Read with the session client
 * (cargarDiagnostico): planner_tablero scopes the groups of a director de
 * etapa to their segments (S10), so their diagnosis is of their segments.
 * `?temporada=<id>` diagnoses that season; without it, the most recent in
 * planning. Planning style (S25): the planner's page frame (header band with
 * "Volver al tablero" at the right, 24px gutters).
 */
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CalendarX } from 'lucide-react'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { permiteRuta } from '@/lib/navegacion/registro'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { cargarDiagnostico, comoClientePlanner } from '@/lib/platform/grupos-vida/planner/datos'
import { BotonSistema } from '@/components/ui/sistema-diseno'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { hrefTemporada } from '@/components/grupos-vida/planner/cabecera-temporada'
import { DiagnosticoCierreVista } from '@/components/grupos-vida/planner/diagnostico-cierre'
import { CLASE_RESUMEN_PAGINA, CLASE_TITULO_PAGINA, MarcoPlanner } from '@/components/grupos-vida/planner/marco-planner'
import { MigasPlanner } from '@/components/grupos-vida/planner/migas-planner'
import { PlannerError, PlannerSinTemporada } from '@/components/grupos-vida/planner/estado-planner'

export const metadata = { title: 'Diagnóstico de cierre | Grupos de Vida' }

export interface DiagnosticoPageProps {
  readonly searchParams?: Promise<Readonly<Record<string, string | readonly string[] | undefined>>>
}

export default async function DiagnosticoCierrePage({ searchParams }: DiagnosticoPageProps = {}) {
  // Every planner role: the registry rule of /grupos-vida/planificar (lib/navegacion/registro.ts).
  const credenciales = await exigirAcceso('/grupos-vida/planificar/diagnostico')
  // The breadcrumb links Temporadas only for whoever opens it (direction; not a director de etapa).
  const verTemporadas = permiteRuta('/grupos-vida/temporadas', credenciales)
  const supabase = await createSupabaseServerClient()

  const pedida = (await searchParams)?.temporada
  const id = typeof pedida === 'string' ? pedida : (pedida?.[0] ?? null)
  const resultado = await cargarDiagnostico(comoClientePlanner(supabase), id)

  if (resultado.tipo === 'sin_acceso') redirect('/dashboard')
  if (resultado.tipo === 'error') return <PlannerError mensaje={resultado.mensaje} verTemporadas={verTemporadas} />
  if (resultado.tipo === 'sin_temporada') {
    return (
      <PlannerSinTemporada
        puedeCrearTemporada={['admin', 'pastor', 'director-general'].some((r) => credenciales.roles.includes(r))}
        verTemporadas={verTemporadas}
      />
    )
  }

  const { temporada } = resultado
  const volver = (
    <BotonSistema asChild variante="outline" tamaño="sm">
      <Link href={hrefTemporada(temporada.id)}>Volver al tablero</Link>
    </BotonSistema>
  )
  const migas = (
    <MigasPlanner
      actual="Diagnóstico de cierre"
      temporada={{ nombre: temporada.nombre, href: hrefTemporada(temporada.id) }}
      verTemporadas={verTemporadas}
    />
  )
  if (resultado.tipo === 'sin_origen') {
    return (
      <MarcoPlanner migas={migas} encabezado={<h1 className={CLASE_TITULO_PAGINA}>Diagnóstico de cierre</h1>} acciones={volver}>
        <div className="rounded-md border border-border bg-card py-6">
          <EstadoVacioSistema
            icono={CalendarX}
            titulo={`${temporada.nombre} no cierra ninguna temporada`}
            subtitulo="Es la primera de su cohorte: al publicarla no se archiva ninguna."
            accion={volver}
          />
        </div>
      </MarcoPlanner>
    )
  }
  return (
    <MarcoPlanner
      migas={migas}
      acciones={volver}
      encabezado={
        <>
          <h1 className={CLASE_TITULO_PAGINA}>Cómo termina {resultado.origen.nombre}</h1>
          <p className={CLASE_RESUMEN_PAGINA}>La temporada que se cierra cuando publiques {temporada.nombre}. Es el mismo diagnóstico del asistente de nueva temporada.</p>
        </>
      }
    >
      <DiagnosticoCierreVista
        diagnostico={resultado.diagnostico}
        origen={resultado.origen.nombre}
        destino={temporada.nombre}
        origenEsActual={resultado.origen.activa}
      />
    </MarcoPlanner>
  )
}

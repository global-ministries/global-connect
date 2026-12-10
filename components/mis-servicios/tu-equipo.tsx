/**
 * «Tu equipo» of a servidor de Dream Team (odd/tasks/mi-servicio-dream-team.md,
 * S3, S4), from dream_team_mi_servicio (cargar-mi-servicio.ts):
 *   - TarjetaTuEquipo («Próximos turnos del equipo»): per active servicio,
 *     the equipo with the route of áreas above it, the rol and the next turno
 *     dates (proximasFechas, from `hoy` in Caracas), without repeating the
 *     day or hour the turno name says. For a director or coordinador a date
 *     of today opens its attendance planilla (rutaAsistencia); the next ones
 *     stay information (odd/tasks/feedback-engels.md, S3). Inicio shows 3
 *     dates and links to /mis-servicios; the page shows up to 8. It never
 *     repeats the DPS card: no plan, answer or order.
 *   - CompanerosEquipo: on /mis-servicios, the teammates of each equipo by
 *     name and rol, read only (the RPC sends no contact data).
 * Server-safe: no hooks, no handlers. Nothing renders without servicios.
 */
import type { ReactElement } from 'react'
import Link from 'next/link'
import { CalendarDays } from 'lucide-react'

import { EncabezadoSeccion, EnlaceSeccion, Numero } from '@/components/inicio/partes-inicio'
import { TarjetaSistema } from '@/components/ui/sistema-diseno'
import { proximasFechas, rutaAsistencia, type MiServicioDreamTeam, type ProximaFecha } from '@/lib/platform/dream-team/mi-servicio'

import { partesFechaTurno } from './textos'

/** The page of the person's own service (S4). */
const RUTA_MI_SERVICIO = '/mis-servicios'

/** The áreas above the equipo: its route without the equipo itself. */
function rutaPadre({ equipo }: MiServicioDreamTeam): readonly string[] {
  return equipo.ruta.at(-1) === equipo.nombre ? equipo.ruta.slice(0, -1) : equipo.ruta
}

/** "Domingo 13 dic · 9:00 · Primer servicio"; "13 dic · Domingo 9:00 am" when the name says the day and hour. */
function LineaFecha({ fecha }: { readonly fecha: ProximaFecha }): ReactElement {
  const p = partesFechaTurno(fecha)
  return (
    <>
      <CalendarDays aria-hidden="true" className="mt-0.5 size-4 shrink-0 self-start text-muted-foreground" />
      <span className="min-w-0 break-words">
        <span className="font-semibold">
          {p.fecha}
          {p.hora && (
            <>
              {' · '}
              <Numero>{p.hora}</Numero>
            </>
          )}
        </span>
        {p.turno && <span className="text-muted-foreground"> · {p.turno}</span>}
      </span>
    </>
  )
}

function ServicioEquipo({ servicio, hoy, fechas }: { readonly servicio: MiServicioDreamTeam; readonly hoy: string; readonly fechas: number }): ReactElement {
  const id = `tu-equipo-${servicio.servicioId}`
  const ruta = rutaPadre(servicio)
  const proximas = proximasFechas(servicio.turnos, hoy, fechas)
  return (
    <article aria-labelledby={id} className="min-w-0 p-4 md:p-5">
      <h3 id={id} className="break-words text-[17px] font-semibold leading-tight tracking-[-0.01em] text-foreground">
        {servicio.equipo.nombre}
      </h3>
      <p className="mt-0.5 min-w-0 break-words text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{servicio.rol.nombre}</span>
        {ruta.length > 0 && ` · ${ruta.join(' › ')}`}
      </p>
      {proximas.length > 0 ? (
        <ul aria-label={`Próximas fechas en ${servicio.equipo.nombre}`} className="mt-3 grid gap-2">
          {proximas.map((f) => {
            const href = rutaAsistencia(servicio, f, hoy)
            return (
              <li key={`${f.turnoId}-${f.fecha}-${f.hora}`} className="min-w-0 text-sm text-foreground">
                {href ? (
                  <Link
                    href={href}
                    className="focus-ring -mx-1 flex min-h-11 min-w-0 touch-manipulation items-center gap-2.5 rounded-lg px-1 transition-colors hover:bg-accent"
                  >
                    <LineaFecha fecha={f} />
                    <span className="ml-auto shrink-0 font-medium text-brand-text">Pasar asistencia</span>
                  </Link>
                ) : (
                  <span className="flex min-w-0 items-start gap-2.5">
                    <LineaFecha fecha={f} />
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Sin turnos próximos</p>
      )}
    </article>
  )
}

export interface TarjetaTuEquipoProps {
  readonly servicios: readonly MiServicioDreamTeam[]
  /** Today in Caracas (YYYY-MM-DD). */
  readonly hoy: string
  /** How many next dates per servicio. */
  readonly fechas: number
  /** «Ver mi servicio» to /mis-servicios (Inicio). */
  readonly enlace?: boolean
  readonly className?: string
}

export function TarjetaTuEquipo({ servicios, hoy, fechas, enlace = false, className }: TarjetaTuEquipoProps): ReactElement | null {
  if (servicios.length === 0) return null
  return (
    <section aria-labelledby="tu-equipo-titulo" className={className}>
      <EncabezadoSeccion id="tu-equipo-titulo" titulo="Próximos turnos del equipo">
        {enlace && <EnlaceSeccion href={RUTA_MI_SERVICIO}>Ver mi servicio</EnlaceSeccion>}
      </EncabezadoSeccion>
      <TarjetaSistema className="divide-y divide-border/60 p-0">
        {servicios.map((s) => (
          <ServicioEquipo key={s.servicioId} servicio={s} hoy={hoy} fechas={fechas} />
        ))}
      </TarjetaSistema>
    </section>
  )
}

export function CompanerosEquipo({ servicios, className }: { readonly servicios: readonly MiServicioDreamTeam[]; readonly className?: string }): ReactElement | null {
  if (servicios.length === 0) return null
  return (
    <section aria-labelledby="companeros-titulo" className={className}>
      <EncabezadoSeccion id="companeros-titulo" titulo="Compañeros" />
      <div className="grid gap-4">
        {servicios.map((s) => {
          const id = `companeros-${s.servicioId}`
          return (
            <div key={s.servicioId} className="min-w-0">
              <h3 id={id} className="mb-2 truncate px-1 text-sm font-semibold text-foreground">
                {s.equipo.nombre}
              </h3>
              {s.companeros.length > 0 ? (
                <ul aria-labelledby={id} className="min-w-0 divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-card">
                  {s.companeros.map((c) => (
                    <li key={c.personaId} className="flex min-h-14 min-w-0 flex-col justify-center px-3.5 py-2.5">
                      <span className="truncate text-[15px] font-medium text-foreground">{`${c.nombre} ${c.apellido}`.trim()}</span>
                      {c.rol && <span className="truncate text-[13px] text-muted-foreground">{c.rol}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-1 text-sm text-muted-foreground">Todavía no hay más personas en {s.equipo.nombre}.</p>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

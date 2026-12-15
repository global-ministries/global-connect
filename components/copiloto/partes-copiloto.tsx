/**
 * Shared pieces of the copiloto's blocks (odd/tasks/copiloto.md T4; design
 * `.card`, `.big`, `.bar`, `.kv`, `.tend`, `.apil`). Composed from the
 * home's parts and the system tokens, no new styles: the card is
 * `TarjetaSistema`, empty and failed reads are `EstadoVacioSistema`, the
 * trend is the reports' `IndicadorTendencia` look (arrow + word, never color
 * alone).
 *
 * Server-safe: no hooks, no handlers.
 */
import type { ReactElement, ReactNode } from 'react'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react'

import { EnlaceSeccion, Numero } from '@/components/inicio/partes-inicio'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { FONDO_TONO, PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import { TarjetaSistema } from '@/components/ui/sistema-diseno'
import { diaMes, type SemanaGruposVida, type Tendencia } from '@/lib/copiloto/datos'
import { cn } from '@/lib/utils'

const formato = new Intl.NumberFormat('es-VE')

/** «1.214»: a count in the church's format. */
export const miles = (n: number): string => formato.format(n)

/**
 * The blocks' column is 8/12 from lg (MarcoCopiloto): four metric cards there cut their labels («Asistencia d…»
 * at 1280), so MetricasInicio stays 2 × 2 in it (odd/tasks/legacy-screens-anti-ai.md S7).
 */
export const METRICAS_EN_COLUMNA = 'lg:grid-cols-2'

/** One block of the copiloto: a card region named by its heading, with an optional link to its page. */
export function TarjetaBloque({
  id,
  titulo,
  enlace,
  children,
  className,
}: {
  readonly id: string
  readonly titulo: string
  readonly enlace?: { readonly href: string; readonly texto: ReactNode }
  readonly children: ReactNode
  readonly className?: string
}): ReactElement {
  return (
    <section aria-labelledby={id} className={className}>
      <TarjetaSistema className="min-w-0 p-4 md:p-5">
        <div className="flex min-h-11 items-center gap-2">
          <h2 id={id} className="min-w-0 flex-1 text-[17px] font-semibold leading-tight tracking-[-0.01em] text-foreground">
            {titulo}
          </h2>
          {enlace && <EnlaceSeccion href={enlace.href}>{enlace.texto}</EnlaceSeccion>}
        </div>
        {children}
      </TarjetaSistema>
    </section>
  )
}

/** A failed read of one block: the others stay (each block degrades on its own). */
export function ErrorBloque({ que }: { readonly que: string }): ReactElement {
  return <EstadoVacioSistema icono={AlertTriangle} titulo={`No pudimos leer ${que}`} subtitulo="Vuelve a intentarlo en unos minutos." className="py-8" />
}

/** A block with nothing to show yet: its title and one line of what it will show. */
export function VacioBloque({ titulo, subtitulo, icono }: { readonly titulo: string; readonly subtitulo?: string; readonly icono?: LucideIcon }): ReactElement {
  return <EstadoVacioSistema icono={icono} titulo={titulo} subtitulo={subtitulo} className="py-8" />
}

const TENDENCIA: Record<Tendencia['direccion'], { icono: LucideIcon; clase: string }> = {
  sube: { icono: ArrowUpRight, clase: 'text-success-text' },
  baja: { icono: ArrowDownRight, clase: 'text-danger-text' },
  estable: { icono: Minus, clase: 'text-muted-foreground' },
}

/** «Sube 6», «Baja 17», «Estable»; named in full («Sube 6 puntos frente a hace 4 semanas»). */
export function IndicadorTendencia({ t, frente, puntos = false }: { readonly t: Tendencia | null; readonly frente: string; readonly puntos?: boolean }): ReactElement | null {
  if (!t) return null
  const { icono: Icono, clase } = TENDENCIA[t.direccion]
  const palabra = t.direccion === 'estable' ? 'Estable' : `${t.direccion === 'sube' ? 'Sube' : 'Baja'} ${t.diferencia}`
  const nombre = t.direccion === 'estable' ? `Estable ${frente}` : `${palabra}${puntos ? ' puntos' : ''} ${frente}`
  return (
    <span role="img" aria-label={nombre} className={cn('inline-flex items-center gap-0.5 font-medium', clase)}>
      <Icono aria-hidden="true" className="size-4" />
      <span aria-hidden="true">{palabra}</span>
    </span>
  )
}

/** A big mono number with its sentence («81% · de las 270 personas…»). */
export function NumeroGrande({ valor, children }: { readonly valor: ReactNode; readonly children: ReactNode }): ReactElement {
  return (
    <p className="mt-2 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
      <strong className="font-mono text-3xl font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">{valor}</strong>
      <span className="min-w-0 text-sm text-muted-foreground">{children}</span>
    </p>
  )
}

/** A decorative 6px proportion bar (the text next to it says the number). */
export function BarraProporcion({ porcentaje, tono, className }: { readonly porcentaje: number; readonly tono: TonoEstado | 'marca'; readonly className?: string }): ReactElement {
  const ancho = Math.min(100, Math.max(0, Math.round(porcentaje)))
  return (
    <span aria-hidden="true" className={cn('block h-1.5 overflow-hidden rounded-full bg-muted', className)}>
      <span className={cn('block h-full rounded-full', tono === 'marca' ? 'bg-brand' : FONDO_TONO[tono])} style={{ width: `${ancho}%` }} />
    </span>
  )
}

/** Label · count rows (design `.kv`), each with an optional one-line explanation. */
export function ListaValores({ filas }: { readonly filas: readonly { readonly clave: string; readonly etiqueta: string; readonly explicacion?: string; readonly valor: number }[] }): ReactElement | null {
  if (filas.length === 0) return null
  return (
    <ul className="mt-3 divide-y divide-border/60 border-t border-border/60">
      {filas.map((f) => (
        <li key={f.clave} className="flex min-h-11 items-center gap-3 py-2">
          <span className="min-w-0 flex-1 text-sm text-foreground">
            {f.etiqueta}
            {f.explicacion && <small className="mt-0.5 block text-xs text-muted-foreground">{f.explicacion}</small>}
          </span>
          <span className="font-mono text-base font-semibold tabular-nums text-foreground">{miles(f.valor)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Horizontal bars by count (design `.hb`): label, count and a bar against the largest; zeros left out by the caller. */
export function BarrasConteo({ filas, tono }: { readonly filas: readonly { readonly clave: string; readonly etiqueta: string; readonly valor: number }[]; readonly tono: TonoEstado }): ReactElement {
  const max = Math.max(1, ...filas.map((f) => f.valor))
  return (
    <ul className="mt-2 grid gap-2.5">
      {filas.map((f) => (
        <li key={f.clave} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
          <span className="truncate text-sm text-foreground">{f.etiqueta}</span>
          <Numero>{miles(f.valor)}</Numero>
          <BarraProporcion porcentaje={(f.valor / max) * 100} tono={tono} className="col-span-2" />
        </li>
      ))}
    </ul>
  )
}

/** S8 (L24): the weekly % is over every active group, a group without a report counting 0 %. */
export const ASISTENCIA_GRUPOS = { titulo: 'Asistencia de los grupos activos', nota: 'Los grupos sin reporte cuentan 0 %' } as const

/** Recesos (odd/tasks/recesos-y-temporadas.md T4, S1): every group running that week is in receso, so it has no %. */
export const esSemanaReceso = (s: SemanaGruposVida): boolean => s.gruposActivos === 0 && (s.enReceso ?? 0) > 0

/** S7: a week without a report, said instead of a %: a receso, no group running that week, or none of them reported. */
export const semanaSinReporte = (s: SemanaGruposVida): string =>
  `${esSemanaReceso(s) ? 'Receso' : s.gruposActivos === 0 ? 'Sin grupos activos' : 'Ningún grupo reportó'} la semana del ${diaMes(s.semana)}`

/** S7: «18 de 71 grupos reportaron · semana del 30 nov», of the groups running that week. */
export const reportaron = (s: SemanaGruposVida): string => `${miles(s.gruposConReporte)} de ${miles(s.gruposActivos)} grupos reportaron · semana del ${diaMes(s.semana)}`

/** The weekly % as chart points; a receso week or one without groups running is named so, not «sin reportes». */
export const puntosAsistencia = (semanas: readonly SemanaGruposVida[]) =>
  semanas.map((s) =>
    esSemanaReceso(s)
      ? { etiqueta: diaMes(s.semana), valor: null, vacio: 'receso', receso: true }
      : { etiqueta: diaMes(s.semana), valor: s.porcentaje, vacio: s.gruposActivos === 0 ? 'sin grupos activos' : undefined },
  )

/**
 * Recesos (T4, S1: "si me gustaria saber que grupos se reunen esas semanas"): «N grupos se reunieron en receso» for
 * each week where some group in receso met anyway; nothing when none did.
 */
export function ReunidosEnReceso({ semanas, grande = false, className }: { readonly semanas: readonly SemanaGruposVida[]; readonly grande?: boolean; readonly className?: string }): ReactElement | null {
  const conReunidos = semanas.filter((s) => (s.reunidosEnReceso ?? 0) > 0)
  if (conReunidos.length === 0) return null
  return (
    <ul className={cn('grid gap-0.5 text-muted-foreground', grande ? 'text-lg' : 'text-xs', className)}>
      {conReunidos.map((s) => {
        const n = s.reunidosEnReceso ?? 0
        return <li key={s.semana}>{`${miles(n)} ${n === 1 ? 'grupo se reunió' : 'grupos se reunieron'} en receso · semana del ${diaMes(s.semana)}`}</li>
      })}
    </ul>
  )
}

export const personasEnEsosGrupos = (presentes: number): string => `${miles(presentes)} personas en esos grupos`

/**
 * S7: how many groups reported each week, one bar per week against the groups running that week; one image named
 * «N de M» per week, «Sin grupos activos» (no value) for a week without any and «Receso» for a receso week.
 */
export function BarrasReportes({ semanas, grande = false, className }: { readonly semanas: readonly SemanaGruposVida[]; readonly grande?: boolean; readonly className?: string }): ReactElement {
  const nombre = `Grupos que reportaron por semana: ${semanas
    .map((s) => (s.gruposActivos === 0 ? semanaSinReporte(s) : `${miles(s.gruposConReporte)} de ${miles(s.gruposActivos)} la semana del ${diaMes(s.semana)}`))
    .join(', ')}`
  return (
    <div role="img" aria-label={nombre} className={cn('grid gap-1.5', className)} style={{ gridTemplateColumns: `repeat(${Math.max(1, semanas.length)}, minmax(0, 1fr))` }}>
      {semanas.map((s) => (
        <span key={s.semana} className="grid min-w-0 justify-items-center gap-1">
          {esSemanaReceso(s) ? (
            // A word, not a count: the date label's size so it fits a phone's narrow column.
            <span className={cn('max-w-full truncate font-semibold text-muted-foreground', grande ? 'text-base' : 'text-[11px]')}>Receso</span>
          ) : (
            <span className={cn('font-mono font-semibold tabular-nums text-foreground', grande ? 'text-lg' : 'text-xs')}>{s.gruposActivos === 0 ? '—' : miles(s.gruposConReporte)}</span>
          )}
          <span className={cn('flex w-full items-end overflow-hidden rounded-sm bg-muted', grande ? 'h-16' : 'h-8')}>
            <span className={cn('block w-full', FONDO_TONO.info)} style={{ height: `${s.gruposActivos > 0 ? Math.min(100, Math.round((s.gruposConReporte / s.gruposActivos) * 100)) : 0}%` }} />
          </span>
          <span className={cn('max-w-full truncate text-muted-foreground', grande ? 'text-base' : 'text-[11px]')}>{diaMes(s.semana)}</span>
        </span>
      ))}
    </div>
  )
}

/** The health of the groups as one stacked bar and its legend (design `.apil`), named in full (S7: what each part means). */
export function SaludApilada({ sanos, requierenAtencion, enRiesgo }: { readonly sanos: number; readonly requierenAtencion: number; readonly enRiesgo: number }): ReactElement {
  const partes: { etiqueta: string; valor: number; tono: TonoEstado }[] = [
    { etiqueta: 'Reportaron bien', valor: sanos, tono: 'success' },
    { etiqueta: 'Sin reporte', valor: requierenAtencion, tono: 'warning' },
    { etiqueta: 'Asistencia baja', valor: enRiesgo, tono: 'danger' },
  ]
  return (
    <>
      <div role="img" aria-label={partes.map((p) => `${p.valor} ${p.etiqueta.toLowerCase()}`).join(', ')} className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted">
        {partes.map((p) => p.valor > 0 && <span key={p.etiqueta} className={cn('block h-full', FONDO_TONO[p.tono])} style={{ flexGrow: p.valor }} />)}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5">
        {partes.map((p) => (
          <li key={p.etiqueta} className="flex items-center gap-2 text-sm">
            <PuntoEstado tono={p.tono} etiqueta={p.etiqueta} />
            <Numero>{p.valor}</Numero>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-xs text-muted-foreground">Asistencia baja: menos del 50% presentes</p>
    </>
  )
}

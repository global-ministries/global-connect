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
import type { Tendencia } from '@/lib/copiloto/datos'
import { cn } from '@/lib/utils'

const formato = new Intl.NumberFormat('es-VE')

/** «1.214»: a count in the church's format. */
export const miles = (n: number): string => formato.format(n)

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

/** The health of the groups as one stacked bar and its legend (design `.apil`), named in full. */
export function SaludApilada({ sanos, requierenAtencion, enRiesgo }: { readonly sanos: number; readonly requierenAtencion: number; readonly enRiesgo: number }): ReactElement {
  const partes: { etiqueta: string; valor: number; tono: TonoEstado }[] = [
    { etiqueta: 'Sanos', valor: sanos, tono: 'success' },
    { etiqueta: 'Requieren atención', valor: requierenAtencion, tono: 'warning' },
    { etiqueta: 'En riesgo', valor: enRiesgo, tono: 'danger' },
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
    </>
  )
}

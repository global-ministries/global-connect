/**
 * Small server-safe pieces shared by the «Mis 1 a 1» views (T13d-2): the
 * section heading row (docs/design-system/layout.md#section-headings), the
 * date block of an agenda row and a number in mono.
 */

import type { ReactElement, ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { bloqueFecha } from './modelo'

export function Num({ children }: { readonly children: number }): ReactElement {
  return <strong className="font-mono font-semibold tabular-nums text-foreground">{children}</strong>
}

interface EncabezadoProps {
  readonly id: string
  readonly titulo: ReactNode
  /** Short hint on the right (hidden on phones). */
  readonly pista?: ReactNode
  /** A text action on the right («Ver los 12»). */
  readonly accion?: ReactNode
  readonly className?: string
}

/** h2 12px uppercase muted, an optional hint or action on the right. */
export function EncabezadoSeccion({ id, titulo, pista, accion, className }: EncabezadoProps): ReactElement {
  return (
    <div className={cn('flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 md:px-0', className)}>
      <h2 id={id} className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">
        {titulo}
      </h2>
      {pista ? <p className="hidden text-xs text-muted-foreground md:block">{pista}</p> : null}
      {accion}
    </div>
  )
}

/** «DIC / 3 / JUE»: decorative, the row says the date in words. */
export function BloqueFecha({ fecha, className }: { readonly fecha: string; readonly className?: string }): ReactElement {
  const { mes, dia, semana } = bloqueFecha(fecha)
  return (
    <span
      aria-hidden
      className={cn(
        'grid w-14 shrink-0 place-items-center rounded-xl border border-border/60 bg-background py-1.5 text-center leading-none',
        className,
      )}
    >
      <span className="text-[11px] uppercase tracking-[.08em] text-muted-foreground">{mes}</span>
      <span className="my-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">{dia}</span>
      <span className="text-[11px] uppercase tracking-[.08em] text-muted-foreground">{semana}</span>
    </span>
  )
}

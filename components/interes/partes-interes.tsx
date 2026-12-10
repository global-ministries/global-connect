/**
 * Small pieces shared by the recién llegados inboxes (odd/tasks/recien-llegados.md
 * T4): a labelled datum of a detail panel, its uppercase section and the
 * phone / email links. Server-safe.
 */
import type { ReactElement, ReactNode } from 'react'

export function Dato({ etiqueta, children }: { readonly etiqueta: string; readonly children: ReactNode }): ReactElement {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted-foreground">{etiqueta}</dt>
      <dd className="truncate text-[15px] text-foreground">{children}</dd>
    </div>
  )
}

export function SeccionDetalle({ titulo, children }: { readonly titulo: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="grid gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">{titulo}</h3>
      {children}
    </section>
  )
}

const CLASE_ENLACE = 'focus-ring rounded text-brand-text underline-offset-2 hover:underline'

/** Teléfono and email of a person, each a link, «—» when missing. */
export function DatosContacto({ telefono, email }: { readonly telefono: string | null; readonly email: string | null }): ReactElement {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
      <Dato etiqueta="Teléfono">
        {telefono ? (
          <a href={`tel:${telefono}`} className={CLASE_ENLACE}>
            {telefono}
          </a>
        ) : (
          '—'
        )}
      </Dato>
      <Dato etiqueta="Email">
        {email ? (
          <a href={`mailto:${email}`} className={CLASE_ENLACE}>
            {email}
          </a>
        ) : (
          '—'
        )}
      </Dato>
    </dl>
  )
}

const nombreCompleto = (p: { readonly nombre: string; readonly apellido: string }) => `${p.nombre} ${p.apellido}`.trim()
export { nombreCompleto }

/** `2026-12-08T14:00:00Z` → «8 dic 2026»; «—» when unreadable. */
export function fechaCorta(iso: string | null): string {
  if (!iso) return '—'
  const dia = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  return Number.isNaN(dia.getTime()) ? '—' : dia.toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '')
}

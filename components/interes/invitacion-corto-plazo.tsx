/**
 * The invitation to Grupos de Corto Plazo after «Me interesa» in a Grupo de
 * Vida (odd/tasks/recien-llegados.md S1, S2): the Corto Plazo talleres with
 * an edición abierta or en curso, each to its taller page. The copy invites
 * on its own merit and never says it comes before a Grupo de Vida (S1).
 * Without any open, it points to the talleres.
 *
 * Server-safe: no hooks, no handlers.
 */
import { useId, type ReactElement } from 'react'
import Link from 'next/link'
import { ChevronRight, Users } from 'lucide-react'

import { PuntoEstado } from '@/components/ui/punto-estado'
import { BotonSistema } from '@/components/ui/sistema-diseno'
import type { TallerCortoPlazo } from '@/lib/platform/interes/corto-plazo'
import { rutaExplorar, rutaTaller } from '@/lib/platform/talleres/rutas'

export function InvitacionCortoPlazo({ talleres }: { readonly talleres: readonly TallerCortoPlazo[] }): ReactElement {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="grid gap-1">
        <h3 id={id} className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Grupos de Corto Plazo
        </h3>
        <p className="text-[15px] text-foreground">Son grupos de pocas semanas para conocer gente nueva y crecer juntos. Te invitamos a unirte a uno.</p>
      </div>
      {talleres.length > 0 ? (
        <ul className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
          {talleres.map((t) => (
            <li key={t.id} className="border-t border-border/60 first:border-t-0">
              <Link
                href={rutaTaller(t.slug)}
                className="focus-ring flex min-h-16 min-w-0 items-center gap-3 px-3.5 py-2.5 touch-manipulation transition-colors active:bg-accent md:hover:bg-accent/60"
              >
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand-text">
                  <Users className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold text-foreground">{t.nombre}</span>
                  <PuntoEstado tono={t.abierto ? 'success' : 'info'} etiqueta={t.abierto ? 'Inscripción abierta' : 'En curso'} className="mt-0.5" />
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-muted-foreground">Pronto abriremos nuevos grupos. Mira los talleres que hay ahora.</p>
          <BotonSistema asChild variante="outline">
            <Link href={rutaExplorar()}>Ver talleres</Link>
          </BotonSistema>
        </div>
      )}
    </section>
  )
}

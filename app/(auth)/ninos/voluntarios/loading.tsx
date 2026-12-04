/**
 * Niños — loading skeleton for /ninos/voluntarios: the planning frame of the
 * screen (odd/tasks/ninos-checkin-pco.md T5b): the hero, the service picker,
 * the search and the salón groups.
 */
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function Loading() {
  return (
    <PaginaSistema>
      <div className="grid min-w-0 gap-4 md:flex md:items-end md:justify-between">
        <div className="space-y-2">
          <SkeletonSistema ancho="200px" alto="28px" />
          <SkeletonSistema ancho="360px" alto="16px" />
        </div>
        <SkeletonSistema alto="44px" className="rounded-xl md:w-[420px]" />
      </div>
      <SkeletonSistema alto="44px" className="rounded-xl md:w-72" />
      <div className="space-y-2 rounded-md border border-border bg-card p-3">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonSistema key={i} alto="44px" />
        ))}
      </div>
    </PaginaSistema>
  )
}

/**
 * «Mis 1 a 1» — loading skeleton for /mis-uno-a-uno (T13d-2).
 *
 * Keeps the frame of the leader view (components/uno-a-uno/mis/): the summary
 * line, the four indicators, «Más tiempo sin 1 a 1 contigo» and the agenda
 * beside the calendar column, with skeleton rows
 * (docs/design-system/patterns.md#empty-and-loading-states).
 */
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function LoadingMisUnoAUno() {
  return (
    <PaginaSistema titulo="Mis 1 a 1">
      <SkeletonSistema ancho="min(100%, 420px)" alto="18px" className="-mt-2" />

      <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <SkeletonSistema key={i} alto="112px" className="rounded-2xl" />
        ))}
      </div>

      <div className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
        <SkeletonLista filas={3} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
          <SkeletonLista />
        </div>
        <SkeletonSistema alto="320px" className="hidden rounded-2xl md:block" />
      </div>
    </PaginaSistema>
  )
}

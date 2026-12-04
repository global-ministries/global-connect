/**
 * Niños — loading skeleton for /ninos/en-vivo: the page frame, the hero, the
 * tabs, the four metrics, the salón cards and the alerts column.
 */
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function Loading() {
  return (
    <PaginaSistema>
      <div className="space-y-2">
        <SkeletonSistema ancho="260px" alto="28px" />
        <SkeletonSistema ancho="420px" alto="16px" />
      </div>
      <SkeletonSistema ancho="320px" alto="36px" className="rounded-xl" />
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonSistema key={i} alto="96px" className="rounded-2xl" />
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2.5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <SkeletonSistema key={i} alto="120px" className="rounded-md" />
            ))}
          </div>
        </div>
        <SkeletonSistema alto="320px" className="rounded-md" />
      </div>
    </PaginaSistema>
  )
}

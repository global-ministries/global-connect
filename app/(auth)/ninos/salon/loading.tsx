/**
 * Niños — loading skeleton for /ninos/salon in the planning frame (T5a of
 * odd/tasks/ninos-checkin-pco.md): the page frame, the date and title, the
 * summary, the service pickers and the list rows.
 */
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function Loading() {
  return (
    <PaginaSistema>
      <div className="space-y-2">
        <SkeletonSistema ancho="160px" alto="14px" />
        <SkeletonSistema ancho="220px" alto="28px" />
        <SkeletonSistema ancho="280px" alto="16px" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <SkeletonSistema alto="44px" className="rounded-xl" />
        <SkeletonSistema alto="44px" className="rounded-xl" />
        <SkeletonSistema alto="44px" className="col-span-2 rounded-xl md:col-span-1" />
      </div>
      <div className="overflow-hidden rounded-md border border-border bg-card">
        <SkeletonLista filas={4} />
      </div>
    </PaginaSistema>
  )
}

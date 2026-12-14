/**
 * Loading skeleton for /mis-servicios: the frame of page.tsx (crumb and title
 * «Mi servicio», the DPS card «Mis servicios», «Tu equipo» beside the
 * compañeros), with skeleton rows
 * (docs/design-system/patterns.md#empty-and-loading-states).
 */
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function LoadingMisServicios() {
  return (
    <PaginaSistema breadcrumbs={<span aria-current="page">Mi servicio</span>}>
      <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em] md:text-2xl md:font-[650] md:tracking-[-0.02em]">Mi servicio</h1>
      <SkeletonSistema alto="140px" className="rounded-2xl" />
      <div className="grid grid-cols-1 gap-[22px] *:min-w-0 md:gap-7 lg:grid-cols-12 lg:gap-x-6">
        <div className="overflow-hidden rounded-2xl bg-card md:border md:border-border lg:col-span-7">
          <SkeletonLista filas={4} />
        </div>
        <div className="overflow-hidden rounded-2xl bg-card md:border md:border-border lg:col-span-5">
          <SkeletonLista filas={3} />
        </div>
      </div>
    </PaginaSistema>
  )
}

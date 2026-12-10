/**
 * Grupos de Vida — loading skeleton for /grupos-vida/interesados: the funnel
 * cards and skeleton rows of the list (docs/design-system/patterns.md#empty-and-loading-states).
 */
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function LoadingInteresadosGrupoVida() {
  return (
    <PaginaSistema titulo="Interesados en Grupos de Vida">
      <SkeletonSistema ancho="260px" alto="18px" />
      <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonSistema key={i} alto="96px" className="rounded-2xl" />
        ))}
      </div>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
        <SkeletonLista filas={4} />
      </div>
    </PaginaSistema>
  )
}

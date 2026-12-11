/**
 * Dream Team — loading skeleton for /dream-team/interesados: the hero and
 * skeleton rows of the list (docs/design-system/patterns.md#empty-and-loading-states).
 */
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function LoadingInteresadosServir() {
  return (
    <PaginaSistema titulo="Interesados en servir">
      <SkeletonSistema ancho="220px" alto="18px" />
      <div className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
        <SkeletonLista filas={4} />
      </div>
    </PaginaSistema>
  )
}

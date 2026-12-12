/**
 * Grupos de Vida — loading skeleton for /grupos-vida/reportes/sin-reporte: the
 * summary line and skeleton rows of the list (docs/design-system/patterns.md#empty-and-loading-states).
 */
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function LoadingGruposSinReporte() {
  return (
    <PaginaSistema titulo="Grupos sin reporte">
      <SkeletonSistema ancho="320px" alto="18px" />
      <div className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
        <SkeletonLista filas={6} />
      </div>
    </PaginaSistema>
  )
}

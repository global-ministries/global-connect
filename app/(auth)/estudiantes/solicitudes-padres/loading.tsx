/**
 * Estudiantes — loading skeleton for /estudiantes/solicitudes-padres: the
 * hero and skeleton rows of the list (docs/design-system/patterns.md#empty-and-loading-states).
 */
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'

export default function LoadingSolicitudesPadres() {
  return (
    <PaginaSistema titulo="Solicitudes de padres">
      <SkeletonSistema ancho="220px" alto="18px" />
      <div className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
        <SkeletonLista filas={4} />
      </div>
    </PaginaSistema>
  )
}

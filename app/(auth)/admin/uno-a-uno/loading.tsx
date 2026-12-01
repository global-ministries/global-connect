/**
 * 1 a 1 — loading skeleton for /admin/uno-a-uno: the notice and the frame of
 * the two sections (frequency, the pastor's line).
 */
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function LoadingConfiguracionUnoAUno() {
  return (
    <PaginaSistema>
      <div role="status" aria-busy="true" className="grid gap-6">
        <span className="sr-only">Cargando</span>
        <SkeletonSistema alto="16px" ancho="320px" />
        <SkeletonSistema alto="64px" className="rounded-xl" />
        <SkeletonSistema alto="12px" ancho="220px" />
        <SkeletonSistema alto="280px" className="rounded-2xl" />
        <SkeletonSistema alto="12px" ancho="180px" />
        <SkeletonSistema alto="320px" className="rounded-2xl" />
      </div>
    </PaginaSistema>
  )
}

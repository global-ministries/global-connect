/**
 * Dream Team — loading skeleton for /dream-team/asistencia and its
 * configuración (odd/tasks/dream-team-asistencia.md, T4): the hero, the
 * picker and skeleton rows, the frame of the real screen
 * (docs/design-system/patterns.md#empty-and-loading-states).
 */
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'
import { PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'

export default function LoadingAsistencia() {
  return (
    <PaginaSistema>
      <div className="grid min-w-0 gap-4 md:flex md:items-end md:justify-between">
        <div className="space-y-2">
          <SkeletonSistema ancho="180px" alto="28px" />
          <SkeletonSistema ancho="300px" alto="18px" />
        </div>
        <SkeletonSistema alto="44px" className="md:w-[min(100%,460px)]" />
      </div>
      <div className="min-w-0 overflow-hidden rounded-md border border-border bg-card">
        <SkeletonLista />
      </div>
    </PaginaSistema>
  )
}

import { PaginaSistema } from '@/components/ui/sistema-diseno'
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'

export default function LoadingReporteGenero() {
  return (
    <PaginaSistema titulo="Personas en un grupo que no corresponde">
      <div className="rounded-md border border-border bg-card">
        <SkeletonLista />
      </div>
    </PaginaSistema>
  )
}

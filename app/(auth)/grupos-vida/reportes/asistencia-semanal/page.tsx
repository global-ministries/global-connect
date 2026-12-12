import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ClipboardList } from 'lucide-react'

import { BotonSistema, PaginaSistema } from '@/components/ui/sistema-diseno'
import ReporteSemanal from '@/components/reportes/ReporteSemanal.client'
import { RUTA_GRUPOS_SIN_REPORTE } from '@/lib/grupos-vida/sin-reporte/datos'

type PageProps = {
  searchParams: Promise<{ semana?: string; todos?: string }>
}

export default async function ReporteSemanalPage({ searchParams }: PageProps) {
  // Director de etapa and above (the registry rule of /grupos-vida/reportes; lib/navegacion/registro.ts).
  await exigirAcceso('/grupos-vida/reportes/asistencia-semanal')
  const supabase = await createSupabaseServerClient()

  const {
    data: { user },
    error: authError
  } = await supabase.auth.getUser()

  if (authError || !user) {
    redirect('/')
  }

  // Resolver searchParams (Next.js 15)
  const searchParamsResolved = await searchParams
  const fechaSemana = searchParamsResolved.semana || null
  // Default: incluir todos los grupos activos (incluso sin reunión)
  // Solo se desactiva con ?todos=0
  const todosParam = (searchParamsResolved.todos || '').toLowerCase()
  const incluirTodos = todosParam === '0' || todosParam === 'false' ? false : true

  // Obtener reporte semanal
  const { data: reporteData, error: reporteError } = await supabase.rpc(
    'obtener_reporte_semanal_asistencia',
    {
      p_auth_id: user.id,
      p_fecha_semana: fechaSemana ?? undefined,
      p_incluir_todos: incluirTodos
    }
  )

  // Manejar errores
  if (reporteError) {
    return (
<PaginaSistema
          titulo="Reporte Semanal de Asistencia"
          descripcion="Análisis consolidado de asistencia"
        >
          <div className="flex items-center justify-center min-h-[50vh]">
            <div className="text-center">
              <div className="text-danger-text text-6xl mb-4">⚠️</div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Error al cargar el reporte</h2>
              <p className="text-muted-foreground mb-4">
                {reporteError.message || 'No se pudo obtener el reporte de asistencia semanal.'}
              </p>
            </div>
          </div>
        </PaginaSistema>
)
  }

  if (!reporteData) {
    return (
<PaginaSistema
          titulo="Reporte Semanal de Asistencia"
          descripcion="Análisis consolidado de asistencia"
        >
          <div className="flex items-center justify-center min-h-[50vh]">
            <div className="text-center">
              <div className="text-muted-foreground/50 text-6xl mb-4">📊</div>
              <h2 className="text-2xl font-bold text-foreground mb-2">No hay datos disponibles</h2>
              <p className="text-muted-foreground">
                No se encontraron datos de asistencia para esta semana.
              </p>
            </div>
          </div>
        </PaginaSistema>
)
  }

  return (
<PaginaSistema
        titulo="Reporte Semanal de Asistencia"
        descripcion={`Semana del ${new Date((reporteData as any).semana.inicio).toLocaleDateString('es-ES', {
          day: 'numeric',
          month: 'long',
          timeZone: 'UTC'
        })} al ${new Date((reporteData as any).semana.fin).toLocaleDateString('es-ES', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC'
        })}`}
      >
        {/* The groups that did not report, with their leaders (odd/tasks/recesos-y-temporadas.md T6, S6). */}
        <BotonSistema asChild variante="outline" tamaño="sm" icono={ClipboardList}>
          <Link href={RUTA_GRUPOS_SIN_REPORTE}>Grupos sin reporte</Link>
        </BotonSistema>
        <ReporteSemanal reporte={reporteData as any} incluirTodosInicial={incluirTodos} />
      </PaginaSistema>
)
}

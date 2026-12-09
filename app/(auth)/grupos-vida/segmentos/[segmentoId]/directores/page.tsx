import { redirect } from 'next/navigation'
import { Suspense, lazy } from 'react'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { PaginaSistema, TextoSistema } from '@/components/ui/sistema-diseno'

const DirectoresSegmentoClient = lazy(() => import('./DirectoresSegmentoClient'))

interface Props {
  params: Promise<{ segmentoId: string }>
}

export default async function DirectoresSegmentoPage({ params }: Props) {
  // Director de etapa and above (the registry rule of /grupos-vida/segmentos; lib/navegacion/registro.ts).
  const { roles } = await exigirAcceso('/grupos-vida/segmentos/[segmentoId]/directores')
  const { segmentoId } = await params
  const supabase = await createSupabaseServerClient()
  console.log('[DIRECTORES_SEGMENTO] roles usuario:', roles)
  const esSuperior = roles.some(r => ['admin', 'pastor', 'director-general'].includes(r))

  // Obtener nombre del segmento para el título/contexto
  const { data: segRows, error } = await supabase
    .from('segmentos')
    .select('id,nombre')
    .eq('id', segmentoId)
    .limit(1)

  if (error) {
    console.error('[DIRECTORES_SEGMENTO] error cargando segmento', error)
  }
  const segmento = segRows && segRows.length > 0 ? segRows[0] : null
  if (!segmento) {
    console.warn('[DIRECTORES_SEGMENTO] segmento no visible o inexistente. Redirigiendo detalle.')
    redirect('/grupos-vida/segmentos')
  }

  return (
<PaginaSistema
        titulo="Directores del Segmento"
        descripcion={segmento.nombre}
        regreso={{ href: `/grupos-vida/segmentos/${segmento.id}`, texto: 'Volver' }}
      >
        <div className="space-y-4">
          <Suspense fallback={<div className="text-sm text-muted-foreground">Cargando módulo...</div>}>
            <DirectoresSegmentoClient segmentoId={segmentoId} esSuperior={esSuperior} />
          </Suspense>

          {!esSuperior && (
            <TextoSistema variante="sutil" className="text-[11px]">
              Solo roles superiores (admin/pastor/director-general) pueden agregar nuevos directores. Puedes ver tus asignaciones existentes.
            </TextoSistema>
          )}
        </div>
      </PaginaSistema>
)
}

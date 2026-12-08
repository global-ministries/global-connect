import { redirect } from 'next/navigation'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import Link from 'next/link'

import { PaginaSistema, BotonSistema, TituloSistema } from '@/components/ui/sistema-diseno'
import RankingAsistenciaClient from '@/components/asistencia/RankingAsistencia.client'

export default async function MasConstantesPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    // Any session; the group's RPCs decide below (lib/navegacion/registro.ts).
    await exigirAcceso('/grupos-vida/[id]/asistencia/historial/mas-constantes')
    const { id } = await params
    const supabase = await createSupabaseServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/')

    // Obtener nombre del grupo
    const { data: grupo } = await supabase.rpc('obtener_detalle_grupo', {
        p_auth_id: user.id,
        p_grupo_id: id
    }) as { data: any }

    // Obtener ranking de más constantes
    const { data: rankingData, error } = await supabase.rpc('obtener_ranking_asistencia_grupo', {
        p_grupo_id: id,
        p_auth_id: user.id,
        p_modo: 'constantes'
    })

    if (error) {
        console.error('Error al obtener ranking:', error)
    }

    const ranking = rankingData as any || { total_eventos: 0, miembros: [] }

    return (
<PaginaSistema
                titulo="Más Constantes"
                descripcion={`Miembros con mejor asistencia — ${grupo?.nombre || 'Grupo'}`}
                regreso={{ href: `/grupos-vida/${id}/asistencia/historial`, texto: 'Historial' }}
            >
                <RankingAsistenciaClient
                    modo="constantes"
                    miembros={ranking.miembros || []}
                    totalEventos={ranking.total_eventos || 0}
                    grupoNombre={grupo?.nombre || 'Grupo'}
                />
            </PaginaSistema>
)
}

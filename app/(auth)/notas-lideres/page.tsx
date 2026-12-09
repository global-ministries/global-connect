import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { PaginaSistema } from '@/components/ui/sistema-diseno'

import NotasLideresListado from './NotasLideresListado.client'

export const dynamic = 'force-dynamic'

export default async function PaginaNotasLideres() {
    // Whoever oversees leaders (the registry rule of the route; lib/navegacion/registro.ts).
    await exigirAcceso('/notas-lideres')
    const supabase = await createSupabaseServerClient()
    const { data: { user } } = await supabase.auth.getUser()

    let eventos: any[] = []
    if (user) {
        const { data, error } = await supabase.rpc('obtener_eventos_con_notas', {
            p_auth_id: user.id,
            p_limite: 50
        })
        if (!error && data) {
            eventos = Array.isArray(data) ? data : []
        }
    }

    return (
        <PaginaSistema
            titulo="Notas de Líderes"
            regreso={{ href: '/dashboard', texto: 'Dashboard' }}
        >
            <NotasLideresListado eventos={eventos} />
        </PaginaSistema>
    )
}

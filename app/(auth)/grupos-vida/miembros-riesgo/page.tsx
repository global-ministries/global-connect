
import { PaginaSistema, TarjetaSistema } from "@/components/ui/sistema-diseno"
import { exigirAcceso } from "@/lib/navegacion/acceso"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { AlertTriangle } from "lucide-react"
import MiembrosRiesgoClient from "./MiembrosRiesgo.client"

export default async function MiembrosRiesgoPage() {
    // Director de etapa and above (the registry rule of the route; lib/navegacion/registro.ts).
    const { snapshot } = await exigirAcceso("/grupos-vida/miembros-riesgo")
    const authId = snapshot?.authUserId
    if (!authId) redirect("/")
    const supabase = await createSupabaseServerClient()

    // Consultar miembros en riesgo con nombre de grupo via RPC simple
    const { data, error } = await (supabase.rpc as CallableFunction)(
        "obtener_miembros_en_riesgo",
        { p_auth_id: authId }
    )

    if (error) {
        return (
<PaginaSistema
                    titulo="Miembros en Riesgo"
                    regreso={{ href: "/grupos-vida/dashboard-riesgo", texto: "Volver" }}
                >
                    <TarjetaSistema variante="outlined" className="p-6 text-center">
                        <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                        <p className="text-muted-foreground">{error.message}</p>
                    </TarjetaSistema>
                </PaginaSistema>
)
    }

    return (
<PaginaSistema
                titulo="Miembros en Riesgo"
                descripcion="Listado completo de miembros que necesitan seguimiento pastoral."
                regreso={{ href: "/grupos-vida/dashboard-riesgo", texto: "Dashboard" }}
            >
                <MiembrosRiesgoClient miembros={data ?? []} />
            </PaginaSistema>
)
}

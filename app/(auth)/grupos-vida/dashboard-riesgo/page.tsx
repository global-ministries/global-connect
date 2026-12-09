
import { PaginaSistema, TarjetaSistema } from "@/components/ui/sistema-diseno"
import { exigirAcceso } from "@/lib/navegacion/acceso"
import { obtenerDashboardRiesgo } from "@/lib/actions/asistencia-avanzada.actions"
import DashboardRiesgoClient from "@/components/reportes/DashboardRiesgo.client"
import { AlertTriangle } from "lucide-react"

export default async function DashboardRiesgoPage() {
    // Director de etapa and above (the registry rule of the route; lib/navegacion/registro.ts).
    await exigirAcceso("/grupos-vida/dashboard-riesgo")

    const result = await obtenerDashboardRiesgo()

    if (!result.success || !result.data) {
        return (
<PaginaSistema
                    titulo="Salud de los Grupos"
                    descripcion="Vista panorámica de la salud de todos los grupos de vida."
                    regreso={{ href: "/grupos-vida", texto: "Volver" }}
                >
                    <TarjetaSistema variante="outlined" className="p-6 text-center">
                        <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                        <p className="text-muted-foreground">
                            {result.error || "No se pudo cargar el dashboard. Verifica tus permisos."}
                        </p>
                    </TarjetaSistema>
                </PaginaSistema>
)
    }

    return (
<PaginaSistema
                titulo="Salud de los Grupos"
                descripcion="Monitoreo de asistencia, riesgo y tendencias de todos los grupos de vida."
                regreso={{ href: "/grupos-vida", texto: "Volver" }}
            >
                <DashboardRiesgoClient data={result.data} />
            </PaginaSistema>
)
}

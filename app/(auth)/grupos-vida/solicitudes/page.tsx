import { exigirAcceso } from "@/lib/navegacion/acceso";

import { PaginaSistema } from "@/components/ui/sistema-diseno";
import { listarSolicitudesPendientes, listarSolicitudesCompletadas } from "@/lib/actions/solicitudes-grupo.actions";
import { SolicitudesPendientesClient } from "./SolicitudesPendientesClient";

export default async function SolicitudesPage() {
    // Solo DG+ puede ver solicitudes pendientes (la regla de la ruta en lib/navegacion/registro.ts)
    await exigirAcceso("/grupos-vida/solicitudes");

    const [pendientesRes, completadasRes] = await Promise.all([
        listarSolicitudesPendientes(),
        listarSolicitudesCompletadas(),
    ]);

    return (
<PaginaSistema
                titulo="Solicitudes"
                descripcion="Gestiona las solicitudes de grupos de vida"
                regreso={{ href: "/grupos-vida", texto: "Grupos" }}
            >
                <SolicitudesPendientesClient
                    solicitudesIniciales={pendientesRes.success ? (pendientesRes.data ?? []) : []}
                    solicitudesCompletadas={completadasRes.success ? (completadasRes.data ?? []) : []}
                />
            </PaginaSistema>
);
}

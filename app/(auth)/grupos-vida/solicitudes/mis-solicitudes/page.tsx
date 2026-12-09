import { exigirAcceso } from "@/lib/navegacion/acceso";

import { PaginaSistema } from "@/components/ui/sistema-diseno";
import { obtenerMisSolicitudes } from "@/lib/actions/solicitudes-grupo.actions";
import { MisSolicitudesClient } from "./MisSolicitudesClient";

export default async function MisSolicitudesPage() {
    // Cualquier sesión: la acción lista solo las solicitudes propias (lib/navegacion/registro.ts)
    await exigirAcceso("/grupos-vida/solicitudes/mis-solicitudes");

    const resultado = await obtenerMisSolicitudes();
    const solicitudes = resultado.success ? (resultado.data ?? []) : [];

    return (
<PaginaSistema
                titulo="Mis Solicitudes"
                descripcion="Historial de solicitudes que has creado"
                regreso={{ href: "/grupos-vida", texto: "Grupos" }}
            >
                <MisSolicitudesClient solicitudes={solicitudes} />
            </PaginaSistema>
);
}

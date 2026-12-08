import { exigirAcceso } from "@/lib/navegacion/acceso";

import { PaginaSistema } from "@/components/ui/sistema-diseno";
import { ConfiguracionPanel } from "@/components/grupos-vida/configuracion-panel";
import { obtenerConfiguracionGrupos } from "@/lib/actions/configuracion-grupos-vida.actions";

export default async function ConfiguracionPage() {
    // Solo admin y pastor (la regla de /grupos-vida/configuracion en lib/navegacion/registro.ts)
    await exigirAcceso("/grupos-vida/configuracion");

    // COR-006: Pre-cargar config desde Server Component
    const resultado = await obtenerConfiguracionGrupos();
    const configInicial = resultado.success ? resultado.data ?? null : null;

    return (
<PaginaSistema
                titulo="Configuración"
                descripcion="Ajustes generales del módulo de grupos de vida"
                regreso={{ href: "/grupos-vida", texto: "Grupos" }}
            >
                <ConfiguracionPanel configInicial={configInicial} />
            </PaginaSistema>
);
}

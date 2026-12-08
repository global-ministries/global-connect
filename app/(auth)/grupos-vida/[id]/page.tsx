import { exigirAcceso } from "@/lib/navegacion/acceso";

import GrupoDetailServer from "./GrupoDetailServer";

/** Props tipados para la ruta dinámica [id] de Grupos de Vida */
interface PageProps {
  params: Promise<{ id: string }>;
}

/**
 * Página de detalle de un grupo de vida.
 * Delega la lógica server-side a GrupoDetailServer.
 * Cualquier sesión; el grupo lo decide obtener_detalle_grupo.
 */
export default async function Page({ params }: PageProps) {
  await exigirAcceso("/grupos-vida/[id]");
  return <GrupoDetailServer params={params} />;
}

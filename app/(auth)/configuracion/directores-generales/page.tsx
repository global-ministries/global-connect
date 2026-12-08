import { redirect } from "next/navigation"

import { exigirAcceso } from "@/lib/navegacion/acceso"

/**
 * The general directors moved to /grupos-vida/directores (the "Directores"
 * page of Grupos de Vida). The old route only forwards, so existing links and
 * bookmarks keep working, under the same rule as the destination.
 */
export default async function DirectoresGeneralesPage() {
  await exigirAcceso("/configuracion/directores-generales")
  redirect("/grupos-vida/directores")
}

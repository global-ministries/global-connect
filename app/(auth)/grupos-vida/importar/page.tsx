import { exigirAcceso } from "@/lib/navegacion/acceso"

import { ImportarGruposClient } from "./importar-client"

export default async function ImportarGruposPage() {
  // Director de etapa and above, as Crear grupo (the registry rule of the route; lib/navegacion/registro.ts).
  await exigirAcceso("/grupos-vida/importar")
  return <ImportarGruposClient />
}

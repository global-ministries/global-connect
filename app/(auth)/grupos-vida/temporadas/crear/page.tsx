import SeasonForm from "@/components/forms/SeasonForm"
import { exigirAcceso } from "@/lib/navegacion/acceso"

import { PaginaSistema } from "@/components/ui/sistema-diseno"

export default async function CreateSeasonPage() {
  // Admin only, as createSeason (the registry rule of the route; lib/navegacion/registro.ts).
  await exigirAcceso("/grupos-vida/temporadas/crear")
  return (
    <PaginaSistema
      titulo="Crear Temporada"
      descripcion="Ingresa los datos para crear una nueva temporada"
      regreso={{ href: '/grupos-vida/temporadas', texto: 'Volver a Temporadas' }}
    >
      {/* The form renders its own section cards: no wrapper card around it. */}
      <SeasonForm />
    </PaginaSistema>
  )
}

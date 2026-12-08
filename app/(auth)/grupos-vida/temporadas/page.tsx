import { Plus } from "lucide-react"
import Link from "next/link"
import { exigirAcceso } from "@/lib/navegacion/acceso"
import { permiteRuta } from "@/lib/navegacion/registro"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import TemporadasListClient from "@/components/temporadas/TemporadasList.client"

import { PaginaSistema, BotonSistema } from "@/components/ui/sistema-diseno"

export default async function Page() {
  // Admin, pastor y director general (la regla de la ruta en lib/navegacion/registro.ts)
  const credenciales = await exigirAcceso("/grupos-vida/temporadas")
  // Crear y editar los abre solo el admin (su regla en el registro), como createSeason.
  const puedeCrear = permiteRuta("/grupos-vida/temporadas/crear", credenciales)
  const puedeEditar = permiteRuta("/grupos-vida/temporadas/[id]/edit", credenciales)
  const supabase = await createSupabaseServerClient()

  // Obtener temporadas
  const { data: temporadas, error } = await supabase
    .from("temporadas")
    .select("*")
    .order("fecha_inicio", { ascending: false })

  if (error) {
    console.error('Error al obtener temporadas:', error)
  }

  return (
    <PaginaSistema
      titulo="Temporadas"
      descripcion="Administra los períodos temporales de tu organización"
      acciones={
        puedeCrear ? (
          <Link href="/grupos-vida/temporadas/crear">
            <BotonSistema variante="primario" tamaño="sm">
              <Plus className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Crear Temporada</span>
            </BotonSistema>
          </Link>
        ) : undefined
      }
    >
      <TemporadasListClient
        temporadas={temporadas || []}
        userRoles={credenciales.roles}
        puedeEditar={puedeEditar}
      />
    </PaginaSistema>
  )
}

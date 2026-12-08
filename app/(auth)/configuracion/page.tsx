import { exigirAcceso } from "@/lib/navegacion/acceso"
import { createSupabaseServerClient } from "@/lib/supabase/server"

import { PaginaSistema } from "@/components/ui/sistema-diseno"
import { ConfiguracionGlobalClient } from "./ConfiguracionGlobalClient"

export const metadata = {
  title: "Configuración | GlobalConnect",
  description: "Configuración global del sistema",
}

export default async function PaginaConfiguracion() {
  // Admin and pastor (the registry rule of /configuracion; lib/navegacion/registro.ts).
  await exigirAcceso("/configuracion")
  const supabase = await createSupabaseServerClient()

  // Obtener configuración de la plataforma (org data + branding)
  const { data: config } = await supabase
    .from("configuracion_plataforma")
    .select("*")
    .limit(1)
    .single()

  return (
    <PaginaSistema
      titulo="Configuración"
      regreso={{ href: "/dashboard", texto: "Dashboard" }}
    >
        <ConfiguracionGlobalClient
          datosOrganizacion={config ? {
            nombre: config.nombre_organizacion || "",
            direccion: config.direccion || "",
            telefono: config.telefono || "",
            email: config.email_contacto || "",
          } : undefined}
          datosBranding={config ? {
            logoLightUrl: config.logo_light_url,
            logoDarkUrl: config.logo_dark_url,
            faviconUrl: config.favicon_url,
            colorPrimario: config.color_primario || "#E96C20",
            colorSecundario: config.color_secundario || "#F59E0B",
          } : undefined}
        />
    </PaginaSistema>
  )
}


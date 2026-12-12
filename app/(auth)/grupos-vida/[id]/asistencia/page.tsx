import { redirect } from "next/navigation"

import { exigirAcceso } from "@/lib/navegacion/acceso"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import Link from "next/link"

import { PaginaSistema, TituloSistema, BotonSistema } from "@/components/ui/sistema-diseno"
import { obtenerConfiguracionGrupos } from "@/lib/actions/configuracion-grupos-vida.actions"
import { RegistroAsistenciaConReceso } from "@/components/grupos-vida/asistencia/registro-con-receso"
import { leerRecesoSemanaGrupo } from "@/lib/grupos-vida/recesos/semana-grupo"
import { hoyEnCaracas } from "@/lib/platform/ninos/fecha"

/** Forma mínima del resultado de obtener_detalle_grupo relevante para asistencia */
interface GrupoDetalle {
  nombre: string
  hora_reunion?: string | null
  direccion?: { latitud?: number; longitud?: number; lat?: number; lng?: number } | null
  miembros: Array<{ id: string; nombre: string; apellido: string; rol?: string | null }>
}

export default async function RegistrarAsistenciaPage({ params }: { params: Promise<{ id: string }> }) {
  // Any session; puede_editar_grupo decides below (lib/navegacion/registro.ts).
  await exigirAcceso("/grupos-vida/[id]/asistencia")
  const { id } = await params
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/")

  // The date the form starts with and saves, today in Caracas (the server runs on UTC): the week the receso notice reads (recesos T4, S1).
  const fecha = hoyEnCaracas()
  const [{ data: grupoRaw }, { data: puedeEditar }, configResult, receso] = await Promise.all([
    supabase.rpc("obtener_detalle_grupo", { p_auth_id: user.id, p_grupo_id: id }),
    supabase.rpc("puede_editar_grupo", { p_auth_id: user.id, p_grupo_id: id }),
    obtenerConfiguracionGrupos(),
    leerRecesoSemanaGrupo(supabase, id, fecha),
  ])

  const grupo = grupoRaw as GrupoDetalle | null

  if (!grupo || !puedeEditar) {
    return (
<PaginaSistema>
          <div className="flex items-center justify-center min-h-[50vh]">
            <div className="text-center">
              <div className="text-danger-text text-6xl mb-4">⚠️</div>
              <TituloSistema nivel={2}>Sin permisos</TituloSistema>
              <p className="text-muted-foreground mb-4">No tienes permiso para registrar asistencia en este grupo.</p>
              <Link href={`/grupos-vida/${id}`}>
                <BotonSistema variante="primario">Volver al grupo</BotonSistema>
              </Link>
            </div>
          </div>
        </PaginaSistema>
)
  }

  // Normalizar lat/lng si existen
  if (grupo.direccion) {
    grupo.direccion.lat = grupo.direccion.latitud
    grupo.direccion.lng = grupo.direccion.longitud
  }

  const configuracion = configResult.success && configResult.data
    ? {
      visitantes_habilitados: configResult.data.visitantes_habilitados,
      puntos_oracion_compartidos: configResult.data.puntos_oracion_compartidos,
      modo_cierre_asistencia: configResult.data.modo_cierre_asistencia,
    }
    : undefined

  return (
<PaginaSistema
        titulo={`Registrar Asistencia - ${grupo.nombre}`}
        descripcion="Registra la asistencia y notas pastorales de la reunión."
        regreso={{ href: `/grupos-vida/${id}`, texto: "Volver al grupo" }}
      >
        <RegistroAsistenciaConReceso
          recesoInicial={receso}
          grupoId={id}
          miembros={(grupo.miembros || []).map((m: { id: string; nombre: string; apellido: string; rol?: string | null }) => ({
            id: m.id,
            nombre: m.nombre,
            apellido: m.apellido,
            rol: m.rol || undefined,
          }))}
          configuracion={configuracion}
          initialData={{ fecha, ...(grupo.hora_reunion ? { hora: grupo.hora_reunion } : {}) }}
        />
      </PaginaSistema>
)
}

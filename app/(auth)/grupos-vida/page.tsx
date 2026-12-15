import { Upload } from "lucide-react"
import Link from "next/link"
import { cargarMisGruposVida, exigirAcceso } from "@/lib/navegacion/acceso"
import { lideraGrupoActual, tieneRolLiderazgoGruposVida } from "@/lib/navegacion/grupos-vida"
import { MisGruposVida } from "@/components/grupos-vida/mis-grupos/mis-grupos-vida"
import { cargarGruposAnteriores } from "@/components/grupos-vida/mis-grupos/cargar-grupos-anteriores"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import GruposListClient from "@/components/grupos/GruposList.client"

import { PaginaSistema, BotonSistema } from '@/components/ui/sistema-diseno'
import { obtenerConfiguracionGrupos } from "@/lib/actions/configuracion-grupos-vida.actions"

// (El color por segmento ahora se maneja dentro del componente cliente)

export default async function Page({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  // Acceso: quien lidera o dirige, o pertenece o perteneció a un grupo (la regla de /grupos-vida en
  // lib/navegacion/registro.ts, guardian-unico S8); la RPC limitará visibilidad según permisos
  const credenciales = await exigirAcceso("/grupos-vida")

  // S8: quien no lidera ni dirige ve su grupo actual y su historia, sin gestión. Un Colíder de un
  // grupo actual conserva la lista de hoy (solo lectura).
  if (!tieneRolLiderazgoGruposVida(credenciales.roles)) {
    const usuarioId = credenciales.snapshot?.usuario?.id
    const misGrupos = usuarioId ? await cargarMisGruposVida(usuarioId) : []
    if (!lideraGrupoActual(misGrupos)) {
      // What became of each past group (gdv-lider-miembro S4): read only when there is one.
      const anteriores = misGrupos.some((grupo) => !grupo.actual)
        ? await cargarGruposAnteriores(await createSupabaseServerClient())
        : []
      return (
        <PaginaSistema titulo="Grupos de Vida" descripcion="Tu grupo y los grupos en los que has estado">
          <MisGruposVida grupos={misGrupos} anteriores={anteriores} />
        </PaginaSistema>
      )
    }
  }
  const supabase = await createSupabaseServerClient()

  // Resolver searchParams (puede venir como Promise según tipos de Next)
  const sp: Record<string, string | string[] | undefined> = searchParams
    ? await searchParams
    : {}

  // Obtener grupos para el usuario actual usando la RPC con filtros de la URL
  const { data: { user } } = await supabase.auth.getUser()
  const pageSize = Number(Array.isArray(sp?.pageSize) ? sp?.pageSize[0] : sp?.pageSize) || 100
  const pageActuales = Number(Array.isArray(sp?.page_actuales) ? sp?.page_actuales[0] : sp?.page_actuales) || 1
  const pagePasados = Number(Array.isArray(sp?.page_pasados) ? sp?.page_pasados[0] : sp?.page_pasados) || 1
  const pageMios = Number(Array.isArray(sp?.page_mios) ? sp?.page_mios[0] : sp?.page_mios) || 1
  const pageFuturos = Number(Array.isArray(sp?.page_futuros) ? sp?.page_futuros[0] : sp?.page_futuros) || 1
  const offsetActuales = (pageActuales - 1) * pageSize
  const offsetPasados = (pagePasados - 1) * pageSize
  const offsetMios = (pageMios - 1) * pageSize
  const offsetFuturos = (pageFuturos - 1) * pageSize
  const seg = Array.isArray(sp?.segmentoId) ? sp?.segmentoId[0] : sp?.segmentoId
  const temp = Array.isArray(sp?.temporadaId) ? sp?.temporadaId[0] : sp?.temporadaId
  const estado = Array.isArray(sp?.estado) ? sp?.estado[0] : sp?.estado
  const muni = Array.isArray(sp?.municipioId) ? sp?.municipioId[0] : sp?.municipioId
  const parr = Array.isArray(sp?.parroquiaId) ? sp?.parroquiaId[0] : sp?.parroquiaId
  // Search by name, leader, segment or zone (S17): the RPC filters every tab; blank means no search.
  const busqueda = (Array.isArray(sp?.q) ? sp?.q[0] : sp?.q)?.trim() || undefined
  const esEliminado = estado === 'eliminado'
  const p_activo = estado === 'activo' ? true : estado === 'inactivo' ? false : null

  // Listas para filtros (segmentos, temporadas, municipios, parroquias)
  const [{ data: segmentos }, { data: temporadas }, { data: municipios }, { data: parroquias }] = await Promise.all([
    supabase.from("segmentos").select("id, nombre").order("nombre"),
    supabase.from("temporadas").select("id, nombre").order("nombre"),
    supabase.from("municipios").select("id, nombre").order("nombre"),
    supabase.from("parroquias").select("id, nombre, municipio_id").order("nombre"),
  ])
  // Los líderes NO pueden ver grupos futuros, solo directores y roles superiores
  const esSuperior = credenciales.roles.some(r => ['admin', 'pastor', 'director-general', 'director-etapa'].includes(r))
  
  try {
    const [actResp, pasResp, miosResp, futResp] = await Promise.all([
      supabase.rpc('obtener_grupos_para_usuario', {
        p_auth_id: user!.id,
        p_segmento_id: seg ?? undefined,
        p_temporada_id: temp ?? undefined,
        p_activo: p_activo ?? undefined,
        p_municipio_id: muni ?? undefined,
        p_parroquia_id: parr ?? undefined,
        p_busqueda: busqueda,
        p_limit: pageSize,
        p_offset: offsetActuales,
        p_eliminado: esEliminado,
        p_estado_temporal: 'actual',
        p_solo_mios: false,
      }),
      supabase.rpc('obtener_grupos_para_usuario', {
        p_auth_id: user!.id,
        p_segmento_id: seg ?? undefined,
        p_temporada_id: temp ?? undefined,
        p_activo: p_activo ?? undefined,
        p_municipio_id: muni ?? undefined,
        p_parroquia_id: parr ?? undefined,
        p_busqueda: busqueda,
        p_limit: pageSize,
        p_offset: offsetPasados,
        p_eliminado: esEliminado,
        p_estado_temporal: 'pasado',
        p_solo_mios: false,
      }),
      // Para líderes, "Mis Grupos" también excluye futuros (se filtra en SQL por puede_ver_grupo)
      supabase.rpc('obtener_grupos_para_usuario', {
        p_auth_id: user!.id,
        p_segmento_id: seg ?? undefined,
        p_temporada_id: temp ?? undefined,
        p_activo: p_activo ?? undefined,
        p_municipio_id: muni ?? undefined,
        p_parroquia_id: parr ?? undefined,
        p_busqueda: busqueda,
        p_limit: pageSize,
        p_offset: offsetMios,
        p_eliminado: esEliminado,
        p_estado_temporal: undefined,
        p_solo_mios: true,
      }),
      // Solo hacer RPC de grupos futuros si el usuario es director o superior
      // Para líderes, devolvemos un objeto vacío simulado
      esSuperior
        ? supabase.rpc('obtener_grupos_para_usuario', {
          p_auth_id: user!.id,
          p_segmento_id: seg ?? undefined,
          p_temporada_id: temp ?? undefined,
          p_activo: p_activo ?? undefined,
          p_municipio_id: muni ?? undefined,
          p_parroquia_id: parr ?? undefined,
          p_busqueda: busqueda,
          p_limit: pageSize,
          p_offset: offsetFuturos,
          p_eliminado: esEliminado,
          p_estado_temporal: 'futuro',
          p_solo_mios: false,
        })
        : Promise.resolve({ data: [], error: null }),
    ])
    const error = actResp.error || pasResp.error || miosResp.error || futResp.error
    if (error) {
      // Error silencioso: la UI mostrará estado vacío si no hay datos
    }
    const gruposActuales = (actResp.data as any[]) || []
    const gruposPasados = (pasResp.data as any[]) || []
    const gruposMios = (miosResp.data as any[]) || []
    const gruposFuturos = (futResp.data as any[]) || []
    const totalActuales = gruposActuales?.[0]?.total_count ? Number(gruposActuales[0].total_count) : 0
    const totalPasados = gruposPasados?.[0]?.total_count ? Number(gruposPasados[0].total_count) : 0
    const totalMios = gruposMios?.[0]?.total_count ? Number(gruposMios[0].total_count) : 0
    const totalFuturos = gruposFuturos?.[0]?.total_count ? Number(gruposFuturos[0].total_count) : 0

    const roles = credenciales.roles
    const canCreateSuperior = roles.some(r => ["admin", "pastor", "director-general", "director-etapa"].includes(r))
    // Solo permitir creación si la configuración global lo habilita
    const configRes = await obtenerConfiguracionGrupos()
    const creacionHabilitada = configRes.success && configRes.data ? configRes.data.creacion_grupos_habilitada : true
    const canCreate = canCreateSuperior && creacionHabilitada
    const canDelete = canCreateSuperior
    const canRestore = roles.some(r => ["admin", "pastor", "director-general"].includes(r))

    return (
<PaginaSistema
          titulo="Grupos"
          descripcion="Administra y organiza los grupos de tu comunidad"
          acciones={canCreateSuperior ? (
            <Link href="/grupos-vida/importar">
              <BotonSistema variante="outline" tamaño="sm" icono={Upload}>
                Importar CSV
              </BotonSistema>
            </Link>
          ) : null}
        >
          <GruposListClient
            grupos={[]}
            segmentos={segmentos || []}
            temporadas={temporadas || []}
            municipios={municipios || []}
            parroquias={parroquias || []}
            totalCount={totalActuales}
            pageSize={pageSize}
            canCreate={canCreate}
            canDelete={canDelete}
            canRestore={canRestore}
            userRoles={roles}
            filtroEstado={estado as string | undefined}
            hayMisGrupos={Boolean(gruposMios?.[0]?.hay_mis_grupos)}
            preActuales={gruposActuales}
            totalActuales={totalActuales}
            prePasados={gruposPasados}
            totalPasados={totalPasados}
            preMios={gruposMios}
            totalMios={totalMios}
            preFuturos={gruposFuturos}
            totalFuturos={totalFuturos}
          />
        </PaginaSistema>
)
  } catch {
    // Error silencioso: se renderiza layout vacío de fallback
  }
  // En caso de excepción previa devuelve layout básico vacío
  return (
<PaginaSistema titulo="Grupos" descripcion="Administra y organiza los grupos de tu comunidad">
        <GruposListClient grupos={[]} segmentos={[]} temporadas={[]} totalCount={0} pageSize={pageSize} />
      </PaginaSistema>
)
}

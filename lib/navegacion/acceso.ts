/**
 * The one page guard of app/(auth) (odd/tasks/guardian-unico.md, S1-S3).
 *
 * resolverCredenciales reads, once per request (React `cache`), everything the
 * menu and the pages decide with: the session snapshot (roles, support
 * capabilities, platform session; lib/auth/currentUserSnapshot.ts) and the
 * facts the database decides through RPCs (Niños, Estudiantes, Mis 1 a 1, DPS,
 * who may register people in Dream Team, who has an active Dream Team
 * servicio, who may take Dream Team attendance somewhere, who handles «Quiero servir» requests, Mis hijos) and whether the person belongs or
 * belonged to a Grupo de Vida (S8), leads one (odd/tasks/gdv-lider-miembro.md, S1) or directs them (the Dirección de
 * GdV; odd/tasks/recesos-y-temporadas.md T6). The (auth) layout hands them to the
 * menu providers and exigirAcceso decides each page with the registry rule of
 * its route (lib/navegacion/registro.ts), so the two never disagree.
 *
 * Server only: it reads the request cookies and redirects.
 */
import { redirect } from 'next/navigation'
import { cache } from 'react'

import { resolveCurrentUserSnapshot, type CurrentUserSnapshot } from '@/lib/auth/currentUserSnapshot'
import {
  aMisGruposVida,
  esLiderDeGrupoActual,
  SIN_ACCESO_GRUPOS_VIDA,
  tieneRolDireccionGruposVida,
  type AccesoGruposVida,
  type MiGrupoVida,
} from '@/lib/navegacion/grupos-vida'
import { permiteRegla, reglaDeRuta, type CredencialesAcceso } from '@/lib/navegacion/registro'
import { resolverDpsAcceso } from '@/lib/platform/dps/acceso'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { isDreamTeamEnabled } from '@/lib/platform/dream-team/route-access'
import { puedeRegistrarParaNavegacion } from '@/lib/platform/dream-team/ficha-persona'
import { conVoluntarios, parsearAccesoEstudiantes, SIN_ACCESO_ESTUDIANTES, type AccesoEstudiantes } from '@/lib/platform/estudiantes/acceso'
import { createSupabaseServerClientOrNull } from '@/lib/supabase/server'
import { hijosVinculados, leerResumenMisHijos } from '@/lib/platform/ninos/mis-hijos-resumen'
import { leerBandejaServir } from '@/lib/platform/interes/servir'
import { parsearAccesoUnoAUno, SIN_ACCESO_UNO_A_UNO, type AccesoUnoAUno } from '@/lib/uno-a-uno/acceso'

/** Where a denied page sends the person: Inicio, which shows "No tienes acceso a esa sección" once (S3). */
export const RUTA_SIN_ACCESO = '/dashboard?sin-acceso=1'

export interface CredencialesServidor extends CredencialesAcceso {
  /**
   * The session as the layout hands it to CurrentUserProvider: null when it
   * could not be resolved (not the same as signed out, see
   * resolveCurrentUserSnapshot), `authUserId: null` when signed out.
   */
  snapshot: CurrentUserSnapshot | null
}

type Cliente = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClientOrNull>>>

const SIN_ACCESO_NINOS = { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false }

// Niños (odd/tasks/ninos-checkin.md, N6/N7; ninos-asistencia-voluntarios.md, V2): four definer checks, fail closed.
async function resolverNinos(supabase: Cliente | null) {
  if (!supabase) return SIN_ACCESO_NINOS
  try {
    const [operar, ver, configurar, marcarVoluntarios] = await Promise.all([
      supabase.rpc('ninos_puede_operar_algun_area'),
      supabase.rpc('ninos_puede_ver_algun_salon'),
      supabase.rpc('ninos_puede_configurar_algun_area'),
      supabase.rpc('ninos_puede_marcar_voluntarios_algun_area'),
    ])
    return {
      puedeOperar: operar.data === true,
      puedeVerSalon: ver.data === true,
      puedeConfigurar: configurar.data === true,
      puedeMarcarVoluntarios: marcarVoluntarios.data === true,
    }
  } catch {
    return SIN_ACCESO_NINOS
  }
}

// Mis 1 a 1 (odd/tasks/uno-a-uno.md, T4/T7): whoever leads, supervises or takes part in a 1:1. Fails closed.
async function resolverUnoAUno(supabase: Cliente | null): Promise<AccesoUnoAUno> {
  if (!supabase) return SIN_ACCESO_UNO_A_UNO
  try {
    return parsearAccesoUnoAUno(await supabase.rpc('uno_a_uno_acceso'))
  } catch {
    return SIN_ACCESO_UNO_A_UNO
  }
}

// Estudiantes (odd/tasks/estudiantes-fase-b.md, C4/C5): estudiantes_acceso() and the Voluntarios check. Fails closed.
async function resolverEstudiantes(supabase: Cliente | null): Promise<AccesoEstudiantes> {
  if (!supabase) return SIN_ACCESO_ESTUDIANTES
  try {
    const [acceso, voluntarios] = await Promise.all([
      supabase.rpc('estudiantes_acceso'),
      supabase.rpc('estudiantes_puede_marcar_voluntarios'),
    ])
    return conVoluntarios(parsearAccesoEstudiantes(acceso), voluntarios)
  } catch {
    return SIN_ACCESO_ESTUDIANTES
  }
}

// Mis hijos (odd/tasks/mis-hijos-unificado.md S2): a linked child in Niños or Estudiantes. A minor (42501) or a
// failure is no: leerResumenMisHijos never throws.
async function resolverMisHijos(supabase: Cliente | null): Promise<boolean> {
  if (!supabase) return false
  return hijosVinculados(await leerResumenMisHijos(supabase)).length > 0
}

// Mi servicio (odd/tasks/mi-servicio-dream-team.md, S4): an active Dream Team servicio of their own. Fails closed.
async function resolverTieneServicio(supabase: Cliente | null, habilitado: boolean): Promise<boolean> {
  if (!supabase || !habilitado) return false
  try {
    return (await supabase.rpc('dream_team_tiene_servicio')).data === true
  } catch {
    return false
  }
}

// Asistencia (odd/tasks/dream-team-asistencia.md, T4, S2; L8 a): some área where the person may take attendance
// (dream_team_asistencia_puede_pasar_alguna, a light boolean instead of the page's picker on every request; an área
// without turnos opens the page to an empty picker). Fails closed.
async function resolverPasaAsistencia(supabase: Cliente | null, habilitado: boolean): Promise<boolean> {
  if (!supabase || !habilitado) return false
  try {
    const { data, error } = await supabase.rpc('dream_team_asistencia_puede_pasar_alguna')
    return !error && data === true
  } catch {
    return false
  }
}

// The capabilities interes_servir_es_director reads on the Dream Team node (20261208380000), the same ones
// copiloto_equipos_dirigidos reads for the Dirección de Grupos de Vida (resolverDireccionGruposVida).
const CAPACIDADES_DIRECTOR_DREAM_TEAM = new Set(['dream_team.direct', 'dream_team.org.manage', 'dream_team.director.coordinate'])
const tieneCapacidadDirector = (snapshot: CurrentUserSnapshot | null) =>
  (snapshot?.platformSession?.capabilities ?? []).some((c) => CAPACIDADES_DIRECTOR_DREAM_TEAM.has(c.key))

/**
 * «Quiero servir» (odd/tasks/recien-llegados.md, T4, S5): whether the person handles the requests, the fact of
 * /dream-team/interesados, its menu entry and the home's count. A DPS / Estudiantes / Niños leader by the facts
 * interes_servir_destinos reads (dps_puede_planificar, estudiantes_acceso gestiona, ninos_puede_configurar_algun_area),
 * already resolved for the menu; the Dream Team director as admin or pastor, else by interes_servir_bandeja's
 * director_dream_team, asked only of a session with a Dream Team direction capability (a node scope the client cannot
 * check). Fails closed.
 */
async function resolverAtiendeInteresServir(
  supabase: Cliente | null,
  habilitado: boolean,
  { snapshot, dps, estudiantes, ninos }: { snapshot: CurrentUserSnapshot | null; dps: { planificar: boolean }; estudiantes: AccesoEstudiantes; ninos: { puedeConfigurar?: boolean } },
): Promise<boolean> {
  if (!supabase || !habilitado) return false
  if (dps.planificar || estudiantes.gestiona || ninos.puedeConfigurar === true) return true
  const roles = snapshot?.roles ?? []
  if (roles.includes('admin') || roles.includes('pastor')) return true
  if (!tieneCapacidadDirector(snapshot)) return false
  try {
    const { data, error } = await supabase.rpc('interes_servir_bandeja')
    return !error && leerBandejaServir(data)?.directorDreamTeam === true
  } catch {
    return false
  }
}

/**
 * The person's own groups, current and past (S8), read once per request for
 * the credentials and the /grupos-vida page. RLS returns a person their own
 * grupo_miembros rows and those groups (puede_ver_grupo: any row of theirs,
 * whatever its dates); aMisGruposVida drops deleted groups and splits current
 * from past. Fails closed: no rows.
 */
export const cargarMisGruposVida = cache(async (usuarioId: string): Promise<MiGrupoVida[]> => {
  try {
    const supabase = await createSupabaseServerClientOrNull()
    if (!supabase) return []
    const { data, error } = await supabase
      .from('grupo_miembros')
      .select(
        'rol, estado, fecha_asignacion, fecha_salida, grupo:grupos!grupo_miembros_grupo_id_fkey(id, nombre, activo, eliminado, temporada:temporadas!grupos_temporada_id_fkey(nombre, fecha_inicio, fecha_fin))',
      )
      .eq('usuario_id', usuarioId)
    if (error) return []
    return aMisGruposVida(data, hoyEnCaracas())
  } catch {
    return []
  }
})

// Grupos de Vida (S8; gdv-lider-miembro S1): only read for whoever has no direction role, whose role already
// opens the list and makes them a real leader. A bare `lider` role is read too: only an active Líder row leads.
// The Dirección de Grupos de Vida opens the reportes (odd/tasks/recesos-y-temporadas.md T6): gdv_dirige_grupos_vida,
// asked only of a session with a Dream Team direction capability (the grants copiloto_es_direccion_gdv reads).
// Fails closed.
async function resolverDireccionGruposVida(supabase: Cliente | null, snapshot: CurrentUserSnapshot | null): Promise<boolean> {
  if (!supabase || !tieneCapacidadDirector(snapshot)) return false
  try {
    // Not in the generated types until `pnpm gen:types` runs after 20261208490000.
    const rpc = supabase.rpc.bind(supabase) as unknown as (fn: 'gdv_dirige_grupos_vida') => PromiseLike<{ data: unknown; error: unknown }>
    const { data, error } = await rpc('gdv_dirige_grupos_vida')
    return !error && data === true
  } catch {
    return false
  }
}

async function resolverGruposVida(supabase: Cliente | null, snapshot: CurrentUserSnapshot | null): Promise<AccesoGruposVida> {
  const usuarioId = snapshot?.usuario?.id
  if (!usuarioId || tieneRolDireccionGruposVida(snapshot.roles)) return SIN_ACCESO_GRUPOS_VIDA
  const pideDireccion = tieneCapacidadDirector(snapshot)
  const [grupos, direccion] = await Promise.all([cargarMisGruposVida(usuarioId), resolverDireccionGruposVida(supabase, snapshot)])
  // direccion only when asked: absent reads as no.
  return { pertenece: grupos.length > 0, lidera: esLiderDeGrupoActual(grupos), ...(pideDireccion && { direccion }) }
}

/** The request's credentials, read once however many callers (the layout, the page) ask. */
export const resolverCredenciales = cache(async (): Promise<CredencialesServidor> => {
  // The layout renders for every page, so a client that cannot be built degrades to no facts instead of throwing.
  const supabase = await createSupabaseServerClientOrNull()
  const dreamTeamHabilitado = isDreamTeamEnabled()
  const [snapshot, ninos, estudiantes, unoAUno, dps, puedeRegistrar, tieneServicio, pasaAsistencia, misHijos] = await Promise.all([
    resolveCurrentUserSnapshot(supabase ?? undefined),
    resolverNinos(supabase),
    resolverEstudiantes(supabase),
    resolverUnoAUno(supabase),
    resolverDpsAcceso(supabase, dreamTeamHabilitado),
    // Mi equipo for a volunteer coordinator or an area director who may register people; fails closed.
    puedeRegistrarParaNavegacion(supabase, dreamTeamHabilitado),
    resolverTieneServicio(supabase, dreamTeamHabilitado),
    resolverPasaAsistencia(supabase, dreamTeamHabilitado),
    resolverMisHijos(supabase),
  ])
  // Each needs a fact read above (the person's id, the ministries' facts), so they follow.
  const [gruposVida, atiendeInteresServir] = await Promise.all([
    resolverGruposVida(supabase, snapshot),
    resolverAtiendeInteresServir(supabase, dreamTeamHabilitado, { snapshot, dps, estudiantes, ninos }),
  ])
  return {
    snapshot,
    roles: snapshot?.roles ?? [],
    supportCapabilities: snapshot?.supportCapabilities ?? [],
    platformSession: snapshot?.platformSession ?? null,
    ninos,
    estudiantes,
    unoAUno,
    dps,
    dreamTeam: { habilitado: dreamTeamHabilitado, puedeRegistrar, tieneServicio, pasaAsistencia, atiendeInteresServir },
    gruposVida,
    misHijos,
  }
})

/**
 * Lets the page render or leaves it: without a session to `/`; when the rule of
 * `ruta` (its longest declared prefix in the registry) denies, or no rule
 * covers it, to Inicio with the notice. Returns the credentials for the page's
 * own per-record checks.
 */
export async function exigirAcceso(ruta: string): Promise<CredencialesServidor> {
  const credenciales = await resolverCredenciales()
  if (!credenciales.snapshot?.authUserId) redirect('/')
  const regla = reglaDeRuta(ruta)
  if (!regla || !permiteRegla(regla, credenciales)) redirect(RUTA_SIN_ACCESO)
  return credenciales
}

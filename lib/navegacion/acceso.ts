/**
 * The one page guard of app/(auth) (odd/tasks/guardian-unico.md, S1-S3).
 *
 * resolverCredenciales reads, once per request (React `cache`), everything the
 * menu and the pages decide with: the session snapshot (roles, support
 * capabilities, platform session; lib/auth/currentUserSnapshot.ts) and the
 * facts the database decides through RPCs (Niños, Estudiantes, Mis 1 a 1, DPS,
 * who may register people in Dream Team, Mis hijos). The (auth) layout hands them to the
 * menu providers and exigirAcceso decides each page with the registry rule of
 * its route (lib/navegacion/registro.ts), so the two never disagree.
 *
 * Server only: it reads the request cookies and redirects.
 */
import { redirect } from 'next/navigation'
import { cache } from 'react'

import { resolveCurrentUserSnapshot, type CurrentUserSnapshot } from '@/lib/auth/currentUserSnapshot'
import { permiteRegla, reglaDeRuta, type CredencialesAcceso } from '@/lib/navegacion/registro'
import { resolverDpsAcceso } from '@/lib/platform/dps/acceso'
import { isDreamTeamEnabled } from '@/lib/platform/dream-team/route-access'
import { puedeRegistrarParaNavegacion } from '@/lib/platform/dream-team/ficha-persona'
import { conVoluntarios, parsearAccesoEstudiantes, SIN_ACCESO_ESTUDIANTES, type AccesoEstudiantes } from '@/lib/platform/estudiantes/acceso'
import { createSupabaseServerClientOrNull } from '@/lib/supabase/server'
import { hijosVinculados, leerResumenMisHijos } from '@/lib/platform/ninos/mis-hijos-resumen'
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

/** The request's credentials, read once however many callers (the layout, the page) ask. */
export const resolverCredenciales = cache(async (): Promise<CredencialesServidor> => {
  // The layout renders for every page, so a client that cannot be built degrades to no facts instead of throwing.
  const supabase = await createSupabaseServerClientOrNull()
  const dreamTeamHabilitado = isDreamTeamEnabled()
  const [snapshot, ninos, estudiantes, unoAUno, dps, puedeRegistrar, misHijos] = await Promise.all([
    resolveCurrentUserSnapshot(supabase ?? undefined),
    resolverNinos(supabase),
    resolverEstudiantes(supabase),
    resolverUnoAUno(supabase),
    resolverDpsAcceso(supabase, dreamTeamHabilitado),
    // Mi equipo for a volunteer coordinator or an area director who may register people; fails closed.
    puedeRegistrarParaNavegacion(supabase, dreamTeamHabilitado),
    resolverMisHijos(supabase),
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
    dreamTeam: { habilitado: dreamTeamHabilitado, puedeRegistrar },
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

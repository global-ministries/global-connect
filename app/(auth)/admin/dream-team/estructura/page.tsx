/**
 * Dream Team — /admin/dream-team/estructura (RSC).
 *
 * The org chart (design system v2, S12 of odd/tasks/sistema-diseno-v2.md).
 * Server component loads equipos + roles + servicios + the virtual Grupos de
 * Vida branch and hands a pre-built, merged tree (plus the people counts, the
 * taller links and the campus shifts) to the client island in
 * components/dream-team/estructura/. The URL state is read with
 * `leerFiltrosEstructura` (lib/platform/dream-team/estructura-organigrama.ts):
 * `?equipo=<id>` (the legacy link) opens that node's panel when the viewer
 * reaches it; `q`, `problema`, `tab` and `expandidos` seed the island. Mutations live in
 * ./actions.ts (server actions) and only ever target real equipos — the
 * Grupos de Vida branch is read-only (see
 * lib/platform/dream-team/estructura-gdv.ts, estructura-arbol.ts).
 *
 * Only serializable data reaches the client island — no components, icons or
 * functions cross the server/client boundary.
 *
 * Linked from the sidebar's Dream Team group and, on phones, from the
 * /dream-team access page.
 */

import { notFound, redirect } from 'next/navigation'

import { createSupabaseServerClient } from '@/lib/supabase/server'
import {
  isDreamTeamEnabled,
  requireDreamTeamSession,
  hasDreamTeamOrgManageCapability,
} from '@/lib/platform/dream-team/route-access'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseDreamTeamRepository } from '@/lib/platform/dream-team/repository-supabase'
import { construirArbol } from '@/lib/platform/dream-team/arbol'
import {
  construirNodosArbol,
  responsablesDreamTeamPorEquipo,
  tallerPorEquipoId,
} from '@/lib/platform/dream-team/estructura-arbol'
import { contarUso, crearVistaEstructura, type TallerVinculado } from '@/lib/platform/dream-team/estructura-vista'
import { agruparTurnosPropios, leerFiltrosEstructura } from '@/lib/platform/dream-team/estructura-organigrama'
import { fetchEstructuraGdv } from '@/lib/platform/dream-team/estructura-gdv'
import { equiposQueGestiona } from '@/lib/platform/dream-team/estructura-gestion'
import { fetchPartesNombresPersonas, nombresDesdePartes } from '@/lib/platform/dream-team/personas'
import type { DreamTeamRol } from '@/lib/platform/dream-team/types'
import { rutaTaller } from '@/lib/platform/talleres/rutas'
import { EstructuraClient, type TurnosEstructura } from '@/components/dream-team/estructura/estructura-client'
import { fetchTurnos, fetchTurnosDisponibles } from '@/lib/platform/dream-team/turnos'

export const metadata = { title: 'Estructura' }

interface EstructuraPageProps {
  readonly searchParams?: Promise<Readonly<Record<string, string | readonly string[] | undefined>>>
}

export default async function DreamTeamEstructuraPage({ searchParams }: EstructuraPageProps) {
  if (!isDreamTeamEnabled()) notFound()
  // Dream Team readers (the registry rule of its route, dreamTeam.lectura).
  await exigirAcceso('/admin/dream-team/estructura')

  // With the system roles: an admin or a pastor reshapes every equipo even
  // without a Dream Team grant (equiposQueGestiona below, the same rule as
  // dream_team_gestiona_equipo).
  const session = await requireDreamTeamSession({ includeRoles: true })
  if (!session) redirect('/')

  const supabase = await createSupabaseServerClient()
  const repo = createSupabaseDreamTeamRepository(supabase)

  // RLS already scopes listEquipos() to what this session can see (global
  // for dream_team.org.manage, a single branch for a scoped
  // dream_team.direct area director) — nothing here filters by scope again.
  // fetchEstructuraGdv() applies its own tree-authority check server-side —
  // a caller without authority over the Grupos de Vida node simply gets zero
  // rows back, so the virtual branch just doesn't appear, same shape as the
  // RLS-scoped equipos read.
  // T11 (odd/tasks/talleres-configuracion-del-taller.md, flow audit) —
  // node -> taller: `talleres` is world-readable (talleres_select_all,
  // USING true — same as the taller catalog's own loader), so this is a
  // plain unscoped select, never gated on the talleres feature flag (the
  // flag only gates the /talleres UI routes, not this table's data).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- server client
  const client: any = supabase

  const [equipos, todosLosRoles, nodosGdv, servicios, { data: talleresData }] = await Promise.all([
    repo.listEquipos(),
    // Every role in one request, not one per equipo
    // (odd/tasks/rendimiento-sistema.md, T2).
    repo.listRoles(),
    fetchEstructuraGdv(supabase),
    repo.listServicios({}),
    client.from('talleres').select('slug, nombre, dream_team_equipo_id') as Promise<{
      data: readonly { slug: string; nombre: string; dream_team_equipo_id: string | null }[] | null
    }>,
  ])

  // dream_team_roles and dream_team_equipos share the same read policy, so
  // every visible role hangs from a visible equipo.
  const rolesPorEquipo: Readonly<Record<string, readonly DreamTeamRol[]>> = Object.fromEntries(
    equipos.map((equipo) => [equipo.id, todosLosRoles.filter((rol) => rol.equipoId === equipo.id)]),
  )
  const roles = todosLosRoles

  // This screen didn't load servicios before — it now needs them (plus
  // names) to derive who holds the director/coordinador role on each real
  // node (item 4 of this feature; see estructura-arbol.ts).
  // nombre and apellido apart, so the chart shows first nombre + first apellido
  // (S1 of odd/tasks/dream-team-estructura-correcciones.md); one lookup.
  const partesPorId = await fetchPartesNombresPersonas(supabase, servicios.map((servicio) => servicio.personaId))
  const responsablesDreamTeam = responsablesDreamTeamPorEquipo(servicios, roles, nombresDesdePartes(partesPorId), partesPorId)

  const arbol = construirArbol(construirNodosArbol(equipos, nodosGdv, responsablesDreamTeam))

  // Structure editing belongs to org.manage. An area director reaches this
  // screen to see their branch, but reshaping the tree is not theirs to do —
  // and neither dream_team.org.manage nor a scoped dream_team.direct ever
  // extends to the virtual Grupos de Vida branch, which stays read-only for
  // everyone regardless of puedeEditar (see estructura-client.tsx).
  const puedeEditar = hasDreamTeamOrgManageCapability(session)
  // Reshaping equipos (subequipo, rename, deactivate, move) also belongs to a
  // director over their branch (odd/tasks/dream-team-estructura-correcciones.md,
  // T3): the equipos the dream_team_equipo_* RPCs will accept from this viewer
  // (admin and pastor through session.globalRoles: every equipo).
  const equiposGestionables = equiposQueGestiona(session, equipos)
  // The DPS anchors are resolved by label and parent: renaming, moving or
  // deactivating one is refused for everyone, so the island hides those
  // actions on them (T7, B2). Only asked when there is an action to hide.
  const anclasDps = equiposGestionables.length > 0 ? await cargarAnclasDps(client) : []

  const talleres: Record<string, TallerVinculado> = Object.fromEntries(
    Object.entries(tallerPorEquipoId(talleresData ?? [])).map(([equipoId, taller]) => [
      equipoId,
      { href: rutaTaller(taller.slug), nombre: taller.nombre },
    ]),
  )
  const uso = contarUso(servicios)
  const vista = crearVistaEstructura({ arbol, rolesPorEquipo, uso, talleres })

  // `?equipo=` opens that node's panel; an unknown one (or a node out of reach) opens nothing.
  const filtros = leerFiltrosEstructura((await searchParams) ?? {})
  const equipoId = filtros.equipo && vista.detalle(filtros.equipo) ? filtros.equipo : ''

  // Campus service shifts (D12): the campus list and every equipo's own
  // restriction (for "Sin turno" on the chart) for every viewer, and for the
  // open REAL node the shifts it serves in after inheritance (resolved in the
  // database, which sees the ancestors). A convenience on top of the tree: on
  // failure the shift parts are left out.
  const turnosEstructura = await cargarTurnos(client, equipos.some((equipo) => equipo.id === equipoId) ? equipoId : null)

  return (
    <EstructuraClient
      arbol={arbol}
      rolesPorEquipo={rolesPorEquipo}
      uso={uso}
      talleres={talleres}
      equipoId={equipoId}
      puedeEditar={puedeEditar}
      equiposGestionables={equiposGestionables}
      anclasDps={anclasDps}
      filtros={{ ...filtros, equipo: equipoId || null }}
      turnos={turnosEstructura}
    />
  )
}

/** The DPS anchor ids (dream_team_equipos_anclas_dps); none when they cannot be read (the RPCs still refuse). */
async function cargarAnclasDps(client: Awaited<ReturnType<typeof createSupabaseServerClient>>): Promise<string[]> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the RPC is newer than the generated types
    const { data, error } = await (client as any).rpc('dream_team_equipos_anclas_dps')
    if (error) throw error
    return Array.isArray(data) ? data.filter((id: unknown): id is string => typeof id === 'string') : []
  } catch (error) {
    console.error('[dream-team/estructura] DPS anchors lookup failed', error)
    return []
  }
}

async function cargarTurnos(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  equipoId: string | null,
): Promise<TurnosEstructura | undefined> {
  try {
    const [turnos, { data: campus, error }, { data: propios, error: errorPropios }] = await Promise.all([
      fetchTurnos(client),
      client.from('campus').select('id, nombre').eq('activo', true).order('nombre'),
      // Every own restriction the viewer may read (RLS dream_team_equipo_turnos_select), one query.
      client.from('dream_team_equipo_turnos').select('equipo_id, turno_id'),
    ])
    if (error) throw error
    if (errorPropios) throw errorPropios
    const propiosPorEquipo = agruparTurnosPropios(propios ?? [])
    const delEquipo = equipoId
      ? { equipoId, propios: propiosPorEquipo[equipoId] ?? [], efectivos: await fetchTurnosDisponibles(client, equipoId, turnos) }
      : undefined
    return { campus: campus ?? [], turnos, propiosPorEquipo, delEquipo }
  } catch (error) {
    console.error('[dream-team/estructura] shifts lookup failed', error)
    return undefined
  }
}

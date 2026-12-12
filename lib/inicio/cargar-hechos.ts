/**
 * Server loader of HechosInicio (odd/tasks/home-por-rol.md T2). Reads the
 * person's own usuarios row first, then every source in parallel. A source
 * that fails, throws or times out degrades to its empty value and is logged
 * (intentar, lib/inicio/intentar.ts); the others are kept.
 *
 * Then, only for whoever has something in charge, the counts that come from
 * it (cargarPendientesCargo, T4): reports, leaders without report and
 * volunteers without Próximo Paso.
 *
 * Open support tickets only for who attends support (S16): the same
 * support_user_capabilities read as the staff queue (/ayuda/admin), then a
 * head count of its «Abiertos» under the session's RLS.
 *
 * Niños and Estudiantes by role (odd/tasks/ninos-estudiantes-rol.md T4,
 * S1-S5): the role summaries only with the role the menu already resolved
 * (resolverCredenciales, read once per request), so a person without a role
 * makes no extra round trip; the Niños service of today only for who serves
 * in Dream Team; «Tu grupo» always (a plain student has no menu fact; the
 * RPC answers only the caller's own groups).
 *
 * Talleres by role (odd/tasks/talleres-rol.md T3, S1-S3): «Mis talleres»
 * always (the RPC answers only the caller's own rows); the leader summary
 * only with taller grupos (contarMisGruposTalleres, the per-request count
 * the menu's «Mis grupos» reads, S4); the coordination counts only with the
 * capabilities talleres_pendientes_resumen itself checks.
 *
 * The pendientes of Dream Team (odd/tasks/mi-servicio-dream-team.md, S5) only
 * for who has an área a cargo or may register people (the gate of
 * /pendientes/dream-team): dream_team_pendientes_resumen counted by
 * contarPendientes (urgentes + por activar, the menu's number), the urgentes
 * with the uncovered turnos of dream_team_cobertura_resumen
 * (odd/tasks/dream-team-asistencia.md S6; the coverage read the área blocks
 * share, coberturaInicio); 0 otherwise or when it cannot be read.
 *
 * The director de etapa (odd/tasks/director-etapa.md T2, S1, S5): only for
 * who directs an etapa (segmento_lideres), the health of their groups
 * (gdv_etapa_salud) and the leaders of their chain with the 1 a 1 atrasado
 * (uno_a_uno_supervision_lideres, counted by lib's rule, contadoresLideres,
 * as the supervision page); both answer from the session, counts only.
 *
 * «Quiero servir» (odd/tasks/recien-llegados.md T4, S5): only for who handles
 * those requests (the credentials' dreamTeam.atiendeInteresServir), the ones
 * waiting for them (interes_servir_bandeja counted by porAtenderServir); 0
 * otherwise or when it cannot be read.
 *
 * Not loaded here (stay 0/false): DPS convocatorias / servicios por confirmar
 * (the page fills them from «Mis servicios», S2).
 */
import { obtenerCasasRevisionPendiente, obtenerGruposSinCasaAnfitriona } from '@/lib/actions/casas-anfitrionas.actions'
import { resolverCredenciales } from '@/lib/navegacion/acceso'
import { contarPendientes, fetchResumenPendientes } from '@/lib/platform/dream-team/pendientes'
import { isDreamTeamEnabled } from '@/lib/platform/dream-team/route-access'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { esMayorDeEdad } from '@/lib/platform/ninos/mis-hijos'
import { hijosVinculados, leerResumenMisHijos } from '@/lib/platform/ninos/mis-hijos-resumen'
import type { HechosAcceso } from '@/lib/navegacion/registro'
import { leerMiGrupoEstudiantes, leerResumenEstudiantesInicio, type ResumenEstudiantesInicio } from '@/lib/platform/estudiantes/inicio'
import { leerSaludEtapa, type SaludEtapa } from '@/lib/platform/grupos-vida/etapa-salud'
import { leerMiServicioNinosHoy, leerResumenNinosInicio, type MiServicioNinosHoy, type ResumenNinosInicio } from '@/lib/platform/ninos/inicio'
import { leerBandejaServir, porAtenderServir } from '@/lib/platform/interes/servir'
import {
  contarMisGruposTalleres,
  leerLiderazgoTalleres,
  leerMisTalleresInicio,
  leerPendientesTalleres,
  type GrupoLideradoTaller,
  type PendientesTalleresInicio,
} from '@/lib/platform/talleres/inicio'
import { SUPPORT_CAPABILITIES } from '@/lib/support/capabilities'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { createSupabaseServerClient } from '@/lib/supabase/server'
import { contadoresLideres } from '@/lib/uno-a-uno/supervision'
import { DIAS_SUPERVISION_LIDERES, parsearLideresSupervision } from '@/lib/uno-a-uno/vista'

import { coberturaInicio } from './cargar-a-cargo'
import { cargarPendientesCargo, type PendientesCargo } from './cargar-pendientes'
import { intentar } from './intentar'
import { direccionDelServicio, HECHOS_VACIOS, tieneAreaACargo, type Direccion, type HechosInicio, type MembresiaGrupo, type RolEnGrupo, type ServicioActivo } from './hechos'

export type ClienteInicio = Awaited<ReturnType<typeof createSupabaseServerClient>>

/** The Niños and Estudiantes credentials and the session resolverCredenciales already read for the menu. */
export type RolesInicio = Pick<HechosAcceso, 'ninos' | 'estudiantes'> & Partial<Pick<HechosAcceso, 'platformSession' | 'dreamTeam'>>

const SIN_ROLES: RolesInicio = {
  ninos: { puedeOperar: false, puedeVerSalon: false },
  estudiantes: { grupos: 0, lidera: false, vivo: false, gestiona: false },
}

// The block «Niños hoy» is for who operates, sees a salón or configures (S3); marking volunteers alone is not.
const conRolNinos = ({ ninos: n }: RolesInicio): boolean => n.puedeOperar || n.puedeVerSalon || n.puedeConfigurar === true
// lidera (A tu cargo), vivo / reportes (sub-área level ≥ 2), gestiona (coordinación): the keys of estudiantes_inicio_resumen.
const conRolEstudiantes = ({ estudiantes: e }: RolesInicio): boolean => e.lidera || e.vivo || e.gestiona || e.reportes === true
// The capabilities talleres_pendientes_resumen scopes by (20261208290000): without one it answers '{}'.
const CAPACIDADES_COORDINACION_TALLERES = new Set([
  'talleres_crecimiento.coordinator.read',
  'talleres_crecimiento.director.read',
  'talleres_crecimiento.admin.manage',
])
const coordinaTalleres = ({ platformSession }: RolesInicio): boolean =>
  platformSession?.capabilities.some((c) => CAPACIDADES_COORDINACION_TALLERES.has(c.key)) ?? false

const ROLES_GRUPO = new Set<string>(['Líder', 'Colíder', 'Miembro'])

type Respuesta = { data: unknown; error: { message?: string } | null }

// The «Abiertos» filter of the staff queue (app/(auth)/ayuda/admin/page.tsx).
const ESTADOS_TICKET_ABIERTO = ['received', 'in_review', 'in_progress']

// hizo_proximo_paso is created by T1 and is not in database.types.ts yet.
type RpcHizoProximoPaso = (fn: 'hizo_proximo_paso', args: { p_usuario_id: string }) => PromiseLike<Respuesta>


/** The data of a PostgREST/RPC response; throws its error so intentar degrades it. */
async function datos(consulta: PromiseLike<Respuesta>): Promise<unknown> {
  const { data, error } = await consulta
  if (error) throw new Error(error.message ?? 'error de Supabase')
  return data
}

const filas = (data: unknown): Record<string, unknown>[] =>
  Array.isArray(data) ? data.filter((f): f is Record<string, unknown> => typeof f === 'object' && f !== null) : []

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

const objeto = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

function aGrupos(data: unknown): MembresiaGrupo[] {
  return filas(data).flatMap((f) => {
    const grupo = objeto(f.grupo)
    const grupoId = texto(f.grupo_id)
    const activa = (f.estado ?? 'activo') === 'activo' && grupo?.activo !== false && grupo?.eliminado !== true
    if (!grupoId || !activa || typeof f.rol !== 'string' || !ROLES_GRUPO.has(f.rol)) return []
    return [{ grupoId, nombre: texto(grupo?.nombre), rol: f.rol as RolEnGrupo }]
  })
}

function aServicios(data: unknown): ServicioActivo[] {
  return filas(data).flatMap((f) => {
    const servicioId = texto(f.id)
    const equipoId = texto(f.equipo_id)
    return servicioId && equipoId ? [{ servicioId, equipoId, nivel: texto(objeto(f.rol)?.nivel) }] : []
  })
}

/** The direcciones of the director servicios (odd/tasks/copiloto.md T5, S4), from the embedded equipo; none without it. */
function aDirecciones(data: unknown): Direccion[] {
  const direcciones = filas(data).flatMap((f) => {
    const equipo = objeto(f.equipo)
    if (!equipo) return []
    const d = direccionDelServicio({ nivel: texto(objeto(f.rol)?.nivel), experiencia: texto(equipo.experiencia), raiz: equipo.parent_equipo_id === null })
    return d ? [d] : []
  })
  return [...new Set(direcciones)]
}

const ids = (data: unknown, columna: string): string[] =>
  filas(data).map((f) => texto(f[columna])).filter((v): v is string => v !== null)

/**
 * Open tickets of the support queue, only for who attends it: any active
 * support capability (view, reply or manage all open the queue, as
 * listStaffSupportTickets in lib/actions/support.actions.ts). Others get 0.
 */
async function ticketsAbiertos(supabase: ClienteInicio, usuarioId: string): Promise<number> {
  const capacidades = filas(await datos(supabase.from('support_user_capabilities').select('capability').eq('usuario_id', usuarioId).is('revoked_at', null)))
  const atiende = capacidades.some((f) => (SUPPORT_CAPABILITIES as readonly unknown[]).includes(f.capability))
  if (!atiende) return 0
  const { count, error } = await supabase.from('support_tickets').select('id', { count: 'exact', head: true }).in('status', ESTADOS_TICKET_ABIERTO)
  if (error) throw new Error(error.message ?? 'error de Supabase')
  return count ?? 0
}

/**
 * The Dream Team pendientes (S5) for who has an área a cargo or may register
 * people (the request's credentials, already read by the layout); 0 for anyone
 * else, with Dream Team off or on any failure.
 */
async function pendientesDreamTeam(supabase: ClienteInicio, conAreaACargo: boolean): Promise<number> {
  if (!isDreamTeamEnabled()) return 0
  const puede =
    conAreaACargo || (await intentar('credenciales de Dream Team', async () => (await resolverCredenciales()).dreamTeam.puedeRegistrar, false))
  if (!puede) return 0
  return intentar(
    'dream_team_pendientes_resumen',
    async () => {
      const resumen = await fetchResumenPendientes(supabase, coberturaInicio(supabase))
      return resumen ? contarPendientes(resumen) : 0
    },
    0,
  )
}

/** Leaders of the caller's chain with the 1 a 1 atrasado, by lib's rule (contadoresLideres), as the supervision page reads them. */
async function contarUnoAUnoAtrasados(supabase: ClienteInicio): Promise<number> {
  const lideres = parsearLideresSupervision(filas(await datos(supabase.rpc('uno_a_uno_supervision_lideres', { p_dias: DIAS_SUPERVISION_LIDERES }))))
  return contadoresLideres(lideres).sinUnoAUno
}

export async function cargarHechosInicio(supabase: ClienteInicio, authUser: { id: string }, roles: RolesInicio = SIN_ROLES): Promise<HechosInicio> {
  const authId = authUser.id
  // Admin client for the own row, one row by auth_id, as cargarMisHijosDashboard.
  const usuario = objeto(
    await intentar(
      'usuarios',
      () => datos(createSupabaseAdminClient().from('usuarios').select('id, telefono, fecha_nacimiento').eq('auth_id', authId).maybeSingle()),
      null,
    ),
  )
  const usuarioId = texto(usuario?.id)
  if (!usuario || !usuarioId) return HECHOS_VACIOS

  const fechaNacimiento = texto(usuario.fecha_nacimiento)
  const mayorDeEdad = esMayorDeEdad(fechaNacimiento, hoyEnCaracas())
  const rpcHizoProximoPaso = supabase.rpc.bind(supabase) as unknown as RpcHizoProximoPaso

  // The equipo's experiencia and parent say which dirección a director servicio directs (copiloto T5).
  const filasServiciosPromesa = intentar<unknown>(
    'dream_team_servicios',
    () =>
      datos(
        supabase
          .from('dream_team_servicios')
          .select(
            'id, equipo_id, rol:dream_team_roles!dream_team_servicios_rol_id_fkey(nivel), equipo:dream_team_equipos!dream_team_servicios_equipo_id_fkey(experiencia, parent_equipo_id)',
          )
          .eq('persona_id', usuarioId)
          .eq('estado', 'activo'),
      ),
    [],
  )
  const serviciosPromesa = filasServiciosPromesa.then(aServicios)
  // S1: only who serves in Dream Team can be on a Niños roster; chained so it runs alongside the rest.
  const ninosHoyPromesa = serviciosPromesa.then((s) =>
    s.length > 0 ? intentar('ninos_mi_servicio_hoy', () => leerMiServicioNinosHoy(supabase), []) : ([] as MiServicioNinosHoy[]),
  )

  const etapasPromesa = intentar(
    'segmento_lideres',
    async () => ids(await datos(supabase.from('segmento_lideres').select('id').eq('usuario_id', usuarioId).eq('tipo_lider', 'director_etapa')), 'id'),
    [],
  )
  // director-etapa S1: only who directs an etapa; both RPCs read the caller from the session.
  const directorEtapaPromesa = etapasPromesa.then(
    (etapas): Promise<[SaludEtapa | null, number]> =>
      etapas.length > 0
        ? Promise.all([
            intentar('gdv_etapa_salud', () => leerSaludEtapa(supabase), null),
            intentar('uno_a_uno_supervision_lideres', () => contarUnoAUnoAtrasados(supabase), 0),
          ])
        : Promise.resolve([null, 0]),
  )

  // S2: only who is in a taller grupo (líder or voluntario) can lead one; the count is shared with the menu.
  const talleresLideraPromesa = contarMisGruposTalleres(usuarioId).then((n) =>
    n > 0 ? intentar('talleres_mi_liderazgo_resumen', () => leerLiderazgoTalleres(supabase), []) : ([] as GrupoLideradoTaller[]),
  )

  const [
    [esAdminOPastor, grupos, etapasDirigidas, segmentosDirigidos, serviciosActivos, resumenHijos, hizoProximoPaso, solicitudesGrupo, casasPorRevisar, gruposSinCasa, tickets],
    [ninosHoy, ninos, gruposEstudiantes, estudiantes],
    [misTalleres, talleresLidera, pendientesTalleres],
    [saludEtapa, unoAUnoAtrasados],
  ] = await Promise.all([
    Promise.all([
      intentar('es_admin_o_pastor', async () => (await datos(supabase.rpc('es_admin_o_pastor', { p_auth_id: authId }))) === true, false),
      intentar(
        'grupo_miembros',
        async () =>
          aGrupos(
            await datos(
              supabase
                .from('grupo_miembros')
                .select('grupo_id, rol, estado, grupo:grupos!grupo_miembros_grupo_id_fkey(nombre, activo, eliminado)')
                .eq('usuario_id', usuarioId)
                .is('fecha_salida', null),
            ),
          ),
        [],
      ),
      etapasPromesa,
      intentar(
        'director_general_segmentos',
        async () => ids(await datos(supabase.from('director_general_segmentos').select('segmento_id').eq('usuario_id', usuarioId)), 'segmento_id'),
        [],
      ),
      serviciosPromesa,
      // A minor never gets «Mis hijos» nor the children question (R3b; the RPC refuses them too).
      // Niños and Estudiantes together (odd/tasks/mis-hijos-unificado.md T2); a failure is nothing to show.
      mayorDeEdad ? intentar('mis_hijos_resumen', () => leerResumenMisHijos(supabase), null) : Promise.resolve(null),
      intentar<boolean | null>(
        'hizo_proximo_paso',
        async () => {
          const valor = await datos(rpcHizoProximoPaso('hizo_proximo_paso', { p_usuario_id: usuarioId }))
          return typeof valor === 'boolean' ? valor : null
        },
        null,
      ),
      intentar(
        'contar_solicitudes_pendientes',
        async () => {
          const valor = await datos(supabase.rpc('contar_solicitudes_pendientes', { p_auth_id: authId }))
          return typeof valor === 'number' ? valor : 0
        },
        0,
      ),
      // Both actions already decide who may see each queue.
      intentar('casas por revisar', async () => {
        const r = await obtenerCasasRevisionPendiente()
        if (!r.success) throw new Error(r.error ?? 'sin datos')
        return r.data?.length ?? 0
      }, 0),
      intentar('grupos sin casa', async () => {
        const r = await obtenerGruposSinCasaAnfitriona({ scope: 'active' })
        if (!r.success) throw new Error(r.error ?? 'sin datos')
        return r.data?.length ?? 0
      }, 0),
      intentar('tickets de soporte', () => ticketsAbiertos(supabase, usuarioId), 0),
    ]),
    Promise.all([
      ninosHoyPromesa,
      conRolNinos(roles) ? intentar('ninos_inicio_resumen', () => leerResumenNinosInicio(supabase), {}) : Promise.resolve<ResumenNinosInicio>({}),
      intentar('estudiantes_mi_grupo', () => leerMiGrupoEstudiantes(supabase), []),
      conRolEstudiantes(roles)
        ? intentar('estudiantes_inicio_resumen', () => leerResumenEstudiantesInicio(supabase), {})
        : Promise.resolve<ResumenEstudiantesInicio>({}),
    ]),
    Promise.all([
      intentar('talleres_mis_talleres_inicio', () => leerMisTalleresInicio(supabase), { talleres: [], certificados: [] }),
      talleresLideraPromesa,
      coordinaTalleres(roles)
        ? intentar('talleres_pendientes_resumen', () => leerPendientesTalleres(supabase), null)
        : Promise.resolve<PendientesTalleresInicio | null>(null),
    ]),
    directorEtapaPromesa,
  ])

  const pedidoCargo = {
    usuarioId,
    hoy: hoyEnCaracas(),
    gruposLider: grupos.filter((g) => g.rol === 'Líder').map((g) => g.grupoId),
    etapas: etapasDirigidas,
    segmentos: segmentosDirigidos,
    areas: [...new Set(serviciosActivos.filter(tieneAreaACargo).map((s) => s.equipoId))],
  }
  const conCargo = pedidoCargo.gruposLider.length + pedidoCargo.etapas.length + pedidoCargo.segmentos.length + pedidoCargo.areas.length > 0
  const [deCargo, dreamTeam, interesServir] = await Promise.all([
    conCargo
      ? cargarPendientesCargo(supabase, pedidoCargo)
      : Promise.resolve<PendientesCargo>({ reportesSinCargar: 0, lideresSinReporte: 0, marcarProximoPaso: 0 }),
    pendientesDreamTeam(supabase, pedidoCargo.areas.length > 0),
    roles.dreamTeam?.atiendeInteresServir === true
      ? intentar('interes_servir_bandeja', async () => {
          const bandeja = leerBandejaServir(await datos(supabase.rpc('interes_servir_bandeja')))
          return bandeja ? porAtenderServir(bandeja) : 0
        }, 0)
      : 0,
  ])

  return {
    ...HECHOS_VACIOS,
    usuarioId,
    esAdminOPastor,
    grupos,
    etapasDirigidas,
    segmentosDirigidos,
    serviciosActivos,
    direcciones: aDirecciones(await filasServiciosPromesa),
    hijos: hijosVinculados(resumenHijos).length,
    respuestaHijos: resumenHijos?.respuesta,
    esMayorDeEdad: mayorDeEdad,
    perfilCompleto: texto(usuario.telefono) !== null && fechaNacimiento !== null,
    hizoProximoPaso,
    pendientes: {
      ...HECHOS_VACIOS.pendientes,
      ...deCargo,
      solicitudesGrupo,
      visitantesPorConfirmar: (estudiantes.lidera ?? []).reduce((suma, g) => suma + g.visitantesPorConfirmar, 0),
      asistenciasTaller: talleresLidera.reduce((suma, g) => suma + g.asistenciasPendientes, 0),
      reportesTallerSinEnviar: talleresLidera.reduce((suma, g) => suma + g.reportesSinFirmar, 0),
      inscripcionesTaller: pendientesTalleres?.inscripcionesPorAprobar ?? 0,
      retirosTaller: pendientesTalleres?.retirosPendientes ?? 0,
      aprobadosSinGrupoTaller: pendientesTalleres?.aprobadosSinGrupo ?? 0,
      reportesTallerPorRevisar: pendientesTalleres?.reportesPorRevisar ?? 0,
      edicionesAbiertasTaller: pendientesTalleres?.edicionesAbiertas ?? 0,
      casasPorRevisar,
      gruposSinCasa,
      dreamTeam,
      interesServir,
      ticketsAbiertos: tickets,
    },
    ninosHoy,
    ninos,
    gruposEstudiantes,
    estudiantes,
    misTalleres,
    talleresLidera,
    saludEtapa,
    unoAUnoAtrasados,
  }
}

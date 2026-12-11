/**
 * Which sections the home shows, in order of urgency (odd/tasks/home-por-rol.md
 * S1, S3, S6–S8, S11–S16; design/home-por-rol/00). Pure: the facts are loaded
 * by cargarHechosInicio and the screen renders whatever this returns.
 *
 * Order: Pasar asistencia → Para responder → Mis servicios → Niños hoy →
 * Mis hijos (or the children question, odd/tasks/mis-hijos-unificado.md S1) →
 * A tu cargo → Notas de líderes → Grupo donde soy miembro → Tu grupo
 * (Estudiantes) → Próximos cumpleaños → Próximos pasos → Explorar. The notes
 * go right after «A tu cargo»: they are what the leaders under the person
 * wrote. The birthdays go after the groups. Admin, pastor and director
 * general get the copiloto above these, which replaced «Visión general»
 * (odd/tasks/copiloto.md T4, lib/inicio/decidir-copiloto.ts). «Pasar asistencia» is what a leader uses most every week
 * (odd/tasks/gdv-lider-miembro.md, S2): fixed at the top, always.
 *
 * Niños and Estudiantes by role (odd/tasks/ninos-estudiantes-rol.md S1-S5):
 * «Niños hoy» only for who operates, sees a salón or configures (the
 * volunteer's own salón goes inside «Mis servicios»); the Estudiantes leader,
 * entrenador, director and coordinador get their blocks in «A tu cargo» after
 * Grupos de Vida and Dream Team; the student gets «Tu grupo». Counts only.
 *
 * Talleres by role (odd/tasks/talleres-rol.md S1-S3): the participant gets
 * «Mis talleres» after the groups («Explorar» stays for everyone); the leader
 * gets each taller grupo in «A tu cargo» and their past clases without
 * attendance and unsent reports in «Para responder» (to the grupo's page when
 * only one has them); coordination gets its non-zero counts there too.
 *
 * The director de etapa (odd/tasks/director-etapa.md S1, D7): «Salud de sus
 * grupos» right after «Para responder» (with groups assigned), then the
 * etapa in «A tu cargo» and the notes, then «1 a 1 atrasados» (when any),
 * before the common sections; no visitors nor new members of the week
 * (Grupos de Vida are closed from the start, L4, L7). Their facts exist only
 * for who directs an etapa (cargarHechosInicio).
 *
 * Recién llegados (odd/tasks/recien-llegados.md T3; S1, S5, S6): «Explorar»
 * adds «Grupo de Vida» and «Quiero servir» (see explorar) and suggests
 * Próximo Paso on the Talleres tile to who has not done it; the «Quiero
 * servir» requests to act on join «Para responder» after Dream Team.
 */
import type { GrupoLideradoEstudiantes, MiGrupoEstudiante, ResumenEstudiantesInicio } from '@/lib/platform/estudiantes/inicio'
import type { PrechecksTurnoNinos, ResumenNinosInicio, SalonNinosHoy } from '@/lib/platform/ninos/inicio'
import type { SaludEtapa } from '@/lib/platform/grupos-vida/etapa-salud'
import type { CertificadoNuevoTaller, GrupoLideradoTaller, MiTallerEnCurso } from '@/lib/platform/talleres/inicio'
import { rutaGrupo } from '@/lib/platform/talleres/rutas'

import { tieneAreaACargo, type HechosInicio, type PendientesInicio } from './hechos'

export type TipoPendiente =
  | 'reportes-sin-cargar'
  | 'lideres-sin-reporte'
  | 'marcar-proximo-paso'
  | 'solicitudes-grupo'
  | 'visitantes-por-confirmar'
  | 'casas-por-revisar'
  | 'grupos-sin-casa'
  | 'dream-team'
  | 'interes-servir'
  | 'asistencias-taller'
  | 'reportes-taller-sin-enviar'
  | 'inscripciones-taller'
  | 'retiros-taller'
  | 'aprobados-sin-grupo-taller'
  | 'reportes-taller-por-revisar'
  | 'ediciones-abiertas-taller'
  | 'tickets'
  /** Jump to «Mis servicios»; never shows the section on its own. */
  | 'servicios-por-confirmar'

/**
 * `href` replaces the queue's page when the item points at one place (a single taller grupo); `grupoId`: the one
 * group the overdue reports are of, when the person leads only one (gdv-lider-miembro S2).
 */
export type PendienteInicio = { tipo: TipoPendiente; cantidad: number; href?: string; grupoId?: string }

/** A group the person leads, for its attendance shortcut. */
export type GrupoAsistencia = { grupoId: string; nombre: string | null }

export type CargoInicio =
  | { tipo: 'grupo-lider'; grupoId: string; nombre: string | null }
  | { tipo: 'etapa'; directorEtapaId: string }
  | { tipo: 'segmento'; segmentoId: string }
  | { tipo: 'area-dream-team'; equipoId: string; servicioId: string }
  | { tipo: 'grupo-estudiantes'; grupo: GrupoLideradoEstudiantes }
  | {
      tipo: 'estudiantes-subarea'
      subarea: NonNullable<ResumenEstudiantesInicio['subarea']>
      coordinacion: ResumenEstudiantesInicio['coordinacion'] | null
    }
  | { tipo: 'grupo-taller'; grupo: GrupoLideradoTaller }

export type PasoInicio = {
  id: 'proximo-paso' | 'completar-perfil' | 'talleres'
  hecho: boolean
  destacado?: true
}

/** `servir-proximo-paso`: «Quiero servir» for who has not done Próximo Paso, which it opens instead of the áreas. */
export type TileExplorar = 'talleres' | 'grupo-vida' | 'servir' | 'servir-proximo-paso'

export type SeccionInicio =
  | { id: 'pasar-asistencia'; grupos: GrupoAsistencia[] }
  | { id: 'para-responder'; items: PendienteInicio[] }
  | { id: 'salud-grupos'; salud: SaludEtapa }
  | { id: 'mis-servicios'; porConfirmar: number }
  | {
      id: 'ninos-hoy'
      /** The líder de salón's rooms; empty for who operates or coordinates (they see every room). */
      salones: SalonNinosHoy[]
      operador: PrechecksTurnoNinos[] | null
      coordinador: ResumenNinosInicio['coordinador'] | null
      /** The copiloto's «En vivo» shows the live totals (odd/tasks/copiloto.md T4): the blocks keep their entry points. */
      sinConteosEnVivo?: boolean
    }
  | { id: 'mis-hijos'; cantidad: number }
  | { id: 'pregunta-hijos' }
  | { id: 'a-cargo'; cargos: CargoInicio[] }
  | { id: 'notas-lideres' }
  | { id: 'uno-a-uno-atrasados'; cantidad: number }
  | { id: 'grupo-miembro'; grupoId: string; nombre: string | null; soloLectura: boolean }
  | { id: 'grupo-estudiantes'; grupo: MiGrupoEstudiante }
  | { id: 'mis-talleres'; talleres: MiTallerEnCurso[]; certificados: CertificadoNuevoTaller[] }
  | { id: 'cumpleanos' }
  | { id: 'proximos-pasos'; pasos: PasoInicio[] }
  /** `proximoPasoSugerido` (S6): the Talleres tile names Próximo Paso first; only for who has not done it. */
  | { id: 'explorar'; tiles: TileExplorar[]; proximoPasoSugerido?: boolean }

// Most urgent first: an overdue report before approvals, tickets last.
const ORDEN_PENDIENTES: ReadonlyArray<[keyof PendientesInicio, TipoPendiente]> = [
  ['reportesSinCargar', 'reportes-sin-cargar'],
  ['lideresSinReporte', 'lideres-sin-reporte'],
  ['marcarProximoPaso', 'marcar-proximo-paso'],
  ['solicitudesGrupo', 'solicitudes-grupo'],
  ['visitantesPorConfirmar', 'visitantes-por-confirmar'],
  ['casasPorRevisar', 'casas-por-revisar'],
  ['gruposSinCasa', 'grupos-sin-casa'],
  ['dreamTeam', 'dream-team'],
  ['interesServir', 'interes-servir'],
  ['asistenciasTaller', 'asistencias-taller'],
  ['reportesTallerSinEnviar', 'reportes-taller-sin-enviar'],
  ['inscripcionesTaller', 'inscripciones-taller'],
  ['retirosTaller', 'retiros-taller'],
  ['aprobadosSinGrupoTaller', 'aprobados-sin-grupo-taller'],
  ['reportesTallerPorRevisar', 'reportes-taller-por-revisar'],
  ['edicionesAbiertasTaller', 'ediciones-abiertas-taller'],
  ['ticketsAbiertos', 'tickets'],
]

/** The page of a taller grupo the person leads; null when the RPC left its taller or edición out. */
export const rutaGrupoTaller = (g: GrupoLideradoTaller): string | null =>
  g.tallerSlug && g.edicionId ? rutaGrupo(g.tallerSlug, g.edicionId, g.grupoId) : null

// The leader's taller items point at the grupo's page when only one grupo has them (S2).
const CONTEO_GRUPO_TALLER: Partial<Record<TipoPendiente, (g: GrupoLideradoTaller) => number>> = {
  'asistencias-taller': (g) => g.asistenciasPendientes,
  'reportes-taller-sin-enviar': (g) => g.reportesSinFirmar,
}

function conRuta(h: HechosInicio, item: PendienteInicio): PendienteInicio {
  const contar = CONTEO_GRUPO_TALLER[item.tipo]
  if (!contar) return item
  const grupos = h.talleresLidera.filter((g) => contar(g) > 0)
  const href = grupos.length === 1 ? rutaGrupoTaller(grupos[0]) : null
  return href ? { ...item, href } : item
}

function cargos(h: HechosInicio): CargoInicio[] {
  return [
    // The colíder is read as a member (S6): only the Líder has the group in charge.
    ...h.grupos.filter((g) => g.rol === 'Líder').map((g): CargoInicio => ({ tipo: 'grupo-lider', grupoId: g.grupoId, nombre: g.nombre })),
    ...h.etapasDirigidas.map((id): CargoInicio => ({ tipo: 'etapa', directorEtapaId: id })),
    ...h.segmentosDirigidos.map((id): CargoInicio => ({ tipo: 'segmento', segmentoId: id })),
    // Director or coordinador de área by the nivel of the servicio, as dream_team_grants_de_servicio (S16).
    ...h.serviciosActivos
      .filter(tieneAreaACargo)
      .map((s): CargoInicio => ({ tipo: 'area-dream-team', equipoId: s.equipoId, servicioId: s.servicioId })),
    // Estudiantes (S5): each group the person leads, then their sub-área (entrenador, director, coordinador).
    ...(h.estudiantes.lidera ?? []).map((grupo): CargoInicio => ({ tipo: 'grupo-estudiantes', grupo })),
    ...(h.estudiantes.subarea
      ? [{ tipo: 'estudiantes-subarea', subarea: h.estudiantes.subarea, coordinacion: h.estudiantes.coordinacion ?? null } as CargoInicio]
      : []),
    // Talleres (S2): each grupo the person leads.
    ...h.talleresLidera.map((grupo): CargoInicio => ({ tipo: 'grupo-taller', grupo })),
  ]
}

/** «Niños hoy» (S2, S3): the operador and coordinador see every room, so they get their totals instead of the rooms. */
function ninosHoy({ ninos: n }: HechosInicio): Extract<SeccionInicio, { id: 'ninos-hoy' }> | null {
  const operador = n.operador?.prechecks ?? null
  const coordinador = n.coordinador ?? null
  if (operador || coordinador) return { id: 'ninos-hoy', salones: [], operador, coordinador }
  // A líder de salón with no turno today has nothing to show.
  if (n.salones && n.salones.length > 0) return { id: 'ninos-hoy', salones: n.salones, operador: null, coordinador: null }
  return null
}

// Whoever already serves, leads something or oversees the campus is not asked for Próximo Paso
// on the home even without the milestone (legacy data, L8): their directors mark it instead.
function pidePrimerPaso(h: HechosInicio, sirve: boolean, tieneCargo: boolean): boolean {
  return h.hizoProximoPaso === false && !sirve && !tieneCargo && !h.esAdminOPastor
}

function pasos(h: HechosInicio, sirve: boolean, tieneCargo: boolean): PasoInicio[] {
  // Unknown (null) or legacy without the milestone does not ask for Próximo Paso.
  if (pidePrimerPaso(h, sirve, tieneCargo)) {
    return [
      { id: 'proximo-paso', hecho: false, destacado: true },
      { id: 'completar-perfil', hecho: h.perfilCompleto },
      { id: 'talleres', hecho: false },
    ]
  }
  const lista: PasoInicio[] = [{ id: 'completar-perfil', hecho: h.perfilCompleto }]
  if (h.hizoProximoPaso === true) lista.push({ id: 'proximo-paso', hecho: true })
  return lista
}

// Only what the person can add (S15): Talleres for everyone, so the home is never empty (S16).
// Registering children is the children question's (mis-hijos-unificado S1), not a tile here.
// Próximo Paso has its own card. Recién llegados (S1, S5): «Grupo de Vida» for an adult in no
// current group who does not direct Grupos de Vida (interes_grupo_vida_registrar refuses a minor
// or someone already in a running group); «Quiero servir» for an adult who neither serves nor has
// something in charge, as Próximo Paso is asked (pidePrimerPaso), opening Próximo Paso first when
// they have not done it (interes_servir_registrar requires it; unknown opens the form).
function explorar(h: HechosInicio, sirve: boolean, tieneCargo: boolean): TileExplorar[] {
  const tiles: TileExplorar[] = ['talleres']
  if (!h.usuarioId || !h.esMayorDeEdad) return tiles
  const dirigeGruposVida = h.esAdminOPastor || h.etapasDirigidas.length > 0 || h.segmentosDirigidos.length > 0
  if (h.grupos.length === 0 && !dirigeGruposVida) tiles.push('grupo-vida')
  if (!sirve && !tieneCargo && !h.esAdminOPastor) tiles.push(h.hizoProximoPaso === false ? 'servir-proximo-paso' : 'servir')
  return tiles
}

export function decidirSecciones(h: HechosInicio): SeccionInicio[] {
  const secciones: SeccionInicio[] = []
  const sirve = h.serviciosActivos.length > 0 || h.convocadoEnDps

  // As «A tu cargo», only the Líder (S6): one shortcut per group they lead.
  const lidera = h.grupos.filter((g) => g.rol === 'Líder').map(({ grupoId, nombre }): GrupoAsistencia => ({ grupoId, nombre }))
  if (lidera.length > 0) secciones.push({ id: 'pasar-asistencia', grupos: lidera })

  // The overdue reports are of the groups they lead (cargarPendientesCargo): with only one, that group.
  const grupoReportes = lidera.length === 1 ? { grupoId: lidera[0].grupoId } : {}
  const pendientes = ORDEN_PENDIENTES.filter(([clave]) => h.pendientes[clave] > 0).map(
    ([clave, tipo]): PendienteInicio =>
      conRuta(h, { tipo, cantidad: h.pendientes[clave], ...(tipo === 'reportes-sin-cargar' ? grupoReportes : {}) }),
  )
  if (pendientes.length > 0) {
    if (h.serviciosPorConfirmar > 0) pendientes.push({ tipo: 'servicios-por-confirmar', cantidad: h.serviciosPorConfirmar })
    secciones.push({ id: 'para-responder', items: pendientes })
  }

  // director-etapa S1: the health of the groups assigned to them, right after what to answer.
  const salud = h.saludEtapa && h.saludEtapa.totales.grupos > 0 ? h.saludEtapa : null
  if (salud) secciones.push({ id: 'salud-grupos', salud })

  if (sirve) secciones.push({ id: 'mis-servicios', porConfirmar: h.serviciosPorConfirmar })
  const ninos = ninosHoy(h)
  if (ninos) secciones.push(ninos)
  if (h.hijos > 0) secciones.push({ id: 'mis-hijos', cantidad: h.hijos })
  // mis-hijos-unificado S1: an adult with no linked children asked once; it stays until answered.
  else if (h.esMayorDeEdad && h.respuestaHijos === null) secciones.push({ id: 'pregunta-hijos' })

  const aCargo = cargos(h)
  if (aCargo.length > 0) secciones.push({ id: 'a-cargo', cargos: aCargo })

  // Whoever oversees leaders reads their notes, in the scope obtener_eventos_con_notas decides (S11).
  const superviseLideres = h.etapasDirigidas.length > 0 || h.segmentosDirigidos.length > 0 || h.esAdminOPastor
  if (superviseLideres) secciones.push({ id: 'notas-lideres' })
  if (h.unoAUnoAtrasados > 0) secciones.push({ id: 'uno-a-uno-atrasados', cantidad: h.unoAUnoAtrasados })

  for (const g of h.grupos) {
    if (g.rol === 'Líder') continue
    secciones.push({ id: 'grupo-miembro', grupoId: g.grupoId, nombre: g.nombre, soloLectura: g.rol === 'Colíder' })
  }
  for (const grupo of h.gruposEstudiantes) secciones.push({ id: 'grupo-estudiantes', grupo })
  const { talleres, certificados } = h.misTalleres
  if (talleres.length > 0 || certificados.length > 0) secciones.push({ id: 'mis-talleres', talleres, certificados })

  // The leader celebrates their group, the directors their scope, admin and pastor the campus
  // (S12), members and colíderes their own group (S14a), everyone the people of their past groups
  // (gdv-lider-miembro S4). One section for all of them; the screen hides it when empty.
  secciones.push({ id: 'cumpleanos' })

  const lista = pasos(h, sirve, aCargo.length > 0)
  if (lista.some((p) => !p.hecho)) secciones.push({ id: 'proximos-pasos', pasos: lista })

  secciones.push({ id: 'explorar', tiles: explorar(h, sirve, aCargo.length > 0), proximoPasoSugerido: h.hizoProximoPaso === false })
  return secciones
}

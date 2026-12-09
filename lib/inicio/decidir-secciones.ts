/**
 * Which sections the home shows, in order of urgency (odd/tasks/home-por-rol.md
 * S1, S3, S6–S8, S11–S16; design/home-por-rol/00). Pure: the facts are loaded
 * by cargarHechosInicio and the screen renders whatever this returns.
 *
 * Order: Pasar asistencia → Para responder → Mis servicios → Mis hijos (or the
 * children question, odd/tasks/mis-hijos-unificado.md S1) → A tu cargo → Notas de
 * líderes → Grupo donde soy miembro → Próximos cumpleaños → Visión general →
 * Próximos pasos → Explorar. The notes go right after «A tu cargo»: they are
 * what the leaders under the person wrote. The birthdays go after the groups
 * and before the campus numbers: a birthday is today or this week, the
 * campus trend can wait. «Pasar asistencia» is what a leader uses most every
 * week (odd/tasks/gdv-lider-miembro.md, S2): fixed at the top, always.
 */
import { tieneAreaACargo, type HechosInicio, type PendientesInicio } from './hechos'

export type TipoPendiente =
  | 'reportes-sin-cargar'
  | 'lideres-sin-reporte'
  | 'marcar-proximo-paso'
  | 'solicitudes-grupo'
  | 'casas-por-revisar'
  | 'grupos-sin-casa'
  | 'dream-team'
  | 'tickets'
  /** Jump to «Mis servicios»; never shows the section on its own. */
  | 'servicios-por-confirmar'

/** `grupoId`: the one group the overdue reports are of, when the person leads only one (gdv-lider-miembro S2). */
export type PendienteInicio = { tipo: TipoPendiente; cantidad: number; grupoId?: string }

/** A group the person leads, for its attendance shortcut. */
export type GrupoAsistencia = { grupoId: string; nombre: string | null }

export type CargoInicio =
  | { tipo: 'grupo-lider'; grupoId: string; nombre: string | null }
  | { tipo: 'etapa'; directorEtapaId: string }
  | { tipo: 'segmento'; segmentoId: string }
  | { tipo: 'area-dream-team'; equipoId: string; servicioId: string }

export type PasoInicio = {
  id: 'proximo-paso' | 'completar-perfil' | 'talleres'
  hecho: boolean
  destacado?: true
}

export type TileExplorar = 'talleres'

export type SeccionInicio =
  | { id: 'pasar-asistencia'; grupos: GrupoAsistencia[] }
  | { id: 'para-responder'; items: PendienteInicio[] }
  | { id: 'mis-servicios'; porConfirmar: number }
  | { id: 'mis-hijos'; cantidad: number }
  | { id: 'pregunta-hijos' }
  | { id: 'a-cargo'; cargos: CargoInicio[] }
  | { id: 'notas-lideres' }
  | { id: 'grupo-miembro'; grupoId: string; nombre: string | null; soloLectura: boolean }
  | { id: 'cumpleanos' }
  | { id: 'vision-general' }
  | { id: 'proximos-pasos'; pasos: PasoInicio[] }
  | { id: 'explorar'; tiles: TileExplorar[] }

// Most urgent first: an overdue report before approvals, tickets last.
const ORDEN_PENDIENTES: ReadonlyArray<[keyof PendientesInicio, TipoPendiente]> = [
  ['reportesSinCargar', 'reportes-sin-cargar'],
  ['lideresSinReporte', 'lideres-sin-reporte'],
  ['marcarProximoPaso', 'marcar-proximo-paso'],
  ['solicitudesGrupo', 'solicitudes-grupo'],
  ['casasPorRevisar', 'casas-por-revisar'],
  ['gruposSinCasa', 'grupos-sin-casa'],
  ['dreamTeam', 'dream-team'],
  ['ticketsAbiertos', 'tickets'],
]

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
  ]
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
// Próximo Paso has its own card, Dream Team and Grupos de Vida have no page to join from.
function explorar(): TileExplorar[] {
  return ['talleres']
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
    ([clave, tipo]): PendienteInicio => ({ tipo, cantidad: h.pendientes[clave], ...(tipo === 'reportes-sin-cargar' ? grupoReportes : {}) }),
  )
  if (pendientes.length > 0) {
    if (h.serviciosPorConfirmar > 0) pendientes.push({ tipo: 'servicios-por-confirmar', cantidad: h.serviciosPorConfirmar })
    secciones.push({ id: 'para-responder', items: pendientes })
  }

  if (sirve) secciones.push({ id: 'mis-servicios', porConfirmar: h.serviciosPorConfirmar })
  if (h.hijos > 0) secciones.push({ id: 'mis-hijos', cantidad: h.hijos })
  // mis-hijos-unificado S1: an adult with no linked children asked once; it stays until answered.
  else if (h.esMayorDeEdad && h.respuestaHijos === null) secciones.push({ id: 'pregunta-hijos' })

  const aCargo = cargos(h)
  if (aCargo.length > 0) secciones.push({ id: 'a-cargo', cargos: aCargo })

  // Whoever oversees leaders reads their notes, in the scope obtener_eventos_con_notas decides (S11).
  const superviseLideres = h.etapasDirigidas.length > 0 || h.segmentosDirigidos.length > 0 || h.esAdminOPastor
  if (superviseLideres) secciones.push({ id: 'notas-lideres' })

  for (const g of h.grupos) {
    if (g.rol === 'Líder') continue
    secciones.push({ id: 'grupo-miembro', grupoId: g.grupoId, nombre: g.nombre, soloLectura: g.rol === 'Colíder' })
  }

  // The leader celebrates their group, the directors their scope, admin and pastor the campus
  // (S12), members and colíderes their own group (S14a), everyone the people of their past groups
  // (gdv-lider-miembro S4). One section for all of them; the screen hides it when empty.
  secciones.push({ id: 'cumpleanos' })

  // Only admin and pastor see the campus; a director general sees their segmento (S7, S8).
  if (h.esAdminOPastor) secciones.push({ id: 'vision-general' })

  const lista = pasos(h, sirve, aCargo.length > 0)
  if (lista.some((p) => !p.hecho)) secciones.push({ id: 'proximos-pasos', pasos: lista })

  const tiles = explorar()
  if (tiles.length > 0) secciones.push({ id: 'explorar', tiles })
  return secciones
}

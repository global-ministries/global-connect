/**
 * Facts about one person that decide their home (odd/tasks/home-por-rol.md T2).
 * The sections come from relations, not global roles (S8): grupo_miembros, the
 * director scopes of Grupos de Vida, the nivel of their Dream Team servicio and
 * their children. Admin and pastor are the only global roles read.
 */

import type { MiGrupoEstudiante, ResumenEstudiantesInicio } from '@/lib/platform/estudiantes/inicio'
import type { SaludEtapa } from '@/lib/platform/grupos-vida/etapa-salud'
import type { MiServicioNinosHoy, ResumenNinosInicio } from '@/lib/platform/ninos/inicio'
import type { RespuestaHijos } from '@/lib/platform/ninos/mis-hijos-resumen'
import type { GrupoLideradoTaller, MisTalleresInicio } from '@/lib/platform/talleres/inicio'

export type RolEnGrupo = 'Líder' | 'Colíder' | 'Miembro'

/** One active row of grupo_miembros. */
export type MembresiaGrupo = { grupoId: string; nombre: string | null; rol: RolEnGrupo }

/** One activo dream_team_servicios row; nivel comes from dream_team_roles (null when unknown). */
export type ServicioActivo = { servicioId: string; equipoId: string; nivel: string | null }

// The niveles that hold an area: director (dream_team.direct) and area coordinator
// (dream_team.coordinate), as dream_team_grants_de_servicio (20261025100000) mints them (S16).
const NIVELES_CON_AREA = new Set(['director', 'coordinador'])

/** Whether the servicio puts its equipo in the person's charge («A tu cargo», Marcar Próximo Paso). */
export const tieneAreaACargo = (s: ServicioActivo): boolean => s.nivel !== null && NIVELES_CON_AREA.has(s.nivel)

/**
 * A dirección with a copiloto of its own (odd/tasks/copiloto.md T5, S4, L7): the line-1 direcciones and the
 * direcciones under Experiencia the artboards 06-11 draw.
 */
export type Direccion = 'experiencia' | 'conexion' | 'grupos-vida' | 'ninos' | 'dps' | 'estudiantes'

// The organigrama's experiencia keys (20260910130000_dream_team_seed_organigrama): line 1 are roots
// (Conexión reuses talleres_crecimiento, so only its root counts: a taller director is not the Dirección),
// Niños, DPS and Estudiantes are áreas under Experiencia (director only at nivel 0 and 1).
const DIRECCION_RAIZ: Readonly<Record<string, Direccion>> = { experiencia: 'experiencia', talleres_crecimiento: 'conexion', grupos_vida: 'grupos-vida' }
const DIRECCION_AREA: Readonly<Record<string, Direccion>> = { ninos: 'ninos', dps: 'dps', estudiantes: 'estudiantes' }

/** The dirección a servicio directs: nivel director on a line-1 root or an área of Experiencia; null otherwise. */
export function direccionDelServicio(s: { readonly nivel: string | null; readonly experiencia: string | null; readonly raiz: boolean }): Direccion | null {
  if (s.nivel !== 'director' || s.experiencia === null) return null
  return (s.raiz ? DIRECCION_RAIZ : DIRECCION_AREA)[s.experiencia] ?? null
}

/** Counts of things waiting for this person outside «Mis servicios». */
export type PendientesInicio = {
  reportesSinCargar: number
  /** Leaders in the director's etapa or segmento without this week's report. */
  lideresSinReporte: number
  /** Volunteers of the person's Dream Team area without the Próximo Paso milestone. */
  marcarProximoPaso: number
  solicitudesGrupo: number
  /** Visitors with 3+ visits in the Estudiantes groups the person leads (odd/tasks/ninos-estudiantes-rol.md S5). */
  visitantesPorConfirmar: number
  casasPorRevisar: number
  gruposSinCasa: number
  dreamTeam: number
  /** Talleres (odd/tasks/talleres-rol.md S2): past clases without attendance in the taller grupos the person leads. */
  asistenciasTaller: number
  /** Taller grupos whose latest report is not sent yet (borrador or reabierto, L3). */
  reportesTallerSinEnviar: number
  /** Talleres coordination (S3), in the person's tree scope. */
  inscripcionesTaller: number
  retirosTaller: number
  aprobadosSinGrupoTaller: number
  reportesTallerPorRevisar: number
  edicionesAbiertasTaller: number
  /**
   * «Quiero servir» requests waiting for the person (odd/tasks/recien-llegados.md S5): the new ones for the
   * Dream Team director, the ones sent to their ministry for a DPS / Estudiantes / Niños leader (porAtenderServir).
   */
  interesServir: number
  ticketsAbiertos: number
}

export type HechosInicio = {
  /** usuarios.id; null when the person has no usuarios row. */
  usuarioId: string | null
  esAdminOPastor: boolean
  grupos: MembresiaGrupo[]
  /** segmento_lideres ids where the person is director_etapa. */
  etapasDirigidas: string[]
  /** segmento ids from director_general_segmentos. */
  segmentosDirigidos: string[]
  serviciosActivos: ServicioActivo[]
  /** The direcciones of the person's director servicios (direccionDelServicio), without repeats; [] for none. */
  direcciones: Direccion[]
  /** Convocado in a DPS plan; filled when feat/dps-avisos is merged (S2). */
  convocadoEnDps: boolean
  /** DPS services waiting for an answer; filled when feat/dps-avisos is merged (S2). */
  serviciosPorConfirmar: number
  /** Linked children who attend Niños or Estudiantes (mis_hijos_resumen, odd/tasks/mis-hijos-unificado.md L3). */
  hijos: number
  /** The answer to «¿Tienes hijos?» (S1): null = not answered; undefined = unknown (a minor, or the read failed). */
  respuestaHijos: RespuestaHijos | null | undefined
  /** Adult by birth date, as the Mis hijos card (esMayorDeEdad); unknown counts as adult. */
  esMayorDeEdad: boolean
  /** Phone and birth date are filled. */
  perfilCompleto: boolean
  /** null when it could not be known (the RPC failed or is not deployed yet). */
  hizoProximoPaso: boolean | null
  pendientes: PendientesInicio
  /** The person's Niños services today, shown inside «Mis servicios» (odd/tasks/ninos-estudiantes-rol.md S1). */
  ninosHoy: MiServicioNinosHoy[]
  /** Niños counts per role (S2-S4); {} without a role. */
  ninos: ResumenNinosInicio
  /** The Estudiantes groups the person belongs to, «Tu grupo» (S5). */
  gruposEstudiantes: MiGrupoEstudiante[]
  /** Estudiantes counts per role (S5); {} without a role. */
  estudiantes: ResumenEstudiantesInicio
  /** The person's talleres in progress and new certificates (odd/tasks/talleres-rol.md S1). */
  misTalleres: MisTalleresInicio
  /** The taller grupos the person leads (S2); [] without one. */
  talleresLidera: GrupoLideradoTaller[]
  /** The health of the director de etapa's groups (odd/tasks/director-etapa.md S1); null without an etapa or when unread. */
  saludEtapa: SaludEtapa | null
  /** Leaders of the director de etapa's chain with their 1 a 1 atrasado (S1); 0 without an etapa or when unread. */
  unoAUnoAtrasados: number
}

/** Every fact empty: what each source degrades to when it fails. */
export const HECHOS_VACIOS: HechosInicio = {
  usuarioId: null,
  esAdminOPastor: false,
  grupos: [],
  etapasDirigidas: [],
  segmentosDirigidos: [],
  serviciosActivos: [],
  direcciones: [],
  convocadoEnDps: false,
  serviciosPorConfirmar: 0,
  hijos: 0,
  respuestaHijos: undefined,
  esMayorDeEdad: true,
  perfilCompleto: true,
  hizoProximoPaso: null,
  pendientes: {
    reportesSinCargar: 0,
    lideresSinReporte: 0,
    marcarProximoPaso: 0,
    solicitudesGrupo: 0,
    visitantesPorConfirmar: 0,
    casasPorRevisar: 0,
    gruposSinCasa: 0,
    dreamTeam: 0,
    asistenciasTaller: 0,
    reportesTallerSinEnviar: 0,
    inscripcionesTaller: 0,
    retirosTaller: 0,
    aprobadosSinGrupoTaller: 0,
    reportesTallerPorRevisar: 0,
    edicionesAbiertasTaller: 0,
    interesServir: 0,
    ticketsAbiertos: 0,
  },
  ninosHoy: [],
  ninos: {},
  gruposEstudiantes: [],
  estudiantes: {},
  misTalleres: { talleres: [], certificados: [] },
  talleresLidera: [],
  saludEtapa: null,
  unoAUnoAtrasados: 0,
}

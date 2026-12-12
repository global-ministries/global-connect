/**
 * Copy, routes and date formats of the home (design/home-por-rol, _generar.mjs).
 * Every link goes to a page that already exists; the home adds no new queue.
 */
import {
  CalendarCheck,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  HandHeart,
  House,
  LifeBuoy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'

import type { TonoEstado } from '@/components/ui/punto-estado'
import type { PasoInicio, TileExplorar, TipoPendiente } from '@/lib/inicio/decidir-secciones'
import { rutaProximoPaso } from '@/lib/platform/talleres/proximo-paso-registro'
import { rutaCatalogo, rutaPendientes, rutaReportes } from '@/lib/platform/talleres/rutas'

export const RUTA_TALLERES = '/talleres/explorar'
export const RUTA_PERFIL = '/perfil'
// Próximo Paso is a taller (S4): its enrollment lives with the other talleres.
export const RUTA_PROXIMO_PASO = RUTA_TALLERES
export const RUTA_NOTAS_LIDERES = '/notas-lideres'
/** The copiloto's pantalla grande for team meetings (odd/tasks/copiloto.md T4): admin and pastor only. */
export const RUTA_MODO_REUNION = '/dashboard/copiloto/pantalla'

export const RUTA_REPORTE_SEMANAL = '/grupos-vida/reportes/asistencia-semanal'
export const RUTA_TABLERO_GRUPOS = '/grupos-vida/dashboard-riesgo'
export const RUTA_MI_EQUIPO = '/dream-team/mi-equipo'
export const RUTA_PENDIENTES_DREAM_TEAM = '/pendientes/dream-team'
/** The «Supervisión» tab of Mis 1 a 1 (components/uno-a-uno/pestanas-uno-a-uno.tsx). */
export const RUTA_SUPERVISION_UNO_A_UNO = '/mis-uno-a-uno?vista=supervision'
/** The staff support queue, filtered to its open tickets (app/(auth)/ayuda/admin). */
export const RUTA_TICKETS_ABIERTOS = '/ayuda/admin?estado=abiertos'
/** The inbox of «Quiero servir» requests (odd/tasks/recien-llegados.md T4, S5). */
export const RUTA_INTERESADOS_SERVIR = '/dream-team/interesados'
/** The «Me interesa» list and funnel of Grupos de Vida (odd/tasks/recien-llegados.md T4). */
export const RUTA_INTERESADOS_GRUPO_VIDA = '/grupos-vida/interesados'
/** Anchor of the first «Próximo Paso de tus voluntarios» list. */
export const ID_PROXIMO_PASO_VOLUNTARIOS = 'proximo-paso-voluntarios'

// Niños and Estudiantes (odd/tasks/ninos-estudiantes-rol.md S2-S5): the pages under app/(auth)/ninos and app/(auth)/estudiantes.
export const RUTA_NINOS_CHECKIN = '/ninos/checkin'
export const RUTA_NINOS_CARTEL = '/ninos/cartel'
export const RUTA_NINOS_EN_VIVO = '/ninos/en-vivo'
export const RUTA_NINOS_EVENTOS = '/ninos/eventos'
export const RUTA_NINOS_REPORTES = '/ninos/reportes'
/** The Niños volunteers' planilla per turno (app/(auth)/ninos/voluntarios). */
export const RUTA_NINOS_VOLUNTARIOS = '/ninos/voluntarios'
/** The live room (?salon=&turno=, app/(auth)/ninos/salon). */
export const rutaSalonNinos = (salonId: string, turnoId: string) => `/ninos/salon?salon=${encodeURIComponent(salonId)}&turno=${encodeURIComponent(turnoId)}`
/** En vivo of one campus and turno (?campus=&turno=). */
export const rutaEnVivoNinos = (campusId: string | null, turnoId: string) =>
  `${RUTA_NINOS_EN_VIVO}?${campusId ? `campus=${encodeURIComponent(campusId)}&` : ''}turno=${encodeURIComponent(turnoId)}`
/** «Mi grupo»: a leader of one group lands on its list (app/(auth)/estudiantes/page.tsx). */
export const RUTA_ESTUDIANTES = '/estudiantes'
export const RUTA_ESTUDIANTES_VIVO = '/estudiantes/vivo'
export const RUTA_ESTUDIANTES_GRUPOS = '/estudiantes/grupos'
export const RUTA_ESTUDIANTES_REPORTES = '/estudiantes/reportes'
export const RUTA_ESTUDIANTES_PROMOCION = '/estudiantes/promocion'
export const RUTA_ESTUDIANTES_VOLUNTARIOS = '/estudiantes/voluntarios'
/** The leader's list of the group, where attendance is taken. */
export const rutaListaEstudiantes = (grupoId: string) => `/estudiantes/grupos/${encodeURIComponent(grupoId)}`

// Talleres (odd/tasks/talleres-rol.md S2, S3): the catálogo's «Mis grupos» section (the menu's
// «Mis grupos») and the coordination pages, each on the filter of its count.
export const RUTA_MIS_GRUPOS_TALLERES = `${rutaCatalogo()}#mis-grupos-heading`
export const RUTA_TALLERES_POR_APROBAR = `${rutaPendientes()}?atencion=aprobar`
export const RUTA_TALLERES_RETIROS = `${rutaPendientes()}?atencion=retiro`
export const RUTA_TALLERES_SIN_GRUPO = `${rutaPendientes()}?atencion=sin-grupo`
export const RUTA_TALLERES_EDICIONES_ABIERTAS = `${rutaCatalogo()}?atencion=abiertas`
export const RUTA_TALLERES_REPORTES_GRUPOS = `${rutaReportes()}?vista=grupos`

export const rutaGrupo = (grupoId: string) => `/grupos-vida/${grupoId}`
export const rutaAsistenciaGrupo = (grupoId: string) => `/grupos-vida/${grupoId}/asistencia`
export const rutaSaludGrupo = (grupoId: string) => `/grupos-vida/${grupoId}/salud`
/** The meeting where a leader wrote the note (as NotasLideresWidget). */
export const rutaReunionGrupo = (grupoId: string, eventoId: string) => `/grupos-vida/${grupoId}/asistencia/${eventoId}`

export const DESCRIPCION_PROXIMO_PASO =
  'Conoce la visión de Global, cómo funciona la iglesia y dónde puedes crecer. Es el primer paso para todo lo demás.'

export type TextoPendiente = {
  titulo: string
  detalle: string
  estado: string
  tono: TonoEstado
  cta: string
  href: string
  icono: LucideIcon
}

export const PENDIENTES: Record<TipoPendiente, TextoPendiente> = {
  'reportes-sin-cargar': { titulo: 'Reportes de asistencia sin cargar', detalle: 'De los grupos que lideras', estado: 'Atrasado', tono: 'danger', cta: 'Pasar asistencia', href: '/grupos-vida', icono: ClipboardList },
  'lideres-sin-reporte': { titulo: 'Líderes sin reporte', detalle: 'La semana pasada, en lo que diriges', estado: 'Atrasado', tono: 'danger', cta: 'Ver líderes', href: RUTA_REPORTE_SEMANAL, icono: ClipboardList },
  'marcar-proximo-paso': { titulo: 'Marcar Próximo Paso', detalle: 'Voluntarios sin la marca; sin ella no pasan a activos', estado: 'Por marcar', tono: 'warning', cta: 'Marcar abajo', href: `#${ID_PROXIMO_PASO_VOLUNTARIOS}`, icono: UserCheck },
  'solicitudes-grupo': { titulo: 'Solicitudes de grupo', detalle: 'Unirse o cambiarse de grupo', estado: 'Por aprobar', tono: 'warning', cta: 'Revisar', href: '/grupos-vida/solicitudes', icono: UserPlus },
  'visitantes-por-confirmar': { titulo: 'Visitantes por confirmar', detalle: 'Con 3 visitas o más en tus grupos de Estudiantes', estado: 'Por confirmar', tono: 'warning', cta: 'Confirmar', href: RUTA_ESTUDIANTES, icono: UserPlus },
  'casas-por-revisar': { titulo: 'Casas anfitrionas por revisar', detalle: 'Propuestas por líderes', estado: 'Por revisar', tono: 'warning', cta: 'Revisar', href: '/grupos-vida/casas-anfitrionas/revision', icono: House },
  'grupos-sin-casa': { titulo: 'Grupos sin casa anfitriona', detalle: 'Necesitan un lugar para reunirse', estado: 'Sin casa', tono: 'warning', cta: 'Buscar casa', href: '/grupos-vida/casas-anfitrionas/asignar', icono: House },
  'dream-team': { titulo: 'Pendientes de Dream Team', detalle: 'Postulados y servidores de tu área', estado: 'Por revisar', tono: 'warning', cta: 'Ver pendientes', href: '/dream-team/pendientes', icono: Users },
  'interes-servir': { titulo: 'Personas que quieren servir', detalle: 'Solicitudes de «Quiero servir» por atender', estado: 'Por atender', tono: 'warning', cta: 'Atender', href: RUTA_INTERESADOS_SERVIR, icono: HandHeart },
  'asistencias-taller': { titulo: 'Asistencias de taller por pasar', detalle: 'Clases pasadas de tus grupos de taller', estado: 'Atrasado', tono: 'danger', cta: 'Pasar asistencia', href: RUTA_MIS_GRUPOS_TALLERES, icono: ClipboardList },
  'reportes-taller-sin-enviar': { titulo: 'Reportes de taller sin enviar', detalle: 'De los grupos de taller que lideras', estado: 'Sin enviar', tono: 'warning', cta: 'Enviar reporte', href: RUTA_MIS_GRUPOS_TALLERES, icono: ClipboardList },
  'inscripciones-taller': { titulo: 'Inscripciones de talleres por aprobar', detalle: 'En los talleres que coordinas', estado: 'Por aprobar', tono: 'warning', cta: 'Revisar', href: RUTA_TALLERES_POR_APROBAR, icono: UserPlus },
  'retiros-taller': { titulo: 'Solicitudes de retiro de talleres', detalle: 'Participantes que piden salir', estado: 'Por resolver', tono: 'warning', cta: 'Resolver', href: RUTA_TALLERES_RETIROS, icono: UserMinus },
  'aprobados-sin-grupo-taller': { titulo: 'Aprobados sin grupo', detalle: 'En talleres abiertos o en curso', estado: 'Sin grupo', tono: 'warning', cta: 'Asignar grupo', href: RUTA_TALLERES_SIN_GRUPO, icono: Users },
  'reportes-taller-por-revisar': { titulo: 'Reportes de taller por revisar', detalle: 'Enviados por los líderes', estado: 'Por revisar', tono: 'warning', cta: 'Revisar', href: RUTA_TALLERES_REPORTES_GRUPOS, icono: ClipboardCheck },
  'ediciones-abiertas-taller': { titulo: 'Ediciones con inscripción abierta', detalle: 'De los talleres que coordinas', estado: 'Abiertas', tono: 'info', cta: 'Ver ediciones', href: RUTA_TALLERES_EDICIONES_ABIERTAS, icono: GraduationCap },
  tickets: { titulo: 'Tickets de soporte', detalle: 'Sin resolver en la cola de soporte', estado: 'Abiertos', tono: 'info', cta: 'Responder', href: RUTA_TICKETS_ABIERTOS, icono: LifeBuoy },
  'servicios-por-confirmar': { titulo: 'Confirmar tus servicios', detalle: 'Responde en Mis servicios', estado: 'Pendiente', tono: 'warning', cta: 'Ir a Mis servicios', href: '#mis-servicios', icono: CalendarCheck },
}

export type TextoPaso = { titulo: string; pendiente: string; hecho: string; cta: string; href: string }

export const PASOS: Record<PasoInicio['id'], TextoPaso> = {
  'proximo-paso': { titulo: 'Próximo Paso', pendiente: 'El primer taller para conocer la iglesia', hecho: 'Terminado', cta: 'Inscribirme', href: RUTA_PROXIMO_PASO },
  'completar-perfil': { titulo: 'Completar tu perfil', pendiente: 'Faltan tu teléfono o tu fecha de nacimiento', hecho: 'Listo', cta: 'Completar', href: RUTA_PERFIL },
  talleres: { titulo: 'Talleres de crecimiento', pendiente: 'Inscripciones abiertas', hecho: 'Listo', cta: 'Ver talleres', href: RUTA_TALLERES },
}

export type TextoTile = { titulo: string; detalle: string; href: string; icono: LucideIcon }

/**
 * The Talleres detail is the live count when known (SeccionExplorar); this one is its fallback. «Grupo de Vida»
 * and «Quiero servir» open a panel (TileInteres; their detail follows the person's open interest or request);
 * «Quiero servir» without Próximo Paso links there (odd/tasks/recien-llegados.md S1, S5).
 */
export const TILES: Record<TileExplorar, TextoTile> = {
  talleres: { titulo: 'Talleres', detalle: 'Ver talleres', href: RUTA_TALLERES, icono: GraduationCap },
  'grupo-vida': { titulo: 'Grupo de Vida', detalle: 'Me interesa unirme', href: '', icono: Users },
  servir: { titulo: 'Quiero servir', detalle: 'Elige dónde servir', href: '', icono: HandHeart },
  'servir-proximo-paso': { titulo: 'Quiero servir', detalle: 'Empieza por Próximo Paso', href: rutaProximoPaso(), icono: HandHeart },
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function partes(fecha: string): { dia: string; numero: number; mes: number } | null {
  const d = new Date(`${fecha}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return null
  return { dia: DIAS[d.getUTCDay()], numero: d.getUTCDate(), mes: d.getUTCMonth() }
}

/** `2026-11-09` → «Lunes 9 de noviembre». */
export function fechaLarga(fecha: string): string {
  const p = partes(fecha)
  return p ? `${p.dia} ${p.numero} de ${MESES[p.mes]}` : ''
}

/** `2026-11-12` → «Jueves 12 nov». */
export function fechaCorta(fecha: string): string {
  const p = partes(fecha)
  return p ? `${p.dia} ${p.numero} ${MESES[p.mes].slice(0, 3)}` : ''
}

/** «Hoy», «Mañana», «Ayer», else `2026-11-12` → «jue 12 nov». */
export function diaRelativo(fecha: string, hoy: string): string {
  const p = partes(fecha)
  const h = partes(hoy)
  if (!p || !h) return ''
  const dias = Math.round((Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000)
  if (dias === 0) return 'Hoy'
  if (dias === 1) return 'Mañana'
  if (dias === -1) return 'Ayer'
  return `${p.dia.slice(0, 3).toLowerCase()} ${p.numero} ${MESES[p.mes].slice(0, 3)}`
}

/**
 * The meetings of an Estudiantes group by day: «Domingo 9:00 am y 11:30 am»,
 * «Viernes 7:00 pm»; days joined with « · ».
 */
export function horarioSemanal(horario: readonly { diaSemana: number; hora: string | null }[]): string {
  const porDia = new Map<number, string[]>()
  for (const h of horario) {
    const horas = porDia.get(h.diaSemana) ?? []
    if (h.hora) horas.push(hora12(h.hora))
    porDia.set(h.diaSemana, horas)
  }
  return [...porDia].map(([dia, horas]) => [DIAS[dia], listaNombres(horas)].filter(Boolean).join(' ')).join(' · ')
}

/** `19:30` → «7:30 pm». */
export function hora12(hora: string): string {
  const [h, m] = hora.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hora
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export const primerNombre = (nombre: string | null): string => nombre?.trim().split(/\s+/)[0] ?? ''

/** «Ana», «Ana y Luis», «Ana, Luis y Rosa». */
export function listaNombres(nombres: string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? ''
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
}

/** An uncovered turno (odd/tasks/dream-team-asistencia.md S1, S7): «Primer servicio Domingo 13 dic · faltan 2». */
export function tituloTurnoSinCubrir(t: { readonly turno: string; readonly fecha: string; readonly faltan: number }): string {
  return `${t.turno} ${fechaCorta(t.fecha)} · ${t.faltan === 1 ? 'falta' : 'faltan'} ${t.faltan}`
}

/** Its hour and coverage: «9:00 am · 1 de 3 servidores». */
export function coberturaTurno(t: { readonly hora: string | null; readonly esperados: number; readonly minimo: number }): string {
  return [t.hora && hora12(t.hora), `${t.esperados} de ${t.minimo} servidores`].filter(Boolean).join(' · ')
}

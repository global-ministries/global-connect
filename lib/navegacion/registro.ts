import type { ComponentType } from 'react'
import {
  Baby,
  BarChart3,
  Calendar,
  CalendarClock,
  CalendarOff,
  CalendarRange,
  ClipboardList,
  FileText,
  GitMerge,
  HandHeart,
  HelpCircle,
  Home,
  House,
  Inbox,
  ListChecks,
  MapPin,
  Megaphone,
  Settings,
  ShieldAlert,
  User,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react'

import type { NinosAcceso } from '@/hooks/useNinosAcceso'
import { DESTINO_MIS_HIJOS } from '@/lib/auth/destino-mis-hijos'
import { canAccess } from '@/lib/navigation/canAccess'
import { tieneRolDireccionGruposVida, tieneRolLiderazgoGruposVida, type AccesoGruposVida } from '@/lib/navegacion/grupos-vida'
import type { SeccionNavegacion } from '@/lib/navegacion/secciones'
import {
  hasDreamTeamMiEquipoAccess,
  hasDreamTeamPendientesAccess,
  hasDreamTeamReadCapability,
} from '@/lib/platform/dream-team/capabilities'
import { puedeAbrirAsistenciaDps, type DpsAcceso } from '@/lib/platform/dps/acceso'
import type { AccesoEstudiantes } from '@/lib/platform/estudiantes/acceso'
import type { PlatformSession } from '@/lib/platform/session/types'
import { getTalleresFlags } from '@/lib/platform/talleres/flags'
import { getTalleresNavItems } from '@/lib/platform/talleres/route-access'
import type { AccesoUnoAUno } from '@/lib/uno-a-uno/acceso'

/**
 * The single list of the app's own navigation entries, read by the desktop
 * sidebar (components/ui/sidebar-moderna.tsx), the phone tab bar and its
 * "Más" sheet (components/ui/menu-inferior-movil.tsx).
 *
 * Who sees an entry is decided only by `roles` / `capabilities`, through
 * canAccess (lib/navigation/canAccess.ts), exactly as before the registry.
 * Sections built from the session — Dream Team, Niños and the platform
 * navigation items — keep their own modules and are composed in
 * components/navegacion/componer-navegacion.ts. Each entry's `seccion` and the
 * phone tab bar rule live in lib/navegacion/secciones.ts.
 *
 * It is also the one source of the page rules (odd/tasks/guardian-unico.md,
 * S1, S9): an entry's `rutas` are the routes its rule protects, REGLAS_RUTAS
 * holds the routes with no registry entry of their own (the sections composed
 * elsewhere and the pages reached from inside a page) and RUTAS_ABIERTAS the
 * routes open to any session. exigirAcceso (lib/navegacion/acceso.ts) finds a
 * route's rule with reglaDeRuta and decides with permiteRegla.
 */

export type IconoNavegacion = ComponentType<{ className?: string }>

/**
 * A fact the database decides, named. Each reads the credentials computed once
 * per request (lib/navegacion/acceso.ts) from the same RPC or session the menu
 * reads; see CLAVES_ACCESO for what each one means.
 */
export type ClaveAcceso =
  | 'ninos.operar'
  | 'ninos.configurar'
  | 'ninos.verSalon'
  | 'ninos.marcarVoluntarios'
  | 'estudiantes.miGrupo'
  | 'estudiantes.vivo'
  | 'estudiantes.grupos'
  | 'estudiantes.reportes'
  | 'estudiantes.voluntarios'
  | 'dreamTeam.lectura'
  | 'dreamTeam.miEquipo'
  | 'dreamTeam.pendientes'
  | 'dreamTeam.miServicio'
  | 'dreamTeam.asistencia'
  | 'dreamTeam.interesServir'
  | 'dreamTeam.dirige'
  | 'dps.ver'
  | 'dps.planificar'
  | 'dps.asistencia'
  | 'gruposVida.ver'
  | 'gruposVida.lidera'
  | 'gruposVida.misSolicitudes'
  | 'gruposVida.reportes'
  | 'talleres.pendientes'
  | 'misHijos'

/** Who passes: all three that are set must hold (canAccess for roles and capabilities). */
export interface ReglaAcceso {
  /** Roles that can see it. Undefined: everyone. */
  roles?: string[]
  /** Support capabilities that can see it. Undefined: everyone. */
  capabilities?: string[]
  /** Named facts, any of which opens it. Undefined: no fact needed. */
  acceso?: ClaveAcceso[]
}

export interface SubEntradaNavegacion extends ReglaAcceso {
  id: string
  label: string
  href: string
  icon?: IconoNavegacion
  /** One line under the label where a page lists its section's pages (components/navegacion/accesos-seccion.tsx). */
  descripcion?: string
  /**
   * Routes this entry's rule protects, each with the routes below it; a
   * `[param]` segment matches any one segment. See reglaDeRuta.
   */
  rutas?: string[]
}

export interface EntradaNavegacion extends SubEntradaNavegacion {
  icon: IconoNavegacion
  seccion: SeccionNavegacion
  children?: SubEntradaNavegacion[]
  /** Shorter visible text in the phone tab bar (label stays the accessible name). */
  labelMovil?: string
  /** Where the phone tab opens when it is not `href`: a root page listing the group's pages (Dream Team: /dream-team). */
  hrefRaiz?: string
}

export interface CredencialesNavegacion {
  roles: string[]
  supportCapabilities: string[]
}

/** The RPC and session facts behind the named keys, computed once per request by resolverCredenciales. */
export interface HechosAcceso {
  platformSession: PlatformSession | null
  ninos: NinosAcceso
  estudiantes: AccesoEstudiantes
  unoAUno: AccesoUnoAUno
  dps: DpsAcceso
  /**
   * `tieneServicio`: an active servicio of their own (dream_team_tiene_servicio; odd/tasks/mi-servicio-dream-team.md, S4).
   * `pasaAsistencia`: some área · turno · fecha to take attendance for (dream_team_asistencia_marcables not empty;
   * odd/tasks/dream-team-asistencia.md, T4, S2); left out is no.
   * `atiendeInteresServir`: handles «Quiero servir» requests, as the Dream Team director or a DPS / Estudiantes /
   * Niños leader (odd/tasks/recien-llegados.md, T4, S5; resolverCredenciales); left out is no.
   */
  dreamTeam: { habilitado: boolean; puedeRegistrar: boolean; tieneServicio: boolean; pasaAsistencia?: boolean; atiendeInteresServir?: boolean }
  /** Whether the person belongs or belonged to a group (guardian-unico S8) and leads one now (gdv-lider-miembro S1); lib/navegacion/grupos-vida.ts. */
  gruposVida: AccesoGruposVida
  /** Linked children who attend Niños or Estudiantes (mis_hijos_resumen; odd/tasks/mis-hijos-unificado.md S2). */
  misHijos: boolean
}

export type CredencialesAcceso = CredencialesNavegacion & HechosAcceso

/**
 * The Dream Team direction capabilities: the grants copiloto_equipos_dirigidos reads (any scope; none = every
 * equipo), and interes_servir_es_director on the Dream Team node.
 */
export const CAPACIDADES_DIRECTOR_DREAM_TEAM: ReadonlySet<string> = new Set(['dream_team.direct', 'dream_team.org.manage', 'dream_team.director.coordinate'])

export const ROLES_DIRECCION = ['admin', 'pastor', 'director-general']
const ROLES_DIRECCION_ETAPA = [...ROLES_DIRECCION, 'director-etapa']
const ROLES_ADMIN_PASTOR = ['admin', 'pastor']

export const ENTRADAS_NAVEGACION: readonly EntradaNavegacion[] = [
  // "Inicio" since the app shell (S9.1); the id and the route stay 'dashboard'.
  { id: 'dashboard', label: 'Inicio', icon: Home, href: '/dashboard', seccion: 'general' },
  // The person's own Dream Team service (odd/tasks/mi-servicio-dream-team.md, S4): shown only with an
  // active servicio; the page itself stays in RUTAS_ABIERTAS (it shows only the caller's own data).
  { id: 'mi-servicio', label: 'Mi servicio', icon: HandHeart, href: '/mis-servicios', seccion: 'general', acceso: ['dreamTeam.miServicio'] },
  // Only with linked children in Niños or Estudiantes (odd/tasks/mis-hijos-unificado.md S2); the page is
  // Mi perfil's «Mis hijos» tab, open to any session, so the entry protects no route of its own.
  { id: 'mis-hijos', label: 'Mis hijos', icon: Baby, href: DESTINO_MIS_HIJOS, seccion: 'general', acceso: ['misHijos'] },
  // One Pendientes for Dream Team and Talleres (odd/tasks/talleres-rol.md S5, T5b): whoever sees one of its
  // sections (components/pendientes/secciones-pendientes.ts): Dream Team by its route rule, Talleres as the Talleres
  // submenu showed its item (talleres.pendientes; its route is open, L9). The menus carry the Dream Team count on
  // it (components/ui/dream-team-menu-item.ts, ID_PENDIENTES).
  {
    id: 'pendientes',
    label: 'Pendientes',
    icon: ListChecks,
    href: '/pendientes',
    seccion: 'general',
    acceso: ['dreamTeam.pendientes', 'talleres.pendientes'],
    rutas: ['/pendientes'],
  },
  {
    id: 'usuarios',
    label: 'Usuarios',
    icon: Users,
    href: '/users',
    seccion: 'administracion',
    roles: [...ROLES_DIRECCION_ETAPA, 'lider'],
    // The list and Agregar persona (guardian-unico S7); one person's ficha is usuario-ficha (REGLAS_RUTAS).
    rutas: ['/users', '/users/create'],
  },
  // Merge two records of the same person (odd/tasks/dream-team-estructura-correcciones.md,
  // S6c, T6): admin and pastor only, the same rule as the page and its RPCs.
  {
    id: 'fusionar-personas',
    label: 'Fusionar personas',
    icon: GitMerge,
    href: '/admin/personas/fusionar',
    seccion: 'administracion',
    roles: ROLES_ADMIN_PASTOR,
    rutas: ['/admin/personas/fusionar'],
  },
  // How often a 1 a 1 is expected and the pastor's direct line (odd/tasks/uno-a-uno.md,
  // T13d-4, S13.16, S13.20): admin only, the same rule as the page and its RPCs.
  {
    id: 'configuracion-uno-a-uno',
    label: 'Configuración de 1 a 1',
    icon: CalendarClock,
    href: '/admin/uno-a-uno',
    seccion: 'administracion',
    roles: ['admin'],
    rutas: ['/admin/uno-a-uno'],
  },
  {
    id: 'grupos-vida',
    label: 'Grupos de Vida',
    labelMovil: 'Grupos',
    icon: UserCheck,
    href: '/grupos-vida',
    seccion: 'ministerios',
    // The list: whoever leads or directs, or belongs or belonged to a group (guardian-unico S8).
    // One group's pages keep their own rule (gv-grupo in REGLAS_RUTAS).
    acceso: ['gruposVida.ver'],
    rutas: ['/grupos-vida'],
    children: [
      // The list of casas for a real leader (odd/tasks/gdv-lider-miembro.md, S1); the list, the review queue
      // (direction only), Asignar and one casa's own pages have their rules in REGLAS_RUTAS.
      { id: 'gv-casas', label: 'Casas Anfitrionas', href: '/grupos-vida/casas-anfitrionas', icon: House, acceso: ['gruposVida.lidera'] },
      { id: 'gv-segmentos', label: 'Segmentos', href: '/grupos-vida/segmentos', icon: Users, roles: ROLES_DIRECCION_ETAPA, rutas: ['/grupos-vida/segmentos'] },
      // The old /configuracion/directores-generales only forwards here.
      {
        id: 'gv-directores',
        label: 'Directores',
        href: '/grupos-vida/directores',
        icon: UserCog,
        roles: ROLES_DIRECCION,
        rutas: ['/grupos-vida/directores', '/configuracion/directores-generales'],
      },
      { id: 'gv-temporadas', label: 'Temporadas', href: '/grupos-vida/temporadas', icon: Calendar, roles: ROLES_DIRECCION, rutas: ['/grupos-vida/temporadas'] },
      // The season planner (odd/tasks/planner-gdv.md T9; S10: a director de etapa plans their segments).
      { id: 'gv-planificar', label: 'Planificar temporada', href: '/grupos-vida/planificar', icon: CalendarRange, roles: ROLES_DIRECCION_ETAPA, rutas: ['/grupos-vida/planificar'] },
      { id: 'gv-mapa', label: 'Mapa', href: '/grupos-vida/mapa', icon: MapPin, roles: ROLES_DIRECCION_ETAPA, rutas: ['/grupos-vida/mapa'] },
      // Director de etapa and above, and the Dirección de GdV the copiloto sends here (gruposVida.reportes).
      { id: 'gv-reportes', label: 'Reportes', href: '/grupos-vida/reportes/asistencia-semanal', icon: BarChart3, acceso: ['gruposVida.reportes'], rutas: ['/grupos-vida/reportes'] },
      // Named after the page it opens ("Salud de los Grupos"), not its URL.
      {
        id: 'gv-riesgo',
        label: 'Salud de los Grupos',
        href: '/grupos-vida/dashboard-riesgo',
        icon: ShieldAlert,
        roles: ROLES_DIRECCION_ETAPA,
        rutas: ['/grupos-vida/dashboard-riesgo', '/grupos-vida/miembros-riesgo'],
      },
      // The leaders' notes (odd/tasks/director-etapa.md S2): whoever oversees leaders, as Inicio's «Notas de líderes».
      { id: 'notas-lideres', label: 'Notas de líderes', href: '/notas-lideres', icon: FileText, roles: ROLES_DIRECCION_ETAPA, rutas: ['/notas-lideres'] },
      // The page sends a director de etapa to their own requests (guardian-unico S6): direction only.
      { id: 'gv-solicitudes', label: 'Solicitudes', href: '/grupos-vida/solicitudes', icon: ClipboardList, roles: ROLES_DIRECCION, rutas: ['/grupos-vida/solicitudes'] },
      // Their own requests, for whoever creates requests but cannot approve them (gdv-lider-miembro S1); its
      // page stays open to whoever asked (gv-mis-solicitudes in REGLAS_RUTAS).
      {
        id: 'gv-mis-solicitudes',
        label: 'Mis solicitudes',
        href: '/grupos-vida/solicitudes/mis-solicitudes',
        icon: ClipboardList,
        acceso: ['gruposVida.misSolicitudes'],
      },
      // Who registered interest in a Grupo de Vida and the funnel (odd/tasks/recien-llegados.md T4, S3, S4): dirección
      // sees the list and marks it; a director de etapa sees only the funnel of their scope.
      {
        id: 'gv-interesados',
        label: 'Interesados',
        href: '/grupos-vida/interesados',
        icon: UserPlus,
        roles: ROLES_DIRECCION_ETAPA,
        rutas: ['/grupos-vida/interesados'],
      },
      // The receso weeks (odd/tasks/recesos-y-temporadas.md T4, S3): the menu shows it to the roles that read them; the
      // route (gv-recesos in REGLAS_RUTAS) is decided by recesos_listar, which also lets the Dirección de GdV in.
      { id: 'gv-recesos', label: 'Semanas sin Grupos de Vida', href: '/grupos-vida/configuracion/recesos', icon: CalendarOff, roles: ROLES_DIRECCION_ETAPA },
      { id: 'gv-config', label: 'Configuración', href: '/grupos-vida/configuracion', icon: Settings, roles: ROLES_ADMIN_PASTOR, rutas: ['/grupos-vida/configuracion'] },
    ],
  },
  {
    id: 'configuracion-global',
    label: 'Configuración',
    icon: Settings,
    href: '/configuracion',
    seccion: 'administracion',
    roles: ROLES_DIRECCION,
    // The section's own route is its General page's (config-general).
    children: [
      // Configuración de Grupos de Vida too: es_superadmin is admin or pastor.
      { id: 'config-general', label: 'General', href: '/configuracion', icon: Settings, roles: ROLES_ADMIN_PASTOR, rutas: ['/configuracion'] },
      {
        id: 'config-soporte',
        label: 'Configuración de soporte',
        href: '/configuracion/soporte',
        icon: Settings,
        roles: ROLES_DIRECCION,
        capabilities: ['support.manage'],
        rutas: ['/configuracion/soporte'],
      },
    ],
  },
  // The domingos sin servicio of Dream Team, Niños and Estudiantes (odd/tasks/recesos-y-temporadas.md T3, S2) for the
  // directors of an área, who cannot open Grupos de Vida's configuración: whoever holds a Dream Team direction
  // capability, with Dream Team on (odd/tasks/pendientes-tecnicos.md T3, S4). The route ('recesos' in REGLAS_RUTAS) is open: recesos_listar decides per ámbito.
  { id: 'recesos', label: 'Domingos sin servicio', icon: CalendarOff, href: '/configuracion/recesos', seccion: 'administracion', acceso: ['dreamTeam.dirige'] },
  {
    id: 'soporte-admin',
    label: 'Cola de soporte',
    icon: Inbox,
    href: '/ayuda/admin',
    seccion: 'administracion',
    capabilities: ['support.view', 'support.reply', 'support.manage'],
    rutas: ['/ayuda/admin'],
  },
  { id: 'actualizaciones', label: 'Actualizaciones', icon: Megaphone, href: '/actualizaciones', seccion: 'pie' },
  { id: 'ayuda', label: 'Ayuda', icon: HelpCircle, href: '/ayuda', seccion: 'pie' },
  { id: 'perfil', label: 'Mi perfil', icon: User, href: '/perfil', seccion: 'cuenta' },
]

export interface ReglaRuta extends ReglaAcceso {
  id: string
  rutas: string[]
}

/**
 * Routes with no registry entry of their own: the sections whose menu is
 * composed from the session (Dream Team, Niños, Estudiantes, DPS;
 * components/navegacion/componer-navegacion.ts) and the pages reached
 * from inside another page. Each rule is the one the menu or the page applies
 * today; where they differ, the narrower one the database enforces
 * (odd/tasks/guardian-unico.md, S6).
 */
export const REGLAS_RUTAS: readonly ReglaRuta[] = [
  // Grupos de Vida pages without a menu entry.
  // One group's pages, open to any session as before S8: each checks the group (puede_ver_grupo, puede_editar_grupo).
  // A literal sibling (segmentos, temporadas, ...) wins over [id], so only the group pages land here.
  { id: 'gv-grupo', rutas: ['/grupos-vida/[id]'] },
  { id: 'gv-crear', rutas: ['/grupos-vida/crear', '/grupos-vida/importar'], roles: ROLES_DIRECCION_ETAPA },
  { id: 'gv-salud-grupo', rutas: ['/grupos-vida/[id]/salud'], roles: ROLES_DIRECCION_ETAPA },
  // The list of casas: obtener_casas_visibles_ids gives a líder their groups' casas and anyone their own,
  // and registering one (nueva) lands here (guardian-unico S6, T2).
  { id: 'gv-casas-lista', rutas: ['/grupos-vida/casas-anfitrionas'] },
  // The review queue stays direction only (gdv-lider-miembro S1), whoever sees the list in the menu.
  { id: 'gv-casas-revision', rutas: ['/grupos-vida/casas-anfitrionas/revision'], roles: ROLES_DIRECCION_ETAPA },
  // Groups without a casa: the líder assigns one too (Inicio «Buscar casa», puedeSolicitarColaGruposSinCasa).
  { id: 'gv-casas-asignar', rutas: ['/grupos-vida/casas-anfitrionas/asignar'], roles: [...ROLES_DIRECCION_ETAPA, 'lider'] },
  // One casa: the page checks that casa (puede_ver / puede_editar_casa_anfitriona, the registration flags).
  { id: 'gv-casa-registro', rutas: ['/grupos-vida/casas-anfitrionas/[id]'] },
  // The receso weeks: the page reads recesos_listar('grupos_vida'), whose sin_autoridad sends anyone else to Inicio
  // (admin, pastor, the Dirección de GdV, director general and director de etapa read; recesos-y-temporadas T4, S3).
  { id: 'gv-recesos', rutas: ['/grupos-vida/configuracion/recesos'] },
  // The same screen for the directors of an área («Domingos sin servicio», T3, S2): recesos_listar of each ámbito
  // decides on the page; nobody reading any goes to Inicio. Below Configuración General's admin/pastor rule.
  { id: 'recesos', rutas: ['/configuracion/recesos'] },
  { id: 'gv-temporada-editar', rutas: ['/grupos-vida/temporadas/crear', '/grupos-vida/temporadas/[id]/edit'], roles: ['admin'] },
  { id: 'gv-planificar-temporada', rutas: ['/grupos-vida/planificar/nueva', '/grupos-vida/planificar/publicar'], roles: ROLES_DIRECCION },
  // Whoever asked: the page lists only their own requests.
  { id: 'gv-mis-solicitudes', rutas: ['/grupos-vida/solicitudes/mis-solicitudes'] },
  // One person's ficha and its edit page: the page checks that person (cargarFichaPersona,
  // puede_editar_usuario: oneself, family fichas one created, whom one leads). The welcome
  // flow and Mi familia open them for any member (guardian-unico S2, T2).
  { id: 'usuario-ficha', rutas: ['/users/[id]'] },

  // Dream Team (lib/platform/dream-team/navigation.ts).
  { id: 'dt-mi-equipo', rutas: ['/dream-team', '/dream-team/mi-equipo'], acceso: ['dreamTeam.miEquipo'] },
  { id: 'dt-pendientes', rutas: ['/dream-team/pendientes', '/pendientes/dream-team'], acceso: ['dreamTeam.pendientes'] },
  { id: 'dt-lectura', rutas: ['/admin/dream-team'], acceso: ['dreamTeam.lectura'] },
  // Attendance of any área and its configuración (odd/tasks/dream-team-asistencia.md, T4, S2): whoever may take
  // attendance somewhere, a designated server included; each page and RPC decides per área and action.
  { id: 'dt-asistencia', rutas: ['/dream-team/asistencia'], acceso: ['dreamTeam.asistencia'] },
  // «Quiero servir» requests (odd/tasks/recien-llegados.md, T4, S5): the Dream Team director and the DPS / Estudiantes /
  // Niños leaders; the page shows each one what interes_servir_bandeja returns them. Its menu entry is a Dream Team
  // child (components/navegacion/use-entradas-navegacion.ts).
  { id: 'dt-interesados', rutas: ['/dream-team/interesados'], acceso: ['dreamTeam.interesServir'] },

  // Niños (components/ninos/ninos-menu-item.ts).
  { id: 'ninos-operar', rutas: ['/ninos/checkin', '/ninos/familias', '/ninos/cartel'], acceso: ['ninos.operar'] },
  { id: 'ninos-configurar', rutas: ['/ninos/eventos', '/ninos/salones', '/ninos/etiquetas', '/ninos/en-vivo'], acceso: ['ninos.configurar'] },
  { id: 'ninos-salon', rutas: ['/ninos/salon'], acceso: ['ninos.verSalon'] },
  { id: 'ninos-voluntarios', rutas: ['/ninos/voluntarios'], acceso: ['ninos.marcarVoluntarios'] },
  { id: 'ninos-reportes', rutas: ['/ninos/reportes'], acceso: ['ninos.configurar', 'ninos.marcarVoluntarios'] },

  // Estudiantes (lib/platform/estudiantes/acceso.ts).
  { id: 'estudiantes-mi-grupo', rutas: ['/estudiantes', '/estudiantes/grupos/[grupoId]'], acceso: ['estudiantes.miGrupo', 'estudiantes.grupos'] },
  // Management (level 3 somewhere): Grupos, Promover temporada and the director's inbox of parents' requests
  // (odd/tasks/mis-hijos-unificado.md S3; the page narrows it to who decides some request).
  { id: 'estudiantes-grupos', rutas: ['/estudiantes/grupos', '/estudiantes/promocion', '/estudiantes/solicitudes-padres'], acceso: ['estudiantes.grupos'] },
  { id: 'estudiantes-vivo', rutas: ['/estudiantes/vivo'], acceso: ['estudiantes.vivo'] },
  { id: 'estudiantes-reportes', rutas: ['/estudiantes/reportes'], acceso: ['estudiantes.reportes'] },
  { id: 'estudiantes-voluntarios', rutas: ['/estudiantes/voluntarios'], acceso: ['estudiantes.voluntarios'] },

  // DPS (components/dps/dps-menu-item.ts): /dps, the plan, the programación and the matriz read dps_puede_ver.
  { id: 'dps', rutas: ['/dps'], acceso: ['dps.ver'] },
  { id: 'dps-asistencia', rutas: ['/dps/asistencia'], acceso: ['dps.asistencia'] },
  { id: 'dps-configuracion', rutas: ['/dps/configuracion'], acceso: ['dps.planificar'] },

  // The copiloto's pantalla grande for team meetings (odd/tasks/copiloto.md T4, S1, S3): the church-wide counts are
  // admin's and pastor's (the RPCs answer them as 'iglesia'); Inicio itself stays open.
  { id: 'copiloto-pantalla', rutas: ['/dashboard/copiloto'], roles: ['admin', 'pastor'] },

  // The Talleres section of Pendientes: open to any session as every Talleres page (guardian-unico L5); the page
  // keeps its flag+session gate and RLS decides which rows come back (odd/tasks/talleres-rol.md L9).
  { id: 'pendientes-talleres', rutas: ['/pendientes/talleres'] },
]

/**
 * Routes that moved and now only redirect to their new home, which keeps the
 * query (odd/tasks/talleres-rol.md T5: the two Pendientes became the sections of
 * /pendientes). A menu entry still linking to the old route is current on the
 * new one (esRutaActiva).
 */
export const RUTAS_MOVIDAS: Readonly<Record<string, string>> = {
  '/dream-team/pendientes': '/pendientes/dream-team',
  '/talleres/pendientes': '/pendientes/talleres',
}

/**
 * Routes open to any session, with the routes below them unless a more
 * specific rule says otherwise (/ayuda/admin is the support queue). Talleres
 * is for every signed-in person (its pages check each taller; its Reportes and
 * Pendientes show only what RLS returns), and the old /admin/talleres links
 * only forward there; Mis servicios shows the person's own services (DPS and
 * Dream Team, whoever has none gets its empty state; the «Mi servicio» menu
 * entry is what needs dreamTeam.miServicio); Mis 1 a 1
 * shows what uno_a_uno_acceso and the 1:1 RPCs return (a member with a leader
 * but no 1:1 yet included; guardian-unico L5); the design-system showcase is a
 * 404 in production.
 */
export const RUTAS_ABIERTAS: readonly string[] = [
  '/dashboard',
  '/perfil',
  '/ayuda',
  '/actualizaciones',
  '/mis-servicios',
  '/mis-uno-a-uno',
  '/talleres',
  '/admin/talleres',
  '/design-system',
]

type ReglaEncontrada = ReglaAcceso & { id: string }

const ABIERTA: ReglaEncontrada = { id: 'abierta' }

function segmentosDe(ruta: string): string[] {
  return ruta.split(/[?#]/)[0].split('/').filter(Boolean)
}

const esParametro = (segmento: string) => segmento.startsWith('[') && segmento.endsWith(']')

const TABLA_RUTAS: readonly { patron: string[]; literales: number; regla: ReglaEncontrada }[] = [
  ...ENTRADAS_NAVEGACION.flatMap((entrada) => [entrada, ...(entrada.children ?? [])]).flatMap((entrada) =>
    (entrada.rutas ?? []).map((ruta) => ({ ruta, regla: { id: entrada.id, roles: entrada.roles, capabilities: entrada.capabilities, acceso: entrada.acceso } })),
  ),
  ...REGLAS_RUTAS.flatMap(({ rutas, ...regla }) => rutas.map((ruta) => ({ ruta, regla }))),
  ...RUTAS_ABIERTAS.map((ruta) => ({ ruta, regla: ABIERTA })),
].map(({ ruta, regla }) => {
  const patron = segmentosDe(ruta)
  return { patron, literales: patron.filter((s) => !esParametro(s)).length, regla }
})

/**
 * The rule of a route: the declared route that is it or above it with the most
 * segments, a literal segment winning over a `[param]` one. Null when none
 * covers it, which the guard denies (fails closed).
 */
export function reglaDeRuta(ruta: string): ReglaEncontrada | null {
  const segmentos = segmentosDe(ruta)
  let mejor: (typeof TABLA_RUTAS)[number] | null = null
  for (const fila of TABLA_RUTAS) {
    if (fila.patron.length > segmentos.length) continue
    if (!fila.patron.every((s, i) => esParametro(s) || s === segmentos[i])) continue
    if (
      !mejor ||
      fila.patron.length > mejor.patron.length ||
      (fila.patron.length === mejor.patron.length && fila.literales > mejor.literales)
    ) {
      mejor = fila
    }
  }
  return mejor?.regla ?? null
}

const SIN_NINOS: NinosAcceso = { puedeOperar: false, puedeVerSalon: false }

/** What each named key reads. A fact the credentials do not carry is a no. */
const CLAVES_ACCESO: Record<ClaveAcceso, (h: Partial<CredencialesNavegacion & HechosAcceso>) => boolean> = {
  'ninos.operar': (h) => (h.ninos ?? SIN_NINOS).puedeOperar === true,
  'ninos.configurar': (h) => (h.ninos ?? SIN_NINOS).puedeConfigurar === true,
  'ninos.verSalon': (h) => (h.ninos ?? SIN_NINOS).puedeVerSalon === true,
  'ninos.marcarVoluntarios': (h) => (h.ninos ?? SIN_NINOS).puedeMarcarVoluntarios === true,
  'estudiantes.miGrupo': (h) => (h.estudiantes?.grupos ?? 0) > 0,
  'estudiantes.vivo': (h) => h.estudiantes?.vivo === true,
  'estudiantes.grupos': (h) => h.estudiantes?.gestiona === true,
  // As the menu's «Reportes»: the reportes fact, and vivo or gestiona that opened it before it existed.
  'estudiantes.reportes': (h) => h.estudiantes?.reportes === true || h.estudiantes?.vivo === true || h.estudiantes?.gestiona === true,
  'estudiantes.voluntarios': (h) => h.estudiantes?.voluntarios === true,
  'dreamTeam.lectura': (h) => h.dreamTeam?.habilitado === true && !!h.platformSession && hasDreamTeamReadCapability(h.platformSession),
  'dreamTeam.miEquipo': (h) =>
    h.dreamTeam?.habilitado === true &&
    ((!!h.platformSession && hasDreamTeamMiEquipoAccess(h.platformSession)) || h.dreamTeam.puedeRegistrar),
  'dreamTeam.pendientes': (h) =>
    h.dreamTeam?.habilitado === true &&
    ((!!h.platformSession && hasDreamTeamPendientesAccess(h.platformSession)) || h.dreamTeam.puedeRegistrar),
  'dreamTeam.miServicio': (h) => h.dreamTeam?.habilitado === true && h.dreamTeam.tieneServicio === true,
  'dreamTeam.asistencia': (h) => h.dreamTeam?.habilitado === true && h.dreamTeam.pasaAsistencia === true,
  'dreamTeam.interesServir': (h) => h.dreamTeam?.habilitado === true && h.dreamTeam.atiendeInteresServir === true,
  // Directs some Dream Team equipo (a direction capability of any scope); which área is the database's.
  'dreamTeam.dirige': (h) =>
    h.dreamTeam?.habilitado === true && (h.platformSession?.capabilities ?? []).some((c) => CAPACIDADES_DIRECTOR_DREAM_TEAM.has(c.key)),
  'dps.ver': (h) => h.dps?.ver === true,
  'dps.planificar': (h) => h.dps?.planificar === true,
  'dps.asistencia': (h) => !!h.dps && puedeAbrirAsistenciaDps(h.platformSession, h.dps),
  'gruposVida.ver': (h) => tieneRolLiderazgoGruposVida(h.roles ?? []) || h.gruposVida?.pertenece === true,
  // A real leader (odd/tasks/gdv-lider-miembro.md, S1): a direction role or an active Líder row, never a bare `lider` role.
  'gruposVida.lidera': (h) => tieneRolDireccionGruposVida(h.roles ?? []) || h.gruposVida?.lidera === true,
  // Mis solicitudes: who creates requests (an active Líder row or a director de etapa) but cannot approve them
  // (admin, pastor and director general have Solicitudes).
  'gruposVida.misSolicitudes': (h) =>
    (h.gruposVida?.lidera === true || (h.roles ?? []).includes('director-etapa')) && !(h.roles ?? []).some((rol) => ROLES_DIRECCION.includes(rol)),
  // The reportes (odd/tasks/recesos-y-temporadas.md T6): director de etapa and above by role, or the Dirección de GdV
  // without one (lib/navegacion/acceso.ts, resolverDireccionGruposVida).
  'gruposVida.reportes': (h) => (h.roles ?? []).some((rol) => ROLES_DIRECCION_ETAPA.includes(rol)) || h.gruposVida?.direccion === true,
  // The Talleres section of Pendientes, as the Talleres submenu showed its item (components/talleres/nav-submenu.tsx):
  // the kill switch off and the item's capability (talleres_crecimiento.metrics.read). Only the menu entry and the
  // section switch read it: the route is open and its page decides (odd/tasks/talleres-rol.md L9).
  'talleres.pendientes': (h) =>
    !!h.platformSession &&
    !getTalleresFlags().killSwitch &&
    getTalleresNavItems(
      h.platformSession.capabilities.map((c) => c.key),
      { isEnabled: true },
    ).some((item) => item.id === 'talleres_pendientes'),
  misHijos: (h) => h.misHijos === true,
}

/** Whether the credentials pass the rule: its roles and capabilities (canAccess) and, if any, one of its named facts. */
export function permiteRegla(regla: ReglaAcceso, credenciales: CredencialesNavegacion & Partial<HechosAcceso>): boolean {
  if (!canAccess(regla, credenciales)) return false
  return !regla.acceso || regla.acceso.some((clave) => CLAVES_ACCESO[clave](credenciales))
}

/** Whether the credentials open `ruta`: its rule (reglaDeRuta) passes. A route with no rule is a no. */
export function permiteRuta(ruta: string, credenciales: CredencialesNavegacion & Partial<HechosAcceso>): boolean {
  const regla = reglaDeRuta(ruta)
  return regla !== null && permiteRegla(regla, credenciales)
}

/** The registry entries in these sections, in registry order. */
export function entradasDeSecciones(...secciones: SeccionNavegacion[]): EntradaNavegacion[] {
  return ENTRADAS_NAVEGACION.filter((entrada) => secciones.includes(entrada.seccion))
}

/**
 * Entries the credentials can see (the page rule, permiteRegla), each with only
 * the children it can see. A parent with no page of its own (no `rutas`, as
 * Configuración) leaves with its last child, and when its route is a child's
 * page the credentials cannot open, it links to its first visible child: the
 * menu shows only what opens (odd/tasks/guardian-unico.md, S6).
 */
export function filtrarVisibles<T extends SubEntradaNavegacion & { children?: SubEntradaNavegacion[] }>(
  entradas: readonly T[],
  credenciales: CredencialesNavegacion & Partial<HechosAcceso>,
): T[] {
  return entradas
    .filter((entrada) => permiteRegla(entrada, credenciales))
    .flatMap((entrada) => {
      if (!entrada.children) return [entrada]
      const children = entrada.children.filter((hija) => permiteRegla(hija, credenciales))
      if (!entrada.rutas && entrada.children.length > 0 && children.length === 0) return []
      const paginaOculta =
        !entrada.rutas &&
        entrada.children.some((hija) => hija.href === entrada.href) &&
        !children.some((hija) => hija.href === entrada.href)
      return [{ ...entrada, ...(paginaOculta ? { href: children[0].href } : {}), children }]
    })
}

/** The route is the entry or below it (a moved entry: its new home or below it). /dashboard only matches itself. */
export function esRutaActiva(pathname: string | null | undefined, href: string): boolean {
  if (!pathname) return false
  if (pathname === href) return true
  const destino = RUTAS_MOVIDAS[href] ?? href
  return pathname === destino || (destino !== '/dashboard' && pathname.startsWith(destino + '/'))
}

/** A parent is active on its own route or on any child's route. */
export function esEntradaActiva(
  pathname: string | null | undefined,
  entrada: { href: string; children?: readonly { href: string }[] },
): boolean {
  if (entrada.children?.length) {
    return pathname === entrada.href || entrada.children.some((hija) => esRutaActiva(pathname, hija.href))
  }
  return esRutaActiva(pathname, entrada.href)
}

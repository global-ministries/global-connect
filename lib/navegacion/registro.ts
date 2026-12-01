import type { ComponentType } from 'react'
import {
  BarChart3,
  Calendar,
  CalendarClock,
  CalendarRange,
  ClipboardList,
  GitMerge,
  HelpCircle,
  Home,
  House,
  Inbox,
  MapPin,
  Megaphone,
  Settings,
  ShieldAlert,
  User,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react'

import { canAccess } from '@/lib/navigation/canAccess'
import type { SeccionNavegacion } from '@/lib/navegacion/secciones'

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
 */

export type IconoNavegacion = ComponentType<{ className?: string }>

export interface SubEntradaNavegacion {
  id: string
  label: string
  href: string
  icon?: IconoNavegacion
  /** Roles that can see it. Undefined: everyone. */
  roles?: string[]
  /** Support capabilities that can see it. Undefined: everyone. */
  capabilities?: string[]
  /** One line under the label where a page lists its section's pages (components/navegacion/accesos-seccion.tsx). */
  descripcion?: string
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

export const ROLES_DIRECCION = ['admin', 'pastor', 'director-general']
const ROLES_DIRECCION_ETAPA = [...ROLES_DIRECCION, 'director-etapa']
const ROLES_ADMIN_PASTOR = ['admin', 'pastor']

export const ENTRADAS_NAVEGACION: readonly EntradaNavegacion[] = [
  // "Inicio" since the app shell (S9.1); the id and the route stay 'dashboard'.
  { id: 'dashboard', label: 'Inicio', icon: Home, href: '/dashboard', seccion: 'general' },
  {
    id: 'usuarios',
    label: 'Usuarios',
    icon: Users,
    href: '/users',
    seccion: 'administracion',
    roles: [...ROLES_DIRECCION_ETAPA, 'lider'],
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
  },
  {
    id: 'grupos-vida',
    label: 'Grupos de Vida',
    labelMovil: 'Grupos',
    icon: UserCheck,
    href: '/grupos-vida',
    seccion: 'ministerios',
    children: [
      { id: 'gv-casas', label: 'Casas Anfitrionas', href: '/grupos-vida/casas-anfitrionas', icon: House, roles: ROLES_DIRECCION_ETAPA },
      { id: 'gv-segmentos', label: 'Segmentos', href: '/grupos-vida/segmentos', icon: Users, roles: ROLES_DIRECCION_ETAPA },
      { id: 'gv-directores', label: 'Directores', href: '/grupos-vida/directores', icon: UserCog, roles: ROLES_DIRECCION },
      { id: 'gv-temporadas', label: 'Temporadas', href: '/grupos-vida/temporadas', icon: Calendar, roles: ROLES_DIRECCION },
      // The season planner (odd/tasks/planner-gdv.md T9; S10: a director de etapa plans their segments).
      { id: 'gv-planificar', label: 'Planificar temporada', href: '/grupos-vida/planificar', icon: CalendarRange, roles: ROLES_DIRECCION_ETAPA },
      { id: 'gv-mapa', label: 'Mapa', href: '/grupos-vida/mapa', icon: MapPin, roles: ROLES_DIRECCION_ETAPA },
      { id: 'gv-reportes', label: 'Reportes', href: '/grupos-vida/reportes/asistencia-semanal', icon: BarChart3, roles: ROLES_DIRECCION_ETAPA },
      // Named after the page it opens ("Salud de los Grupos"), not its URL.
      { id: 'gv-riesgo', label: 'Salud de los Grupos', href: '/grupos-vida/dashboard-riesgo', icon: ShieldAlert, roles: ROLES_DIRECCION_ETAPA },
      { id: 'gv-solicitudes', label: 'Solicitudes', href: '/grupos-vida/solicitudes', icon: ClipboardList, roles: ROLES_DIRECCION_ETAPA },
      { id: 'gv-config', label: 'Configuración', href: '/grupos-vida/configuracion', icon: Settings, roles: ROLES_ADMIN_PASTOR },
    ],
  },
  {
    id: 'configuracion-global',
    label: 'Configuración',
    icon: Settings,
    href: '/configuracion',
    seccion: 'administracion',
    roles: ROLES_DIRECCION,
    children: [
      { id: 'config-general', label: 'General', href: '/configuracion', icon: Settings, roles: ROLES_ADMIN_PASTOR },
      {
        id: 'config-soporte',
        label: 'Configuración de soporte',
        href: '/configuracion/soporte',
        icon: Settings,
        roles: ROLES_DIRECCION,
        capabilities: ['support.manage'],
      },
    ],
  },
  {
    id: 'soporte-admin',
    label: 'Cola de soporte',
    icon: Inbox,
    href: '/ayuda/admin',
    seccion: 'administracion',
    capabilities: ['support.view', 'support.reply', 'support.manage'],
  },
  { id: 'actualizaciones', label: 'Actualizaciones', icon: Megaphone, href: '/actualizaciones', seccion: 'pie' },
  { id: 'ayuda', label: 'Ayuda', icon: HelpCircle, href: '/ayuda', seccion: 'pie' },
  { id: 'perfil', label: 'Mi perfil', icon: User, href: '/perfil', seccion: 'cuenta' },
]

/** The registry entries in these sections, in registry order. */
export function entradasDeSecciones(...secciones: SeccionNavegacion[]): EntradaNavegacion[] {
  return ENTRADAS_NAVEGACION.filter((entrada) => secciones.includes(entrada.seccion))
}

/** Entries the credentials can see, each with only the children it can see. */
export function filtrarVisibles<T extends SubEntradaNavegacion & { children?: SubEntradaNavegacion[] }>(
  entradas: readonly T[],
  credenciales: CredencialesNavegacion,
): T[] {
  return entradas
    .filter((entrada) => canAccess(entrada, credenciales))
    .map((entrada) =>
      entrada.children
        ? { ...entrada, children: entrada.children.filter((hija) => canAccess(hija, credenciales)) }
        : entrada,
    )
}

/** The route is the entry or below it. /dashboard only matches itself. */
export function esRutaActiva(pathname: string | null | undefined, href: string): boolean {
  if (!pathname) return false
  return pathname === href || (href !== '/dashboard' && pathname.startsWith(href + '/'))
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

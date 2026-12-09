import { insertDpsMenuItem, type DpsMenuItem } from '@/components/dps/dps-menu-item'
import { insertEstudiantesMenuItem, type EstudiantesMenuItem } from '@/components/estudiantes/estudiantes-menu-item'
import { insertNinosMenuItem, type NinosMenuItem } from '@/components/ninos/ninos-menu-item'
import { ID_PENDIENTES, insertDreamTeamMenuItem, type DreamTeamMenuItem } from '@/components/ui/dream-team-menu-item'
import {
  seccionDePlatformNavigationViewItem,
  type PlatformNavigationViewItem,
} from '@/components/ui/platform-navigation-view-items'
import { esEntradaTalleres, insertTalleresMenuItem, type TalleresMenuItem } from '@/components/ui/talleres-menu-item'
import { insertUnoAUnoMenuItem, type UnoAUnoMenuItem } from '@/components/uno-a-uno/uno-a-uno-menu-item'
import {
  entradasDeSecciones,
  filtrarVisibles,
  type CredencialesNavegacion,
  type EntradaNavegacion,
  type HechosAcceso,
  type SubEntradaNavegacion,
} from '@/lib/navegacion/registro'
import { getTalleresFlags } from '@/lib/platform/talleres/flags'
import { groupTalleresNavItems } from '@/lib/platform/talleres/navigation'
import { getTalleresNavItems } from '@/lib/platform/talleres/route-access'
import {
  agruparPorSeccion,
  contenidoMas,
  pestanasBarraInferior,
  SECCIONES_PRINCIPALES,
} from '@/lib/navegacion/secciones'

/** One entry as the menus render it (registry, Dream Team, Niños, Estudiantes, DPS, Talleres, Mis 1 a 1 or platform). */
export type EntradaMenu = Pick<
  EntradaNavegacion,
  'id' | 'label' | 'href' | 'icon' | 'roles' | 'capabilities' | 'children' | 'seccion' | 'labelMovil' | 'hrefRaiz'
>

export interface FuentesNavegacion {
  /** Roles and capabilities, and the server-fed facts the registry rules read (Grupos de Vida, S8 of odd/tasks/guardian-unico.md). */
  credenciales: CredencialesNavegacion & Partial<HechosAcceso>
  dreamTeam: DreamTeamMenuItem | null
  ninos: NinosMenuItem | null
  /** The Estudiantes section (components/estudiantes/estudiantes-menu-item.ts); none when left out. */
  estudiantes?: EstudiantesMenuItem | null
  /** The DPS section (components/dps/dps-menu-item.ts); none when left out. */
  dps?: DpsMenuItem | null
  unoAUno: UnoAUnoMenuItem | null
  /**
   * The Talleres entry (components/ui/talleres-menu-item.ts); none when left
   * out. When present it replaces the platform Talleres item, so one shows.
   */
  talleresMenu?: TalleresMenuItem | null
  plataforma: readonly PlatformNavigationViewItem[]
  /** The Talleres pages the sidebar's TalleresNavSubmenu lists ({@link paginasTalleres}); "Más" shows them when Talleres is not a tab. */
  talleres?: readonly SubEntradaNavegacion[]
}

/**
 * The pages under the Talleres entry, as the sidebar's TalleresNavSubmenu
 * (components/talleres/nav-submenu.tsx) lists them: none with the kill switch
 * on, else by capability and in role-group order. "Mis grupos" is data-gated
 * there and the sidebar passes no counters, so it is left out here too.
 */
export function paginasTalleres(capacidades: readonly string[]): SubEntradaNavegacion[] {
  if (getTalleresFlags().killSwitch) return []
  return groupTalleresNavItems(getTalleresNavItems(capacidades, { isEnabled: true }))
    .flatMap((grupo) => grupo.items)
    .map(({ id, label, href }) => ({ id, label, href }))
}

/**
 * "Pendientes" as a phone tab of its own (odd/tasks/dream-team-pendientes-director.md,
 * T4, artboard 02): a candidate for the tab bar only, from the Dream Team
 * child the user already sees — the sidebar keeps it under Dream Team.
 */
function pestanaPendientes(dreamTeam: DreamTeamMenuItem | null): EntradaMenu[] {
  const hija = dreamTeam?.children.find((h) => h.id === ID_PENDIENTES)
  if (!dreamTeam || !hija) return []
  return [{ id: hija.id, label: hija.label, href: hija.href, icon: hija.icon ?? dreamTeam.icon, seccion: 'dream-team' }]
}

/**
 * Everything the shell renders, from the user's sources (pure; the hook is
 * components/navegacion/use-entradas-navegacion.ts):
 * - principales: the main list in its current order — "Mis 1 a 1" right after
 *   Inicio, Dream Team, Niños, Estudiantes, DPS and Talleres right after Grupos
 *   de Vida, then the platform items (without their Talleres item when Talleres
 *   has its own entry) — each filtered by the registry role rule;
 * - pie and cuenta: the footer and account links;
 * - secciones: every visible entry grouped by section (lib/navegacion/secciones.ts);
 * - pestanas and mas: the phone tab bar (where Pendientes may take a tab of
 *   its own) and the "Más" sheet (where a Talleres item carries its
 *   `talleres` pages, so it gets a block when not a tab).
 */
export function componerNavegacion({
  credenciales, dreamTeam, ninos, estudiantes = null, dps = null, unoAUno, talleresMenu = null, plataforma, talleres = [],
}: FuentesNavegacion) {
  const principales = filtrarVisibles<EntradaMenu>(
    [
      ...insertUnoAUnoMenuItem<EntradaMenu>(
        insertTalleresMenuItem<EntradaMenu>(
          insertDpsMenuItem<EntradaMenu>(
            insertEstudiantesMenuItem<EntradaMenu>(
              insertNinosMenuItem<EntradaMenu>(
                insertDreamTeamMenuItem<EntradaMenu>(entradasDeSecciones(...SECCIONES_PRINCIPALES), dreamTeam),
                ninos && { ...ninos, seccion: 'ministerios' },
              ),
              estudiantes && { ...estudiantes, seccion: 'ministerios' },
            ),
            dps && { ...dps, seccion: 'ministerios' },
          ),
          talleresMenu && { ...talleresMenu, seccion: 'ministerios' },
        ),
        unoAUno && { ...unoAUno, seccion: 'general' },
      ),
      ...plataforma
        .filter((item) => !(talleresMenu && esEntradaTalleres(item)))
        .map((item) => ({ ...item, seccion: seccionDePlatformNavigationViewItem(item) })),
    ],
    credenciales,
  )
  const pie = filtrarVisibles<EntradaMenu>(entradasDeSecciones('pie'), credenciales)
  const cuenta = filtrarVisibles<EntradaMenu>(entradasDeSecciones('cuenta'), credenciales)
  const todas = [...principales, ...pie, ...cuenta]
  const pestanas = pestanasBarraInferior([...todas, ...pestanaPendientes(dreamTeam)])

  return {
    principales,
    pie,
    cuenta,
    secciones: agruparPorSeccion(todas),
    pestanas,
    mas: contenidoMas(
      talleres.length > 0 ? todas.map((entrada) => (esEntradaTalleres(entrada) ? { ...entrada, children: [...talleres] } : entrada)) : todas,
      pestanas,
    ),
  }
}

export type NavegacionCompuesta = ReturnType<typeof componerNavegacion>

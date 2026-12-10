import { esRutaActiva, ROLES_DIRECCION } from '@/lib/navegacion/registro'

/**
 * The app shell's navigation layout (odd/tasks/sistema-diseno-v2.md, S9;
 * prototype design/app-shell): the sidebar sections, the phone tab bar
 * (4 entries + "Más") and what the "Más" sheet lists. Pure: every helper
 * takes the entries the user can already see (lib/navegacion/registro.ts,
 * composed in components/navegacion/componer-navegacion.ts) and only picks
 * or orders them, so who sees what never changes here.
 */

/**
 * general: no header (Inicio, Mis 1 a 1, Mi servicio); ministerios: Grupos de Vida, Niños,
 * Talleres, Estudiantes and the other ministry items; dream-team: the Dream
 * Team group; administracion: Usuarios, Fusionar personas, Configuración, Cola
 * de soporte and the admin platform items; pie: the footer links; cuenta: Mi perfil.
 */
export type SeccionNavegacion = 'general' | 'ministerios' | 'dream-team' | 'administracion' | 'pie' | 'cuenta'

export const ORDEN_SECCIONES: readonly SeccionNavegacion[] = [
  'general', 'ministerios', 'dream-team', 'administracion', 'pie', 'cuenta',
]

/** The sections of the main list (the sidebar body and the "Más" sections). */
export const SECCIONES_PRINCIPALES: readonly SeccionNavegacion[] = ['general', 'ministerios', 'dream-team', 'administracion']

export interface EntradaConSeccion {
  id: string
  label: string
  href: string
  seccion: SeccionNavegacion
  /** Shorter visible text in the tab bar (label stays the accessible name). */
  labelMovil?: string
  children?: readonly { id: string; label: string; href: string }[]
}

export interface GrupoSeccion<T> {
  seccion: SeccionNavegacion
  entradas: T[]
}

/** The entries by section, in ORDEN_SECCIONES, each keeping its order; empty sections are left out. */
export function agruparPorSeccion<T extends { seccion: SeccionNavegacion }>(entradas: readonly T[]): GrupoSeccion<T>[] {
  return ORDEN_SECCIONES
    .map((seccion) => ({ seccion, entradas: entradas.filter((entrada) => entrada.seccion === seccion) }))
    .filter((grupo) => grupo.entradas.length > 0)
}

export const MAX_PESTANAS = 4

// Tab priority (S9.7): Inicio, Grupos, Mi servicio (whoever has an active Dream
// Team servicio, odd/tasks/mi-servicio-dream-team.md S4), Niños (if allowed), Equipo (Dream Team
// if allowed), Pendientes (Dream Team and Talleres, with the Dream Team count,
// for whoever sees one of its sections: odd/tasks/dream-team-pendientes-director.md,
// T4; odd/tasks/talleres-rol.md S5),
// then filled with Talleres (its own entry, odd/tasks/proximo-paso.md T6, or
// the platform item) and Ayuda. `labelMovil` is the tab text when the entry
// has none (a scoped Talleres item is labelled "Talleres — <scope>").
// `hijaDe`: the tab is a page under that entry (its `children`), not an entry.
type PrioridadPestana = { es: (entrada: { id: string }) => boolean; labelMovil?: string; hijaDe?: string }

const conId = (id: string): PrioridadPestana => ({ es: (entrada) => entrada.id === id })
const INICIO = conId('dashboard')
const GRUPOS = conId('grupos-vida')
const MI_SERVICIO = conId('mi-servicio')
const NINOS = conId('ninos')
const EQUIPO = conId('dream-team')
const PENDIENTES = conId('pendientes')
const TALLERES: PrioridadPestana = {
  es: (entrada) => entrada.id === 'talleres' || entrada.id.startsWith('platform-talleres_participation-'),
  labelMovil: 'Talleres',
}
const AYUDA = conId('ayuda')
// «Salud de los Grupos», a page under Grupos de Vida.
const SALUD: PrioridadPestana = { es: (entrada) => entrada.id === 'gv-riesgo', labelMovil: 'Salud', hijaDe: 'grupos-vida' }

const PRIORIDAD_PESTANAS: readonly PrioridadPestana[] = [INICIO, GRUPOS, MI_SERVICIO, NINOS, EQUIPO, PENDIENTES, TALLERES, AYUDA]

// The director de etapa (odd/tasks/director-etapa.md S4): Inicio, Grupos, Equipo (Mi equipo) and Salud,
// then the usual fill; Talleres moves to "Más". Only for who directs an etapa and holds no wider
// direction role (admin, pastor and director general keep their tabs).
const PRIORIDAD_DIRECTOR_ETAPA: readonly PrioridadPestana[] = [INICIO, GRUPOS, EQUIPO, SALUD, MI_SERVICIO, NINOS, PENDIENTES, TALLERES, AYUDA]

const esPerfilDirectorEtapa = (roles: readonly string[]): boolean =>
  roles.includes('director-etapa') && !roles.some((rol) => ROLES_DIRECCION.includes(rol))

/**
 * `rutasCedidas`: pages under this tab that are another tab of their own (its
 * href and its entry's `rutas`); there, only that tab is current (S4: Salud
 * under Grupos, on every Salud page).
 */
export type PestanaNavegacion<T> = T & { labelMovil: string; rutasCedidas?: string[] }

/** A page under `padreId` as a tab entry: its parent's section (and icon unless it has one), no submenu. */
function hijaComoEntrada<T extends EntradaConSeccion>(entradas: readonly T[], padreId: string, es: PrioridadPestana['es']): T | undefined {
  const padre = entradas.find((entrada) => entrada.id === padreId)
  const hija = padre?.children?.find(es)
  if (!padre || !hija) return undefined
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the parent's submenu, tab text and root page are not the child's
  const { children, labelMovil, hrefRaiz, ...base } = padre as EntradaConSeccion & { hrefRaiz?: string }
  return { ...base, ...hija } as unknown as T
}

/**
 * The phone tab bar: up to MAX_PESTANAS of the visible entries, by priority
 * (the director de etapa's own when `roles` make them one). Fewer when fewer
 * qualify; the "Más" button always follows them.
 */
export function pestanasBarraInferior<T extends EntradaConSeccion>(entradas: readonly T[], roles: readonly string[] = []): PestanaNavegacion<T>[] {
  const prioridad = esPerfilDirectorEtapa(roles) ? PRIORIDAD_DIRECTOR_ETAPA : PRIORIDAD_PESTANAS
  const pestanas = prioridad
    .flatMap(({ es, labelMovil, hijaDe }) => {
      const entrada = hijaDe ? hijaComoEntrada(entradas, hijaDe, es) : entradas.find(es)
      return entrada ? [{ ...entrada, labelMovil: entrada.labelMovil ?? labelMovil ?? entrada.label }] : []
    })
    .slice(0, MAX_PESTANAS)
  return pestanas.map((pestana) => {
    const cedidas = pestanas
      .filter((otra) => (pestana.children ?? []).some((hija) => hija.id === otra.id))
      .flatMap((otra) => [otra.href, ...((otra as { rutas?: readonly string[] }).rutas ?? [])])
    return cedidas.length > 0 ? { ...pestana, rutasCedidas: cedidas } : pestana
  })
}

/**
 * A tab is active on its route, below it, on its entry's `rutas`, or on any of its children's routes, except on a
 * page another tab owns.
 */
export function esPestanaActiva(
  pathname: string | null | undefined,
  pestana: { href: string; rutas?: readonly string[]; children?: readonly { href: string }[]; rutasCedidas?: readonly string[] },
): boolean {
  if ((pestana.rutasCedidas ?? []).some((ruta) => esRutaActiva(pathname, ruta))) return false
  return (
    [pestana.href, ...(pestana.rutas ?? [])].some((ruta) => esRutaActiva(pathname, ruta)) ||
    (pestana.children ?? []).some((hija) => esRutaActiva(pathname, hija.href))
  )
}

/** A "Más" row: the entry without its submenu, linking to its own href (a group's root or first page). */
export type FilaMas<T> = Omit<T, 'children'>

/** One sub-page of a group, as the entry carries it in `children`. */
export type HijaDe<T> = T extends { children?: readonly (infer H)[] } ? H : never

/**
 * A group's block in "Más" (S10): titled with the group, listing the sub-pages
 * the sidebar shows under it. It starts with the group's own page when neither
 * a tab nor one of its children opens it.
 */
export interface BloqueMas<T> {
  grupo: FilaMas<T>
  paginas: (HijaDe<T> | FilaMas<T>)[]
}

export interface ContenidoMas<T> {
  cuenta: FilaMas<T>[]
  secciones: GrupoSeccion<FilaMas<T>>[]
  subpaginas: BloqueMas<T>[]
  pie: FilaMas<T>[]
}

// Tabs whose root page lists the group's own pages (S10): the Equipo tab
// (/dream-team, AccesosSeccion), Niños and Talleres. Dream Team gets a block
// only when Mi servicio leaves Equipo without a tab
// (odd/tasks/mi-servicio-dream-team.md, S4).
function raizListaSusPaginas(entrada: { id: string }): boolean {
  return entrada.id === 'dream-team' || entrada.id === 'ninos' || entrada.id === 'talleres' || entrada.id.startsWith('platform-talleres_')
}

/**
 * The "Más" sheet (S9.6, S9.8, S10): the account link, then every visible
 * entry the tabs do not already open, by section and without submenus, then
 * a block per group with its sub-pages, then the footer links. An entry counts
 * as covered when a tab has its id or its page. A group gets a block — and
 * leaves its section — when it has visible sub-pages, unless it is a tab whose
 * root page lists them (Equipo, Niños, Talleres).
 */
export function contenidoMas<T extends EntradaConSeccion>(
  entradas: readonly T[],
  pestanas: readonly { id: string; href: string }[],
): ContenidoMas<T> {
  const ids = new Set(pestanas.map((pestana) => pestana.id))
  const hrefs = new Set(pestanas.map((pestana) => pestana.href))
  const esPestana = (entrada: { id: string; href: string }) => ids.has(entrada.id) || hrefs.has(entrada.href)
  // A sub-page that is a tab of its own (the director de etapa's Salud) is not listed again.
  const hijasDe = (entrada: T) => [...(entrada.children ?? [])].filter((hija) => !ids.has(hija.id)) as HijaDe<T>[]
  // In the sidebar's section order.
  const conBloque = agruparPorSeccion(
    entradas.filter(
      (entrada) =>
        SECCIONES_PRINCIPALES.includes(entrada.seccion) &&
        hijasDe(entrada).length > 0 &&
        !(esPestana(entrada) && raizListaSusPaginas(entrada)),
    ),
  ).flatMap((grupo) => grupo.entradas)
  const filas = entradas
    .filter((entrada) => !esPestana(entrada) && !conBloque.includes(entrada))
    .map(sinSubmenu)
  return {
    cuenta: filas.filter((fila) => fila.seccion === 'cuenta'),
    secciones: agruparPorSeccion(filas.filter((fila) => SECCIONES_PRINCIPALES.includes(fila.seccion))),
    subpaginas: conBloque.map((entrada) => {
      const hijas = hijasDe(entrada)
      const cubierta = esPestana(entrada) || hijas.some((hija) => (hija as { href: string }).href === entrada.href)
      return { grupo: sinSubmenu(entrada), paginas: cubierta ? hijas : [sinSubmenu(entrada), ...hijas] }
    }),
    pie: filas.filter((fila) => fila.seccion === 'pie'),
  }
}

/** Every row "Más" lists, in order (account, sections, blocks, footer). */
export function filasDeMas<T>(mas: ContenidoMas<T>): (FilaMas<T> | HijaDe<T>)[] {
  return [
    ...mas.cuenta,
    ...mas.secciones.flatMap((grupo) => grupo.entradas),
    ...mas.subpaginas.flatMap((bloque) => bloque.paginas),
    ...mas.pie,
  ]
}

function sinSubmenu<T extends { children?: unknown }>(entrada: T): FilaMas<T> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropping the submenu on purpose
  const { children, ...fila } = entrada
  return fila
}

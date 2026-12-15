/**
 * «Próximos cumpleaños» of the home (odd/tasks/home-por-rol.md T7, S12; T8,
 * S14a; odd/tasks/gdv-lider-miembro.md T3, S4, S6). Two sources, merged into
 * one section by unirCumpleanos:
 * - cumpleanosDelTablero: the birthdays of the next 14 days that
 *   obtener_datos_dashboard already returns, read from the list of the role
 *   it answered as (it decides the scope): the leader's groups, the directora
 *   de etapa's groups, the director general's visible groups, or the whole
 *   campus for admin and pastor. No tablero (it failed) or another role: none.
 * - cargarCumpleanosGrupos: the people of the person's Grupos de Vida, current
 *   and past, the next DIAS_CUMPLEANOS days, from
 *   proximos_cumpleanos_mis_personas: it answers from auth.uid() with the date
 *   of their next birthday, never the birth year, the tipo and whether the
 *   group is current (past groups: who overlapped in time; Miembro or Colíder
 *   the last two temporadas, Líder no limit), whatever groups are asked for.
 *   The same RPC adds the students of the person's Estudiantes groups (or of
 *   the groups they lead or oversee) and the volunteers of their Dream Team
 *   equipos (or of the area they direct or coordinate), each by tipo
 *   (odd/tasks/ninos-estudiantes-rol.md T3, S6).
 */
import { datos, type PedidoGruposMiembro } from './cargar-grupos-miembro'
import { intentar } from './intentar'
import type { ClienteInicio } from './cargar-hechos'

/** Where the person comes from. */
export type TipoCumpleanos = 'grupo_vida' | 'estudiante' | 'voluntario'

export type Cumpleanos = {
  id: string
  nombre: string
  /** YYYY-MM-DD of the next birthday. */
  fecha: string
  /** The group (Grupo de Vida or Estudiantes) or the Dream Team equipo, when known; null when the list mixes several. */
  contexto: string | null
  /** null for the scope lists of directors, admin and pastor (no label). */
  tipo: TipoCumpleanos | null
  /** False when the person comes from a past group. */
  actual: boolean
}

// In this order a person who comes by several tipos keeps the first (cargarCumpleanosGrupos).
const ETIQUETAS: Record<TipoCumpleanos, string> = { grupo_vida: 'Grupo de Vida', estudiante: 'Estudiante', voluntario: 'Voluntario' }

const TIPOS = Object.keys(ETIQUETAS) as TipoCumpleanos[]

const esTipo = (v: unknown): v is TipoCumpleanos => typeof v === 'string' && Object.hasOwn(ETIQUETAS, v)

/** «Grupo de Vida», «Estudiante», «Voluntario»; «Grupo de Vida · anterior» for a past group; null without tipo. */
export function etiquetaCumpleanos(c: Cumpleanos): string | null {
  if (!esTipo(c.tipo)) return null
  const etiqueta = ETIQUETAS[c.tipo]
  return c.actual ? etiqueta : `${etiqueta} · anterior`
}

const LISTA_POR_ROL: Record<string, string> = {
  lider: 'proximos_cumpleanos_grupo',
  'director-etapa': 'proximos_cumpleanos_alcance',
  'director-general': 'proximos_cumpleanos',
  admin: 'proximos_cumpleanos',
  pastor: 'proximos_cumpleanos',
}

const DIAS_CUMPLEANOS = 30

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

const objeto = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

const filas = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.map(objeto).filter((f): f is Record<string, unknown> => f !== null) : []

const porFecha = (a: Cumpleanos, b: Cumpleanos): number => a.fecha.localeCompare(b.fecha) || a.nombre.localeCompare(b.nombre, 'es')

/** `contexto` (the group the leader leads) is used only for the leader's list, the only one of their Grupo de Vida. */
export function cumpleanosDelTablero(tablero: { rol: string; widgets: Record<string, unknown> } | null, contexto: string | null): Cumpleanos[] {
  const lista = tablero ? LISTA_POR_ROL[tablero.rol] : undefined
  const filasTablero = lista ? tablero?.widgets[lista] : null
  if (!Array.isArray(filasTablero)) return []
  const esLider = tablero?.rol === 'lider'
  const deGrupo = esLider ? contexto : null
  const tipo: TipoCumpleanos | null = esLider ? 'grupo_vida' : null
  return filasTablero
    .flatMap((f: Record<string, unknown> | null): Cumpleanos[] => {
      if (typeof f !== 'object' || f === null) return []
      const id = texto(f.id)
      const nombre = texto(f.nombre_completo)
      const fecha = texto(f.proximo)?.slice(0, 10)
      return id && nombre && fecha ? [{ id, nombre, fecha, contexto: deGrupo, tipo, actual: true }] : []
    })
    .sort(porFecha)
}

/**
 * Birthdays of the next DIAS_CUMPLEANOS days (today included) of the people of
 * the person's Grupos de Vida, current and past, without the person.
 * `pedido.grupos` does not limit it: a person with no current group, with
 * only past groups, or who leads, has them too. Each person once, as current
 * when they are in both; among the current, Grupo de Vida, then estudiante,
 * then voluntario (the RPC returns one row per person and tipo). When the RPC
 * fails the list is empty.
 */
export async function cargarCumpleanosGrupos(supabase: ClienteInicio, pedido: PedidoGruposMiembro): Promise<Cumpleanos[]> {
  const respuesta = await intentar(
    'proximos_cumpleanos_mis_personas',
    async () => filas(await datos(supabase.rpc('proximos_cumpleanos_mis_personas', { p_dias: DIAS_CUMPLEANOS }))),
    [],
  )

  const lista = respuesta.flatMap((f): Cumpleanos[] => {
    const id = texto(f.usuario_id)
    const nombre = [texto(f.nombre), texto(f.apellido)].filter(Boolean).join(' ')
    const fecha = texto(f.proxima)?.slice(0, 10)
    if (!id || id === pedido.usuarioId || !nombre || !fecha) return []
    return [{ id, nombre, fecha, contexto: texto(f.contexto), tipo: esTipo(f.tipo) ? f.tipo : null, actual: f.actual !== false }]
  })
  return unirCumpleanos(...TIPOS.map((t) => lista.filter((c) => c.tipo === t)), lista.filter((c) => c.tipo === null))
}

/**
 * One list from several sources: each person once, sorted by date and name.
 * A person who is current somewhere is kept as current; otherwise the first
 * source wins.
 */
export function unirCumpleanos(...listas: readonly (readonly Cumpleanos[])[]): Cumpleanos[] {
  const personas = new Map<string, Cumpleanos>()
  for (const c of listas.flat()) {
    const anterior = personas.get(c.id)
    if (!anterior || (!anterior.actual && c.actual)) personas.set(c.id, c)
  }
  return [...personas.values()].sort(porFecha)
}

/**
 * A person's own Grupos de Vida (odd/tasks/guardian-unico.md, S8): whoever
 * does not lead or direct sees "Grupos de Vida" only when they belong or
 * belonged to a group, and its page shows their current group and, apart,
 * the groups they were in before as their history.
 *
 * Pure and client-safe: the menu reads AccesoGruposVida; the rows are read on
 * the server (cargarMisGruposVida, lib/navegacion/acceso.ts).
 */

/** Who directs Grupos de Vida by role: a real leader whatever groups they are in (odd/tasks/gdv-lider-miembro.md, S1). */
export const ROLES_DIRECCION_GRUPOS_VIDA = ['admin', 'pastor', 'director-general', 'director-etapa']

/** Who leads or directs Grupos de Vida by role: they keep the list page and its entry whatever groups they are in. */
export const ROLES_LIDERAZGO_GRUPOS_VIDA = [...ROLES_DIRECCION_GRUPOS_VIDA, 'lider']

/** The facts the menu and the guard read from the person's own grupo_miembros rows. */
export interface AccesoGruposVida {
  /** A row in a group not deleted, current or past. */
  pertenece: boolean
  /**
   * Líder of a current group (esLiderDeGrupoActual; the Colíder stays
   * read-only): with a direction role, a real leader (gdv-lider-miembro S1).
   * Absent reads as no.
   */
  lidera?: boolean
  /**
   * Directs the Grupos de Vida root without a direction role, the Dirección de GdV of the copiloto
   * (gdv_dirige_grupos_vida; odd/tasks/recesos-y-temporadas.md T6): opens the reportes. Only asked with a Dream
   * Team direction capability; absent reads as no.
   */
  direccion?: boolean
}

export const SIN_ACCESO_GRUPOS_VIDA: AccesoGruposVida = { pertenece: false, lidera: false }

/** One of the person's groups as their page lists it. Dates are YYYY-MM-DD. */
export interface MiGrupoVida {
  id: string
  nombre: string
  /** Their role in it: Miembro, Colíder or Líder. */
  rol: string
  temporada: string | null
  temporadaInicio: string | null
  temporadaFin: string | null
  /** When they joined (fecha_asignacion). */
  desde: string | null
  /** When they left (fecha_salida), if recorded. */
  hasta: string | null
  /** False for the history: see aMisGruposVida. */
  actual: boolean
}

export function tieneRolLiderazgoGruposVida(roles: readonly string[]): boolean {
  return roles.some((rol) => ROLES_LIDERAZGO_GRUPOS_VIDA.includes(rol))
}

export function tieneRolDireccionGruposVida(roles: readonly string[]): boolean {
  return roles.some((rol) => ROLES_DIRECCION_GRUPOS_VIDA.includes(rol))
}

/** Líder or Colíder of a current group: keeps today's list (a Colíder reads it). */
export function lideraGrupoActual(grupos: readonly MiGrupoVida[]): boolean {
  return grupos.some((grupo) => grupo.actual && (grupo.rol === 'Líder' || grupo.rol === 'Colíder'))
}

/** Líder of a current group, a real leader (gdv-lider-miembro S1); the Colíder stays read-only (decision D1). */
export function esLiderDeGrupoActual(grupos: readonly MiGrupoVida[]): boolean {
  return grupos.some((grupo) => grupo.actual && grupo.rol === 'Líder')
}

type Registro = Record<string, unknown>

const registro = (valor: unknown): Registro | null => {
  const uno = Array.isArray(valor) ? valor[0] : valor
  return uno && typeof uno === 'object' ? (uno as Registro) : null
}
const texto = (valor: unknown): string | null => (typeof valor === 'string' && valor !== '' ? valor : null)
const fecha = (valor: unknown): string | null => texto(valor)?.slice(0, 10) ?? null

/**
 * The person's grupo_miembros rows (with their group and its temporada) as
 * their groups. Groups deleted (eliminado) or that RLS does not return are
 * left out. A row is history when it has a leaving date, its estado is not
 * 'activo' (null reads as activo, as the rest of the schema), its group is
 * inactive or its temporada ended before `hoy`; any other is current. Current
 * ones come first by name, then the history, most recent first.
 */
export function aMisGruposVida(filas: unknown, hoy: string): MiGrupoVida[] {
  if (!Array.isArray(filas)) return []
  const grupos = filas.flatMap((fila): MiGrupoVida[] => {
    const miembro = registro(fila)
    const grupo = registro(miembro?.grupo)
    const id = texto(grupo?.id)
    if (!miembro || !grupo || !id || grupo.eliminado === true) return []
    const temporada = registro(grupo.temporada)
    const temporadaFin = fecha(temporada?.fecha_fin)
    const hasta = fecha(miembro.fecha_salida)
    const anterior =
      hasta !== null ||
      (texto(miembro.estado) ?? 'activo') !== 'activo' ||
      grupo.activo !== true ||
      (temporadaFin !== null && temporadaFin < hoy)
    return [
      {
        id,
        nombre: texto(grupo.nombre) ?? 'Grupo sin nombre',
        rol: texto(miembro.rol) ?? 'Miembro',
        temporada: texto(temporada?.nombre),
        temporadaInicio: fecha(temporada?.fecha_inicio),
        temporadaFin,
        desde: fecha(miembro.fecha_asignacion),
        hasta,
        actual: !anterior,
      },
    ]
  })
  const reciente = (g: MiGrupoVida) => g.hasta ?? g.temporadaFin ?? g.desde ?? ''
  return [
    ...grupos.filter((g) => g.actual).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    ...grupos.filter((g) => !g.actual).sort((a, b) => reciente(b).localeCompare(reciente(a))),
  ]
}

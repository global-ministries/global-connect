/**
 * Interés en Grupo de Vida (odd/tasks/recien-llegados.md T3, T4; S1, S3, S4):
 * readers of the RPCs of supabase/migrations/20261208370000_interes_grupo_vida.sql
 * and the funnel status of one interested person. Pure and client-safe.
 *
 *   interes_grupo_vida_mio()      → the caller's open interest (Explorar tile).
 *   interes_grupo_vida_listado()  → dirección's list (admin, pastor, director general).
 *   interes_grupo_vida_metrica()  → the funnel counts, totals and by week (also a
 *                                   director de etapa, counts only).
 */

/** The enum_dia_semana names interes_grupo_vida_registrar accepts, Monday first. */
export const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const
export type DiaSemana = (typeof DIAS_SEMANA)[number]

/** interes_grupo_vida.zona: at most 80 characters after trim. */
export const MAX_ZONA = 80

export type EstadoInteresGrupoVida = 'abierto' | 'ubicado' | 'descartado'

export interface InteresGrupoVidaMio {
  readonly id: string
  readonly diaPreferido: DiaSemana | null
  readonly zona: string | null
  readonly estado: EstadoInteresGrupoVida
  readonly creadoAt: string
}

export interface InteresadoGrupoVida {
  readonly id: string
  readonly usuarioId: string
  readonly nombre: string
  readonly apellido: string
  readonly telefono: string | null
  readonly email: string | null
  readonly diaPreferido: DiaSemana | null
  readonly zona: string | null
  readonly campusId: string | null
  readonly creadoAt: string
  readonly estado: EstadoInteresGrupoVida
  /** An approved Corto Plazo inscripción within 12 weeks of the interest (S4). */
  readonly inicioCortoPlazo: boolean
  /** Assigned to a Grupo de Vida within those 12 weeks. */
  readonly entroGrupoVida: boolean
}

export interface ConteoEmbudo {
  readonly interesados: number
  readonly iniciaronCortoPlazo: number
  readonly entraronGrupoVida: number
  readonly sinAccion: number
}

export interface MetricaEmbudo {
  readonly totales: ConteoEmbudo
  /** Newest week first; `semana` is its Monday, YYYY-MM-DD. */
  readonly porSemana: readonly (ConteoEmbudo & { readonly semana: string })[]
}

/** Where one person is in the funnel: a Grupo de Vida wins over Corto Plazo. */
export type EstadoEmbudo = 'grupo-vida' | 'corto-plazo' | 'sin-accion'

type Registro = Record<string, unknown>

const objeto = (v: unknown): Registro | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Registro) : null)
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const entero = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)
const ESTADOS: readonly string[] = ['abierto', 'ubicado', 'descartado']
const estado = (v: unknown): EstadoInteresGrupoVida | null => (typeof v === 'string' && ESTADOS.includes(v) ? (v as EstadoInteresGrupoVida) : null)
const dia = (v: unknown): DiaSemana | null => ((DIAS_SEMANA as readonly unknown[]).includes(v) ? (v as DiaSemana) : null)

export function leerInteresGrupoVidaMio(raw: unknown): InteresGrupoVidaMio | null {
  const f = objeto(raw)
  const id = texto(f?.id)
  const e = estado(f?.estado)
  const creadoAt = texto(f?.created_at)
  if (!f || !id || !e || !creadoAt) return null
  return { id, diaPreferido: dia(f.dia_preferido), zona: texto(f.zona), estado: e, creadoAt }
}

function leerInteresado(raw: unknown): InteresadoGrupoVida | null {
  const f = objeto(raw)
  const id = texto(f?.id)
  const usuarioId = texto(f?.usuario_id)
  const e = estado(f?.estado)
  const creadoAt = texto(f?.created_at)
  if (!f || !id || !usuarioId || !e || !creadoAt) return null
  return {
    id,
    usuarioId,
    nombre: texto(f.nombre) ?? '',
    apellido: texto(f.apellido) ?? '',
    telefono: texto(f.telefono),
    email: texto(f.email),
    diaPreferido: dia(f.dia_preferido),
    zona: texto(f.zona),
    campusId: texto(f.campus_id),
    creadoAt,
    estado: e,
    inicioCortoPlazo: f.inicio_corto_plazo === true,
    entroGrupoVida: f.entro_grupo_vida === true,
  }
}

export function leerListadoInteresGrupoVida(raw: unknown): InteresadoGrupoVida[] {
  return Array.isArray(raw) ? raw.map(leerInteresado).filter((f): f is InteresadoGrupoVida => f !== null) : []
}

function leerConteo(raw: unknown): ConteoEmbudo | null {
  const f = objeto(raw)
  const interesados = entero(f?.interesados)
  const iniciaronCortoPlazo = entero(f?.iniciaron_corto_plazo)
  const entraronGrupoVida = entero(f?.entraron_grupo_vida)
  const sinAccion = entero(f?.sin_accion)
  if (interesados === null || iniciaronCortoPlazo === null || entraronGrupoVida === null || sinAccion === null) return null
  return { interesados, iniciaronCortoPlazo, entraronGrupoVida, sinAccion }
}

export function leerMetricaEmbudo(raw: unknown): MetricaEmbudo | null {
  const f = objeto(raw)
  const totales = leerConteo(f?.totales)
  if (!f || !totales || !Array.isArray(f.por_semana)) return null
  const porSemana = f.por_semana.flatMap((s: unknown) => {
    const semana = texto(objeto(s)?.semana)
    const conteo = leerConteo(s)
    return semana && conteo ? [{ semana: semana.slice(0, 10), ...conteo }] : []
  })
  return { totales, porSemana }
}

export function estadoEmbudo(i: Pick<InteresadoGrupoVida, 'inicioCortoPlazo' | 'entroGrupoVida'>): EstadoEmbudo {
  if (i.entroGrupoVida) return 'grupo-vida'
  if (i.inicioCortoPlazo) return 'corto-plazo'
  return 'sin-accion'
}

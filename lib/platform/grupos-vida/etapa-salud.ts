/**
 * The health of the director de etapa's groups for the home
 * (odd/tasks/director-etapa.md T2, S1, S5): the typed read of
 * gdv_etapa_salud() (20261208320000, L3) with the session client. The RPC
 * answers only for the groups linked to the caller as director de etapa.
 *
 * Only group ids and names and counts survive the parse: the RPC has no
 * person's name. No visitors: Grupos de Vida are closed groups (L4), so the
 * visitor counts are neither read nor typed.
 */

/** One running group of the director's etapas. */
export type GrupoSaludEtapa = {
  grupoId: string
  nombre: string | null
  /** Attendance % of the last complete week; null without marks. */
  porcentaje: number | null
  /** Last complete week below 50% (UMBRAL_RIESGO). */
  bajaAsistencia: boolean
  /** Consecutive weeks without report, counted back from the last complete week. */
  semanasSinReporte: number
}

export type SaludEtapa = {
  grupos: GrupoSaludEtapa[]
  totales: {
    grupos: number
    conBajaAsistencia: number
    /** Groups without report in the last complete week. */
    sinReporte: number
    /** Current members who joined in the last 7 days. */
    nuevosSemana: number
  }
}

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
/** A count: a non-negative integer, else 0. */
const conteo = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const porcentaje = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** null when the payload has no totales (unknown, not «no groups»). */
export function parseSaludEtapa(data: unknown): SaludEtapa | null {
  if (!esObjeto(data) || !esObjeto(data.totales)) return null
  const t = data.totales
  const grupos = (Array.isArray(data.grupos) ? data.grupos.filter(esObjeto) : []).flatMap((g): GrupoSaludEtapa[] => {
    const grupoId = texto(g.grupo_id)
    if (!grupoId) return []
    // Most recent week first (k = 1 is the last complete week).
    const ultima = Array.isArray(g.asistencia) && esObjeto(g.asistencia[0]) ? g.asistencia[0] : null
    return [
      {
        grupoId,
        nombre: texto(g.nombre),
        porcentaje: porcentaje(ultima?.porcentaje),
        bajaAsistencia: g.baja_asistencia === true,
        semanasSinReporte: conteo(g.semanas_sin_reporte),
      },
    ]
  })
  return {
    grupos,
    totales: {
      grupos: conteo(t.grupos),
      conBajaAsistencia: conteo(t.con_baja_asistencia),
      sinReporte: conteo(t.sin_reporte),
      nuevosSemana: conteo(t.nuevos_semana),
    },
  }
}

type Respuesta = { data: unknown; error: { message?: string } | null }
type ClienteSalud = { rpc: (fn: 'gdv_etapa_salud') => PromiseLike<Respuesta> }

/** The caller's groups' health; throws on an RPC error so the home's `intentar` logs and degrades it. */
export async function leerSaludEtapa(supabase: ClienteSalud): Promise<SaludEtapa | null> {
  const { data, error } = await supabase.rpc('gdv_etapa_salud')
  if (error) throw new Error(error.message ?? 'error de Supabase')
  return parseSaludEtapa(data)
}

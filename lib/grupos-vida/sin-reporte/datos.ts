/**
 * «Grupos sin reporte» (odd/tasks/recesos-y-temporadas.md T6, S6): reader of
 * gdv_grupos_sin_reporte (supabase/migrations/20261208490000_gdv_grupos_sin_reporte.sql).
 * Pure and client-safe. The scoped active groups that did not report the last
 * complete week, each with its leaders (a management list: names and phones
 * for who directs them), its last report and how many of the window's weeks
 * it ran without a report.
 */
import { conteo, fecha, objeto } from '@/lib/copiloto/datos'

export const RUTA_GRUPOS_SIN_REPORTE = '/grupos-vida/reportes/sin-reporte'

/** Weeks the page reads: «N de las últimas 4». */
export const SEMANAS_SIN_REPORTE = 4

export type LiderSinReporte = { readonly id: string; readonly nombre: string; readonly telefono: string | null }

export type GrupoSinReporte = {
  readonly id: string
  readonly nombre: string
  readonly segmento: string | null
  readonly campus: string | null
  readonly lideres: readonly LiderSinReporte[]
  /** Date of its latest report (a meeting with marks or «no hubo reunión»); null: never. */
  readonly ultimoReporte: string | null
  /** Weeks of the window it ran without a report… */
  readonly semanasSinReporte: number
  /** …of the weeks of the window it ran (fewer than the window for a group that started inside it). */
  readonly semanasActivo: number
}

export type GruposSinReporte = {
  /** Monday of the last complete week. */
  readonly semana: string | null
  readonly grupos: readonly GrupoSinReporte[]
}

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

function leerLider(v: unknown): LiderSinReporte | null {
  const f = objeto(v)
  const id = texto(f?.id)
  const nombre = texto(f?.nombre)
  return f && id && nombre ? { id, nombre, telefono: texto(f.telefono) } : null
}

function leerGrupo(v: unknown): GrupoSinReporte | null {
  const f = objeto(v)
  const id = texto(f?.grupo_id)
  const nombre = texto(f?.nombre)
  const semanasSinReporte = conteo(f?.semanas_sin_reporte)
  const semanasActivo = conteo(f?.semanas_activo)
  if (!f || !id || !nombre || semanasSinReporte === null || semanasActivo === null) return null
  return {
    id,
    nombre,
    segmento: texto(f.segmento),
    campus: texto(f.campus),
    lideres: (Array.isArray(f.lideres) ? f.lideres : []).map(leerLider).filter((l): l is LiderSinReporte => l !== null),
    ultimoReporte: fecha(f.ultimo_reporte),
    semanasSinReporte,
    semanasActivo,
  }
}

/** The RPC's payload; null without the list (the page shows its error, never «todos reportaron» by mistake). */
export function leerGruposSinReporte(raw: unknown): GruposSinReporte | null {
  const p = objeto(raw)
  if (!p || !Array.isArray(p.grupos)) return null
  return {
    semana: fecha(p.semana),
    grupos: p.grupos.map(leerGrupo).filter((g): g is GrupoSinReporte => g !== null),
  }
}

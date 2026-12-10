/**
 * Talleres on the home (odd/tasks/talleres-rol.md T3, T4, S1-S4): the typed
 * reads of talleres_mis_talleres_inicio() (20261208300000, L4),
 * talleres_mi_liderazgo_resumen() and talleres_pendientes_resumen()
 * (20261208290000, L5), with the session client, and the per-request count
 * of the person's taller groups that «Mis grupos» and the leader's home
 * block are gated on.
 *
 * Only taller, edición and grupo names and ids, dates and counts survive the
 * parse: never a person's name. Any error is empty, never a throw, so the
 * home degrades instead of breaking.
 */
import { cache } from 'react'

import { intentar } from '@/lib/inicio/cargar-grupos-miembro'
import { loadMisGruposCount } from '@/lib/platform/talleres/catalogo'
import type { OperacionalContext } from '@/lib/platform/talleres/operacional'
import { createSupabaseServerClientOrNull } from '@/lib/supabase/server'

/** One of the caller's talleres in progress (S1). */
export type MiTallerEnCurso = {
  inscripcionId: string
  taller: string | null
  edicion: string | null
  /** The inscripción's: pendiente or aprobado. */
  estado: string | null
  grupo: string | null
  /** YYYY-MM-DD; null without grupo or programada clase. */
  proximaClase: string | null
  /** HH:MM; null without próxima clase. */
  hora: string | null
}

/** A certificate issued in the last 30 days (L3: «certificado nuevo»). */
export type CertificadoNuevoTaller = { id: string; taller: string | null; fecha: string | null }

export type MisTalleresInicio = { talleres: MiTallerEnCurso[]; certificados: CertificadoNuevoTaller[] }

/** An active taller grupo the caller leads (S2): counts only. */
export type GrupoLideradoTaller = {
  grupoId: string
  grupo: string | null
  taller: string | null
  tallerSlug: string | null
  edicionId: string | null
  edicion: string | null
  /** YYYY-MM-DD. */
  proximaClase: string | null
  participantes: number
  /** Past clases still open (L5: today's clase is the próxima, not pending). */
  asistenciasPendientes: number
  /** 1 when the latest reporte is borrador or reabierto (L3). */
  reportesSinFirmar: number
}

/** Coordination's pending counts in the caller's tree scope (S3). */
export type PendientesTalleresInicio = {
  inscripcionesPorAprobar: number
  retirosPendientes: number
  aprobadosSinGrupo: number
  edicionesAbiertas: number
  reportesPorRevisar: number
}

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
/** A count: a non-negative integer, else 0. */
const conteo = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const objetos = (v: unknown): Objeto[] => (Array.isArray(v) ? v.filter(esObjeto) : [])
/** The YYYY-MM-DD of a date or timestamp. */
const fecha = (v: unknown): string | null => {
  const t = texto(v)
  return t && /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null
}

export function parseMisTalleresInicio(data: unknown): MisTalleresInicio {
  if (!esObjeto(data)) return { talleres: [], certificados: [] }
  return {
    talleres: objetos(data.talleres).flatMap((f) => {
      const inscripcionId = texto(f.inscripcion_id)
      if (!inscripcionId) return []
      return [
        {
          inscripcionId,
          taller: texto(f.taller),
          edicion: texto(f.edicion),
          estado: texto(f.estado),
          grupo: texto(f.grupo),
          proximaClase: fecha(f.proxima_clase),
          hora: texto(f.hora),
        },
      ]
    }),
    certificados: objetos(data.certificados).flatMap((f) => {
      const id = texto(f.id)
      return id ? [{ id, taller: texto(f.taller), fecha: fecha(f.fecha) }] : []
    }),
  }
}

export function parseLiderazgoTalleres(data: unknown): GrupoLideradoTaller[] {
  return objetos(data).flatMap((f) => {
    const grupoId = texto(f.grupo_id)
    if (!grupoId) return []
    return [
      {
        grupoId,
        grupo: texto(f.grupo_nombre),
        taller: texto(f.taller_nombre),
        tallerSlug: texto(f.taller_slug),
        edicionId: texto(f.edicion_id),
        edicion: texto(f.edicion_nombre),
        proximaClase: fecha(f.proxima_clase),
        participantes: conteo(f.participantes),
        asistenciasPendientes: conteo(f.asistencias_pendientes),
        reportesSinFirmar: conteo(f.reportes_sin_firmar),
      },
    ]
  })
}

/** null is no capability ('{}'). */
export function parsePendientesTalleres(data: unknown): PendientesTalleresInicio | null {
  if (!esObjeto(data) || Object.keys(data).length === 0) return null
  return {
    inscripcionesPorAprobar: conteo(data.inscripciones_por_aprobar),
    retirosPendientes: conteo(data.retiros_pendientes),
    aprobadosSinGrupo: conteo(data.aprobados_sin_grupo),
    edicionesAbiertas: conteo(data.ediciones_abiertas),
    reportesPorRevisar: conteo(data.reportes_por_revisar),
  }
}

type Respuesta = { data: unknown; error: unknown }
type ClienteRpc<F extends string> = { rpc: (fn: F) => PromiseLike<Respuesta> }

async function leer<F extends string, T>(supabase: ClienteRpc<F>, fn: F, parse: (data: unknown) => T, vacio: T): Promise<T> {
  try {
    const { data, error } = await supabase.rpc(fn)
    if (error) {
      const e = error as { code?: string; message?: string }
      console.error(`${fn}:`, e.code ?? e.message ?? 'sin código')
      return vacio
    }
    return parse(data)
  } catch (error) {
    console.error(`${fn}:`, error instanceof Error ? error.message : error)
    return vacio
  }
}

/** The caller's talleres in progress and new certificates; empty on any error. */
export const leerMisTalleresInicio = (supabase: ClienteRpc<'talleres_mis_talleres_inicio'>): Promise<MisTalleresInicio> =>
  leer(supabase, 'talleres_mis_talleres_inicio', parseMisTalleresInicio, { talleres: [], certificados: [] })

/** The grupos the caller leads; [] on any error. */
export const leerLiderazgoTalleres = (supabase: ClienteRpc<'talleres_mi_liderazgo_resumen'>): Promise<GrupoLideradoTaller[]> =>
  leer(supabase, 'talleres_mi_liderazgo_resumen', parseLiderazgoTalleres, [])

/** Coordination's counts; null without the capability or on any error. */
export const leerPendientesTalleres = (supabase: ClienteRpc<'talleres_pendientes_resumen'>): Promise<PendientesTalleresInicio | null> =>
  leer(supabase, 'talleres_pendientes_resumen', parsePendientesTalleres, null)

/**
 * How many active taller grupos the person is in as líder or voluntario
 * (loadMisGruposCount, the sidebar's «Mis grupos» rule), read once per
 * request: the (auth) layout and the home share it. Bounded by the home's
 * time limit (intentar), so a slow count never stalls a page. 0 without a
 * person or a client; on any error or time-out, logged and 0.
 */
export const contarMisGruposTalleres = cache(async (personaId: string | null): Promise<number> => {
  if (!personaId) return 0
  return intentar(
    'grupos de talleres (Mis grupos)',
    async () => {
      const supabase = await createSupabaseServerClientOrNull()
      return supabase ? loadMisGruposCount({ supabase, personaId } as OperacionalContext) : 0
    },
    0,
  )
})

/**
 * Readers of the copiloto RPCs (odd/tasks/copiloto.md T3, T4; payloads in
 * supabase/migrations/20261208410000_copiloto_resumenes.sql). Pure and
 * client-safe. Counts and dates only, never a name (S3): every type below is
 * numbers, ISO dates and fixed keys. A payload without the counts its block
 * needs reads as null, so the block shows its error state.
 */
import { TITULO_PENDIENTE } from '@/lib/platform/dream-team/pendientes-vista'
import type { TipoPendiente } from '@/lib/platform/dream-team/pendientes'
import type { MetricaEmbudo } from '@/lib/platform/interes/grupo-vida'

/** Who the copiloto is for: admin/pastor see the whole church, a director general their segmentos (S2). */
export type AlcanceCopiloto = 'iglesia' | 'director-general'

/**
 * porcentaje: the RPC's average over every active group, one without a report counting 0 % (S8; null without a group in
 * it); presentes: distinct people; gruposConReporte of gruposActivos (the groups running that week, the «M» of «N de M»).
 * Recesos (odd/tasks/recesos-y-temporadas.md T4, S1; 20261208480000): gruposActivos leaves the groups in receso that
 * week; enReceso counts them and reunidosEnReceso those of them that met anyway. Absent reads as 0.
 */
export type SemanaGruposVida = {
  semana: string
  porcentaje: number | null
  presentes: number
  gruposConReporte: number
  gruposActivos: number
  enReceso?: number
  reunidosEnReceso?: number
}

/** gdv_iglesia_salud: totals of the last complete week and the weeks oldest first. */
export type SaludGruposVida = {
  grupos: number
  sanos: number
  requierenAtencion: number
  enRiesgo: number
  porSemana: SemanaGruposVida[]
}

export type PendienteDreamTeam = { tipo: TipoPendiente; etiqueta: string; cantidad: number }

export type ResumenDreamTeam = {
  servidoresActivos: number
  personas: number
  personasEnOrden: number
  porcentajeEnOrden: number | null
  /** Most first, without the zeros. */
  pendientes: PendienteDreamTeam[]
  turnosSinCubrir: number
}

/** One Sunday of a series, oldest first. */
export type PuntoDomingo = { fecha: string; valor: number }

export type ResumenTalleres = {
  edicionesAbiertas: number
  inscritosActivos: number
  inscripcionesPorAprobar: number
  aprobadosSinGrupo: number
  certificadosDelMes: number
}

export type ResumenSoporte = { abiertos: number; sinAsignar: number }

export type ResumenUnoAUno = { lideres: number; alDia: number; atrasados: number }

/** The church's people totals of the tablero (kpis_globales): Personas, nuevas en 30 días. */
export type PersonasIglesia = { personas: number | null; nuevos: number | null }

/** The «Me interesa» funnel of the last weeks; porUbicar = not in a group yet. */
export type EmbudoInteresados = { interesados: number; cortoPlazo: number; grupoVida: number; porUbicar: number }

export type Registro = Record<string, unknown>

export const objeto = (v: unknown): Registro | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Registro) : null)
export const conteo = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}
export const fecha = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)
export const porFecha = <T extends { semana?: string; fecha?: string }>(a: T, b: T) => ((a.semana ?? a.fecha ?? '') < (b.semana ?? b.fecha ?? '') ? -1 : 1)

/** Every key of `claves` as a count, or null when one is missing. */
export function conteos<K extends string>(f: Registro | null, claves: Record<K, string>): Record<K, number> | null {
  if (!f) return null
  const salida = {} as Record<K, number>
  for (const [clave, columna] of Object.entries(claves) as [K, string][]) {
    const n = conteo(f[columna])
    if (n === null) return null
    salida[clave] = n
  }
  return salida
}

export function leerSaludGdv(raw: unknown): SaludGruposVida | null {
  const f = objeto(raw)
  const totales = conteos(objeto(f?.totales), { grupos: 'grupos', sanos: 'sanos', requierenAtencion: 'requieren_atencion', enRiesgo: 'en_riesgo' })
  if (!f || !totales) return null
  const semanas = Array.isArray(f.por_semana) ? f.por_semana : []
  const porSemana = semanas
    .flatMap((s): SemanaGruposVida[] => {
      const r = objeto(s)
      const semana = fecha(r?.semana)
      return semana && r
        ? [
            {
              semana,
              porcentaje: conteo(r.porcentaje),
              presentes: conteo(r.presentes) ?? 0,
              gruposConReporte: conteo(r.grupos_con_reporte) ?? 0,
              gruposActivos: conteo(r.grupos_activos) ?? 0,
              enReceso: conteo(r.en_receso) ?? 0,
              reunidosEnReceso: conteo(r.reunidos_en_receso) ?? 0,
            },
          ]
        : []
    })
    .sort(porFecha)
  return { ...totales, porSemana }
}

// The keys of dream_team_iglesia_resumen.pendientes, named as the Pendientes page names them.
const PENDIENTES_DREAM_TEAM: ReadonlyArray<[string, TipoPendiente]> = [
  ['areas_sin_servidores', 'area_sin_servidores'],
  ['solicitudes', 'solicitud_cambio_area'],
  ['invitaciones_vencidas', 'invitacion_vencida'],
  ['sin_cedula', 'sin_cedula'],
  ['fecha_nacimiento', 'fecha_nacimiento'],
  ['sin_telefono', 'sin_telefono'],
  ['genero_estado_civil', 'genero_estado_civil'],
  ['sin_cuenta', 'sin_cuenta'],
  ['por_activar', 'por_activar'],
  ['sin_turno', 'sin_turno'],
]

export function leerDreamTeam(raw: unknown): ResumenDreamTeam | null {
  const f = objeto(raw)
  const base = conteos(f, { servidoresActivos: 'servidores_activos', personas: 'personas', personasEnOrden: 'personas_en_orden', turnosSinCubrir: 'turnos_sin_cubrir' })
  if (!f || !base) return null
  const p = objeto(f.pendientes)
  const pendientes = PENDIENTES_DREAM_TEAM.map(([columna, tipo]): PendienteDreamTeam => ({ tipo, etiqueta: TITULO_PENDIENTE[tipo], cantidad: conteo(p?.[columna]) ?? 0 }))
    .filter((x) => x.cantidad > 0)
    .sort((a, b) => b.cantidad - a.cantidad)
  const porcentaje = conteo(f.porcentaje_en_orden)
  return { ...base, porcentajeEnOrden: porcentaje !== null && porcentaje <= 100 ? porcentaje : null, pendientes }
}

function serie(raw: unknown, columna: string): PuntoDomingo[] | null {
  const domingos = objeto(raw)?.domingos
  if (!Array.isArray(domingos)) return null
  return domingos
    .flatMap((d): PuntoDomingo[] => {
      const r = objeto(d)
      const dia = fecha(r?.fecha)
      return dia ? [{ fecha: dia, valor: conteo(r?.[columna]) ?? 0 }] : []
    })
    .sort(porFecha)
}

/** ninos_iglesia_serie: distinct children per Sunday. */
export const leerSerieNinos = (raw: unknown): PuntoDomingo[] | null => serie(raw, 'ninos')

/** estudiantes_iglesia_serie: distinct people marked presente per Sunday. */
export const leerSerieEstudiantes = (raw: unknown): PuntoDomingo[] | null => serie(raw, 'presentes')

export const leerTalleres = (raw: unknown): ResumenTalleres | null =>
  conteos(objeto(raw), {
    edicionesAbiertas: 'ediciones_abiertas',
    inscritosActivos: 'inscritos_activos',
    inscripcionesPorAprobar: 'inscripciones_por_aprobar',
    aprobadosSinGrupo: 'aprobados_sin_grupo',
    certificadosDelMes: 'certificados_del_mes',
  })

export const leerSoporte = (raw: unknown): ResumenSoporte | null => conteos(objeto(raw), { abiertos: 'abiertos', sinAsignar: 'sin_asignar' })

export const leerUnoAUno = (raw: unknown): ResumenUnoAUno | null => conteos(objeto(raw), { lideres: 'lideres', alDia: 'al_dia', atrasados: 'atrasados' })

const DIA_MS = 86_400_000

/** The Monday of the week of `dia` (YYYY-MM-DD). */
function lunes(dia: string): number {
  const t = Date.parse(`${dia}T00:00:00Z`)
  return t - ((new Date(t).getUTCDay() + 6) % 7) * DIA_MS
}

/** The funnel of interes_grupo_vida_metrica over the last `semanas` weeks, this one included (design: «últimas 12 semanas»). */
export function embudoUltimasSemanas(metrica: MetricaEmbudo, hoy: string, semanas = 12): EmbudoInteresados {
  const desde = lunes(hoy) - (semanas - 1) * 7 * DIA_MS
  const recientes = metrica.porSemana.filter((s) => Date.parse(`${s.semana}T00:00:00Z`) >= desde)
  const suma = (clave: 'interesados' | 'iniciaronCortoPlazo' | 'entraronGrupoVida') => recientes.reduce((t, s) => t + s[clave], 0)
  const interesados = suma('interesados')
  const grupoVida = suma('entraronGrupoVida')
  return { interesados, cortoPlazo: suma('iniciaronCortoPlazo'), grupoVida, porUbicar: Math.max(0, interesados - grupoVida) }
}

export type Tendencia = { direccion: 'sube' | 'baja' | 'estable'; diferencia: number }

/** The trend of the reports (GR2 `IndicadorTendencia`): «Estable» under 3, else «Sube N» / «Baja N»; null without a previous value. */
export function tendencia(actual: number | null, anterior: number | null): Tendencia | null {
  if (actual === null || anterior === null) return null
  const diferencia = Math.abs(actual - anterior)
  return { direccion: diferencia < 3 ? 'estable' : actual > anterior ? 'sube' : 'baja', diferencia }
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** «30 nov»: day and short month of an ISO date, `dias` later. */
export function diaMes(iso: string, dias = 0): string {
  const d = new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + dias * DIA_MS)
  return Number.isNaN(d.getTime()) ? '' : `${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`
}

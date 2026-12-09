/**
 * Niños on the home (odd/tasks/ninos-estudiantes-rol.md T4, S1-S4): the typed
 * reads of ninos_mi_servicio_hoy() and ninos_inicio_resumen()
 * (20261208270000_ninos_inicio.sql, L4), with the session client.
 *
 * Only room, turno and campus names and ids and counts survive the parse:
 * never a child's name, allergy or custody (S4). The resumen keeps only the
 * keys of the roles that came ('{}' is no role). Any error or exception is
 * empty, never a throw, so the home degrades instead of breaking.
 */

/** One of the caller's Niños services today (S1). salonId null = «Anfitriones / mesa». */
export type MiServicioNinosHoy = {
  turnoId: string
  turno: string | null
  hora: string | null
  salonId: string | null
  salon: string | null
  /** The servicio's rol label. */
  rol: string | null
}

/** A room the caller sees, for one turno of today (S2): counts only. */
export type SalonNinosHoy = {
  salonId: string
  salon: string | null
  campusId: string | null
  turnoId: string
  turno: string | null
  hora: string | null
  ninosDentro: number
  conAlertas: number
  precheckLlegando: number
  voluntariosEsperados: number
  voluntariosPresentes: number
}

/** The desk's «Llegando» of one turno of today (S3, operador). */
export type PrechecksTurnoNinos = {
  campusId: string | null
  turnoId: string
  turno: string | null
  hora: string | null
  pendientes: number
}

/** The En vivo totals of one turno of today (S3, coordinador). */
export type EnVivoTurnoNinos = {
  campusId: string | null
  turnoId: string
  turno: string | null
  hora: string | null
  adentro: number
  salieron: number
  esperados: number
  voluntariosFaltantes: number
}

/** ninos_inicio_resumen: only the keys of the roles the caller holds; {} without a role. */
export type ResumenNinosInicio = {
  salones?: SalonNinosHoy[]
  operador?: { prechecks: PrechecksTurnoNinos[] }
  coordinador?: { enVivo: EnVivoTurnoNinos[]; turnosSinCubrir: number }
}

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
/** A count: a non-negative integer, else 0. */
const conteo = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const objetos = (v: unknown): Objeto[] => (Array.isArray(v) ? v.filter(esObjeto) : [])

export function parseMiServicioNinosHoy(data: unknown): MiServicioNinosHoy[] {
  return objetos(data).flatMap((f) => {
    const turnoId = texto(f.turno_id)
    if (!turnoId) return []
    return [{ turnoId, turno: texto(f.turno), hora: texto(f.hora), salonId: texto(f.salon_id), salon: texto(f.salon), rol: texto(f.rol) }]
  })
}

const turnoDe = (f: Objeto) => ({ campusId: texto(f.campus_id), turnoId: texto(f.turno_id) as string, turno: texto(f.turno), hora: texto(f.hora) })

export function parseResumenNinosInicio(data: unknown): ResumenNinosInicio {
  if (!esObjeto(data)) return {}
  const resumen: ResumenNinosInicio = {}
  if (Array.isArray(data.salones)) {
    resumen.salones = objetos(data.salones).flatMap((f) => {
      const salonId = texto(f.salon_id)
      const turnoId = texto(f.turno_id)
      if (!salonId || !turnoId) return []
      return [
        {
          salonId,
          salon: texto(f.salon),
          campusId: texto(f.campus_id),
          turnoId,
          turno: texto(f.turno),
          hora: texto(f.hora),
          ninosDentro: conteo(f.ninos_dentro),
          conAlertas: conteo(f.con_alertas),
          precheckLlegando: conteo(f.precheck_llegando),
          voluntariosEsperados: conteo(f.voluntarios_esperados),
          voluntariosPresentes: conteo(f.voluntarios_presentes),
        },
      ]
    })
  }
  if (esObjeto(data.operador)) {
    resumen.operador = {
      prechecks: objetos(data.operador.prechecks)
        .filter((f) => texto(f.turno_id))
        .map((f) => ({ ...turnoDe(f), pendientes: conteo(f.pendientes) })),
    }
  }
  if (esObjeto(data.coordinador)) {
    resumen.coordinador = {
      enVivo: objetos(data.coordinador.en_vivo)
        .filter((f) => texto(f.turno_id))
        .map((f) => ({
          ...turnoDe(f),
          adentro: conteo(f.adentro),
          salieron: conteo(f.salieron),
          esperados: conteo(f.esperados),
          voluntariosFaltantes: conteo(f.voluntarios_faltantes),
        })),
      turnosSinCubrir: conteo(data.coordinador.turnos_sin_cubrir),
    }
  }
  return resumen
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

/** The caller's Niños services today; [] on any error. */
export const leerMiServicioNinosHoy = (supabase: ClienteRpc<'ninos_mi_servicio_hoy'>): Promise<MiServicioNinosHoy[]> =>
  leer(supabase, 'ninos_mi_servicio_hoy', parseMiServicioNinosHoy, [])

/** The caller's Niños counts per role, every campus and turno of today; {} on any error. */
export const leerResumenNinosInicio = (supabase: ClienteRpc<'ninos_inicio_resumen'>): Promise<ResumenNinosInicio> =>
  leer(supabase, 'ninos_inicio_resumen', parseResumenNinosInicio, {})

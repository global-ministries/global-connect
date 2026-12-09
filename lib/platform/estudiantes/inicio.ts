/**
 * Estudiantes on the home (odd/tasks/ninos-estudiantes-rol.md T4, S5): the
 * typed reads of estudiantes_mi_grupo() and estudiantes_inicio_resumen()
 * (20261208280000_estudiantes_inicio.sql, L3), with the session client.
 *
 * Only group, sub-área, ámbito, turno and campus names and ids, the adult
 * leaders' names of the caller's own groups and counts survive the parse:
 * never a student's name ("nombres en el inicio solo si el usuario lo pide").
 * The resumen keeps only the keys of the roles that came ('{}' is no role).
 * Any error is empty, never a throw; a 42501 (no person) is expected and not
 * logged.
 */

/** One meeting of a group: a turno of its ámbito (nombre) or its own day (nombre null, The Living Room). */
export type HorarioEstudiantes = { nombre: string | null; diaSemana: number; hora: string | null }

/** «Tu grupo» (S5): one of the caller's own groups. */
export type MiGrupoEstudiante = {
  id: string
  nombre: string | null
  subarea: string | null
  zona: string | null
  horario: HorarioEstudiantes[]
  /** The adult leaders, names only. */
  lideres: { nombre: string; apellido: string }[]
}

/** A group the caller leads («A tu cargo»). */
export type GrupoLideradoEstudiantes = {
  grupoId: string
  nombre: string | null
  horario: HorarioEstudiantes[]
  miembros: number
  visitantes: number
  /** Active visitors with 3+ visits (sugerir_confirmar). */
  visitantesPorConfirmar: number
}

export type EnVivoEstudiantes = {
  ambitoId: string
  ambito: string | null
  campusId: string | null
  campus: string | null
  turnoId: string
  turno: string | null
  hora: string | null
  fecha: string | null
  grupos: number
  presentes: number
  ausentes: number
  visitantes: number
  sinMarcar: number
}

export type VoluntariosTurnoEstudiantes = {
  turnoId: string
  turno: string | null
  campusId: string | null
  hora: string | null
  fecha: string | null
  esperados: number
  presentes: number
}

export type TotalesSubareaEstudiantes = {
  subareaId: string
  subarea: string | null
  ambito: string | null
  campusId: string | null
  campus: string | null
  grupos: number
  miembros: number
  visitantes: number
}

/** estudiantes_inicio_resumen: only the keys of the roles the caller holds; {} without a role. */
export type ResumenEstudiantesInicio = {
  lidera?: GrupoLideradoEstudiantes[]
  subarea?: { enVivo: EnVivoEstudiantes[]; voluntarios: VoluntariosTurnoEstudiantes[]; totales: TotalesSubareaEstudiantes[] }
  coordinacion?: { gruposSinLider: number; promocionPendiente: number }
}

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
/** A count: a non-negative integer, else 0. */
const conteo = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const objetos = (v: unknown): Objeto[] => (Array.isArray(v) ? v.filter(esObjeto) : [])
/** Rows whose `clave` is a non-empty string. */
const con = (v: unknown, clave: string): Objeto[] => objetos(v).filter((f) => texto(f[clave]) !== null)

function horario(v: unknown): HorarioEstudiantes[] {
  return objetos(v).flatMap((h) => {
    const dia = h.dia_semana
    if (typeof dia !== 'number' || !Number.isInteger(dia) || dia < 0 || dia > 6) return []
    return [{ nombre: texto(h.nombre), diaSemana: dia, hora: texto(h.hora) }]
  })
}

export function parseMiGrupoEstudiantes(data: unknown): MiGrupoEstudiante[] {
  if (!esObjeto(data)) return []
  return con(data.grupos, 'id').map((g) => ({
    id: g.id as string,
    nombre: texto(g.nombre),
    subarea: texto(g.subarea),
    zona: texto(g.zona),
    horario: horario(g.horario),
    lideres: objetos(g.lideres).map((l) => ({ nombre: texto(l.nombre) ?? '', apellido: texto(l.apellido) ?? '' })),
  }))
}

export function parseResumenEstudiantesInicio(data: unknown): ResumenEstudiantesInicio {
  if (!esObjeto(data)) return {}
  const resumen: ResumenEstudiantesInicio = {}
  if (Array.isArray(data.lidera)) {
    resumen.lidera = con(data.lidera, 'grupo_id').map((g) => ({
      grupoId: g.grupo_id as string,
      nombre: texto(g.nombre),
      horario: horario(g.horario),
      miembros: conteo(g.miembros),
      visitantes: conteo(g.visitantes),
      visitantesPorConfirmar: conteo(g.visitantes_por_confirmar),
    }))
  }
  if (esObjeto(data.subarea)) {
    const s = data.subarea
    resumen.subarea = {
      enVivo: con(s.en_vivo, 'ambito_id')
        .filter((f) => texto(f.turno_id))
        .map((f) => ({
          ambitoId: f.ambito_id as string,
          ambito: texto(f.ambito),
          campusId: texto(f.campus_id),
          campus: texto(f.campus),
          turnoId: f.turno_id as string,
          turno: texto(f.turno),
          hora: texto(f.hora),
          fecha: texto(f.fecha),
          grupos: conteo(f.grupos),
          presentes: conteo(f.presentes),
          ausentes: conteo(f.ausentes),
          visitantes: conteo(f.visitantes),
          sinMarcar: conteo(f.sin_marcar),
        })),
      voluntarios: con(s.voluntarios, 'turno_id').map((f) => ({
        turnoId: f.turno_id as string,
        turno: texto(f.turno),
        campusId: texto(f.campus_id),
        hora: texto(f.hora),
        fecha: texto(f.fecha),
        esperados: conteo(f.esperados),
        presentes: conteo(f.presentes),
      })),
      totales: con(s.totales, 'subarea_id').map((f) => ({
        subareaId: f.subarea_id as string,
        subarea: texto(f.subarea),
        ambito: texto(f.ambito),
        campusId: texto(f.campus_id),
        campus: texto(f.campus),
        grupos: conteo(f.grupos),
        miembros: conteo(f.miembros),
        visitantes: conteo(f.visitantes),
      })),
    }
  }
  if (esObjeto(data.coordinacion)) {
    resumen.coordinacion = {
      gruposSinLider: conteo(data.coordinacion.grupos_sin_lider),
      promocionPendiente: conteo(data.coordinacion.promocion_pendiente),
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
      // 42501: no person; expected, nothing to show.
      if (e.code !== '42501') console.error(`${fn}:`, e.code ?? e.message ?? 'sin código')
      return vacio
    }
    return parse(data)
  } catch (error) {
    console.error(`${fn}:`, error instanceof Error ? error.message : error)
    return vacio
  }
}

/** The caller's own groups («Tu grupo»); [] on any error. */
export const leerMiGrupoEstudiantes = (supabase: ClienteRpc<'estudiantes_mi_grupo'>): Promise<MiGrupoEstudiante[]> =>
  leer(supabase, 'estudiantes_mi_grupo', parseMiGrupoEstudiantes, [])

/** The caller's Estudiantes counts per role; {} on any error. */
export const leerResumenEstudiantesInicio = (supabase: ClienteRpc<'estudiantes_inicio_resumen'>): Promise<ResumenEstudiantesInicio> =>
  leer(supabase, 'estudiantes_inicio_resumen', parseResumenEstudiantesInicio, {})

/**
 * Niños › Voluntarios grouped by salón (odd/tasks/ninos-checkin-pco.md, T5b,
 * S11, L8, L9, L27; artboards design/ninos-checkin-pco/11 and 12).
 *
 * The planilla lists the volunteers called for the service and anyone already
 * marked, under their salón of that service (ninos_voluntarios_salones: the
 * «solo hoy» salón, else the habitual one) or «Anfitriones / mesa». Who is
 * neither called nor marked (another turno, or none: the old «Otros
 * voluntarios» and «Sin turno asignado») is only a candidate of «Vino sin
 * estar convocado» (L9).
 */
import { MESA, type SalonesPlanilla } from './salon-voluntarios'
import { nombreCompleto, pendientesDeEquipo, type FilaVoluntario } from './voluntarios'

export const NOMBRE_MESA = 'Anfitriones / mesa'

export interface GrupoSalon {
  /** The salón id, or `MESA` for «Anfitriones / mesa». */
  readonly id: string
  readonly nombre: string
  readonly filas: readonly FilaVoluntario[]
  readonly marcados: number
  /** Called and still unmarked: what «Marcar el resto como Faltó» sends. */
  readonly pendientes: readonly string[]
}

const enPlanilla = (f: FilaVoluntario): boolean => f.esperado || f.estado !== null

const porNombre = (a: FilaVoluntario, b: FilaVoluntario): number => nombreCompleto(a).localeCompare(nombreCompleto(b), 'es')

/** One group per salón with someone in it, in salón order, «Anfitriones / mesa» last. */
export function agruparPorSalon(filas: readonly FilaVoluntario[], salones: SalonesPlanilla | null): GrupoSalon[] {
  const grupos = new Map<string, FilaVoluntario[]>()
  for (const s of salones?.salones ?? []) grupos.set(s.id, [])
  grupos.set(MESA, [])
  for (const f of filas) {
    if (!enPlanilla(f)) continue
    const salonId = salones?.porServicio.get(f.servicio_id)?.salonId ?? MESA
    ;(grupos.get(salonId) ?? (grupos.get(MESA) as FilaVoluntario[])).push(f)
  }
  const nombres = new Map((salones?.salones ?? []).map((s) => [s.id, s.nombre]))
  return [...grupos]
    .filter(([, lista]) => lista.length > 0)
    .map(([id, lista]) => ({
      id,
      nombre: nombres.get(id) ?? NOMBRE_MESA,
      filas: [...lista].sort(porNombre),
      marcados: lista.filter((f) => f.estado !== null).length,
      pendientes: pendientesDeEquipo(lista),
    }))
}

/** Who may be added with «Vino sin estar convocado»: neither called nor marked, by name. */
export function candidatosSinConvocar(filas: readonly FilaVoluntario[]): FilaVoluntario[] {
  return filas.filter((f) => !enPlanilla(f)).sort(porNombre)
}

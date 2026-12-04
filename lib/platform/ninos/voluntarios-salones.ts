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
 *
 * T5b2: the hour of each mark, «Faltan voluntarios» per salón with the rule of
 * the salón screen (voluntariosNecesarios), the metric and salón filters and
 * the rows pending at load first. ninos_voluntarios_planilla
 * (20261203150000) returns `marcado_at` per volunteer and `salones` with the
 * children inside and the volunteers who arrived (every equipo, as the salón
 * screen counts them).
 */
import { horaEnCaracas } from './fecha'
import { MESA, voluntariosNecesarios, type SalonesPlanilla } from './salon-voluntarios'
import { filtrarPorNombre, leerPlanilla, nombreCompleto, pendientesDeEquipo, type EstadoAsistencia, type FilaVoluntario, type Planilla } from './voluntarios'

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

/**
 * One group per salón with someone in it, in salón order, «Anfitriones / mesa»
 * last. Inside a group the rows of `primero` (the ones pending when the
 * planilla loaded) come first, then the rest, each by name: a mark never
 * moves a row until the next load.
 */
export function agruparPorSalon(
  filas: readonly FilaVoluntario[],
  salones: SalonesPlanilla | null,
  primero: ReadonlySet<string> = new Set(),
): GrupoSalon[] {
  const grupos = new Map<string, FilaVoluntario[]>()
  for (const s of salones?.salones ?? []) grupos.set(s.id, [])
  grupos.set(MESA, [])
  for (const f of filas) {
    if (!enPlanilla(f)) continue
    const salonId = salones?.porServicio.get(f.servicio_id)?.salonId ?? MESA
    ;(grupos.get(salonId) ?? (grupos.get(MESA) as FilaVoluntario[])).push(f)
  }
  const nombres = new Map((salones?.salones ?? []).map((s) => [s.id, s.nombre]))
  const orden = (a: FilaVoluntario, b: FilaVoluntario): number =>
    Number(primero.has(b.servicio_id)) - Number(primero.has(a.servicio_id)) || porNombre(a, b)
  return [...grupos]
    .filter(([, lista]) => lista.length > 0)
    .map(([id, lista]) => ({
      id,
      nombre: nombres.get(id) ?? NOMBRE_MESA,
      filas: [...lista].sort(orden),
      marcados: lista.filter((f) => f.estado !== null).length,
      pendientes: pendientesDeEquipo(lista),
    }))
}

/** Who may be added with «Vino sin estar convocado»: neither called nor marked, by name. */
export function candidatosSinConvocar(filas: readonly FilaVoluntario[]): FilaVoluntario[] {
  return filas.filter((f) => !enPlanilla(f)).sort(porNombre)
}

// ── T5b2 ─────────────────────────────────────────────────────────────

/** A salón of the planilla: children inside now and volunteers who arrived (every equipo). */
export interface SalonPlanilla {
  readonly id: string
  readonly nombre: string
  readonly ninosAdentro: number
  readonly ninosPorVoluntario: number | null
  readonly minVoluntarios: number
  readonly voluntariosLlegaron: number
}

export interface PlanillaNinos extends Planilla {
  readonly salones: readonly SalonPlanilla[]
}

type Fila = Record<string, unknown>

const esFila = (x: unknown): x is Fila => Boolean(x) && typeof x === 'object' && !Array.isArray(x)
const entero = (x: unknown): number | null => (typeof x === 'number' && Number.isInteger(x) ? x : null)

/** ninos_voluntarios_planilla: the shared planilla plus each mark's hour and the salones. */
export function leerPlanillaNinos(data: unknown): PlanillaNinos {
  const base = leerPlanilla(data)
  const o = esFila(data) ? data : {}
  const horas = new Map<string, string>()
  for (const v of Array.isArray(o.voluntarios) ? o.voluntarios : []) {
    if (esFila(v) && typeof v.servicio_id === 'string' && typeof v.marcado_at === 'string') horas.set(v.servicio_id, v.marcado_at)
  }
  const salones = (Array.isArray(o.salones) ? o.salones : []).flatMap((s): SalonPlanilla[] =>
    esFila(s) && typeof s.id === 'string'
      ? [
          {
            id: s.id,
            nombre: typeof s.nombre === 'string' ? s.nombre : '',
            ninosAdentro: entero(s.ninos_adentro) ?? 0,
            ninosPorVoluntario: entero(s.ninos_por_voluntario),
            minVoluntarios: entero(s.min_voluntarios) ?? 0,
            voluntariosLlegaron: entero(s.voluntarios_llegaron) ?? 0,
          },
        ]
      : [],
  )
  return { ...base, voluntarios: base.voluntarios.map((f) => ({ ...f, marcado_at: horas.get(f.servicio_id) ?? null })), salones }
}

const TEXTO_MARCA: Readonly<Record<EstadoAsistencia, readonly [string, string]>> = {
  presente: ['Llegó', 'Llegó '],
  justificado: ['Avisó', 'Avisó · '],
  ausente: ['Faltó', 'Faltó · marcado '],
}

/** «Llegó 09:05», «Avisó · 07:50», «Faltó · marcado 09:05» (Caracas), or «Sin marcar». */
export function textoMarca(f: Pick<FilaVoluntario, 'estado' | 'marcado_at'>): string {
  if (!f.estado) return 'Sin marcar'
  const hora = horaEnCaracas(f.marcado_at ?? null)
  const [solo, conHora] = TEXTO_MARCA[f.estado]
  return hora ? `${conHora}${hora}` : solo
}

/** Rows marked Llegó per salón of the service (`MESA` without one). */
export function llegaronPorSalon(filas: readonly FilaVoluntario[], salones: SalonesPlanilla | null): Map<string, number> {
  const n = new Map<string, number>()
  for (const f of filas) {
    if (f.estado !== 'presente') continue
    const id = salones?.porServicio.get(f.servicio_id)?.salonId ?? MESA
    n.set(id, (n.get(id) ?? 0) + 1)
  }
  return n
}

/** Volunteers the salón still lacks with `llegaron` arrived (the salón screen's rule); 0 without a rule. */
export function faltanVoluntarios(salon: SalonPlanilla, llegaron: number): number {
  const necesarios = voluntariosNecesarios(salon, salon.ninosAdentro)
  return necesarios === null ? 0 : Math.max(0, necesarios - llegaron)
}

export type MetricaPlanilla = 'llegaron' | 'avisaron' | 'faltaron' | 'sin-marcar'

export const ESTADO_METRICA: Readonly<Record<MetricaPlanilla, EstadoAsistencia | null>> = {
  llegaron: 'presente',
  avisaron: 'justificado',
  faltaron: 'ausente',
  'sin-marcar': null,
}

export interface FiltroPlanilla {
  readonly metrica: MetricaPlanilla | null
  /** One group (`MESA` for «Anfitriones / mesa»); null = all. */
  readonly salonId: string | null
  readonly busqueda: string
}

export interface GrupoVisible extends GrupoSalon {
  /** The rows of the group that pass the filter; the counts stay the whole group's. */
  readonly visibles: readonly FilaVoluntario[]
}

/** The groups of the salón filter with the rows of the metric and the name; groups left empty go away. */
export function filtrarGrupos(grupos: readonly GrupoSalon[], filtro: FiltroPlanilla): GrupoVisible[] {
  return grupos
    .filter((g) => filtro.salonId === null || g.id === filtro.salonId)
    .map((g) => {
      const porMetrica = filtro.metrica === null ? g.filas : g.filas.filter((f) => f.estado === ESTADO_METRICA[filtro.metrica as MetricaPlanilla])
      return { ...g, visibles: filtrarPorNombre(porMetrica, filtro.busqueda) }
    })
    .filter((g) => g.visibles.length > 0)
}

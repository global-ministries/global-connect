/**
 * Niños › Salones — the data of «Mínimo de voluntarios por turno»
 * (odd/tasks/copiloto.md T5, S4, S6; L16): the jsonb of
 * ninos_cobertura_minimos_leer() (supabase/migrations/20261208440000_ninos_cobertura.sql)
 * read into camelCase. Not a client module, so the RSC page can call it.
 * minimoGuardado null = none saved (the área's salón minimums add up).
 */

export interface TurnoMinimo {
  readonly turnoId: string
  readonly turno: string
  /** dia_semana, 0 = domingo. */
  readonly dia: number
  /** HH:MM. */
  readonly hora: string
  readonly minimoGuardado: number | null
  readonly sumaSalones: number
  readonly minimoEfectivo: number
}

export interface AreaMinimos {
  readonly areaId: string
  readonly area: string
  readonly campusId: string
  readonly turnos: readonly TurnoMinimo[]
}

type Fila = Record<string, unknown>

const esFila = (v: unknown): v is Fila => typeof v === 'object' && v !== null
const numero = (v: unknown): number => (typeof v === 'number' ? v : 0)

function leerTurno(t: unknown): TurnoMinimo | null {
  if (!esFila(t) || typeof t.turno_id !== 'string') return null
  return {
    turnoId: t.turno_id,
    turno: typeof t.turno === 'string' ? t.turno : '',
    dia: numero(t.dia),
    hora: typeof t.hora === 'string' ? t.hora.slice(0, 5) : '',
    minimoGuardado: typeof t.minimo_guardado === 'number' ? t.minimo_guardado : null,
    sumaSalones: numero(t.suma_salones),
    minimoEfectivo: numero(t.minimo_efectivo),
  }
}

/** The áreas of ninos_cobertura_minimos_leer(); malformed entries are skipped. */
export function leerMinimosCobertura(data: unknown): AreaMinimos[] {
  const areas = esFila(data) && Array.isArray(data.areas) ? data.areas : []
  return areas.flatMap((a): AreaMinimos[] => {
    if (!esFila(a) || typeof a.area_id !== 'string' || typeof a.campus_id !== 'string') return []
    const turnos = Array.isArray(a.turnos) ? a.turnos.map(leerTurno).filter((t): t is TurnoMinimo => t !== null) : []
    return [{ areaId: a.area_id, area: typeof a.area === 'string' ? a.area : '', campusId: a.campus_id, turnos }]
  })
}

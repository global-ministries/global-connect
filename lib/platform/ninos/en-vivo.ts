/**
 * Niños › En vivo (odd/tasks/ninos-checkin-pco.md, T5c, S11, S9.1, S9.2, S7):
 * the live panel of a campus during a service, read from ninos_en_vivo
 * (supabase/migrations/20261203160000_ninos_en_vivo.sql). The RPC is not in
 * the generated types yet, so this file reads its JSON by hand and calls it
 * with an untyped client. Errors: the HINT is a Spanish sentence, shown as is.
 *
 * A salón is «Lleno» from its capacity (the desk then offers another salón,
 * S9.1) and «Casi lleno» from 85%; the volunteers it needs follow the rule of
 * the salón screen (voluntariosNecesarios).
 */
import type { Servicio } from './checkin'
import type { Resultado } from './impresion-vista'
import { voluntariosNecesarios } from './salon-voluntarios'

export interface SalonEnVivo {
  readonly id: string
  readonly nombre: string
  readonly area: string | null
  readonly adentro: number
  readonly capacidad: number
  readonly cupoVisitantes: number
  readonly abierto: boolean
  /** Pending pre-checks of the service whose salón is this one. */
  readonly esperados: number
  /** Volunteers of this salón marked «Llegó» in the planilla. */
  readonly voluntariosLlegaron: number
  readonly ninosPorVoluntario: number | null
  readonly minVoluntarios: number
}

export interface NinoEnVivo {
  readonly ninoId: string
  /** Nombre y apellido. */
  readonly nombre: string
  readonly salon: string
  readonly hora: string
}

export interface EnVivo {
  readonly salones: readonly SalonEnVivo[]
  readonly totales: { readonly adentro: number; readonly salieron: number; readonly esperados: number }
  readonly llegadas: readonly NinoEnVivo[]
  readonly retiros: readonly NinoEnVivo[]
  readonly forzados: readonly (NinoEnVivo & { readonly forzadoPor: string })[]
  readonly movimientos: readonly { ninoId: string; nombre: string; desde: string; hacia: string; hora: string }[]
  /** Children inside with an active custody restriction: name and salón only. */
  readonly custodia: readonly { ninoId: string; nombre: string; salon: string }[]
}

export type EstadoSalon = 'cerrado' | 'lleno' | 'casi' | null

type Fila = Record<string, unknown>

const esFila = (x: unknown): x is Fila => Boolean(x) && typeof x === 'object' && !Array.isArray(x)
const texto = (x: unknown): string => (typeof x === 'string' ? x : '')
const entero = (x: unknown): number | null => (typeof x === 'number' && Number.isInteger(x) ? x : null)
const filas = (x: unknown): Fila[] => (Array.isArray(x) ? x.filter(esFila) : [])
const nombre = (f: Fila) => [texto(f.nombre), texto(f.apellido)].filter(Boolean).join(' ')

function leerSalon(f: Fila): SalonEnVivo | null {
  const id = texto(f.id)
  if (!id) return null
  return {
    id,
    nombre: texto(f.nombre),
    area: texto(f.area) || null,
    adentro: entero(f.adentro) ?? 0,
    capacidad: entero(f.capacidad) ?? 0,
    cupoVisitantes: entero(f.cupo_visitantes) ?? 0,
    abierto: f.abierto !== false,
    esperados: entero(f.esperados) ?? 0,
    voluntariosLlegaron: entero(f.voluntarios_llegaron) ?? 0,
    ninosPorVoluntario: entero(f.ninos_por_voluntario),
    minVoluntarios: entero(f.min_voluntarios) ?? 0,
  }
}

const leerNino = (f: Fila): NinoEnVivo => ({ ninoId: texto(f.nino_id), nombre: nombre(f), salon: texto(f.salon), hora: texto(f.hora) })

/** The JSON of ninos_en_vivo; null when it is not that object. */
export function leerEnVivo(raw: unknown): EnVivo | null {
  if (!esFila(raw)) return null
  const t = esFila(raw.totales) ? raw.totales : {}
  return {
    salones: filas(raw.salones).map(leerSalon).filter((s): s is SalonEnVivo => s !== null),
    totales: { adentro: entero(t.adentro) ?? 0, salieron: entero(t.salieron) ?? 0, esperados: entero(t.esperados) ?? 0 },
    llegadas: filas(raw.llegadas).map(leerNino),
    retiros: filas(raw.retiros).map(leerNino),
    forzados: filas(raw.forzados).map((f) => ({ ...leerNino(f), forzadoPor: texto(f.forzado_por) })),
    movimientos: filas(raw.movimientos).map((f) => ({
      ninoId: texto(f.nino_id),
      nombre: nombre(f),
      desde: texto(f.desde),
      hacia: texto(f.hacia),
      hora: texto(f.hora),
    })),
    custodia: filas(raw.custodia).map((f) => ({ ninoId: texto(f.nino_id), nombre: nombre(f), salon: texto(f.salon) })),
  }
}

/** Closed, full, almost full; the volunteers it needs (null = no rule) and how many are missing. */
export function resumenSalon(s: SalonEnVivo): { estado: EstadoSalon; necesarios: number | null; faltan: number } {
  const estado: EstadoSalon = !s.abierto
    ? 'cerrado'
    : s.capacidad > 0 && s.adentro >= s.capacidad
      ? 'lleno'
      : s.capacidad > 0 && s.adentro / s.capacidad >= 0.85
        ? 'casi'
        : null
  const necesarios = voluntariosNecesarios(s, s.adentro)
  return { estado, necesarios, faltan: necesarios === null ? 0 : Math.max(0, necesarios - s.voluntariosLlegaron) }
}

type Rpc = (nombre: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { hint?: string | null } | null }>

/** Reads ninos_en_vivo for a campus and a service. */
export async function cargarEnVivo(rpc: Rpc, campusId: string, servicio: { turnoId: string; fecha: Servicio['fecha'] }): Promise<Resultado<EnVivo>> {
  const { data, error } = await rpc('ninos_en_vivo', { p_campus_id: campusId, p_turno_id: servicio.turnoId, p_fecha: servicio.fecha })
  const datos = error ? null : leerEnVivo(data)
  if (!datos) return { ok: false, message: error?.hint || 'No se pudo leer el check-in en vivo. Recarga la página.' }
  return { ok: true, data: datos }
}

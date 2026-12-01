/**
 * The follow-up of «Mis 1 a 1» (odd/tasks/uno-a-uno.md, T13, S13.8, S13.23)
 * over the rows of mis_uno_a_uno(): how long since the last realizado 1:1
 * with each person (informative, never an alarm), the leader's own status
 * (expected to lead at least one 1:1 every N days; never = atrasado), the
 * agenda per day and the days of a month with a 1:1 for the mini calendar.
 * Days are Caracas calendar days (lib/uno-a-uno/fecha.ts). Pure, so the
 * screens and the tests share it.
 */

import { hoyEnCaracas, partesEnCaracas } from './fecha'
import { nombresDe, type PersonaUnoAUno, type UnoAUno } from './vista'

const MS_POR_DIA = 86_400_000

function numeroDeDia(fecha: string): number {
  const [y, m, d] = fecha.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / MS_POR_DIA
}

/** Caracas calendar days from `instante` to `ahora` (0 = the same day); null for garbage. */
export function diasDesde(instante: string, ahora: Date = new Date()): number | null {
  const { fecha } = partesEnCaracas(instante)
  if (!fecha) return null
  return numeroDeDia(hoyEnCaracas(ahora)) - numeroDeDia(fecha)
}

/** «hoy», «hace 1 día», «hace N días» or «nunca» (no 1:1 yet). */
export function textoHace(dias: number | null): string {
  if (dias === null) return 'nunca'
  if (dias === 0) return 'hoy'
  return dias === 1 ? 'hace 1 día' : `hace ${dias} días`
}

/**
 * How long a person has gone without a 1:1 with the user, as a person row
 * says it: «último 1 a 1 hoy», «hace N días sin 1 a 1» or «nunca han tenido
 * 1 a 1» (T13e: never «hoy sin 1 a 1»).
 */
export function textoSinUnoAUnoCon(dias: number | null): string {
  if (dias === null) return 'nunca han tenido 1 a 1'
  if (dias === 0) return 'último 1 a 1 hoy'
  return `${textoHace(dias)} sin 1 a 1`
}

function instante(u: UnoAUno): number {
  return new Date(u.fechaHora).getTime()
}

/** The latest realizado 1:1 of the list that passes `incluye`, or null. */
function ultimoRealizado(lista: readonly UnoAUno[], incluye: (u: UnoAUno) => boolean): string | null {
  let ultimo: UnoAUno | null = null
  for (const u of lista) {
    if (u.estado !== 'realizado' || !incluye(u)) continue
    if (!ultimo || instante(u) > instante(ultimo)) ultimo = u
  }
  return ultimo?.fechaHora ?? null
}

/** Whether the person is on the other side of the user in that 1:1. */
function delOtroLado(u: UnoAUno, personaId: string): boolean {
  const otros = u.miLado === 'lider' ? u.dirigidos : u.lideres
  return otros.some((p) => p.id === personaId)
}

export interface TiempoSinUnoAUno<P extends PersonaUnoAUno> {
  readonly persona: P
  /** The last realizado 1:1 between the user and this person; null = never. */
  readonly ultimo: string | null
  readonly dias: number | null
}

/**
 * For each person (the user's first line, or the leaders of whoever is led),
 * the last realizado 1:1 with the user and the Caracas days since. Ordered by
 * the longest time first: «nunca» first, ties by name.
 */
export function tiempoSinUnoAUno<P extends PersonaUnoAUno>(
  personasLista: readonly P[],
  lista: readonly UnoAUno[],
  ahora: Date = new Date(),
): TiempoSinUnoAUno<P>[] {
  const filas = personasLista.map((persona) => {
    const ultimo = ultimoRealizado(lista, (u) => delOtroLado(u, persona.id))
    return { persona, ultimo, dias: ultimo === null ? null : diasDesde(ultimo, ahora) }
  })
  const peso = (dias: number | null): number => (dias === null ? Number.POSITIVE_INFINITY : dias)
  return filas.sort((a, b) => {
    const [x, y] = [peso(a.dias), peso(b.dias)]
    if (x !== y) return x > y ? -1 : 1
    return nombresDe([a.persona]).localeCompare(nombresDe([b.persona]), 'es')
  })
}

export interface EstadoPropioLider {
  /** The last realizado 1:1 the user led; null = never. */
  readonly ultimo: string | null
  readonly dias: number | null
  readonly diasEsperados: number
  /** More than diasEsperados days without leading one, or never (S13.23). */
  readonly atrasado: boolean
}

/** «Tu último 1 a 1»: the user's own status as a leader against their expected days. */
export function estadoPropioLider(
  lista: readonly UnoAUno[],
  diasEsperados: number,
  ahora: Date = new Date(),
): EstadoPropioLider {
  const ultimo = ultimoRealizado(lista, (u) => u.miLado === 'lider')
  const dias = ultimo === null ? null : diasDesde(ultimo, ahora)
  return { ultimo, dias, diasEsperados, atrasado: dias === null || dias > diasEsperados }
}

export interface DiaAgenda {
  /** YYYY-MM-DD in Caracas. */
  readonly fecha: string
  /** Earliest first. */
  readonly unoAUnos: readonly UnoAUno[]
}

/** The 1:1s grouped by Caracas day, days and times ascending. */
export function agendaPorDia(lista: readonly UnoAUno[]): DiaAgenda[] {
  const dias = new Map<string, UnoAUno[]>()
  for (const u of [...lista].sort((a, b) => instante(a) - instante(b))) {
    const { fecha } = partesEnCaracas(u.fechaHora)
    if (!fecha) continue
    const dia = dias.get(fecha)
    if (dia) dia.push(u)
    else dias.set(fecha, [u])
  }
  return [...dias.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, unoAUnos]) => ({ fecha, unoAUnos }))
}

export interface DiaConUnoAUno {
  readonly fecha: string
  /** Day of the month, 1–31. */
  readonly dia: number
  /** The user leads a 1:1 that day. */
  readonly lidero: boolean
  /** The user is led in a 1:1 that day. */
  readonly meLideran: boolean
}

/** The Caracas days of `mes` (YYYY-MM) with a 1:1, and on which side the user is (S13.8). */
export function diasConUnoAUnoDelMes(lista: readonly UnoAUno[], mes: string): DiaConUnoAUno[] {
  return agendaPorDia(lista)
    .filter((d) => d.fecha.startsWith(`${mes}-`))
    .map((d) => ({
      fecha: d.fecha,
      dia: Number(d.fecha.slice(8, 10)),
      lidero: d.unoAUnos.some((u) => u.miLado === 'lider'),
      meLideran: d.unoAUnos.some((u) => u.miLado === 'dirigido'),
    }))
}

/**
 * The admin's configuration of the 1:1 (odd/tasks/uno-a-uno.md, T13, S13.16,
 * S13.20), from supabase/migrations/20261201110000_uno_a_uno_configuracion.sql:
 * how often a 1:1 is expected, for everybody and per dirección
 * (uno_a_uno_config_leer, mis_dias_esperados), the pastors and a pastor's
 * direct line (uno_a_uno_pastores, uno_a_uno_linea_pastor_leer). Untrusted
 * rows are parsed defensively, like lib/uno-a-uno/vista.ts.
 */

import { personas, texto, type PersonaUnoAUno } from './vista'

/** The database's limits (uno_a_uno_config_dias_check) and its value without a row. */
export const DIAS_ESPERADOS = { minimo: 7, maximo: 365, porDefecto: 30 } as const

export interface DireccionConfiguracion {
  readonly direccionId: string
  readonly direccion: string
  /** Its own value; null = uses the general one. */
  readonly dias: number | null
}

export interface ConfiguracionUnoAUno {
  readonly dias: number
  readonly direcciones: readonly DireccionConfiguracion[]
}

/** The value when it is a whole number of days within the limits; else null. */
export function diasValidos(value: unknown): number | null {
  return Number.isInteger(value) && (value as number) >= DIAS_ESPERADOS.minimo && (value as number) <= DIAS_ESPERADOS.maximo
    ? (value as number)
    : null
}

/**
 * uno_a_uno_config_leer() typed. Null without a session or for anything that
 * is not an object; a malformed general value reads as the default.
 */
export function parsearConfiguracion(data: unknown): ConfiguracionUnoAUno | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const { dias, direcciones } = data as Record<string, unknown>
  const lista: DireccionConfiguracion[] = []
  for (const item of Array.isArray(direcciones) ? direcciones : []) {
    if (!item || typeof item !== 'object') continue
    const fila = item as Record<string, unknown>
    const direccionId = texto(fila.direccion_id)
    const direccion = texto(fila.direccion)
    if (!direccionId || !direccion) continue
    lista.push({ direccionId, direccion, dias: diasValidos(fila.dias) })
  }
  return { dias: diasValidos(dias) ?? DIAS_ESPERADOS.porDefecto, direcciones: lista }
}

/** mis_dias_esperados() typed; anything that is not a valid value reads as the default. */
export function parsearDiasEsperados(data: unknown): number {
  return diasValidos(data) ?? DIAS_ESPERADOS.porDefecto
}

/** uno_a_uno_pastores() typed, in its order. */
export function parsearPastores(rows: readonly Record<string, unknown>[] | null | undefined): PersonaUnoAUno[] {
  return personas((rows ?? []).map((row) => ({ id: row.usuario_id, nombre: row.nombre, apellido: row.apellido })))
}

/** 'defecto' = the default rule puts them there; 'agregado' = the admin added them. */
export type OrigenLineaPastor = 'defecto' | 'agregado'

export interface PersonaLineaPastor {
  readonly personaId: string
  readonly nombre: string
  readonly apellido: string | null
  /** What makes them part of the default line, e.g. "Director: Experiencia". */
  readonly contexto: string | null
  readonly origen: OrigenLineaPastor
  /** False = the admin removed them from the line. */
  readonly incluido: boolean
}

const ORIGENES: ReadonlySet<string> = new Set(['defecto', 'agregado'])

/** uno_a_uno_linea_pastor_leer() typed, removed people included, in its order. */
export function parsearLineaPastor(rows: readonly Record<string, unknown>[] | null | undefined): PersonaLineaPastor[] {
  const result: PersonaLineaPastor[] = []
  for (const row of rows ?? []) {
    const personaId = texto(row.persona_id)
    const nombre = texto(row.nombre)
    const origen = texto(row.origen)
    if (!personaId || !nombre || !origen || !ORIGENES.has(origen) || typeof row.incluido !== 'boolean') continue
    result.push({
      personaId,
      nombre,
      apellido: texto(row.apellido),
      contexto: texto(row.contexto),
      origen: origen as OrigenLineaPastor,
      incluido: row.incluido,
    })
  }
  return result
}

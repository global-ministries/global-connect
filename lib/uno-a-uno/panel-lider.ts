/**
 * The data of one leader panel of «Supervisión» (odd/tasks/uno-a-uno.md,
 * T13j, S13.26; design 08) from uno_a_uno_supervision_lider
 * (20261202100000_uno_a_uno_supervision_personas.sql): who leads the row
 * («lo lidera X»), the people of its first line with their last 1:1 and
 * acuerdos («A quién acompaña»), and the acuerdos cumplidos of the period
 * against those due in it. The database decides who may read it: no row
 * means a leader the caller may not read. Pure, so the action and the tests
 * share it.
 */

import { entero, personas, textos, texto, type PersonaUnoAUno } from './vista'

/** One entry of the first line: a person, or a couple who are both in it. */
export interface PersonaAcompanada {
  readonly personas: readonly PersonaUnoAUno[]
  readonly contextos: readonly string[]
  /** The last realizado 1:1 with the row on the leader side; null = never. */
  readonly ultimoRealizado: string | null
  /** Pendientes (vencidos included) and vencidos of those 1:1s. */
  readonly acuerdosPendientes: number
  readonly acuerdosVencidos: number
}

export interface PanelLiderDatos {
  /** Who leads the row, among those the caller may know. */
  readonly lideres: readonly PersonaUnoAUno[]
  /** The first line, oldest last 1:1 first («never» before any date). */
  readonly acompana: readonly PersonaAcompanada[]
  /** Of the acuerdos due in the period (today out, descartados out), how many are cumplido. */
  readonly acuerdosCumplidos: number
  readonly acuerdosVencian: number
  /**
   * T13l (S13.29): the ids of the 1:1s the row's fila counts, so the panel lists
   * exactly those; absent when the server does not send them.
   */
  readonly unoAUnoIds?: readonly string[]
}

function acompanadas(value: unknown): PersonaAcompanada[] {
  if (!Array.isArray(value)) return []
  const result: PersonaAcompanada[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const fila = item as Record<string, unknown>
    const gente = personas(fila.personas)
    if (gente.length === 0) continue
    result.push({
      personas: gente,
      contextos: textos(fila.contextos),
      ultimoRealizado: texto(fila.ultimo_realizado),
      acuerdosPendientes: entero(fila.acuerdos_pendientes),
      acuerdosVencidos: entero(fila.acuerdos_vencidos),
    })
  }
  return result
}

/** The panel from the RPC rows; null when it returned none. */
export function parsearPanelLider(rows: readonly Record<string, unknown>[] | null | undefined): PanelLiderDatos | null {
  const fila = rows?.[0]
  if (!fila) return null
  return {
    lideres: personas(fila.lideres),
    acompana: acompanadas(fila.personas),
    acuerdosCumplidos: entero(fila.acuerdos_cumplidos),
    acuerdosVencian: entero(fila.acuerdos_vencian),
    ...(Array.isArray(fila.uno_a_uno_ids) ? { unoAUnoIds: textos(fila.uno_a_uno_ids) } : {}),
  }
}

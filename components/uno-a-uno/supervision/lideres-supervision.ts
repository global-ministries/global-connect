/**
 * The T13 additions to the leaders of «Supervisión» (odd/tasks/uno-a-uno.md,
 * T13d-3, S13.7, S13.16, S13.23) over the T8–T12 rules of
 * lib/uno-a-uno/supervision.ts, which stay the owners: the «Con acuerdos
 * vencidos» estado, the «Acuerdos pendientes» sort, the wording of
 * «atrasado» with the real number of days, and the 1:1s and overdue
 * acuerdos of one leader for the panel. Pure, browser-side over the rows the
 * page already loaded (S8.6).
 */

import {
  FILTROS_LIDERES_VACIOS,
  contadoresLideres,
  diasEsperadosDe,
  filtrarLideres,
  hayFiltrosLideres,
  opcionesUbicacion,
  ordenarLideres,
  siguienteOrden,
  type ColumnaLider,
  type EstadoLider,
  type FiltrosLideres,
  type OpcionesUbicacion,
  type OrdenLideres,
  type SentidoOrden,
} from '@/lib/uno-a-uno/supervision'
import type { AcuerdoSupervisado, LiderSupervisado, UnoAUnoSupervisado } from '@/lib/uno-a-uno/vista'

export type EstadoSupervision = EstadoLider | 'con_acuerdos_vencidos'

export interface FiltrosSupervision extends Omit<FiltrosLideres, 'estado'> {
  readonly estado: EstadoSupervision | null
}

export const FILTROS_SUPERVISION_VACIOS: FiltrosSupervision = FILTROS_LIDERES_VACIOS

const conAcuerdosVencidos = (lider: LiderSupervisado): boolean => (lider.acuerdosVencidos ?? 0) > 0

// The T8–T12 filters without the estado lib does not know.
function filtrosDeLib(filtros: FiltrosSupervision): FiltrosLideres {
  return { ...filtros, estado: filtros.estado === 'con_acuerdos_vencidos' ? null : filtros.estado }
}

/** The leaders that pass every filter (AND), in the order received. */
export function filtrarSupervision(lideres: readonly LiderSupervisado[], filtros: FiltrosSupervision): LiderSupervisado[] {
  const filtrados = filtrarLideres(lideres, filtrosDeLib(filtros))
  return filtros.estado === 'con_acuerdos_vencidos' ? filtrados.filter(conAcuerdosVencidos) : filtrados
}

/** lib's Dirección → Área → Equipo options (S9.1); the estado plays no part in them. */
export function opcionesSupervision(
  lideres: readonly LiderSupervisado[],
  filtros: FiltrosSupervision,
): OpcionesUbicacion {
  return opcionesUbicacion(lideres, filtrosDeLib(filtros))
}

export function hayFiltrosSupervision(filtros: FiltrosSupervision): boolean {
  return filtros.estado !== null || hayFiltrosLideres(filtrosDeLib(filtros))
}

/** Atrasado by lib's rule: the server's atrasado (S13.23), else none realizado in the window. */
export function estaAtrasado(lider: LiderSupervisado): boolean {
  return contadoresLideres([lider]).sinUnoAUno === 1
}

/** The row's mark: «Sin 1 a 1 en N días» with its own expected days (S13.16). */
export function textoSinUnoAUno(lider: LiderSupervisado): string {
  return `Sin 1 a 1 en ${diasEsperadosDe(lider)} días`
}

/**
 * The name of the atrasado card and Estado option: «Sin 1 a 1 en N días»
 * when every row expects the same N, «Atrasados» when they differ.
 */
export function etiquetaAtrasados(lideres: readonly LiderSupervisado[]): string {
  const dias = new Set(lideres.map(diasEsperadosDe))
  return dias.size === 1 ? `Sin 1 a 1 en ${[...dias][0]} días` : 'Atrasados'
}

export interface ResumenSupervision {
  readonly total: number
  readonly sinUnoAUno: number
  readonly alDia: number
  /** Rows with at least one overdue acuerdo, and how many overdue acuerdos they add up to. */
  readonly conAcuerdosVencidos: number
  readonly acuerdosVencidos: number
}

export function resumenSupervision(lideres: readonly LiderSupervisado[]): ResumenSupervision {
  return {
    ...contadoresLideres(lideres),
    conAcuerdosVencidos: lideres.filter(conAcuerdosVencidos).length,
    acuerdosVencidos: lideres.reduce((suma, lider) => suma + (lider.acuerdosVencidos ?? 0), 0),
  }
}

/** The «Tu cadena: …» line (design 08) over the rows; T13l: it counts people, not filas. */
export interface ResumenCadena {
  /** The distinct people of the rows: someone in several filas (S13.29) counts once. */
  readonly lideres: number
  /** The people every row of whom is atrasado: the leader did no 1:1 in any of their cargos (S13.23). */
  readonly sinUnoAUno: number
  /** The overdue acuerdos of every row; each 1:1 counts in one row only. */
  readonly acuerdosVencidos: number
}

export function resumenDeCadena(lideres: readonly LiderSupervisado[]): ResumenCadena {
  const atrasados = new Map<string, boolean>()
  for (const lider of lideres) {
    for (const id of idsDeFila(lider)) atrasados.set(id, (atrasados.get(id) ?? true) && estaAtrasado(lider))
  }
  return {
    lideres: atrasados.size,
    sinUnoAUno: [...atrasados.values()].filter(Boolean).length,
    acuerdosVencidos: resumenSupervision(lideres).acuerdosVencidos,
  }
}

export type ColumnaSupervision = ColumnaLider | 'acuerdos'
export type OrdenSupervision = { readonly columna: ColumnaSupervision; readonly sentido: SentidoOrden } | null

/** A sorted copy; ties keep the RPC order in both directions. */
export function ordenarSupervision(lideres: readonly LiderSupervisado[], orden: OrdenSupervision): LiderSupervisado[] {
  if (orden?.columna !== 'acuerdos') return ordenarLideres(lideres, orden as OrdenLideres)
  const signo = orden.sentido === 'asc' ? 1 : -1
  return [...lideres].sort((a, b) => signo * ((a.acuerdosPendientes ?? 0) - (b.acuerdosPendientes ?? 0)))
}

/** lib's rule (a new column sorts ascending, the same one toggles), for every column. */
export function siguienteOrdenSupervision(orden: OrdenSupervision, columna: ColumnaSupervision): OrdenSupervision {
  return siguienteOrden(orden as OrdenLideres, columna as ColumnaLider)
}

/** The people of a row: the couple (T11) or the leader alone. */
function idsDeFila(lider: LiderSupervisado): ReadonlySet<string> {
  return new Set(lider.pareja.length > 0 ? lider.pareja.map((p) => p.id) : [lider.usuarioId])
}

/** The recent 1:1s where someone of the row is on the leader side, in the order received. */
export function recientesDeLider(
  lider: LiderSupervisado,
  recientes: readonly UnoAUnoSupervisado[],
): UnoAUnoSupervisado[] {
  const ids = idsDeFila(lider)
  return recientes.filter((u) => u.lideres.some((p) => ids.has(p.id)))
}

/** T13l (S13.29): the recent 1:1s whose id is one of `ids` (the 1:1s the server counts in a fila), in the order received. */
export function recientesConIds(
  recientes: readonly UnoAUnoSupervisado[],
  ids: readonly string[],
): UnoAUnoSupervisado[] {
  const suyos = new Set(ids)
  return recientes.filter((u) => suyos.has(u.id))
}

export interface AcuerdoDeUnoAUno {
  readonly acuerdo: AcuerdoSupervisado
  readonly unoAUno: UnoAUnoSupervisado
}

/** The overdue acuerdos (pendiente and vencido) of those 1:1s, with the 1:1 each one comes from. */
export function acuerdosVencidosDe(recientes: readonly UnoAUnoSupervisado[]): AcuerdoDeUnoAUno[] {
  return recientes.flatMap((unoAUno) =>
    (unoAUno.acuerdos ?? [])
      .filter((acuerdo) => acuerdo.estado === 'pendiente' && acuerdo.vencido)
      .map((acuerdo) => ({ acuerdo, unoAUno })),
  )
}

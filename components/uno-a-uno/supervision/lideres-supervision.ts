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
  /** Rows with at least one overdue acuerdo, and how many distinct overdue acuerdos they have (S13.31). */
  readonly conAcuerdosVencidos: number
  readonly acuerdosVencidos: number
}

/**
 * The overdue acuerdos of the rows, each once (S13.31): a 1:1 held together counts in two own rows
 * (S13.30), so the rows' ids are united; a row without ids (a database before S13.31) adds its number.
 */
function acuerdosVencidosUnaVez(lideres: readonly LiderSupervisado[]): number {
  const ids = new Set<string>()
  let sinIds = 0
  for (const lider of lideres) {
    if (lider.acuerdosVencidosIds) for (const id of lider.acuerdosVencidosIds) ids.add(id)
    else sinIds += lider.acuerdosVencidos ?? 0
  }
  return ids.size + sinIds
}

export function resumenSupervision(lideres: readonly LiderSupervisado[]): ResumenSupervision {
  return {
    ...contadoresLideres(lideres),
    conAcuerdosVencidos: lideres.filter(conAcuerdosVencidos).length,
    acuerdosVencidos: acuerdosVencidosUnaVez(lideres),
  }
}

/**
 * The «Tu cadena: …» line (design 08). T13l rule: the rows that share a person are one líder (a couple
 * row with the own rows of its two people; a person with only own rows is one), as the «Líderes» card
 * counted before the filas (S13.29), and a líder is sin 1 a 1 when every row of it is atrasado.
 */
export interface ResumenCadena {
  /** The leadership units of the rows. */
  readonly lideres: number
  /** The units every row of which is atrasado (S13.23). */
  readonly sinUnoAUno: number
  /** The overdue acuerdos of the rows, each once even when two rows count it (S13.31). */
  readonly acuerdosVencidos: number
}

export function resumenDeCadena(lideres: readonly LiderSupervisado[]): ResumenCadena {
  // Each person in a couple row belongs to that couple's unit; anyone else is their own unit.
  const unidadDe = new Map<string, string>()
  for (const lider of lideres) {
    const ids = [...idsDeFila(lider)].sort()
    if (ids.length > 1) for (const id of ids) unidadDe.set(id, ids.join('+'))
  }
  const atrasadas = new Map<string, boolean>()
  for (const lider of lideres) {
    const [id] = [...idsDeFila(lider)].sort()
    const unidad = unidadDe.get(id) ?? id
    atrasadas.set(unidad, (atrasadas.get(unidad) ?? true) && estaAtrasado(lider))
  }
  return {
    lideres: atrasadas.size,
    sinUnoAUno: [...atrasadas.values()].filter(Boolean).length,
    acuerdosVencidos: acuerdosVencidosUnaVez(lideres),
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

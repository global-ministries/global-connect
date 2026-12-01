/**
 * The acuerdos of the 1:1s the user takes part in (odd/tasks/uno-a-uno.md,
 * T13, S13.1–S13.5, S13.19), from mis_acuerdos()
 * (supabase/migrations/20261201100000_uno_a_uno_acuerdos.sql): typed rows,
 * grouped by 1:1 and by the other side of the 1:1 («acuerdos por líder» for
 * whoever is led, «acuerdos por persona» for whoever leads), pending first,
 * and their counts. Pure, so the screens and the tests share it.
 */

import {
  ESTADOS_ACUERDO,
  LADOS,
  entero,
  nombresDe,
  personas,
  siViene,
  texto,
  type EstadoAcuerdo,
  type LadoUnoAUno,
  type PersonaUnoAUno,
} from './vista'

export interface Acuerdo {
  readonly id: string
  readonly unoAUnoId: string
  /** When its 1:1 took place. */
  readonly fechaHora: string
  /** The user's side in that 1:1; only the leader side changes an acuerdo (S13.2). */
  readonly miLado: LadoUnoAUno
  readonly lideres: readonly PersonaUnoAUno[]
  readonly dirigidos: readonly PersonaUnoAUno[]
  /** Its number in the 1:1's list (1, 2, …). */
  readonly orden: number
  readonly texto: string
  readonly responsables: readonly PersonaUnoAUno[]
  /** YYYY-MM-DD or none. */
  readonly fechaLimite: string | null
  readonly estado: EstadoAcuerdo
  /** Pendiente with a fecha límite before today in Caracas (the database decides, S13.19). */
  readonly vencido: boolean
  /** «Editado» with who and when, visible to both sides (S13.19). */
  readonly editadoEn: string | null
  readonly editadoPor: string | null
  readonly cumplidoEn: string | null
  readonly descartadoEn: string | null
  readonly motivoDescarte: string | null
  /**
   * «Reabierto» with who and when, visible to both sides (S13.2; T13d-5,
   * 20261201120000_uno_a_uno_cierres.sql). Absent when the row does not carry it.
   */
  readonly reabiertoEn?: string | null
  readonly reabiertoPor?: string | null
}

/** Typed acuerdos from mis_acuerdos(), in its order; rows missing what identifies them are dropped. */
export function parsearAcuerdos(rows: readonly Record<string, unknown>[] | null | undefined): Acuerdo[] {
  const result: Acuerdo[] = []
  for (const row of rows ?? []) {
    const id = texto(row.id)
    const unoAUnoId = texto(row.uno_a_uno_id)
    const fechaHora = texto(row.fecha_hora)
    const textoAcuerdo = texto(row.texto)
    const miLado = texto(row.mi_lado)
    const estado = texto(row.estado)
    if (!id || !unoAUnoId || !fechaHora || !textoAcuerdo) continue
    if (!miLado || !LADOS.has(miLado) || !estado || !ESTADOS_ACUERDO.has(estado)) continue
    result.push({
      id,
      unoAUnoId,
      fechaHora,
      miLado: miLado as LadoUnoAUno,
      lideres: personas(row.lideres),
      dirigidos: personas(row.dirigidos),
      orden: entero(row.orden),
      texto: textoAcuerdo,
      responsables: personas(row.responsables),
      fechaLimite: texto(row.fecha_limite),
      estado: estado as EstadoAcuerdo,
      vencido: row.vencido === true,
      editadoEn: texto(row.editado_en),
      editadoPor: texto(row.editado_por),
      cumplidoEn: texto(row.cumplido_en),
      descartadoEn: texto(row.descartado_en),
      motivoDescarte: texto(row.motivo_descarte),
      ...siViene(row, 'reabierto_en', 'reabiertoEn', () => texto(row.reabierto_en)),
      ...siViene(row, 'reabierto_por', 'reabiertoPor', () => texto(row.reabierto_por)),
    })
  }
  return result
}

export interface ConteoAcuerdos {
  readonly total: number
  /** Every pendiente, vencidos included; descartados never count (S13.19). */
  readonly pendientes: number
  readonly vencidos: number
  readonly cumplidos: number
  readonly descartados: number
}

export function contarAcuerdos(acuerdos: readonly Pick<Acuerdo, 'estado' | 'vencido'>[]): ConteoAcuerdos {
  const conteo = { total: acuerdos.length, pendientes: 0, vencidos: 0, cumplidos: 0, descartados: 0 }
  for (const a of acuerdos) {
    if (a.estado === 'pendiente') conteo.pendientes += 1
    else if (a.estado === 'cumplido') conteo.cumplidos += 1
    else conteo.descartados += 1
    if (a.estado === 'pendiente' && a.vencido) conteo.vencidos += 1
  }
  return conteo
}

export interface GrupoAcuerdosUnoAUno {
  readonly unoAUnoId: string
  readonly fechaHora: string
  readonly miLado: LadoUnoAUno
  readonly lideres: readonly PersonaUnoAUno[]
  readonly dirigidos: readonly PersonaUnoAUno[]
  /** In their orden. */
  readonly acuerdos: readonly Acuerdo[]
  readonly conteo: ConteoAcuerdos
}

/** «Nuestro 1 a 1, todos los acuerdos»: one group per 1:1, in the received order (newest first). */
export function acuerdosPorUnoAUno(acuerdos: readonly Acuerdo[]): GrupoAcuerdosUnoAUno[] {
  const grupos = new Map<string, Acuerdo[]>()
  for (const a of acuerdos) {
    const grupo = grupos.get(a.unoAUnoId)
    if (grupo) grupo.push(a)
    else grupos.set(a.unoAUnoId, [a])
  }
  return [...grupos.values()].map((lista) => {
    const [primero] = lista
    const ordenados = [...lista].sort((x, y) => x.orden - y.orden)
    return {
      unoAUnoId: primero.unoAUnoId,
      fechaHora: primero.fechaHora,
      miLado: primero.miLado,
      lideres: primero.lideres,
      dirigidos: primero.dirigidos,
      acuerdos: ordenados,
      conteo: contarAcuerdos(ordenados),
    }
  })
}

export interface GrupoAcuerdosContraparte {
  /** Stable key: the user's side and the ids of the other side. */
  readonly clave: string
  readonly miLado: LadoUnoAUno
  /** The other side: the leaders when the user is led, the people led when the user leads. */
  readonly personas: readonly PersonaUnoAUno[]
  /** Pendientes first, then cumplidos, then descartados, each in the received order. */
  readonly acuerdos: readonly Acuerdo[]
  readonly conteo: ConteoAcuerdos
}

const ORDEN_ESTADO: Record<EstadoAcuerdo, number> = { pendiente: 0, cumplido: 1, descartado: 2 }

/** A copy with the pendientes first, then cumplidos, then descartados; ties keep their order. */
function pendientesPrimero(acuerdos: readonly Acuerdo[]): Acuerdo[] {
  return [...acuerdos].sort((a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado])
}

/**
 * The living list per leader–dirigido pair (S13.4, S13.5): one group per
 * set of people on the other side (a couple is one group), from every 1:1
 * of that pair, sorted by their names. `lado` keeps only the acuerdos where
 * the user is on that side: 'dirigido' = «acuerdos por líder», 'lider' =
 * «acuerdos por persona».
 */
export function acuerdosPorContraparte(
  acuerdos: readonly Acuerdo[],
  lado?: LadoUnoAUno,
): GrupoAcuerdosContraparte[] {
  const grupos = new Map<string, { miLado: LadoUnoAUno; personas: readonly PersonaUnoAUno[]; acuerdos: Acuerdo[] }>()
  for (const a of acuerdos) {
    if (lado && a.miLado !== lado) continue
    const otros = a.miLado === 'lider' ? a.dirigidos : a.lideres
    const clave = `${a.miLado}:${otros.map((p) => p.id).sort().join(',')}`
    const grupo = grupos.get(clave)
    if (grupo) grupo.acuerdos.push(a)
    else grupos.set(clave, { miLado: a.miLado, personas: otros, acuerdos: [a] })
  }
  return [...grupos.entries()]
    .map(([clave, grupo]) => ({
      clave,
      miLado: grupo.miLado,
      personas: grupo.personas,
      acuerdos: pendientesPrimero(grupo.acuerdos),
      conteo: contarAcuerdos(grupo.acuerdos),
    }))
    .sort((a, b) => nombresDe(a.personas).localeCompare(nombresDe(b.personas), 'es') || a.clave.localeCompare(b.clave))
}

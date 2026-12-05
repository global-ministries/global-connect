/**
 * View helpers for "Mis 1 a 1" (odd/tasks/uno-a-uno.md, T4): typed rows from
 * mis_uno_a_uno(), the page's three sections, and the dirigido picker built
 * from mis_dirigidos(). T7: the "Supervisión" view's rows from
 * uno_a_uno_supervision() and uno_a_uno_supervision_lideres(). T9: each
 * leader's places in the Dream Team tree. T13d-1: the acuerdo columns of
 * mis_uno_a_uno and uno_a_uno_supervision, and the acuerdo counts, expected
 * days and atrasado of uno_a_uno_supervision_lideres
 * (20261201100000_uno_a_uno_acuerdos.sql, 20261201110000_uno_a_uno_configuracion.sql);
 * each one is absent when the row does not carry it, so a row from before
 * those migrations parses as it did. T13d-5: who leads the user today
 * (mis_lideres, 20261201120000_uno_a_uno_cierres.sql). T13l: the fila of a
 * leader row (20261204100000_uno_a_uno_supervision_cargos.sql). Pure, so the
 * page and the tests share them.
 */

export type EstadoUnoAUno = 'agendado' | 'realizado' | 'cancelado'
export type LadoUnoAUno = 'lider' | 'dirigido'

export interface PersonaUnoAUno {
  readonly id: string
  readonly nombre: string
  readonly apellido: string | null
}

export interface UnoAUno {
  readonly id: string
  readonly estado: EstadoUnoAUno
  readonly fechaHora: string
  readonly lugar: string | null
  readonly miLado: LadoUnoAUno
  readonly lideres: readonly PersonaUnoAUno[]
  readonly dirigidos: readonly PersonaUnoAUno[]
  /** Only on the leader side (mis_uno_a_uno nulls it for dirigidos). */
  readonly resumen: string | null
  readonly notaPrivada: string | null
  readonly motivoCancelacion: string | null
  /** Both sides read it (T7). */
  readonly celebracion: string | null
  /** Every acuerdo of this 1:1 and the pendientes among them; both sides read them (T13a). */
  readonly acuerdosTotal?: number
  readonly acuerdosPendientes?: number
}

export type EstadoAcuerdo = 'pendiente' | 'cumplido' | 'descartado'

/** An acuerdo of a supervised 1:1 (uno_a_uno_supervision, T13a S13.3), read-only. */
export interface AcuerdoSupervisado {
  readonly texto: string
  readonly responsables: readonly PersonaUnoAUno[]
  /** YYYY-MM-DD or none. */
  readonly fechaLimite: string | null
  readonly estado: EstadoAcuerdo
  /** Pendiente with a fecha límite before today in Caracas (the database decides). */
  readonly vencido: boolean
}

/**
 * A 1:1 of the user's chain (uno_a_uno_supervision). There is no private
 * note field on purpose: it never leaves the leader side.
 */
export interface UnoAUnoSupervisado {
  readonly id: string
  readonly estado: EstadoUnoAUno
  readonly fechaHora: string
  readonly lugar: string | null
  readonly lideres: readonly PersonaUnoAUno[]
  readonly dirigidos: readonly PersonaUnoAUno[]
  /** Only once realizado (the database nulls it otherwise). */
  readonly resumen: string | null
  readonly celebracion: string | null
  readonly motivoCancelacion: string | null
  /** Its acuerdos in their order (T13a). */
  readonly acuerdos?: readonly AcuerdoSupervisado[]
}

/**
 * One place of a leader in the Dream Team tree (T9 S9.2): the dirección, its
 * área and the equipo or grupo they lead. No área when they lead the
 * dirección itself; no equipo when they lead the área.
 */
export interface UbicacionLider {
  readonly direccionId: string
  readonly direccion: string
  readonly areaId: string | null
  readonly area: string | null
  readonly equipoId: string | null
  readonly equipo: string | null
}

/** One leader of the user's chain (uno_a_uno_supervision_lideres). */
export interface LiderSupervisado {
  readonly usuarioId: string
  readonly nombre: string
  readonly apellido: string | null
  /** What they lead, e.g. "GDV: Norte". */
  readonly contextos: readonly string[]
  readonly dirigidos: number
  /** Realizados within the window the page asked for. */
  readonly realizados: number
  readonly agendados: number
  readonly ultimoRealizado: string | null
  /** Every place they lead in; they show under each one. */
  readonly ubicaciones: readonly UbicacionLider[]
  /**
   * The people of the row (T11): one leader, or a couple who lead the same
   * thing. Empty means the leader alone.
   */
  readonly pareja: readonly PersonaUnoAUno[]
  /** The highest role of the row (T12): 0 pastor (T13b), 1 director general, 2 director, 3 coordinador, 4 líder. */
  readonly rango: number
  readonly rol: string
  /** Pendientes (vencidos included) and vencidos of the 1:1s the row leads (T13a). */
  readonly acuerdosPendientes?: number
  readonly acuerdosVencidos?: number
  /**
   * The ids of the overdue acuerdos the row counts (S13.31): a 1:1 held together can count in two rows,
   * so totals over rows count each id once. Absent when the database does not send the column.
   */
  readonly acuerdosVencidosIds?: readonly string[]
  /** Days the row is expected to go between 1:1s (S13.16); null when the value was malformed. */
  readonly diasEsperados?: number | null
  /** No realizado in the last diasEsperados days; never = atrasado (S13.23). */
  readonly atrasado?: boolean
  /**
   * The row's cargo (T13l, S13.29): one person, or a couple in what they lead
   * together, so one person can be in several rows; stable, it keys the row and
   * opens its panel.
   */
  readonly filaId?: string
}

/** The two views of /mis-uno-a-uno, picked with ?vista=. */
export type VistaUnoAUno = 'mis' | 'supervision'

/** The supervision windows: leaders over the last 30 days, 1:1s of the last 90. */
export const DIAS_SUPERVISION_LIDERES = 30
export const DIAS_SUPERVISION_RECIENTES = 90

/** One mis_dirigidos() row. */
export interface DirigidoFila {
  readonly usuario_id: string
  readonly nombre: string
  readonly apellido: string | null
  readonly conyuge_id: string | null
  readonly contextos: readonly string[] | null
  /**
   * T13d-5 (S13.18): {id, nombre, apellido} of the user's own spouse when that
   * spouse also leads this person (they join the leader side by default).
   */
  readonly conyuge_lider?: unknown
}

/** One leader of the user today (mis_lideres, T13d-5). */
export interface LiderActual extends PersonaUnoAUno {
  /** What they lead the user by, e.g. "GDV: Norte". */
  readonly contextos: readonly string[]
  /** Their spouse when that spouse also leads the user (a couple shows together). */
  readonly conyugeId: string | null
}

export interface OpcionDirigido {
  readonly valor: string
  readonly etiqueta: string
}

const ESTADOS: ReadonlySet<string> = new Set(['agendado', 'realizado', 'cancelado'])
export const LADOS: ReadonlySet<string> = new Set(['lider', 'dirigido'])
export const ESTADOS_ACUERDO: ReadonlySet<string> = new Set(['pendiente', 'cumplido', 'descartado'])

export function texto(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

export function entero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/** The `campo` key with `valor`, or nothing when the row does not carry the column. */
export function siViene<K extends string, V>(row: Record<string, unknown>, columna: string, campo: K, valor: () => V) {
  return row[columna] === undefined ? {} : ({ [campo]: valor() } as { [P in K]: V })
}

export function textos(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/** The well-formed {id, nombre, apellido} of a jsonb list; anything else is dropped. */
export function personas(value: unknown): PersonaUnoAUno[] {
  if (!Array.isArray(value)) return []
  const result: PersonaUnoAUno[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const { id, nombre, apellido } = item as Record<string, unknown>
    if (typeof id !== 'string' || typeof nombre !== 'string') continue
    result.push({ id, nombre, apellido: texto(apellido) })
  }
  return result
}

/** An id and its name, or neither: one without the other cannot be filtered or shown. */
function nodo(id: unknown, nombre: unknown): { id: string | null; nombre: string | null } {
  return typeof id === 'string' && typeof nombre === 'string' ? { id, nombre } : { id: null, nombre: null }
}

/** The well-formed places of the `ubicaciones` jsonb; anything without a dirección is dropped. */
function ubicaciones(value: unknown): UbicacionLider[] {
  if (!Array.isArray(value)) return []
  const result: UbicacionLider[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const fila = item as Record<string, unknown>
    const direccion = nodo(fila.direccion_id, fila.direccion)
    if (!direccion.id || !direccion.nombre) continue
    const area = nodo(fila.area_id, fila.area)
    const equipo = nodo(fila.equipo_id, fila.equipo)
    result.push({
      direccionId: direccion.id,
      direccion: direccion.nombre,
      areaId: area.id,
      area: area.nombre,
      equipoId: equipo.id,
      equipo: equipo.nombre,
    })
  }
  return result
}

/** The well-formed acuerdos of the `acuerdos` jsonb of uno_a_uno_supervision; no text or an unknown estado is dropped. */
export function parsearAcuerdosSupervisados(value: unknown): AcuerdoSupervisado[] {
  if (!Array.isArray(value)) return []
  const result: AcuerdoSupervisado[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const fila = item as Record<string, unknown>
    const textoAcuerdo = texto(fila.texto)
    const estado = texto(fila.estado)
    if (!textoAcuerdo || !estado || !ESTADOS_ACUERDO.has(estado)) continue
    result.push({
      texto: textoAcuerdo,
      responsables: personas(fila.responsables),
      fechaLimite: texto(fila.fecha_limite),
      estado: estado as EstadoAcuerdo,
      vencido: fila.vencido === true,
    })
  }
  return result
}

/** Typed 1:1s from mis_uno_a_uno(); rows with an unknown estado or lado are dropped. */
export function parsearUnoAUno(rows: readonly Record<string, unknown>[] | null | undefined): UnoAUno[] {
  const result: UnoAUno[] = []
  for (const row of rows ?? []) {
    const id = texto(row.id)
    const fechaHora = texto(row.fecha_hora)
    const estado = texto(row.estado)
    const miLado = texto(row.mi_lado)
    if (!id || !fechaHora || !estado || !ESTADOS.has(estado) || !miLado || !LADOS.has(miLado)) continue
    result.push({
      id,
      estado: estado as EstadoUnoAUno,
      fechaHora,
      lugar: texto(row.lugar),
      miLado: miLado as LadoUnoAUno,
      lideres: personas(row.lideres),
      dirigidos: personas(row.dirigidos),
      resumen: texto(row.resumen),
      notaPrivada: texto(row.nota_privada),
      motivoCancelacion: texto(row.motivo_cancelacion),
      celebracion: texto(row.celebracion),
      ...siViene(row, 'acuerdos_total', 'acuerdosTotal', () => entero(row.acuerdos_total)),
      ...siViene(row, 'acuerdos_pendientes', 'acuerdosPendientes', () => entero(row.acuerdos_pendientes)),
    })
  }
  return result
}

/** Typed 1:1s from uno_a_uno_supervision(), in its order; unknown estados are dropped. */
export function parsearSupervision(rows: readonly Record<string, unknown>[] | null | undefined): UnoAUnoSupervisado[] {
  const result: UnoAUnoSupervisado[] = []
  for (const row of rows ?? []) {
    const id = texto(row.id)
    const fechaHora = texto(row.fecha_hora)
    const estado = texto(row.estado)
    if (!id || !fechaHora || !estado || !ESTADOS.has(estado)) continue
    result.push({
      id,
      estado: estado as EstadoUnoAUno,
      fechaHora,
      lugar: texto(row.lugar),
      lideres: personas(row.lideres),
      dirigidos: personas(row.dirigidos),
      resumen: texto(row.resumen),
      celebracion: texto(row.celebracion),
      motivoCancelacion: texto(row.motivo_cancelacion),
      ...siViene(row, 'acuerdos', 'acuerdos', () => parsearAcuerdosSupervisados(row.acuerdos)),
    })
  }
  return result
}

/** Typed leaders from uno_a_uno_supervision_lideres(), in its order (longest without a 1:1 first). */
export function parsearLideresSupervision(
  rows: readonly Record<string, unknown>[] | null | undefined,
): LiderSupervisado[] {
  const result: LiderSupervisado[] = []
  for (const row of rows ?? []) {
    const usuarioId = texto(row.usuario_id)
    const nombre = texto(row.nombre)
    if (!usuarioId || !nombre) continue
    result.push({
      usuarioId,
      nombre,
      apellido: texto(row.apellido),
      contextos: textos(row.contextos),
      dirigidos: entero(row.dirigidos),
      realizados: entero(row.realizados),
      agendados: entero(row.agendados),
      ultimoRealizado: texto(row.ultimo_realizado),
      ubicaciones: ubicaciones(row.ubicaciones),
      pareja: row.pareja === undefined ? [{ id: usuarioId, nombre, apellido: texto(row.apellido) }] : personas(row.pareja),
      rango: typeof row.rango === 'number' && Number.isFinite(row.rango) ? row.rango : 4,
      rol: texto(row.rol) ?? 'Líder',
      ...siViene(row, 'acuerdos_pendientes', 'acuerdosPendientes', () => entero(row.acuerdos_pendientes)),
      ...siViene(row, 'acuerdos_vencidos', 'acuerdosVencidos', () => entero(row.acuerdos_vencidos)),
      ...(Array.isArray(row.acuerdos_vencidos_ids) ? { acuerdosVencidosIds: textos(row.acuerdos_vencidos_ids) } : {}),
      ...siViene(row, 'dias_esperados', 'diasEsperados', () =>
        Number.isInteger(row.dias_esperados) ? (row.dias_esperados as number) : null,
      ),
      ...siViene(row, 'atrasado', 'atrasado', () => row.atrasado === true),
      ...(typeof row.fila_id === 'string' && row.fila_id ? { filaId: row.fila_id } : {}),
    })
  }
  return result
}

/** Typed leaders from mis_lideres(), in its order; rows without id or nombre and repeated ids are dropped. */
export function parsearMisLideres(rows: readonly Record<string, unknown>[] | null | undefined): LiderActual[] {
  const vistos = new Set<string>()
  const result: LiderActual[] = []
  for (const row of rows ?? []) {
    const id = texto(row.usuario_id)
    const nombre = texto(row.nombre)
    if (!id || !nombre || vistos.has(id)) continue
    vistos.add(id)
    result.push({ id, nombre, apellido: texto(row.apellido), contextos: textos(row.contextos), conyugeId: texto(row.conyuge_id) })
  }
  return result
}

/** The view asked for in ?vista=; supervision only for whoever supervises. */
export function vistaUnoAUno(param: string | readonly string[] | undefined, supervisa: boolean): VistaUnoAUno {
  const pedida = Array.isArray(param) ? param[0] : param
  return supervisa && pedida === 'supervision' ? 'supervision' : 'mis'
}

function porFecha(a: UnoAUno, b: UnoAUno): number {
  return new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime()
}

/** Próximos (soonest first), realizados and cancelados (latest first). */
export function agruparUnoAUno(lista: readonly UnoAUno[]): {
  proximos: UnoAUno[]
  realizados: UnoAUno[]
  cancelados: UnoAUno[]
} {
  const proximos: UnoAUno[] = []
  const realizados: UnoAUno[] = []
  const cancelados: UnoAUno[] = []
  for (const u of lista) {
    if (u.estado === 'agendado') proximos.push(u)
    else if (u.estado === 'realizado') realizados.push(u)
    else cancelados.push(u)
  }
  proximos.sort(porFecha)
  realizados.sort((a, b) => porFecha(b, a))
  cancelados.sort((a, b) => porFecha(b, a))
  return { proximos, realizados, cancelados }
}

function nombreCompleto(nombre: string, apellido: string | null): string {
  return [nombre, apellido].filter((p) => p && p.trim()).join(' ')
}

/** "Ana Pérez y Luis Gómez". */
export function nombresDe<P extends Pick<PersonaUnoAUno, 'nombre' | 'apellido'>>(lista: readonly P[]): string {
  const nombres = lista.map((p) => nombreCompleto(p.nombre, p.apellido))
  if (nombres.length <= 1) return nombres[0] ?? ''
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
}

/**
 * The picker options. A couple the user leads shows once (scheduling with
 * either spouse adds the other), with both names and every context.
 */
export function opcionesDirigidos(dirigidos: readonly DirigidoFila[]): OpcionDirigido[] {
  const porId = new Map(dirigidos.map((d) => [d.usuario_id, d]))
  const vistos = new Set<string>()
  const opciones: OpcionDirigido[] = []
  for (const d of dirigidos) {
    if (vistos.has(d.usuario_id)) continue
    vistos.add(d.usuario_id)
    const conyuge = d.conyuge_id ? porId.get(d.conyuge_id) : undefined
    const pareja = conyuge ? [d, conyuge] : [d]
    if (conyuge) vistos.add(conyuge.usuario_id)
    const nombres = nombresDe(pareja.map((p) => ({ id: p.usuario_id, nombre: p.nombre, apellido: p.apellido })))
    const contextos = [...new Set(pareja.flatMap((p) => p.contextos ?? []))].sort((a, b) => a.localeCompare(b, 'es'))
    opciones.push({ valor: d.usuario_id, etiqueta: contextos.length ? `${nombres} — ${contextos.join(', ')}` : nombres })
  }
  return opciones
}

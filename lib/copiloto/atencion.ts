/**
 * What the copiloto asks of the pastor, the admin or the director general
 * (odd/tasks/copiloto.md T4, S1-S3; artboards 01-05). Pure.
 *
 * «Requiere atención hoy»: one row per queue with something pending, most
 * urgent first, each to the page that resolves it; counts only, never a
 * name (S3). Its rows come from the copiloto's blocks and from the home's
 * pendientes the copiloto covers (PENDIENTES_DEL_COPILOTO), which therefore
 * leave «Lo tuyo» (lib/inicio/decidir-copiloto.ts): nothing repeats. A block
 * that could not be read is named (sinLeer) instead of reading as «al día».
 *
 * «En vivo»: the Sunday totals of the home's Niños and Estudiantes summaries,
 * only while a turno has someone inside.
 *
 * datosPantalla: what the pantalla grande receives, counts and fixed labels
 * only (S3).
 */
import { PENDIENTES, RUTA_PENDIENTES_DREAM_TEAM, RUTA_SUPERVISION_UNO_A_UNO, RUTA_TABLERO_GRUPOS, RUTA_TALLERES_POR_APROBAR, RUTA_TICKETS_ABIERTOS } from '@/components/inicio/textos-inicio'
import { RUTA_GRUPOS_SIN_REPORTE } from '@/lib/grupos-vida/sin-reporte/datos'
import type { TipoPendiente } from '@/lib/inicio/decidir-secciones'
import type { HechosInicio, PendientesInicio } from '@/lib/inicio/hechos'

import type { Bloque, DatosCopiloto } from './cargar'
import { diaMes, type AlcanceCopiloto, type ResumenUnoAUno, type SaludGruposVida } from './datos'

export type IdAtencion =
  | 'turnos-sin-cubrir'
  | 'grupos-sin-reporte'
  | 'grupos-en-riesgo'
  | 'inscripciones-taller'
  | 'solicitudes-grupo'
  | 'lideres-atrasados'
  | 'casas-por-revisar'
  | 'interes-servir'
  | 'retiros-taller'
  | 'reportes-taller-por-revisar'
  | 'tickets'
  // The direcciones' rows (lib/copiloto/atencion-direccion.ts, T5).
  | 'servidores-sin-turno'
  | 'postulados'
  | 'marcar-proximo-paso'
  | 'servidores-sin-cuenta'
  | 'cambios-de-area'
  | 'aprobados-sin-grupo-taller'
  | 'grupos-sin-casa'

export type TonoAtencion = 'danger' | 'warning' | 'info'

export type ItemAtencion = {
  readonly id: IdAtencion
  readonly titulo: string
  readonly detalle: string
  readonly cantidad: number
  readonly tono: TonoAtencion
  readonly href: string
}

export type Atencion = { readonly items: ItemAtencion[]; readonly sinLeer: string[] }

/** The renamed «1 a 1 vencidos» (L4), with the one line that explains it. */
export const LIDERES_ATRASADOS = {
  titulo: 'Líderes atrasados con sus 1 a 1',
  definicion: 'Pasaron más días de los esperados para su cargo sin hacer 1 a 1 con alguien de su equipo',
} as const

/**
 * The home's «Para responder» items the copiloto already shows for each scope (as a row here or in its block:
 * grupos sin casa in Grupos de Vida, Dream Team in its card, aprobados sin grupo and ediciones in Talleres).
 */
export const PENDIENTES_DEL_COPILOTO: Readonly<Record<AlcanceCopiloto, readonly TipoPendiente[]>> = {
  iglesia: [
    'lideres-sin-reporte',
    'solicitudes-grupo',
    'casas-por-revisar',
    'grupos-sin-casa',
    'dream-team',
    'interes-servir',
    'inscripciones-taller',
    'retiros-taller',
    'aprobados-sin-grupo-taller',
    'reportes-taller-por-revisar',
    'ediciones-abiertas-taller',
    'tickets',
  ],
  'director-general': ['lideres-sin-reporte', 'solicitudes-grupo', 'casas-por-revisar'],
}

/** A row from one of the home's pendientes, with its copy and page (PENDIENTES of the home). */
export const deHechos = (tipo: Extract<TipoPendiente, IdAtencion>, cantidad: number, titulo?: string, detalle?: string): ItemAtencion => {
  const t = PENDIENTES[tipo]
  return { id: tipo, titulo: titulo ?? t.titulo, detalle: detalle ?? t.detalle, cantidad, tono: t.tono === 'danger' ? 'danger' : t.tono === 'info' ? 'info' : 'warning', href: t.href }
}

/** Reads the blocks of a copiloto, naming the ones that could not be read (sinLeer): never «al día» by mistake. */
export function lectorBloques(): { readonly sinLeer: string[]; readonly leer: <T>(nombre: string, b: Bloque<T> | null) => T | null } {
  const sinLeer: string[] = []
  return {
    sinLeer,
    leer: (nombre, b) => {
      if (b?.estado === 'error') sinLeer.push(nombre)
      return b?.estado === 'ok' ? b.datos : null
    },
  }
}

/**
 * «N grupos sin reporte» of the last complete week: every group should report, so each one missing is an alert (S8, L24),
 * to their list with leaders (odd/tasks/recesos-y-temporadas.md T6, S6).
 */
export function filaGruposSinReporte(gdv: SaludGruposVida): ItemAtencion {
  const semana = gdv.porSemana.at(-1)?.semana
  const n = gdv.requierenAtencion
  return {
    id: 'grupos-sin-reporte',
    titulo: `${n} ${n === 1 ? 'grupo' : 'grupos'} sin reporte`,
    detalle: semana ? `Semana del ${diaMes(semana)} al ${diaMes(semana, 6)}` : 'La semana pasada',
    cantidad: n,
    tono: 'warning',
    href: RUTA_GRUPOS_SIN_REPORTE,
  }
}

export const filaGruposEnRiesgo = (gdv: SaludGruposVida): ItemAtencion => ({
  id: 'grupos-en-riesgo',
  titulo: gdv.enRiesgo === 1 ? 'Grupo en riesgo' : 'Grupos en riesgo',
  detalle: 'Asistencia bajo 50% la semana pasada',
  cantidad: gdv.enRiesgo,
  tono: 'danger',
  href: RUTA_TABLERO_GRUPOS,
})

export const filaLideresAtrasados = (u: ResumenUnoAUno): ItemAtencion => ({
  id: 'lideres-atrasados',
  titulo: LIDERES_ATRASADOS.titulo,
  detalle: LIDERES_ATRASADOS.definicion,
  cantidad: u.atrasados,
  tono: 'warning',
  href: RUTA_SUPERVISION_UNO_A_UNO,
})

export function itemsAtencion(d: DatosCopiloto, p: PendientesInicio): Atencion {
  const { sinLeer, leer } = lectorBloques()
  const gdv = leer('Grupos de Vida', d.gruposVida)
  const dt = leer('Dream Team', d.dreamTeam)
  const talleres = leer('Talleres', d.talleres)
  const unoAUno = leer('1 a 1', d.unoAUno)
  const soporte = leer('Soporte', d.soporte)
  const iglesia = d.alcance === 'iglesia'

  const items: (ItemAtencion | null)[] = [
    dt && { id: 'turnos-sin-cubrir', titulo: 'Turnos sin cubrir', detalle: 'Próximos 7 días · Dream Team', cantidad: dt.turnosSinCubrir, tono: 'danger', href: RUTA_PENDIENTES_DREAM_TEAM },
    gdv && filaGruposSinReporte(gdv),
    // The pastor reads the groups at risk in the health of the Grupos de Vida card; the director general here (artboard 04).
    gdv && !iglesia ? filaGruposEnRiesgo(gdv) : null,
    talleres && { id: 'inscripciones-taller', titulo: 'Inscripciones por aprobar', detalle: 'Talleres', cantidad: talleres.inscripcionesPorAprobar, tono: 'warning', href: RUTA_TALLERES_POR_APROBAR },
    deHechos('solicitudes-grupo', p.solicitudesGrupo, 'Solicitudes para unirse a un grupo', 'Grupos de Vida'),
    unoAUno && filaLideresAtrasados(unoAUno),
    deHechos('casas-por-revisar', p.casasPorRevisar, undefined, 'Grupos de Vida'),
    iglesia ? deHechos('interes-servir', p.interesServir) : null,
    iglesia ? deHechos('retiros-taller', p.retirosTaller) : null,
    iglesia ? deHechos('reportes-taller-por-revisar', p.reportesTallerPorRevisar) : null,
    soporte && { id: 'tickets', titulo: 'Tickets de soporte abiertos', detalle: 'Soporte', cantidad: soporte.abiertos, tono: 'info', href: RUTA_TICKETS_ABIERTOS },
  ]
  return { items: items.filter((i): i is ItemAtencion => i !== null && i.cantidad > 0), sinLeer }
}

export type EnVivo = {
  /** The hour of the turno with the most children inside (or students present). */
  readonly hora: string | null
  readonly ninosAdentro: number
  readonly llegando: number
  readonly voluntariosFaltantes: number
  readonly estudiantesPresentes: number
}

const suma = <T,>(lista: readonly T[] | undefined, valor: (x: T) => number): number => (lista ?? []).reduce((t, x) => t + valor(x), 0)

/**
 * The live Sunday counts of one service (artboard 01/02 «En vivo · servicio de 11:00»): the hour with the most
 * children inside, else the most students present; null when no turno has anyone inside. Never a sum across
 * turnos (S6): a child, student or volunteer who stays for two services would count twice. The rows of that hour
 * are one per campus (Estudiantes: per ámbito), different people, so they add up.
 */
export function enVivo({ ninos, estudiantes }: Pick<HechosInicio, 'ninos' | 'estudiantes'>): EnVivo | null {
  const turnosNinos = ninos.coordinador?.enVivo ?? []
  const turnosEstudiantes = estudiantes.subarea?.enVivo ?? []
  const masNinos = [...turnosNinos].sort((a, b) => b.adentro - a.adentro)[0]
  const masEstudiantes = [...turnosEstudiantes].sort((a, b) => b.presentes - a.presentes)[0]
  const servicio = masNinos && masNinos.adentro > 0 ? masNinos : masEstudiantes && masEstudiantes.presentes > 0 ? masEstudiantes : null
  if (!servicio) return null
  const hora = servicio.hora
  const ninosHora = turnosNinos.filter((t) => t.hora === hora)
  const turnos = new Set(ninosHora.map((t) => t.turnoId))
  return {
    hora,
    ninosAdentro: suma(ninosHora, (t) => t.adentro),
    llegando: suma(ninos.operador?.prechecks.filter((t) => turnos.has(t.turnoId)), (t) => t.pendientes),
    voluntariosFaltantes: suma(ninosHora, (t) => t.voluntariosFaltantes),
    estudiantesPresentes: suma(
      turnosEstudiantes.filter((t) => t.hora === hora),
      (t) => t.presentes,
    ),
  }
}

export type AtencionPantalla = Omit<ItemAtencion, 'href'>

export type DatosPantalla = Omit<DatosCopiloto, 'alcance'> & {
  readonly personas: number | null
  readonly nuevos: number | null
  /** null: the home's facts could not be read. */
  readonly gruposSinCasa: number | null
  readonly atencion: AtencionPantalla[]
}

/** The pantalla grande's data (S3): the blocks (counts and dates by construction), the people totals and the attention rows without links. */
export function datosPantalla(
  d: DatosCopiloto,
  personas: { personas: number | null; nuevos: number | null } | null,
  atencion: Atencion,
  gruposSinCasa: number | null,
): DatosPantalla {
  const { alcance: _alcance, ...bloques } = d
  return {
    ...bloques,
    personas: personas?.personas ?? null,
    nuevos: personas?.nuevos ?? null,
    gruposSinCasa,
    atencion: atencion.items.map(({ href: _href, ...item }) => item),
  }
}

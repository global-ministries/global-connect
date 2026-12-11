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
import { PENDIENTES, RUTA_PENDIENTES_DREAM_TEAM, RUTA_REPORTE_SEMANAL, RUTA_SUPERVISION_UNO_A_UNO, RUTA_TABLERO_GRUPOS, RUTA_TALLERES_POR_APROBAR, RUTA_TICKETS_ABIERTOS } from '@/components/inicio/textos-inicio'
import type { TipoPendiente } from '@/lib/inicio/decidir-secciones'
import type { HechosInicio, PendientesInicio } from '@/lib/inicio/hechos'

import type { DatosCopiloto } from './cargar'
import { diaMes, type AlcanceCopiloto } from './datos'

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

const deHechos = (tipo: 'solicitudes-grupo' | 'casas-por-revisar' | 'interes-servir' | 'retiros-taller' | 'reportes-taller-por-revisar', cantidad: number, titulo?: string, detalle?: string): ItemAtencion => {
  const t = PENDIENTES[tipo]
  return { id: tipo, titulo: titulo ?? t.titulo, detalle: detalle ?? t.detalle, cantidad, tono: t.tono === 'danger' ? 'danger' : t.tono === 'info' ? 'info' : 'warning', href: t.href }
}

export function itemsAtencion(d: DatosCopiloto, p: PendientesInicio): Atencion {
  const sinLeer: string[] = []
  const leer = <T,>(nombre: string, b: { estado: 'ok'; datos: T } | { estado: 'error' } | null): T | null => {
    if (b?.estado === 'error') sinLeer.push(nombre)
    return b?.estado === 'ok' ? b.datos : null
  }
  const gdv = leer('Grupos de Vida', d.gruposVida)
  const dt = leer('Dream Team', d.dreamTeam)
  const talleres = leer('Talleres', d.talleres)
  const unoAUno = leer('1 a 1', d.unoAUno)
  const soporte = leer('Soporte', d.soporte)
  const iglesia = d.alcance === 'iglesia'
  const semana = gdv?.porSemana.at(-1)?.semana

  const items: (ItemAtencion | null)[] = [
    dt && { id: 'turnos-sin-cubrir', titulo: 'Turnos sin cubrir', detalle: 'Próximos 7 días · Dream Team', cantidad: dt.turnosSinCubrir, tono: 'danger', href: RUTA_PENDIENTES_DREAM_TEAM },
    gdv && {
      id: 'grupos-sin-reporte',
      titulo: 'Grupos sin reporte',
      detalle: semana ? `Atrasado · semana del ${diaMes(semana)} al ${diaMes(semana, 6)}` : 'La semana pasada',
      cantidad: gdv.requierenAtencion,
      tono: 'danger',
      href: RUTA_REPORTE_SEMANAL,
    },
    // The pastor reads the groups at risk in the health of the Grupos de Vida card; the director general here (artboard 04).
    gdv && !iglesia
      ? { id: 'grupos-en-riesgo', titulo: gdv.enRiesgo === 1 ? 'Grupo en riesgo' : 'Grupos en riesgo', detalle: 'Asistencia bajo 50% la semana pasada', cantidad: gdv.enRiesgo, tono: 'danger', href: RUTA_TABLERO_GRUPOS }
      : null,
    talleres && { id: 'inscripciones-taller', titulo: 'Inscripciones por aprobar', detalle: 'Talleres', cantidad: talleres.inscripcionesPorAprobar, tono: 'warning', href: RUTA_TALLERES_POR_APROBAR },
    deHechos('solicitudes-grupo', p.solicitudesGrupo, 'Solicitudes para unirse a un grupo', 'Grupos de Vida'),
    unoAUno && { id: 'lideres-atrasados', titulo: LIDERES_ATRASADOS.titulo, detalle: LIDERES_ATRASADOS.definicion, cantidad: unoAUno.atrasados, tono: 'warning', href: RUTA_SUPERVISION_UNO_A_UNO },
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

/** The live Sunday counts (artboard 01/02 «En vivo»); null when no turno has anyone inside. */
export function enVivo({ ninos, estudiantes }: Pick<HechosInicio, 'ninos' | 'estudiantes'>): EnVivo | null {
  const turnosNinos = ninos.coordinador?.enVivo ?? []
  const turnosEstudiantes = estudiantes.subarea?.enVivo ?? []
  const ninosAdentro = suma(turnosNinos, (t) => t.adentro)
  const estudiantesPresentes = suma(turnosEstudiantes, (t) => t.presentes)
  if (ninosAdentro + estudiantesPresentes === 0) return null
  const masNinos = [...turnosNinos].sort((a, b) => b.adentro - a.adentro)[0]
  const masEstudiantes = [...turnosEstudiantes].sort((a, b) => b.presentes - a.presentes)[0]
  return {
    hora: (masNinos && masNinos.adentro > 0 ? masNinos.hora : masEstudiantes?.hora) ?? null,
    ninosAdentro,
    llegando: suma(ninos.operador?.prechecks, (t) => t.pendientes),
    voluntariosFaltantes: suma(turnosNinos, (t) => t.voluntariosFaltantes),
    estudiantesPresentes,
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

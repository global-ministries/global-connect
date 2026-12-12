/**
 * What a director's copiloto asks of them (odd/tasks/copiloto.md T5, S4;
 * artboards 06-11). Pure, counts only (S3).
 *
 * «Requiere atención hoy»: one row per queue of the dirección with something
 * pending, most urgent first, each to the page that resolves it. Its rows
 * come from the dirección's blocks and from the home's pendientes the
 * dirección covers (PENDIENTES_DE_LA_DIRECCION), which leave «Lo tuyo»
 * (lib/inicio/decidir-copiloto.ts): nothing repeats, nothing is lost. A
 * block that could not be read is named (sinLeer).
 */
import { fechaCorta, hora12, RUTA_MI_EQUIPO, RUTA_NINOS_VOLUNTARIOS, RUTA_PENDIENTES_DREAM_TEAM } from '@/components/inicio/textos-inicio'
import type { TipoPendiente } from '@/lib/inicio/decidir-secciones'
import type { Direccion, PendientesInicio } from '@/lib/inicio/hechos'
import type { TipoPendiente as TipoPendienteDreamTeam } from '@/lib/platform/dream-team/pendientes'
import { escribirFiltrosMiEquipo, FILTROS_MI_EQUIPO, type FiltrosMiEquipo } from '@/lib/platform/dream-team/mi-equipo-filtros'

import { deHechos, filaGruposEnRiesgo, filaGruposSinReporte, filaLideresAtrasados, lectorBloques, type Atencion, type ItemAtencion } from './atencion'
import type { DatosDireccion } from './cargar-direccion'
import type { ResumenDreamTeam } from './datos'
import { areasVisibles, type AreaDreamTeam, type CoberturaNinos } from './datos-direccion'

// What a Dream Team director's «Para responder» had for the dirección: the Dream Team count (its rows and card),
// «Quiero servir» and «Marcar Próximo Paso».
const DE_DREAM_TEAM: readonly TipoPendiente[] = ['dream-team', 'interes-servir', 'marcar-proximo-paso']

/** The home's «Para responder» items each dirección's copiloto shows (a row here or its block), so they leave «Lo tuyo». */
export const PENDIENTES_DE_LA_DIRECCION: Readonly<Record<Direccion, readonly TipoPendiente[]>> = {
  experiencia: DE_DREAM_TEAM,
  dps: DE_DREAM_TEAM,
  ninos: DE_DREAM_TEAM,
  estudiantes: DE_DREAM_TEAM,
  // Ediciones abiertas are in the Talleres block.
  conexion: [...DE_DREAM_TEAM, 'inscripciones-taller', 'retiros-taller', 'aprobados-sin-grupo-taller', 'reportes-taller-por-revisar', 'ediciones-abiertas-taller'],
  // Líderes sin reporte are its «Grupos sin reporte».
  'grupos-vida': ['lideres-sin-reporte', 'solicitudes-grupo', 'casas-por-revisar', 'grupos-sin-casa'],
}

const miEquipo = (filtro: Partial<FiltrosMiEquipo>) => `${RUTA_MI_EQUIPO}?${escribirFiltrosMiEquipo({ ...FILTROS_MI_EQUIPO, ...filtro })}`

/** «DPS 3 · Niños 2 · Estudiantes 1»: the áreas with a count, most first; null without the áreas or any count. */
function desglose(areas: readonly AreaDreamTeam[] | null, valor: (a: AreaDreamTeam) => number | null): string | null {
  const partes = areasVisibles(areas ?? [])
    .map((a) => ({ equipo: a.equipo, n: valor(a) ?? 0 }))
    .filter((p) => p.n > 0)
    .sort((a, b) => b.n - a.n)
  return partes.length > 0 ? partes.map((p) => `${p.equipo} ${p.n}`).join(' · ') : null
}

/** One Dream Team pendiente's count; 0 when the summary has none of that type. */
export const pendiente = (dt: ResumenDreamTeam, tipo: TipoPendienteDreamTeam) => dt.pendientes.find((p) => p.tipo === tipo)?.cantidad ?? 0

function filasDreamTeam(dt: ResumenDreamTeam | null, areas: AreaDreamTeam[] | null) {
  if (!dt) return { turnos: null, sinTurno: null, postulados: null, sinCuenta: null, cambios: null }
  const conDesglose = (base: string | null, d: string | null) => [base, d].filter(Boolean).join(' · ')
  return {
    turnos: { id: 'turnos-sin-cubrir', titulo: 'Turnos sin cubrir', detalle: conDesglose('Próximos 7 días', desglose(areas, (a) => a.turnosSinCubrir)), cantidad: dt.turnosSinCubrir, tono: 'danger', href: RUTA_PENDIENTES_DREAM_TEAM },
    sinTurno: { id: 'servidores-sin-turno', titulo: 'Servidores sin turno', detalle: 'Activos sin domingo asignado', cantidad: pendiente(dt, 'sin_turno'), tono: 'warning', href: miEquipo({ sinTurno: true }) },
    postulados: { id: 'postulados', titulo: 'Postulados por orientar', detalle: desglose(areas, (a) => a.porActivar) ?? 'Dream Team', cantidad: pendiente(dt, 'por_activar'), tono: 'warning', href: miEquipo({ porActivar: true }) },
    sinCuenta: { id: 'servidores-sin-cuenta', titulo: 'Servidores sin cuenta', detalle: 'No ven sus turnos en la app', cantidad: pendiente(dt, 'sin_cuenta'), tono: 'warning', href: miEquipo({ sinCuenta: true }) },
    cambios: { id: 'cambios-de-area', titulo: 'Cambios de área por aprobar', detalle: 'Dream Team', cantidad: pendiente(dt, 'solicitud_cambio_area'), tono: 'info', href: RUTA_PENDIENTES_DREAM_TEAM },
  } satisfies Record<string, ItemAtencion>
}

/** «Turnos sin cubrir» of Niños: the RPC's count of área rows short of their minimum; the áreas and hours only as detail. */
function filaTurnosNinos(c: CoberturaNinos): ItemAtencion {
  const cortos = c.areas.filter((a) => a.faltan > 0).map((a) => [a.area, a.hora && hora12(a.hora)].filter(Boolean).join(' '))
  return {
    id: 'turnos-sin-cubrir',
    titulo: 'Turnos sin cubrir',
    detalle: [fechaCorta(c.fecha), ...cortos].filter(Boolean).join(' · '),
    cantidad: c.turnosSinCubrir,
    tono: 'danger',
    href: RUTA_NINOS_VOLUNTARIOS,
  }
}

export function itemsAtencionDireccion(d: DatosDireccion, p: PendientesInicio): Atencion {
  const { sinLeer, leer } = lectorBloques()
  let items: (ItemAtencion | null)[]

  if (d.direccion === 'grupos-vida') {
    const gdv = leer('Grupos de Vida', d.gruposVida)
    const unoAUno = leer('1 a 1', d.unoAUno)
    items = [
      gdv && filaGruposSinReporte(gdv),
      gdv && filaGruposEnRiesgo(gdv),
      deHechos('solicitudes-grupo', p.solicitudesGrupo, 'Solicitudes para unirse a un grupo', 'Por aprobar'),
      unoAUno && filaLideresAtrasados(unoAUno),
      deHechos('casas-por-revisar', p.casasPorRevisar),
      deHechos('grupos-sin-casa', p.gruposSinCasa),
    ]
  } else {
    const dt = leer('Dream Team', d.dreamTeam)
    // The desglose is only a detail: without the áreas the rows keep their totals (the block names the failure).
    const areas = d.areas?.estado === 'ok' ? d.areas.datos : null
    const unoAUno = leer('1 a 1', d.unoAUno)
    const f = filasDreamTeam(dt, areas)
    const conexion = d.direccion === 'conexion'
    // Niños: the Dream Team coverage leaves its equipos out; its turnos sin cubrir are its own coverage's (L20).
    const coberturaNinos = d.coberturaNinos ? leer('Cobertura de Niños', d.coberturaNinos) : null
    items = [
      d.coberturaNinos ? coberturaNinos && filaTurnosNinos(coberturaNinos) : f.turnos,
      conexion ? deHechos('inscripciones-taller', p.inscripcionesTaller, 'Inscripciones por aprobar', 'Talleres de Corto Plazo') : null,
      conexion ? deHechos('aprobados-sin-grupo-taller', p.aprobadosSinGrupoTaller) : null,
      f.sinTurno,
      deHechos('interes-servir', p.interesServir),
      f.postulados,
      deHechos('marcar-proximo-paso', p.marcarProximoPaso),
      f.sinCuenta,
      unoAUno && filaLideresAtrasados(unoAUno),
      f.cambios,
      conexion ? deHechos('retiros-taller', p.retirosTaller) : null,
      conexion ? deHechos('reportes-taller-por-revisar', p.reportesTallerPorRevisar) : null,
    ]
  }
  return { items: items.filter((i): i is ItemAtencion => i !== null && i.cantidad > 0), sinLeer }
}

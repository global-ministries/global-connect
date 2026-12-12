/**
 * Server loader of a director's copiloto (odd/tasks/copiloto.md T5, S4;
 * artboards 06-11): only the blocks of the dirección, in parallel, each on
 * its own (bloque of cargar.ts): one failing RPC shows its block's error,
 * never a blank page. Every RPC answers in the caller's own scope (its
 * "alcance": dream_team for a Dream Team director, direccion_gdv for the
 * Dirección de Grupos de Vida), so nothing here widens what they see.
 *
 *   Experiencia (06, 07)  Dream Team and its áreas, Niños and Estudiantes
 *                         per Sunday, Próximo Paso (L9), 1 a 1.
 *   DPS                   Dream Team and its áreas, Próximo Paso, 1 a 1
 *                         (10's scope note; the Sunday plan has no summary).
 *   Niños (10, 11)        Dream Team and its equipos, Niños per Sunday and
 *                         per program, coverage of the next Sunday
 *                         (ninos_cobertura_resumen, L20), 1 a 1.
 *   Estudiantes           Dream Team and its equipos, Estudiantes per Sunday, 1 a 1.
 *   Conexión (08)         Dream Team and its áreas, Talleres (totals and per
 *                         taller), 1 a 1.
 *   Grupos de Vida (09)   Health of every group, asistencia and 1 a 1 per segmento.
 *
 * The interesados funnel (08, 09) is not read: interes_grupo_vida_metrica
 * answers admin, pastor, director general and directores de etapa only.
 */
import type { ClienteInicio } from '@/lib/inicio/cargar-hechos'
import type { Direccion } from '@/lib/inicio/hechos'

import { bloque, ERROR, type Bloque, type Rpc } from './cargar'
import {
  leerDreamTeam,
  leerSaludGdv,
  leerSerieEstudiantes,
  leerSerieNinos,
  leerTalleres,
  leerUnoAUno,
  type PuntoDomingo,
  type ResumenDreamTeam,
  type ResumenTalleres,
  type ResumenUnoAUno,
  type SaludGruposVida,
} from './datos'
import {
  leerAreasDreamTeam,
  leerCoberturaNinos,
  leerProgramasNinos,
  leerProximoPaso,
  leerSegmentosGdv,
  leerTalleresPorTaller,
  leerUnoAUnoSegmentos,
  type AreaDreamTeam,
  type CoberturaNinos,
  type DomingoProgramas,
  type ResumenProximoPaso,
  type SegmentoGdv,
  type SegmentoUnoAUno,
  type TalleresPorTaller,
} from './datos-direccion'

/** null: the block is not in the dirección. */
export type DatosDireccion = {
  readonly direccion: Direccion
  readonly unoAUno: Bloque<ResumenUnoAUno>
  readonly dreamTeam: Bloque<ResumenDreamTeam> | null
  readonly areas: Bloque<AreaDreamTeam[]> | null
  readonly ninos: Bloque<PuntoDomingo[]> | null
  readonly estudiantes: Bloque<PuntoDomingo[]> | null
  readonly programasNinos: Bloque<DomingoProgramas[]> | null
  /** Niños' own coverage (L16, L20): not the Dream Team rule, whose coverage leaves the Niños equipos out. */
  readonly coberturaNinos: Bloque<CoberturaNinos> | null
  readonly proximoPaso: Bloque<ResumenProximoPaso> | null
  readonly talleres: Bloque<ResumenTalleres> | null
  readonly talleresPorTaller: Bloque<TalleresPorTaller> | null
  readonly gruposVida: Bloque<SaludGruposVida> | null
  readonly segmentos: Bloque<SegmentoGdv[]> | null
  readonly unoAUnoSegmentos: Bloque<SegmentoUnoAUno[]> | null
}

const SEMANAS = 8
// The design's «Últimas 4 semanas» of asistencia por segmento (09).
const SEMANAS_SEGMENTOS = 4

type Clave = Exclude<keyof DatosDireccion, 'direccion' | 'unoAUno'>

const BLOQUES: Readonly<Record<Direccion, readonly Clave[]>> = {
  experiencia: ['dreamTeam', 'areas', 'ninos', 'estudiantes', 'proximoPaso'],
  dps: ['dreamTeam', 'areas', 'proximoPaso'],
  ninos: ['dreamTeam', 'areas', 'ninos', 'programasNinos', 'coberturaNinos'],
  estudiantes: ['dreamTeam', 'areas', 'estudiantes'],
  conexion: ['dreamTeam', 'areas', 'talleres', 'talleresPorTaller'],
  'grupos-vida': ['gruposVida', 'segmentos', 'unoAUnoSegmentos'],
}

const en = (direccion: Direccion, clave: Clave) => BLOQUES[direccion].includes(clave)

/** Every block of the dirección in its error state: what the page shows when cargarDireccion itself rejects. */
export function direccionSinLeer(direccion: Direccion): DatosDireccion {
  const o = (clave: Clave) => (en(direccion, clave) ? ERROR : null)
  return {
    direccion,
    unoAUno: ERROR,
    dreamTeam: o('dreamTeam'),
    areas: o('areas'),
    ninos: o('ninos'),
    estudiantes: o('estudiantes'),
    programasNinos: o('programasNinos'),
    coberturaNinos: o('coberturaNinos'),
    proximoPaso: o('proximoPaso'),
    talleres: o('talleres'),
    talleresPorTaller: o('talleresPorTaller'),
    gruposVida: o('gruposVida'),
    segmentos: o('segmentos'),
    unoAUnoSegmentos: o('unoAUnoSegmentos'),
  }
}

export async function cargarDireccion(supabase: ClienteInicio, direccion: Direccion): Promise<DatosDireccion> {
  const rpc = supabase.rpc.bind(supabase) as unknown as Rpc
  const si = <T>(clave: Clave, leer: () => Promise<Bloque<T>>): Promise<Bloque<T> | null> => (en(direccion, clave) ? leer() : Promise.resolve(null))
  const gdv = direccion === 'grupos-vida'

  const [unoAUnoLeido, dreamTeam, areas, ninos, estudiantes, programasNinos, coberturaNinos, proximoPaso, talleres, talleresPorTaller, gruposVida, segmentos] = await Promise.all([
    // The Dirección de GdV reads its 1 a 1 per segmento (09): its totals are the Liderazgo numbers.
    gdv
      ? bloque(rpc, 'uno_a_uno_segmentos_resumen', undefined, leerUnoAUnoSegmentos)
      : bloque(rpc, 'uno_a_uno_iglesia_resumen', undefined, (raw) => {
          const u = leerUnoAUno(raw)
          return u && { totales: u, segmentos: [] }
        }),
    si('dreamTeam', () => bloque(rpc, 'dream_team_iglesia_resumen', undefined, leerDreamTeam)),
    si('areas', () => bloque(rpc, 'dream_team_areas_resumen', undefined, leerAreasDreamTeam)),
    si('ninos', () => bloque(rpc, 'ninos_iglesia_serie', { p_semanas: SEMANAS }, leerSerieNinos)),
    si('estudiantes', () => bloque(rpc, 'estudiantes_iglesia_serie', { p_semanas: SEMANAS }, leerSerieEstudiantes)),
    si('programasNinos', () => bloque(rpc, 'ninos_programas_serie', { p_semanas: SEMANAS }, leerProgramasNinos)),
    si('coberturaNinos', () => bloque(rpc, 'ninos_cobertura_resumen', undefined, leerCoberturaNinos)),
    si('proximoPaso', () => bloque(rpc, 'proximo_paso_resumen', undefined, leerProximoPaso)),
    si('talleres', () => bloque(rpc, 'talleres_iglesia_resumen', undefined, leerTalleres)),
    si('talleresPorTaller', () => bloque(rpc, 'talleres_por_taller_resumen', undefined, leerTalleresPorTaller)),
    si('gruposVida', () => bloque(rpc, 'gdv_iglesia_salud', { p_semanas: SEMANAS }, leerSaludGdv)),
    si('segmentos', () => bloque(rpc, 'gdv_segmentos_resumen', { p_semanas: SEMANAS_SEGMENTOS }, leerSegmentosGdv)),
  ])
  const ok = unoAUnoLeido.estado === 'ok' ? unoAUnoLeido.datos : null
  return {
    direccion,
    unoAUno: ok ? { estado: 'ok', datos: ok.totales } : ERROR,
    unoAUnoSegmentos: gdv ? (ok ? { estado: 'ok', datos: ok.segmentos } : ERROR) : null,
    dreamTeam,
    areas,
    ninos,
    estudiantes,
    programasNinos,
    coberturaNinos,
    proximoPaso,
    talleres,
    talleresPorTaller,
    gruposVida,
    segmentos,
  }
}

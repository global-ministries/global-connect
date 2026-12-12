/**
 * Server loader of the copiloto (odd/tasks/copiloto.md T4, S1-S3): the
 * church-wide RPCs of T3 (supabase/migrations/20261208410000) plus the
 * interesados funnel (interes_grupo_vida_metrica), all in parallel. Each
 * block degrades on its own (intentar of the home: error, throw or time-out):
 * one failing RPC never blanks the page, its block shows its error state.
 *
 * The director general (S2, artboard 04) asks only for his scope: Grupos de
 * Vida (gdv_dg_grupos_visibles), his chain of 1 a 1 and the funnel of his
 * campus (interes_grupo_vida_metrica answers a director general with the
 * people who share one of his campuses, puede_ver_usuario). Dream Team,
 * Niños, Estudiantes, Talleres and Soporte stay null: outside his scope.
 */
import type { ClienteInicio } from '@/lib/inicio/cargar-hechos'
import { intentar } from '@/lib/inicio/intentar'
import { leerMetricaEmbudo } from '@/lib/platform/interes/grupo-vida'

import {
  embudoUltimasSemanas,
  leerDreamTeam,
  leerSaludGdv,
  leerSerieEstudiantes,
  leerSerieNinos,
  leerSoporte,
  leerTalleres,
  leerUnoAUno,
  type AlcanceCopiloto,
  type EmbudoInteresados,
  type PuntoDomingo,
  type ResumenDreamTeam,
  type ResumenSoporte,
  type ResumenTalleres,
  type ResumenUnoAUno,
  type SaludGruposVida,
} from './datos'

/** A block's data, or the error state its card shows. */
export type Bloque<T> = { readonly estado: 'ok'; readonly datos: T } | { readonly estado: 'error' }

export type DatosCopiloto = {
  readonly alcance: AlcanceCopiloto
  readonly gruposVida: Bloque<SaludGruposVida>
  readonly unoAUno: Bloque<ResumenUnoAUno>
  readonly interesados: Bloque<EmbudoInteresados>
  /** null: outside the scope (the director general). */
  readonly dreamTeam: Bloque<ResumenDreamTeam> | null
  readonly ninos: Bloque<PuntoDomingo[]> | null
  readonly estudiantes: Bloque<PuntoDomingo[]> | null
  readonly talleres: Bloque<ResumenTalleres> | null
  readonly soporte: Bloque<ResumenSoporte> | null
}

const SEMANAS = 8

// The T3 RPCs are not in database.types.ts yet (pnpm gen:types after the migration ships).
export type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>

export const ERROR = { estado: 'error' } as const

/** One RPC read into its block: an error, a throw, a time-out or a payload without its counts is the error state. */
export function bloque<T>(rpc: Rpc, fn: string, args: Record<string, unknown> | undefined, leer: (raw: unknown) => T | null): Promise<Bloque<T>> {
  return intentar<Bloque<T>>(
    fn,
    async () => {
      const { data, error } = await rpc(fn, args)
      if (error) throw new Error(error.message ?? 'error de Supabase')
      const datos = leer(data)
      if (datos === null) throw new Error('respuesta sin los conteos esperados')
      return { estado: 'ok', datos }
    },
    ERROR,
  )
}

/** Every block of the scope in its error state: what the page shows when cargarCopiloto itself rejects. */
export function copilotoSinLeer(alcance: AlcanceCopiloto): DatosCopiloto {
  const soloIglesia = alcance === 'iglesia' ? ERROR : null
  return { alcance, gruposVida: ERROR, unoAUno: ERROR, interesados: ERROR, dreamTeam: soloIglesia, ninos: soloIglesia, estudiantes: soloIglesia, talleres: soloIglesia, soporte: soloIglesia }
}

export async function cargarCopiloto(supabase: ClienteInicio, alcance: AlcanceCopiloto, hoy: string): Promise<DatosCopiloto> {
  const rpc = supabase.rpc.bind(supabase) as unknown as Rpc
  const iglesia = alcance === 'iglesia'
  const soloIglesia = <T>(leer: () => Promise<Bloque<T>>): Promise<Bloque<T> | null> => (iglesia ? leer() : Promise.resolve(null))

  const [gruposVida, unoAUno, interesados, dreamTeam, ninos, estudiantes, talleres, soporte] = await Promise.all([
    bloque(rpc, 'gdv_iglesia_salud', { p_semanas: SEMANAS }, leerSaludGdv),
    bloque(rpc, 'uno_a_uno_iglesia_resumen', undefined, leerUnoAUno),
    bloque(rpc, 'interes_grupo_vida_metrica', {}, (raw) => {
      const metrica = leerMetricaEmbudo(raw)
      return metrica && embudoUltimasSemanas(metrica, hoy)
    }),
    soloIglesia(() => bloque(rpc, 'dream_team_iglesia_resumen', undefined, leerDreamTeam)),
    soloIglesia(() => bloque(rpc, 'ninos_iglesia_serie', { p_semanas: SEMANAS }, leerSerieNinos)),
    soloIglesia(() => bloque(rpc, 'estudiantes_iglesia_serie', { p_semanas: SEMANAS }, leerSerieEstudiantes)),
    soloIglesia(() => bloque(rpc, 'talleres_iglesia_resumen', undefined, leerTalleres)),
    soloIglesia(() => bloque(rpc, 'soporte_resumen', undefined, leerSoporte)),
  ])
  return { alcance, gruposVida, unoAUno, interesados, dreamTeam, ninos, estudiantes, talleres, soporte }
}

/**
 * What the recién llegados tiles of «Explorar» need (odd/tasks/recien-llegados.md
 * T3; S1, S5), read with the person's session only for the tiles present:
 *
 *   «Grupo de Vida»: their open interest (interes_grupo_vida_mio: the tile says
 *   «Ya registraste tu interés») and the Grupos de Corto Plazo to invite them
 *   to (cargarTalleresCortoPlazo).
 *   «Quiero servir» (with Próximo Paso done or unknown): their open request
 *   (interes_servir_mio: the tile shows its state) and the áreas to pick
 *   (interes_servir_areas).
 *
 * Each read degrades on its own (intentar): no interest, no request, no
 * talleres, no áreas.
 */
import type { TileExplorar } from '@/lib/inicio/decidir-secciones'
import { cargarTalleresCortoPlazo, type TallerCortoPlazo } from '@/lib/platform/interes/corto-plazo'
import { leerInteresGrupoVidaMio, type InteresGrupoVidaMio } from '@/lib/platform/interes/grupo-vida'
import { leerAreasServir, leerSolicitudServirMia, type AreaServir, type SolicitudServirMia } from '@/lib/platform/interes/servir'

import { intentar } from './cargar-a-cargo'
import type { ClienteInicio } from './cargar-hechos'

export type DatosGrupoVidaInicio = { readonly mio: InteresGrupoVidaMio | null; readonly cortoPlazo: readonly TallerCortoPlazo[] }
export type DatosServirInicio = { readonly mia: SolicitudServirMia | null; readonly areas: readonly AreaServir[] }
export type DatosExplorar = { readonly grupoVida: DatosGrupoVidaInicio | null; readonly servir: DatosServirInicio | null }

type Respuesta = { data: unknown; error: { message?: string } | null }

async function leer(supabase: ClienteInicio, fn: 'interes_grupo_vida_mio' | 'interes_servir_mio' | 'interes_servir_areas'): Promise<unknown> {
  const { data, error } = (await supabase.rpc(fn)) as Respuesta
  if (error) throw new Error(error.message ?? 'error de Supabase')
  return data
}

export async function cargarExplorar(supabase: ClienteInicio, tiles: readonly TileExplorar[]): Promise<DatosExplorar> {
  const conGrupoVida = tiles.includes('grupo-vida')
  const conServir = tiles.includes('servir')
  const [mio, cortoPlazo, mia, areas] = await Promise.all([
    conGrupoVida ? intentar('interes_grupo_vida_mio', async () => leerInteresGrupoVidaMio(await leer(supabase, 'interes_grupo_vida_mio')), null) : null,
    conGrupoVida
      ? intentar<TallerCortoPlazo[]>('talleres de Corto Plazo', () => cargarTalleresCortoPlazo(supabase as unknown as Parameters<typeof cargarTalleresCortoPlazo>[0]), [])
      : [],
    conServir ? intentar('interes_servir_mio', async () => leerSolicitudServirMia(await leer(supabase, 'interes_servir_mio')), null) : null,
    conServir ? intentar<AreaServir[]>('interes_servir_areas', async () => leerAreasServir(await leer(supabase, 'interes_servir_areas')), []) : [],
  ])
  return {
    grupoVida: conGrupoVida ? { mio, cortoPlazo } : null,
    servir: conServir ? { mia, areas } : null,
  }
}

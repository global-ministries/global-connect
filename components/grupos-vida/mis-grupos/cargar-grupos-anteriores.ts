/**
 * «Qué fue de mi grupo anterior» (odd/tasks/gdv-lider-miembro.md T3, S4, S5):
 * for each past group of the person, from gdv_mis_grupos_anteriores (it
 * answers from auth.uid()), its temporada, whether it still runs, whether it
 * was eliminado and the names of who leads it today; never a contact.
 * Fails closed: no rows, and each past group keeps its row without it.
 */
import type { createSupabaseServerClient } from '@/lib/supabase/server'

export type GrupoAnterior = {
  grupoId: string
  nombre: string
  temporada: string | null
  sigueActivo: boolean
  eliminado: boolean
  /** Full names of its current Líderes. */
  lideres: string[]
}

type Cliente = Pick<Awaited<ReturnType<typeof createSupabaseServerClient>>, 'rpc'>

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

export async function cargarGruposAnteriores(supabase: Cliente): Promise<GrupoAnterior[]> {
  try {
    const { data, error } = await supabase.rpc('gdv_mis_grupos_anteriores')
    if (error || !Array.isArray(data)) return []
    return data.flatMap((fila: unknown): GrupoAnterior[] => {
      if (typeof fila !== 'object' || fila === null) return []
      const f = fila as Record<string, unknown>
      const grupoId = texto(f.grupo_id)
      if (!grupoId) return []
      const lideres = Array.isArray(f.lideres) ? f.lideres.map(texto).filter((n): n is string => n !== null) : []
      return [
        {
          grupoId,
          nombre: texto(f.nombre) ?? 'Grupo sin nombre',
          temporada: texto(f.temporada),
          sigueActivo: f.sigue_activo === true,
          eliminado: f.eliminado === true,
          lideres,
        },
      ]
    })
  } catch {
    return []
  }
}

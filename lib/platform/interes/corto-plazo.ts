/**
 * Grupos de Corto Plazo (odd/tasks/recien-llegados.md S1, S2): the talleres
 * that belong to the Corto Plazo direcciones (taller_es_corto_plazo,
 * supabase/migrations/20261208370000) with an edición abierta or en curso,
 * for the invitation after «Me interesa» in a Grupo de Vida. The ediciones
 * come from the same session read as the home's Talleres tile
 * (cargarTalleresAbiertos); each distinct taller is checked once.
 *
 * Throws when the ediciones cannot be read (the home degrades it); a taller
 * whose check fails is left out. Nothing with Talleres off.
 */
import { isTalleresEnabled } from '@/lib/platform/talleres/flags'

export interface TallerCortoPlazo {
  readonly id: string
  readonly slug: string
  readonly nombre: string
  /** Some edición has enrollment open; otherwise one is en curso. */
  readonly abierto: boolean
}

type Respuesta = { data: unknown; error: { message?: string } | null }
type ClienteCortoPlazo = {
  from: (tabla: 'taller_ediciones') => { select: (columnas: string) => { in: (columna: string, valores: string[]) => PromiseLike<Respuesta> } }
  rpc: (fn: 'taller_es_corto_plazo', args: { p_taller: string }) => PromiseLike<Respuesta>
}

const ESTADOS = ['abierto', 'en_curso']
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

export async function cargarTalleresCortoPlazo(supabase: ClienteCortoPlazo): Promise<TallerCortoPlazo[]> {
  if (!isTalleresEnabled()) return []
  const { data, error } = await supabase.from('taller_ediciones').select('estado, taller:talleres!taller_id(id, slug, nombre)').in('estado', ESTADOS)
  if (error) throw new Error(error.message ?? 'error de Supabase')

  const talleres = new Map<string, { id: string; slug: string; nombre: string; abierto: boolean }>()
  for (const fila of Array.isArray(data) ? data : []) {
    const f = fila as { estado?: unknown; taller?: { id?: unknown; slug?: unknown; nombre?: unknown } | null }
    const id = texto(f.taller?.id)
    const slug = texto(f.taller?.slug)
    const nombre = texto(f.taller?.nombre)
    if (!id || !slug || !nombre) continue
    const previo = talleres.get(id)
    talleres.set(id, { id, slug, nombre, abierto: (previo?.abierto ?? false) || f.estado === 'abierto' })
  }

  const lista = [...talleres.values()]
  const esCortoPlazo = await Promise.all(
    lista.map(async (t) => {
      try {
        const { data: es, error: fallo } = await supabase.rpc('taller_es_corto_plazo', { p_taller: t.id })
        return !fallo && es === true
      } catch {
        return false
      }
    }),
  )
  return lista.filter((_, i) => esCortoPlazo[i]).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

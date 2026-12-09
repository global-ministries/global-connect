/**
 * The caller's answer to «¿Tienes hijos?» and their linked children across
 * Niños and Estudiantes (odd/tasks/mis-hijos-unificado.md T2, S1, S2): the
 * jsonb of mis_hijos_resumen() (20261208220000), read with the session client.
 * A 42501 (a minor, no person) or any other failure means "nothing to show":
 * null, never a throw, so the home and the menu degrade instead of breaking.
 */

export type RespuestaHijos = 'si' | 'no'

export type HijoResumen = {
  id: string
  nombre: string
  apellido: string
  /** A Niños ficha or the Niños age range. */
  enNinos: boolean
  /** An Estudiantes ficha or an active group membership. */
  enEstudiantes: boolean
}

export type ResumenMisHijos = {
  /** null: not answered yet. */
  respuesta: RespuestaHijos | null
  hijos: HijoResumen[]
}

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string => (typeof v === 'string' ? v : '')

export function parseResumenMisHijos(data: unknown): ResumenMisHijos | null {
  if (!esObjeto(data)) return null
  const respuesta = data.respuesta === 'si' || data.respuesta === 'no' ? data.respuesta : null
  const hijos = (Array.isArray(data.hijos) ? data.hijos : [])
    .filter((h): h is Objeto => esObjeto(h) && typeof h.id === 'string')
    .map((h) => ({
      id: h.id as string,
      nombre: texto(h.nombre),
      apellido: texto(h.apellido),
      enNinos: h.en_ninos === true,
      enEstudiantes: h.en_estudiantes === true,
    }))
  return { respuesta, hijos }
}

/** The children who attend Niños or Estudiantes: the ones the card, the menu and the tab count (L3). */
export function hijosVinculados(resumen: ResumenMisHijos | null): HijoResumen[] {
  return (resumen?.hijos ?? []).filter((h) => h.enNinos || h.enEstudiantes)
}

type ClienteResumen = {
  rpc: (fn: 'mis_hijos_resumen') => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>
}

export async function leerResumenMisHijos(supabase: ClienteResumen): Promise<ResumenMisHijos | null> {
  try {
    const { data, error } = await supabase.rpc('mis_hijos_resumen')
    if (error) {
      // 42501: a minor or no person; expected, nothing to show.
      if (error.code !== '42501') console.error('mis_hijos_resumen:', error.code ?? error.message ?? 'sin código')
      return null
    }
    return parseResumenMisHijos(data)
  } catch (error) {
    console.error('mis_hijos_resumen:', error instanceof Error ? error.message : error)
    return null
  }
}

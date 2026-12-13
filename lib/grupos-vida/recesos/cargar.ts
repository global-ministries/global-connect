/**
 * What the recesos screen reads on the server (odd/tasks/recesos-y-temporadas.md
 * T4, S1-S3; T3, S2), for both of its routes: recesos_listar of every ámbito
 * with the session client — sin_autoridad leaves that ámbito out, another
 * error keeps it with no list (its error state) — and, only for editors, the
 * campus (any ámbito) and segmentos (Grupos de Vida) of the form. A failed
 * option read leaves «Todos» as the only choice.
 */
import { AMBITOS_RECESO, esAmbitoReceso, leerRecesos, type AmbitoReceso, type OpcionAlcance, type RecesosAmbito } from '@/lib/grupos-vida/recesos/datos'
import type { createSupabaseServerClient } from '@/lib/supabase/server'

type Cliente = Pick<Awaited<ReturnType<typeof createSupabaseServerClient>>, 'rpc' | 'from'>

export type AmbitoCargado = { readonly ambito: AmbitoReceso; readonly datos: RecesosAmbito | null }

export type PantallaRecesos = {
  /** The ámbitos the caller reads, in the screen's order. */
  readonly ambitos: readonly AmbitoCargado[]
  readonly segmentos: readonly OpcionAlcance[]
  readonly campus: readonly OpcionAlcance[]
}

// Not in the generated types until `pnpm gen:types` runs after 20261208470000 (as lib/copiloto/cargar.ts).
type Rpc = (fn: 'recesos_listar', args: { p_ambito: AmbitoReceso }) => PromiseLike<{ data: unknown; error: { message?: string } | null }>

async function opcionesAlcance(supabase: Cliente, conSegmentos: boolean): Promise<{ segmentos: OpcionAlcance[]; campus: OpcionAlcance[] }> {
  const [segmentos, campus] = await Promise.all([
    conSegmentos ? supabase.from('segmentos').select('id, nombre, campus_id').order('nombre') : Promise.resolve({ data: [] }),
    supabase.from('campus').select('id, nombre').eq('activo', true).order('nombre'),
  ])
  const filasCampus = campus.data ?? []
  const nombreCampus = new Map(filasCampus.map((c) => [c.id, c.nombre]))
  return {
    // A segmento's name repeats across campus: its campus tells them apart.
    segmentos: (segmentos.data ?? []).map((s) => {
      const de = s.campus_id ? nombreCampus.get(s.campus_id) : undefined
      return { id: s.id, etiqueta: de ? `${s.nombre} · ${de}` : s.nombre }
    }),
    campus: filasCampus.map((c) => ({ id: c.id, etiqueta: c.nombre })),
  }
}

/** null: the caller reads no ámbito (the page sends them to Inicio). */
export async function cargarPantallaRecesos(supabase: Cliente): Promise<PantallaRecesos | null> {
  const rpc = supabase.rpc.bind(supabase) as unknown as Rpc
  const respuestas = await Promise.all(AMBITOS_RECESO.map(({ ambito }) => rpc('recesos_listar', { p_ambito: ambito })))
  const ambitos = AMBITOS_RECESO.flatMap(({ ambito }, i): AmbitoCargado[] => {
    const { data, error } = respuestas[i]
    if (error?.message === 'sin_autoridad') return []
    return [{ ambito, datos: error ? null : leerRecesos(data) }]
  })
  if (ambitos.length === 0) return null
  const editaGruposVida = ambitos.some((a) => a.ambito === 'grupos_vida' && a.datos?.puedeEditar)
  const edita = ambitos.some((a) => a.datos?.puedeEditar)
  const opciones = edita ? await opcionesAlcance(supabase, editaGruposVida) : { segmentos: [], campus: [] }
  return { ambitos, ...opciones }
}

/** The ámbito the screen opens: the one asked (?ambito=) when readable, else the first readable by `preferencia`. */
export function ambitoInicial(disponibles: readonly AmbitoReceso[], pedido: unknown, preferencia: readonly AmbitoReceso[]): AmbitoReceso {
  if (esAmbitoReceso(pedido) && disponibles.includes(pedido)) return pedido
  return preferencia.find((a) => disponibles.includes(a)) ?? disponibles[0]
}

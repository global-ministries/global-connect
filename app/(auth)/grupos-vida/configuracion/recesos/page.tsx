/**
 * Grupos de Vida — /grupos-vida/configuracion/recesos, «Semanas sin Grupos de
 * Vida» (RSC; odd/tasks/recesos-y-temporadas.md T4, S1-S3).
 *
 * The route guard runs first (gv-recesos: any session). recesos_listar
 * ('grupos_vida') decides who reads (admin, pastor, the Dirección de GdV,
 * director general, director de etapa; anyone else gets sin_autoridad and goes
 * to Inicio with the notice) and who edits (puede_editar: admin, pastor, the
 * Dirección de GdV, S3). The segmentos and campus for the form are read only
 * for editors; a failed read leaves «Todos» as the only choice.
 */
import { redirect } from 'next/navigation'

import { RecesosClient, type OpcionAlcance } from '@/components/grupos-vida/recesos/recesos-client'
import { leerRecesos } from '@/lib/grupos-vida/recesos/datos'
import { exigirAcceso, RUTA_SIN_ACCESO } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const metadata = { title: 'Semanas sin Grupos de Vida — Grupos de Vida' }

// Not in the generated types until `pnpm gen:types` runs after 20261208470000 (as lib/copiloto/cargar.ts).
type Rpc = (fn: 'recesos_listar', args: { p_ambito: 'grupos_vida' }) => PromiseLike<{ data: unknown; error: { message?: string } | null }>

type Cliente = Awaited<ReturnType<typeof createSupabaseServerClient>>

async function opcionesAlcance(supabase: Cliente): Promise<{ segmentos: OpcionAlcance[]; campus: OpcionAlcance[] }> {
  const [segmentos, campus] = await Promise.all([
    supabase.from('segmentos').select('id, nombre, campus_id').order('nombre'),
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

export default async function PaginaRecesos() {
  await exigirAcceso('/grupos-vida/configuracion/recesos')
  const supabase = await createSupabaseServerClient()
  const rpc = supabase.rpc.bind(supabase) as unknown as Rpc
  const { data, error } = await rpc('recesos_listar', { p_ambito: 'grupos_vida' })
  if (error?.message === 'sin_autoridad') redirect(RUTA_SIN_ACCESO)
  const datos = error ? null : leerRecesos(data)
  const opciones = datos?.puedeEditar ? await opcionesAlcance(supabase) : { segmentos: [], campus: [] }
  return <RecesosClient datos={datos} segmentos={opciones.segmentos} campus={opciones.campus} />
}

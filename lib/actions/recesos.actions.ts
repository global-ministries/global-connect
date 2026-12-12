'use server'

/**
 * Server actions of «Semanas sin Grupos de Vida» (odd/tasks/recesos-y-temporadas.md
 * T4, S1-S3): create, edit and delete a receso of Grupos de Vida through
 * recesos_guardar / recesos_eliminar (supabase/migrations/20261208470000_recesos.sql)
 * with the session client. The RPCs decide who may (admin, pastor, Dirección
 * de GdV; S3), validate the dates and the scope, and write nothing on error;
 * each error comes back as its Spanish copy (mensajeErrorReceso).
 */
import { revalidatePath } from 'next/cache'

import { mensajeErrorReceso } from '@/lib/grupos-vida/recesos/datos'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const RUTA = '/grupos-vida/configuracion/recesos'

export type ResultadoReceso = { ok: true; id: string } | { ok: false; mensaje: string }

export type RecesoAGuardar = {
  /** null or absent: a new receso. */
  id?: string | null
  fechaInicio: string
  fechaFin: string
  motivo: string
  segmentoId: string | null
  campusId: string | null
}

// Not in the generated types until `pnpm gen:types` runs after 20261208470000 (as lib/copiloto/cargar.ts).
type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>

async function llamar(fn: string, args: Record<string, unknown>, accion: 'guardar' | 'eliminar'): Promise<ResultadoReceso> {
  try {
    const supabase = await createSupabaseServerClient()
    const rpc = supabase.rpc.bind(supabase) as unknown as Rpc
    const { data, error } = await rpc(fn, args)
    if (error || typeof data !== 'string') return { ok: false, mensaje: mensajeErrorReceso(error, accion) }
    revalidatePath(RUTA)
    return { ok: true, id: data }
  } catch {
    return { ok: false, mensaje: mensajeErrorReceso(null, accion) }
  }
}

export async function guardarReceso(receso: RecesoAGuardar): Promise<ResultadoReceso> {
  return llamar(
    'recesos_guardar',
    {
      p_ambito: 'grupos_vida',
      // An empty date is a missing one: the RPC answers fechas_invalidas.
      p_fecha_inicio: receso.fechaInicio || null,
      p_fecha_fin: receso.fechaFin || null,
      p_motivo: receso.motivo,
      p_segmento: receso.segmentoId,
      p_campus: receso.campusId,
      p_id: receso.id ?? null,
    },
    'guardar',
  )
}

export async function eliminarReceso(id: string): Promise<ResultadoReceso> {
  return llamar('recesos_eliminar', { p_id: id }, 'eliminar')
}

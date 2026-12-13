'use server'

/**
 * Server actions of the recesos screen (odd/tasks/recesos-y-temporadas.md T4,
 * S1-S3; T3, S2): create, edit and delete a receso of any ámbito through
 * recesos_guardar / recesos_eliminar
 * (supabase/migrations/20261208510000_domingos_sin_servicio.sql) with the
 * session client. The RPCs decide who may (admin, pastor, Dirección de GdV;
 * the directors of an área for Dream Team, Niños and Estudiantes), validate
 * the dates and the scope, and write nothing on error; each error comes back
 * as the Spanish copy of its ámbito (mensajeErrorReceso).
 */
import { revalidatePath } from 'next/cache'

import { mensajeErrorReceso, type AmbitoReceso } from '@/lib/grupos-vida/recesos/datos'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/** The screen's two routes: Grupos de Vida's configuración and the neutral one of the directors. */
const RUTAS = ['/grupos-vida/configuracion/recesos', '/configuracion/recesos']

export type ResultadoReceso = { ok: true; id: string } | { ok: false; mensaje: string }

export type RecesoAGuardar = {
  ambito: AmbitoReceso
  /** null or absent: a new receso. */
  id?: string | null
  fechaInicio: string
  fechaFin: string
  motivo: string
  /** Grupos de Vida only. */
  segmentoId: string | null
  campusId: string | null
  /** The área (Dream Team equipo) of a Dream Team, Niños or Estudiantes receso. */
  equipoId: string | null
}

// Not in the generated types until `pnpm gen:types` runs after 20261208470000 (as lib/copiloto/cargar.ts).
type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>

async function llamar(fn: string, args: Record<string, unknown>, accion: 'guardar' | 'eliminar', ambito: AmbitoReceso): Promise<ResultadoReceso> {
  try {
    const supabase = await createSupabaseServerClient()
    const rpc = supabase.rpc.bind(supabase) as unknown as Rpc
    const { data, error } = await rpc(fn, args)
    if (error || typeof data !== 'string') return { ok: false, mensaje: mensajeErrorReceso(error, accion, ambito) }
    for (const ruta of RUTAS) revalidatePath(ruta)
    return { ok: true, id: data }
  } catch {
    return { ok: false, mensaje: mensajeErrorReceso(null, accion, ambito) }
  }
}

export async function guardarReceso(receso: RecesoAGuardar): Promise<ResultadoReceso> {
  const gruposVida = receso.ambito === 'grupos_vida'
  return llamar(
    'recesos_guardar',
    {
      p_ambito: receso.ambito,
      // An empty date is a missing one: the RPC answers fechas_invalidas.
      p_fecha_inicio: receso.fechaInicio || null,
      p_fecha_fin: receso.fechaFin || null,
      p_motivo: receso.motivo,
      // Grupos de Vida scopes by segmento, the other ámbitos by área.
      p_segmento: gruposVida ? receso.segmentoId : null,
      p_campus: receso.campusId,
      p_equipo: gruposVida ? null : receso.equipoId,
      p_id: receso.id ?? null,
    },
    'guardar',
    receso.ambito,
  )
}

export async function eliminarReceso(id: string, ambito: AmbitoReceso): Promise<ResultadoReceso> {
  return llamar('recesos_eliminar', { p_id: id }, 'eliminar', ambito)
}

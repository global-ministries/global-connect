'use server'

/**
 * Niños — calls from the salón to the parent inside the app
 * (odd/tasks/mis-hijos-unificado.md T5, S6): call, close, and «Voy en camino».
 *
 * Gate: an authenticated session and well-formed input only. Who may (the
 * salón team calls and closes; only the padre / tutor of that child answers),
 * custody and the active visit are checked again by the RPCs
 * (supabase/migrations/20261208260000_ninos_llamados_padres.sql), whose HINT
 * is returned as is. Nothing is revalidated: the salón and the parent's card
 * read the calls again on the client.
 */
import type { ErrorRpc, Resultado } from '@/lib/platform/ninos/custodia'
import { ERROR_LLAMADO, mensajeErrorLlamado, validarLlamado, type MotivoLlamado } from '@/lib/platform/ninos/llamados'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const DATOS_INVALIDOS = 'Revisa los datos e inténtalo de nuevo.'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const esUuid = (valor: unknown): valor is string => typeof valor === 'string' && UUID_RE.test(valor)

async function clienteConSesion() {
  const cliente = await createSupabaseServerClient()
  const {
    data: { user },
  } = await cliente.auth.getUser()
  return user ? cliente : null
}

/** Runs one RPC; its error becomes the Spanish sentence (42501 is expected, not logged). */
async function ejecutar<T>(
  rpc: string,
  llamada: () => PromiseLike<{ data: unknown; error: ErrorRpc | null }>,
  aDato: (data: unknown) => T,
): Promise<Resultado<T>> {
  try {
    const { data, error } = await llamada()
    if (error) {
      if (error.code !== '42501') console.error(`${rpc}:`, error.code ?? error.message)
      return { ok: false, message: mensajeErrorLlamado(error) }
    }
    return { ok: true, data: aDato(data) }
  } catch (error) {
    console.error(`${rpc}:`, error instanceof Error ? error.message : error)
    return { ok: false, message: ERROR_LLAMADO }
  }
}

export type LlamarPadreInput = { checkinId: string; motivo: MotivoLlamado; nota: string }

/** The salón calls the parent about one check-in; returns the call id. An empty note is left out (NULL). */
export async function llamarPadre(input: LlamarPadreInput): Promise<Resultado<{ id: string }>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!input || !esUuid(input.checkinId) || typeof input.nota !== 'string') return { ok: false, message: DATOS_INVALIDOS }
  const invalido = validarLlamado(input.motivo, input.nota)
  if (invalido) return { ok: false, message: invalido }

  const nota = input.nota.trim()
  return ejecutar(
    'ninos_llamar_padre',
    () => cliente.rpc('ninos_llamar_padre', { p_checkin: input.checkinId, p_motivo: input.motivo, ...(nota ? { p_nota: nota } : {}) }),
    (data) => ({ id: String(data) }),
  )
}

/** The salón closes a call. */
export async function cancelarLlamado(llamadoId: string): Promise<Resultado<null>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!esUuid(llamadoId)) return { ok: false, message: DATOS_INVALIDOS }
  return ejecutar('ninos_llamado_cancelar', () => cliente.rpc('ninos_llamado_cancelar', { p_llamado: llamadoId }), () => null)
}

/** The parent answers «Voy en camino». */
export async function atenderLlamado(llamadoId: string): Promise<Resultado<null>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  if (!esUuid(llamadoId)) return { ok: false, message: DATOS_INVALIDOS }
  return ejecutar('mis_llamados_atender', () => cliente.rpc('mis_llamados_atender', { p_llamado: llamadoId }), () => null)
}

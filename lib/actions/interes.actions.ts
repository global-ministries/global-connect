'use server'

/**
 * Server actions of recién llegados (odd/tasks/recien-llegados.md T3, T4;
 * S1, S3-S5).
 *
 * Interés en Grupo de Vida (supabase/migrations/20261208370000): the person
 * registers «Me interesa» with an optional day and zone from Inicio;
 * dirección (admin, pastor, director general) reads the list and marks an
 * interest ubicado or descartado at /grupos-vida/interesados, where a
 * director de etapa reads only the funnel.
 *
 * «Quiero servir» (supabase/migrations/20261208380000): the person who did
 * Próximo Paso picks áreas from Inicio; the Dream Team director sends each
 * request to DPS, Estudiantes or Niños at /dream-team/interesados, where
 * those leaders mark it contactado or close it.
 *
 * Gate: an authenticated session only. Who may do what is the database's
 * rule: each RPC raises its code as the message; here it becomes Spanish and
 * travels back with the code. A write revalidates the page that shows it.
 */

import { revalidatePath } from 'next/cache'

import { DIAS_SEMANA, MAX_ZONA, leerListadoInteresGrupoVida, leerMetricaEmbudo, type DiaSemana, type InteresadoGrupoVida, type MetricaEmbudo } from '@/lib/platform/interes/grupo-vida'
import { DESTINOS_SERVIR, MAX_COMENTARIO, leerBandejaServir, type BandejaServir, type DestinoServir, type EstadoServir } from '@/lib/platform/interes/servir'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export type ResultadoInteres<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly message: string; readonly codigo: string | null }

const RUTA_INICIO = '/dashboard'
const RUTA_INTERESADOS_GDV = '/grupos-vida/interesados'
const RUTA_INTERESADOS_SERVIR = '/dream-team/interesados'

const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MENSAJES_GRUPO_VIDA: Readonly<Record<string, string>> = {
  sin_ficha: 'No encontramos tu ficha. Escríbenos desde Ayuda.',
  dia_invalido: 'Elige un día de la lista.',
  texto_muy_largo: `La zona puede tener hasta ${MAX_ZONA} caracteres.`,
  menor_de_edad: 'Los Grupos de Vida son para mayores de 18 años.',
  ya_en_grupo_de_vida: 'Ya estás en un Grupo de Vida de esta temporada.',
  sin_autoridad: 'No tienes permiso para ver los interesados.',
  estado_invalido: 'Revisa los datos e inténtalo de nuevo.',
  interes_no_encontrado: 'Este interés ya no existe. Recarga la página.',
}

const MENSAJES_SERVIR: Readonly<Record<string, string>> = {
  sin_autoridad: 'No tienes permiso para atender esta solicitud.',
  solo_adultos: 'Servir en el Dream Team es para mayores de 18 años.',
  falta_proximo_paso: 'Para servir, primero haz Próximo Paso.',
  areas_requeridas: 'Elige al menos un área.',
  area_invalida: 'Una de las áreas ya no está disponible. Recarga la página.',
  texto_muy_largo: `El comentario puede tener hasta ${MAX_COMENTARIO} caracteres.`,
  destino_invalido: 'Elige DPS, Estudiantes o Niños.',
  solicitud_no_encontrada: 'Esta solicitud ya no existe. Recarga la página.',
  estado_invalido: 'Esta solicitud cambió. Recarga la página.',
}

const esUuid = (valor: unknown): valor is string => typeof valor === 'string' && UUID_RE.test(valor)
const limpio = (valor: unknown): string => (typeof valor === 'string' ? valor.trim() : '')

function fallo(mensajes: Readonly<Record<string, string>>, codigo: string): ResultadoInteres<never> {
  return { ok: false, message: mensajes[codigo], codigo }
}

/** The RPC's code in Spanish, or `general` when it is not one of the known codes. */
function falloRpc(mensajes: Readonly<Record<string, string>>, error: { message?: string }, general: string): ResultadoInteres<never> {
  const codigo = error.message
  return codigo && codigo in mensajes ? fallo(mensajes, codigo) : { ok: false, message: general, codigo: null }
}

async function clienteConSesion() {
  const cliente = await createSupabaseServerClient()
  const {
    data: { user },
  } = await cliente.auth.getUser()
  return user ? cliente : null
}

const sinSesion: ResultadoInteres<never> = { ok: false, message: SIN_SESION, codigo: null }

// ── Interés en Grupo de Vida ─────────────────────────────────────────

/** «Me interesa» (S1) with an optional day and zone; a second time updates both. */
export async function registrarInteresGrupoVida(input: { dia: DiaSemana | null; zona: string | null }): Promise<ResultadoInteres<{ id: string }>> {
  const dia = input?.dia ?? null
  const zona = limpio(input?.zona)
  if (dia !== null && !(DIAS_SEMANA as readonly string[]).includes(dia)) return fallo(MENSAJES_GRUPO_VIDA, 'dia_invalido')
  if (zona.length > MAX_ZONA) return fallo(MENSAJES_GRUPO_VIDA, 'texto_muy_largo')
  const cliente = await clienteConSesion()
  if (!cliente) return sinSesion

  const { data, error } = await cliente.rpc('interes_grupo_vida_registrar', { ...(dia ? { p_dia: dia } : {}), ...(zona ? { p_zona: zona } : {}) })
  if (error) return falloRpc(MENSAJES_GRUPO_VIDA, error, 'No se pudo registrar tu interés. Inténtalo de nuevo.')
  revalidatePath(RUTA_INICIO)
  return { ok: true, data: { id: typeof data === 'string' ? data : '' } }
}

const SIN_CARGAR_INTERESADOS = 'No se pudieron cargar los interesados.'

/** Dirección's list (S3): every interest in its scope, newest first. */
export async function listarInteresGrupoVida(): Promise<ResultadoInteres<InteresadoGrupoVida[]>> {
  const cliente = await clienteConSesion()
  if (!cliente) return sinSesion
  const { data, error } = await cliente.rpc('interes_grupo_vida_listado', {})
  if (error) return falloRpc(MENSAJES_GRUPO_VIDA, error, SIN_CARGAR_INTERESADOS)
  if (!Array.isArray(data)) return { ok: false, message: SIN_CARGAR_INTERESADOS, codigo: null }
  return { ok: true, data: leerListadoInteresGrupoVida(data) }
}

/** The funnel (S4): dirección and directores de etapa, each in their scope. */
export async function leerMetricaInteresGrupoVida(): Promise<ResultadoInteres<MetricaEmbudo>> {
  const cliente = await clienteConSesion()
  if (!cliente) return sinSesion
  const { data, error } = await cliente.rpc('interes_grupo_vida_metrica', {})
  if (error) return falloRpc(MENSAJES_GRUPO_VIDA, error, SIN_CARGAR_INTERESADOS)
  const metrica = leerMetricaEmbudo(data)
  return metrica ? { ok: true, data: metrica } : { ok: false, message: SIN_CARGAR_INTERESADOS, codigo: null }
}

/** Dirección marks an interest ubicado (given a place in a group) or descartado. */
export async function marcarInteresGrupoVida(input: { id: string; estado: 'ubicado' | 'descartado' }): Promise<ResultadoInteres<null>> {
  if (!esUuid(input?.id) || (input.estado !== 'ubicado' && input.estado !== 'descartado')) return fallo(MENSAJES_GRUPO_VIDA, 'estado_invalido')
  const cliente = await clienteConSesion()
  if (!cliente) return sinSesion
  const { error } = await cliente.rpc('interes_grupo_vida_marcar', { p_id: input.id, p_estado: input.estado })
  if (error) return falloRpc(MENSAJES_GRUPO_VIDA, error, 'No se pudo guardar. Inténtalo de nuevo.')
  revalidatePath(RUTA_INTERESADOS_GDV)
  return { ok: true, data: null }
}

// ── «Quiero servir» ──────────────────────────────────────────────────

/** The person's request (S5): the áreas they picked and an optional comment; a second time replaces both. */
export async function registrarInteresServir(input: { areas: readonly string[]; comentario: string | null }): Promise<ResultadoInteres<{ estado: EstadoServir }>> {
  const areas = Array.isArray(input?.areas) ? [...new Set(input.areas)] : []
  const comentario = limpio(input?.comentario)
  if (areas.length === 0) return fallo(MENSAJES_SERVIR, 'areas_requeridas')
  if (!areas.every(esUuid)) return fallo(MENSAJES_SERVIR, 'area_invalida')
  if (comentario.length > MAX_COMENTARIO) return fallo(MENSAJES_SERVIR, 'texto_muy_largo')
  const cliente = await clienteConSesion()
  if (!cliente) return sinSesion

  const { data, error } = await cliente.rpc('interes_servir_registrar', { p_areas: areas, ...(comentario ? { p_comentario: comentario } : {}) })
  if (error) return falloRpc(MENSAJES_SERVIR, error, 'No se pudo enviar tu solicitud. Inténtalo de nuevo.')
  revalidatePath(RUTA_INICIO)
  const estado = (data as { estado?: unknown } | null)?.estado
  return { ok: true, data: { estado: estado === 'enviado' || estado === 'contactado' ? estado : 'nuevo' } }
}

/** The requests the caller handles (the Dream Team director, or a ministry's leaders). */
export async function leerBandejaInteresServir(): Promise<ResultadoInteres<BandejaServir>> {
  const cliente = await clienteConSesion()
  if (!cliente) return sinSesion
  const { data, error } = await cliente.rpc('interes_servir_bandeja')
  if (error) return falloRpc(MENSAJES_SERVIR, error, 'No se pudieron cargar las solicitudes.')
  const bandeja = leerBandejaServir(data)
  return bandeja ? { ok: true, data: bandeja } : { ok: false, message: 'No se pudieron cargar las solicitudes.', codigo: null }
}

const SIN_GUARDAR_SERVIR = 'No se pudo guardar. Inténtalo de nuevo.'

async function escribirSolicitud(
  funcion: 'interes_servir_enviar' | 'interes_servir_contactado' | 'interes_servir_cerrar',
  args: { p_id: string; p_destino?: string },
): Promise<ResultadoInteres<null>> {
  const cliente = await clienteConSesion()
  if (!cliente) return sinSesion
  const { error } =
    funcion === 'interes_servir_enviar'
      ? await cliente.rpc(funcion, { p_id: args.p_id, p_destino: args.p_destino ?? '' })
      : await cliente.rpc(funcion, { p_id: args.p_id })
  if (error) return falloRpc(MENSAJES_SERVIR, error, SIN_GUARDAR_SERVIR)
  // The inbox and the home's «Para responder» count.
  revalidatePath(RUTA_INTERESADOS_SERVIR)
  revalidatePath(RUTA_INICIO)
  return { ok: true, data: null }
}

/** The Dream Team director sends a new request to DPS, Estudiantes or Niños. */
export async function enviarInteresServir(input: { id: string; destino: DestinoServir }): Promise<ResultadoInteres<null>> {
  if (!esUuid(input?.id)) return fallo(MENSAJES_SERVIR, 'solicitud_no_encontrada')
  if (!DESTINOS_SERVIR.includes(input.destino)) return fallo(MENSAJES_SERVIR, 'destino_invalido')
  return escribirSolicitud('interes_servir_enviar', { p_id: input.id, p_destino: input.destino })
}

/** The ministry's leader (or the Dream Team director) contacted the person. */
export async function marcarContactadoInteresServir(id: string): Promise<ResultadoInteres<null>> {
  if (!esUuid(id)) return fallo(MENSAJES_SERVIR, 'solicitud_no_encontrada')
  return escribirSolicitud('interes_servir_contactado', { p_id: id })
}

/** Closes an open request. */
export async function cerrarInteresServir(id: string): Promise<ResultadoInteres<null>> {
  if (!esUuid(id)) return fallo(MENSAJES_SERVIR, 'solicitud_no_encontrada')
  return escribirSolicitud('interes_servir_cerrar', { p_id: id })
}

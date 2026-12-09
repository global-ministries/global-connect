'use server'

/**
 * Estudiantes — server actions of the director's inbox
 * /estudiantes/solicitudes-padres (odd/tasks/mis-hijos-unificado.md, T3, S3,
 * L5): read the teen registration requests of parents and decide one.
 *
 * Gate: an authenticated session only. Who decides (level 3 on every
 * small-group sub-área of the request's ámbito in its campus), the matches and
 * the groups are checked again by estudiantes_registro_padre_pendientes /
 * estudiantes_registro_padre_decidir
 * (supabase/migrations/20261208230000_estudiantes_registro_por_padre.sql),
 * which raise their code as the message; here it becomes Spanish and travels
 * back with the code (the page shows not found for sin_autoridad). A decision
 * revalidates the inbox.
 */

import { revalidatePath } from 'next/cache'

import { createSupabaseServerClient } from '@/lib/supabase/server'

type CodigoError =
  | 'sin_autoridad'
  | 'datos_invalidos'
  | 'solicitud_no_encontrada'
  | 'solicitud_decidida'
  | 'motivo_requerido'
  | 'texto_muy_largo'
  | 'coincidencia_invalida'
  | 'vinculo_restringido'
  | 'relacion_existente'
  | 'grupo_invalido'
  | 'cedula_existente'
  | 'persona_en_otro_grupo'

export type ResultadoSolicitudesPadres<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly message: string; readonly codigo: CodigoError | null }

export interface CoincidenciaSolicitud {
  readonly id: string
  readonly nombre: string
  readonly apellido: string
  readonly fechaNacimiento: string | null
  /** Their active group in the request's campus. */
  readonly grupo: string | null
  readonly tienePadreOTutor: boolean
}

export interface GrupoSolicitud {
  readonly id: string
  readonly nombre: string
  readonly subarea: string
}

export interface SolicitudPadre {
  readonly id: string
  readonly nombre: string
  readonly apellido: string
  readonly genero: string
  readonly fechaNacimiento: string
  readonly anioEtiqueta: string
  readonly telefono: string | null
  readonly cedula: string | null
  readonly tipoRelacion: 'padre' | 'tutor'
  readonly recibidaAt: string
  readonly campus: string
  readonly ambito: string
  readonly solicitante: { readonly nombre: string; readonly apellido: string; readonly telefono: string | null }
  /** Active groups of the request's campus and ámbito, for an approval that creates. */
  readonly grupos: readonly GrupoSolicitud[]
  /** People already in Estudiantes with the same name and birth date (L5). */
  readonly coincidencias: readonly CoincidenciaSolicitud[]
}

export type DecisionSolicitudPadre =
  | { readonly solicitudId: string; readonly decision: 'vincular'; readonly existenteId: string }
  | { readonly solicitudId: string; readonly decision: 'crear'; readonly grupoId: string | null }
  | { readonly solicitudId: string; readonly decision: 'rechazar'; readonly motivo: string }

export interface ResultadoDecision {
  readonly estado: 'aprobada' | 'rechazada'
  readonly creado: boolean
}

const RUTA = '/estudiantes/solicitudes-padres'
const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const SIN_CARGAR = 'No se pudieron cargar las solicitudes.'
const SIN_GUARDAR = 'No se pudo guardar la decisión. Inténtalo de nuevo.'
const MAX_MOTIVO = 500
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MENSAJES: Record<CodigoError, string> = {
  sin_autoridad: 'No tienes permiso para decidir estas solicitudes.',
  datos_invalidos: 'Revisa los datos e inténtalo de nuevo.',
  solicitud_no_encontrada: 'Esta solicitud ya no existe. Recarga la página.',
  solicitud_decidida: 'Esta solicitud ya fue decidida. Recarga la página.',
  motivo_requerido: 'Escribe el motivo del rechazo.',
  texto_muy_largo: `El motivo puede tener hasta ${MAX_MOTIVO} caracteres.`,
  coincidencia_invalida: 'Ese estudiante ya no coincide con la solicitud. Recarga la página.',
  vinculo_restringido: 'No se puede vincular: hay una restricción de custodia para esta persona.',
  relacion_existente: 'Esa persona ya tiene otra relación con este estudiante. Revísala antes de vincular.',
  grupo_invalido: 'Elige un grupo activo de este campus y ámbito.',
  cedula_existente: 'Ya hay una persona con esa cédula. Revisa si es la misma o rechaza la solicitud.',
  persona_en_otro_grupo: 'Esta persona ya está en otro grupo de este ámbito.',
}

const esUuid = (valor: unknown): valor is string => typeof valor === 'string' && UUID_RE.test(valor)
const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === 'object' && valor !== null && !Array.isArray(valor)
const texto = (valor: unknown): string | null => (typeof valor === 'string' ? valor : null)

const fallo = (codigo: CodigoError): ResultadoSolicitudesPadres<never> => ({ ok: false, message: MENSAJES[codigo], codigo })

function codigoDe(error: { message?: string } | null): CodigoError | null {
  const mensaje = error?.message
  return mensaje && mensaje in MENSAJES ? (mensaje as CodigoError) : null
}

async function clienteConSesion() {
  const cliente = await createSupabaseServerClient()
  const {
    data: { user },
  } = await cliente.auth.getUser()
  return user ? cliente : null
}

function leerCoincidencia(valor: unknown): CoincidenciaSolicitud | null {
  if (!esObjeto(valor) || !esUuid(valor.id)) return null
  const nombre = texto(valor.nombre)
  if (nombre === null) return null
  return {
    id: valor.id,
    nombre,
    apellido: texto(valor.apellido) ?? '',
    fechaNacimiento: texto(valor.fecha_nacimiento),
    grupo: texto(valor.grupo),
    tienePadreOTutor: valor.tiene_padre_o_tutor === true,
  }
}

function leerGrupo(valor: unknown): GrupoSolicitud | null {
  if (!esObjeto(valor) || !esUuid(valor.id) || texto(valor.nombre) === null) return null
  return { id: valor.id, nombre: texto(valor.nombre)!, subarea: texto(valor.subarea) ?? '' }
}

const lista = <T>(valor: unknown, leer: (v: unknown) => T | null): T[] =>
  Array.isArray(valor) ? valor.map(leer).filter((x): x is T => x !== null) : []

function leerSolicitud(valor: unknown): SolicitudPadre | null {
  if (!esObjeto(valor) || !esUuid(valor.id)) return null
  const nombre = texto(valor.nombre)
  const apellido = texto(valor.apellido)
  const fechaNacimiento = texto(valor.fecha_nacimiento)
  const recibidaAt = texto(valor.created_at)
  const tipo = valor.tipo_relacion
  const solicitante = valor.solicitante
  if (!nombre || !apellido || !fechaNacimiento || !recibidaAt || (tipo !== 'padre' && tipo !== 'tutor') || !esObjeto(solicitante)) {
    return null
  }
  return {
    id: valor.id,
    nombre,
    apellido,
    genero: texto(valor.genero) ?? '',
    fechaNacimiento,
    anioEtiqueta: texto(valor.anio_etiqueta) ?? '',
    telefono: texto(valor.telefono),
    cedula: texto(valor.cedula),
    tipoRelacion: tipo,
    recibidaAt,
    campus: texto(valor.campus) ?? '',
    ambito: texto(valor.ambito) ?? '',
    solicitante: {
      nombre: texto(solicitante.nombre) ?? '',
      apellido: texto(solicitante.apellido) ?? '',
      telefono: texto(solicitante.telefono),
    },
    grupos: lista(valor.grupos, leerGrupo),
    coincidencias: lista(valor.coincidencias, leerCoincidencia),
  }
}

/** The pending requests the caller decides, oldest first. */
export async function listarSolicitudesPadres(): Promise<ResultadoSolicitudesPadres<SolicitudPadre[]>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION, codigo: null }

  const { data, error } = await cliente.rpc('estudiantes_registro_padre_pendientes', {})
  if (error) {
    const codigo = codigoDe(error)
    return codigo ? fallo(codigo) : { ok: false, message: SIN_CARGAR, codigo: null }
  }
  if (!Array.isArray(data)) return { ok: false, message: SIN_CARGAR, codigo: null }
  return { ok: true, data: lista(data, leerSolicitud) }
}

/** Links an existing student, creates a new one (optionally in a group) or rejects with a motivo. */
export async function decidirSolicitudPadre(input: DecisionSolicitudPadre): Promise<ResultadoSolicitudesPadres<ResultadoDecision>> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION, codigo: null }
  if (!esUuid(input?.solicitudId)) return fallo('datos_invalidos')

  let args: { p_solicitud: string; p_aprobar: boolean; p_existente?: string; p_grupo?: string; p_motivo?: string }
  if (input.decision === 'vincular') {
    if (!esUuid(input.existenteId)) return fallo('datos_invalidos')
    args = { p_solicitud: input.solicitudId, p_aprobar: true, p_existente: input.existenteId }
  } else if (input.decision === 'crear') {
    if (input.grupoId !== null && !esUuid(input.grupoId)) return fallo('datos_invalidos')
    args = { p_solicitud: input.solicitudId, p_aprobar: true, ...(input.grupoId ? { p_grupo: input.grupoId } : {}) }
  } else if (input.decision === 'rechazar') {
    const motivo = typeof input.motivo === 'string' ? input.motivo.trim() : ''
    if (!motivo) return fallo('motivo_requerido')
    if (motivo.length > MAX_MOTIVO) return fallo('texto_muy_largo')
    args = { p_solicitud: input.solicitudId, p_aprobar: false, p_motivo: motivo }
  } else {
    return fallo('datos_invalidos')
  }

  const { data, error } = await cliente.rpc('estudiantes_registro_padre_decidir', args)
  if (error) {
    const codigo = codigoDe(error)
    return codigo ? fallo(codigo) : { ok: false, message: SIN_GUARDAR, codigo: null }
  }

  revalidatePath(RUTA)
  const respuesta = esObjeto(data) ? data : {}
  return {
    ok: true,
    data: { estado: respuesta.estado === 'rechazada' ? 'rechazada' : 'aprobada', creado: respuesta.creado === true },
  }
}

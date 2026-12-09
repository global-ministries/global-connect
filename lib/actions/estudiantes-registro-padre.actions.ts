'use server'

/**
 * Estudiantes — server actions of the teen registration by a parent
 * (odd/tasks/mis-hijos-unificado.md, T3, T2b, S3, L5, L9): the parent's form
 * (components/estudiantes/registro-padre/) reads their campuses with the
 * school years of each and files the request; the director's inbox
 * /estudiantes/solicitudes-padres reads the pending requests and decides one.
 *
 * The parent's answer is the same whether the teen already exists or not
 * (L5): only ok, never the request id or a match.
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
  /** The parent matches an active custody restriction of this student: no link and no new student, only rejecting. */
  readonly restringido: boolean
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
  vinculo_restringido: 'No se puede aprobar: quien lo solicita tiene una restricción de custodia con este estudiante. Solo puedes rechazar la solicitud.',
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
    restringido: valor.restringido === true,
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

// ── The parent's side (T2b) ──────────────────────────────────────────

type CodigoSolicitar =
  | 'sin_autoridad'
  | 'datos_invalidos'
  | 'nombre_y_apellido_requeridos'
  | 'genero_requerido'
  | 'fecha_nacimiento_requerida'
  | 'edad_fuera_de_rango'
  | 'texto_muy_largo'
  | 'tipo_relacion_invalida'
  | 'campus_requerido'
  | 'campus_invalido'
  | 'anio_invalido'
  | 'solicitud_duplicada'

export type ResultadoSolicitarAdolescente =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string; readonly codigo: CodigoSolicitar | null }

/** A school year of the campus scale (estudiantes_escala_campus): «1er año» … «6to año». */
export interface GradoEstudiantes {
  readonly numero: number
  readonly etiqueta: string
}

export interface CampusRegistroAdolescente {
  readonly id: string
  readonly nombre: string
  readonly principal: boolean
  readonly grados: readonly GradoEstudiantes[]
}

export interface SolicitudAdolescente {
  readonly campusId: string
  readonly anio: number
  readonly nombre: string
  readonly apellido: string
  readonly genero: string
  /** YYYY-MM-DD. */
  readonly fechaNacimiento: string
  readonly telefono?: string
  readonly cedula?: string
  readonly tipo: string
}

const SIN_CARGAR_GRADOS = 'No pudimos cargar los años escolares. Cierra y vuelve a intentar.'
const SIN_ENVIAR = 'No pudimos enviar la solicitud. Inténtalo de nuevo.'
/** The longest text of the request (estudiantes_registro_padre_solicitar). */
const MAX_TEXTO = 80
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/

const MENSAJES_SOLICITAR: Record<CodigoSolicitar, string> = {
  sin_autoridad: 'Solo un adulto con cuenta puede registrar a su hijo en Estudiantes.',
  datos_invalidos: 'Revisa los datos e inténtalo de nuevo.',
  nombre_y_apellido_requeridos: 'Escribe el nombre y el apellido de tu hijo.',
  genero_requerido: 'Elige el género de tu hijo.',
  fecha_nacimiento_requerida: 'Escribe la fecha de nacimiento de tu hijo.',
  edad_fuera_de_rango: 'Estudiantes recibe adolescentes de 11 a 17 años. Revisa la fecha de nacimiento.',
  texto_muy_largo: `Cada dato puede tener hasta ${MAX_TEXTO} caracteres.`,
  tipo_relacion_invalida: 'Elige si eres su padre o madre, o su tutor.',
  campus_requerido: 'Elige el campus al que asiste tu hijo.',
  campus_invalido: 'Ese campus no está en tu cuenta. Recarga la página.',
  anio_invalido: 'Elige el año escolar de tu hijo.',
  solicitud_duplicada: 'Ya enviaste una solicitud para este hijo; la dirección de Estudiantes la revisará.',
}

const falloSolicitar = (codigo: CodigoSolicitar): ResultadoSolicitarAdolescente => ({ ok: false, message: MENSAJES_SOLICITAR[codigo], codigo })

function leerGrado(valor: unknown): GradoEstudiantes | null {
  if (!esObjeto(valor) || typeof valor.numero !== 'number' || texto(valor.etiqueta) === null) return null
  return { numero: valor.numero, etiqueta: texto(valor.etiqueta)! }
}

/**
 * My campuses (usuario_campus, the ones estudiantes_registro_padre_solicitar
 * accepts) with the school years of each, principal first; a campus without a
 * scale has no Estudiantes and is left out.
 */
export async function opcionesRegistroAdolescente(): Promise<
  { readonly ok: true; readonly data: CampusRegistroAdolescente[] } | { readonly ok: false; readonly message: string }
> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION }
  const sinCargar = { ok: false, message: SIN_CARGAR_GRADOS } as const

  const { data: yo, error: errorYo } = await cliente.rpc('get_my_internal_id')
  if (errorYo || !esUuid(yo)) return sinCargar
  // usuario_campus RLS lets an admin read every row: filter by me.
  const { data: filas, error } = await cliente.from('usuario_campus').select('es_campus_principal, campus:campus_id(id, nombre)').eq('usuario_id', yo)
  if (error || !Array.isArray(filas)) return sinCargar

  const campus = (filas as unknown[]).flatMap((fila) => {
    if (!esObjeto(fila) || !esObjeto(fila.campus) || !esUuid(fila.campus.id) || texto(fila.campus.nombre) === null) return []
    return [{ id: fila.campus.id, nombre: texto(fila.campus.nombre)!, principal: fila.es_campus_principal === true }]
  })
  const escalas = await Promise.all(campus.map((c) => cliente.rpc('estudiantes_escala_campus', { p_campus_id: c.id })))
  if (escalas.some((e) => e.error || !Array.isArray(e.data))) return sinCargar

  const data = campus
    .map((c, i) => ({ ...c, grados: lista(escalas[i].data, leerGrado).sort((a, b) => a.numero - b.numero) }))
    .filter((c) => c.grados.length > 0)
    .sort((a, b) => Number(b.principal) - Number(a.principal) || a.nombre.localeCompare(b.nombre, 'es'))
  return { ok: true, data }
}

/** Files the request for the director de Estudiantes; the answer never says whether the teen exists (L5). */
export async function solicitarRegistroAdolescente(input: SolicitudAdolescente): Promise<ResultadoSolicitarAdolescente> {
  const cliente = await clienteConSesion()
  if (!cliente) return { ok: false, message: SIN_SESION, codigo: null }

  const limpio = (valor: unknown) => (typeof valor === 'string' ? valor.trim() : '')
  const nombre = limpio(input?.nombre)
  const apellido = limpio(input?.apellido)
  const telefono = limpio(input?.telefono)
  const cedula = limpio(input?.cedula)
  if (!esUuid(input?.campusId)) return falloSolicitar('campus_requerido')
  if (!Number.isInteger(input.anio) || input.anio < 1) return falloSolicitar('anio_invalido')
  if (!nombre || !apellido) return falloSolicitar('nombre_y_apellido_requeridos')
  if (input.genero !== 'Masculino' && input.genero !== 'Femenino') return falloSolicitar('genero_requerido')
  if (typeof input.fechaNacimiento !== 'string' || !FECHA_RE.test(input.fechaNacimiento)) return falloSolicitar('fecha_nacimiento_requerida')
  if (input.tipo !== 'padre' && input.tipo !== 'tutor') return falloSolicitar('tipo_relacion_invalida')
  if ([nombre, apellido, telefono, cedula].some((t) => t.length > MAX_TEXTO)) return falloSolicitar('texto_muy_largo')

  const { error } = await cliente.rpc('estudiantes_registro_padre_solicitar', {
    p_datos: {
      nombre,
      apellido,
      genero: input.genero,
      fecha_nacimiento: input.fechaNacimiento,
      anio: input.anio,
      tipo: input.tipo,
      ...(telefono ? { telefono } : {}),
      ...(cedula ? { cedula } : {}),
    },
    p_campus: input.campusId,
  })
  if (error) {
    const mensaje = error.message
    return mensaje && mensaje in MENSAJES_SOLICITAR ? falloSolicitar(mensaje as CodigoSolicitar) : { ok: false, message: SIN_ENVIAR, codigo: null }
  }
  return { ok: true }
}

// ── The director's inbox (T3) ────────────────────────────────────────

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

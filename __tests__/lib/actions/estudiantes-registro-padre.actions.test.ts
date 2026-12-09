/**
 * Server actions of the director's inbox /estudiantes/solicitudes-padres
 * (odd/tasks/mis-hijos-unificado.md, T3, S3, L5): they read the pending
 * requests with estudiantes_registro_padre_pendientes and decide one with
 * estudiantes_registro_padre_decidir (link an existing student, create a new
 * one with an optional group, or reject with a motivo) through the session
 * client; they check the input before calling, revalidate the inbox only after
 * a decision worked and return the RPC errors in Spanish with their code.
 */
const rpc = jest.fn()
const getUser = jest.fn()
const revalidatePath = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, rpc }),
}))
jest.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }))

import { decidirSolicitudPadre, listarSolicitudesPadres } from '@/lib/actions/estudiantes-registro-padre.actions'

const SOLICITUD = 'a0000000-0000-4000-8000-000000000001'
const EXISTENTE = 'a0000000-0000-4000-8000-000000000020'
const GRUPO = 'a0000000-0000-4000-8000-000000000031'
const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const DATOS_INVALIDOS = 'Revisa los datos e inténtalo de nuevo.'

const FILA = {
  id: SOLICITUD,
  nombre: 'Lucía',
  apellido: 'Mora',
  genero: 'Femenino',
  fecha_nacimiento: '2012-05-04',
  anio: 2,
  anio_etiqueta: '2do año',
  telefono: null,
  cedula: 'V-30.111.222',
  tipo_relacion: 'padre',
  created_at: '2026-12-08T14:00:00+00:00',
  campus_id: 'c1',
  campus: 'Barquisimeto',
  ambito_id: 'amb1',
  ambito: 'Transit',
  solicitante: { id: 'p1', nombre: 'Pedro', apellido: 'Mora', telefono: '04140000000' },
  grupos: [{ id: GRUPO, nombre: '2do año · Chicas', subarea: 'Grupos de Chicas' }],
  coincidencias: [
    { id: EXISTENTE, nombre: 'Lucia', apellido: 'Mora', fecha_nacimiento: '2012-05-04', grupo: '2do año · Chicas', tiene_padre_o_tutor: false, restringido: false },
  ],
}

beforeEach(() => {
  rpc.mockReset()
  getUser.mockReset()
  revalidatePath.mockReset()
  getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
})

describe('listarSolicitudesPadres', () => {
  it('reads the pending requests with their groups and possible matches', async () => {
    rpc.mockResolvedValueOnce({ data: [FILA], error: null })
    expect(await listarSolicitudesPadres()).toEqual({
      ok: true,
      data: [
        {
          id: SOLICITUD,
          nombre: 'Lucía',
          apellido: 'Mora',
          genero: 'Femenino',
          fechaNacimiento: '2012-05-04',
          anioEtiqueta: '2do año',
          telefono: null,
          cedula: 'V-30.111.222',
          tipoRelacion: 'padre',
          recibidaAt: '2026-12-08T14:00:00+00:00',
          campus: 'Barquisimeto',
          ambito: 'Transit',
          solicitante: { nombre: 'Pedro', apellido: 'Mora', telefono: '04140000000' },
          grupos: [{ id: GRUPO, nombre: '2do año · Chicas', subarea: 'Grupos de Chicas' }],
          coincidencias: [
            { id: EXISTENTE, nombre: 'Lucia', apellido: 'Mora', fechaNacimiento: '2012-05-04', grupo: '2do año · Chicas', tienePadreOTutor: false, restringido: false },
          ],
        },
      ],
    })
    expect(rpc).toHaveBeenCalledWith('estudiantes_registro_padre_pendientes', {})
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  // H1: the parent matches an active custody restriction of that student — no link, no new student.
  it('reads a match that restricts the parent as restringido', async () => {
    rpc.mockResolvedValueOnce({ data: [{ ...FILA, coincidencias: [{ ...FILA.coincidencias[0], restringido: true }] }], error: null })
    const r = await listarSolicitudesPadres()
    expect(r.ok && r.data[0].coincidencias.map((c) => c.restringido)).toEqual([true])
  })

  it('skips malformed rows and reads an empty inbox', async () => {
    rpc.mockResolvedValueOnce({ data: [{ id: 3 }, 'x', FILA], error: null })
    const r = await listarSolicitudesPadres()
    expect(r.ok && r.data.map((s) => s.id)).toEqual([SOLICITUD])
    rpc.mockResolvedValueOnce({ data: [], error: null })
    expect(await listarSolicitudesPadres()).toEqual({ ok: true, data: [] })
  })

  it('returns sin_autoridad so the page shows not found', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
    expect(await listarSolicitudesPadres()).toEqual({ ok: false, message: 'No tienes permiso para decidir estas solicitudes.', codigo: 'sin_autoridad' })
  })

  it('explains an unknown error and a malformed answer', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'boom' } })
    expect(await listarSolicitudesPadres()).toEqual({ ok: false, message: 'No se pudieron cargar las solicitudes.', codigo: null })
    rpc.mockResolvedValueOnce({ data: { nada: true }, error: null })
    expect(await listarSolicitudesPadres()).toEqual({ ok: false, message: 'No se pudieron cargar las solicitudes.', codigo: null })
  })

  it('asks to sign in again without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    expect(await listarSolicitudesPadres()).toEqual({ ok: false, message: SIN_SESION, codigo: null })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('decidirSolicitudPadre', () => {
  it('links an existing student and revalidates the inbox', async () => {
    rpc.mockResolvedValueOnce({ data: { id: SOLICITUD, estado: 'aprobada', persona_id: EXISTENTE, creado: false, miembro_id: null }, error: null })
    expect(await decidirSolicitudPadre({ solicitudId: SOLICITUD, decision: 'vincular', existenteId: EXISTENTE })).toEqual({
      ok: true,
      data: { estado: 'aprobada', creado: false },
    })
    expect(rpc).toHaveBeenCalledWith('estudiantes_registro_padre_decidir', { p_solicitud: SOLICITUD, p_aprobar: true, p_existente: EXISTENTE })
    expect(revalidatePath.mock.calls).toEqual([['/estudiantes/solicitudes-padres']])
  })

  it('creates a new student with a group', async () => {
    rpc.mockResolvedValueOnce({ data: { estado: 'aprobada', creado: true }, error: null })
    expect(await decidirSolicitudPadre({ solicitudId: SOLICITUD, decision: 'crear', grupoId: GRUPO })).toEqual({
      ok: true,
      data: { estado: 'aprobada', creado: true },
    })
    expect(rpc).toHaveBeenCalledWith('estudiantes_registro_padre_decidir', { p_solicitud: SOLICITUD, p_aprobar: true, p_grupo: GRUPO })
  })

  it('creates a new student without a group', async () => {
    rpc.mockResolvedValueOnce({ data: { estado: 'aprobada', creado: true }, error: null })
    expect(await decidirSolicitudPadre({ solicitudId: SOLICITUD, decision: 'crear', grupoId: null })).toMatchObject({ ok: true })
    expect(rpc).toHaveBeenCalledWith('estudiantes_registro_padre_decidir', { p_solicitud: SOLICITUD, p_aprobar: true })
  })

  it('rejects with the trimmed motivo', async () => {
    rpc.mockResolvedValueOnce({ data: { estado: 'rechazada', creado: false }, error: null })
    expect(await decidirSolicitudPadre({ solicitudId: SOLICITUD, decision: 'rechazar', motivo: '  No es de este campus ' })).toEqual({
      ok: true,
      data: { estado: 'rechazada', creado: false },
    })
    expect(rpc).toHaveBeenCalledWith('estudiantes_registro_padre_decidir', { p_solicitud: SOLICITUD, p_aprobar: false, p_motivo: 'No es de este campus' })
  })

  it.each([
    ['a bad request id', { solicitudId: 'x', decision: 'crear', grupoId: null }, DATOS_INVALIDOS, 'datos_invalidos'],
    ['an unknown decision', { solicitudId: SOLICITUD, decision: 'aprobar' }, DATOS_INVALIDOS, 'datos_invalidos'],
    ['a bad student id', { solicitudId: SOLICITUD, decision: 'vincular', existenteId: 'x' }, DATOS_INVALIDOS, 'datos_invalidos'],
    ['a bad group id', { solicitudId: SOLICITUD, decision: 'crear', grupoId: 'x' }, DATOS_INVALIDOS, 'datos_invalidos'],
    ['a rejection without motivo', { solicitudId: SOLICITUD, decision: 'rechazar', motivo: '   ' }, 'Escribe el motivo del rechazo.', 'motivo_requerido'],
    ['a motivo over 500 characters', { solicitudId: SOLICITUD, decision: 'rechazar', motivo: 'x'.repeat(501) }, 'El motivo puede tener hasta 500 caracteres.', 'texto_muy_largo'],
  ])('refuses %s before calling', async (_caso, input, message, codigo) => {
    expect(await decidirSolicitudPadre(input as never)).toEqual({ ok: false, message, codigo })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('asks to sign in again without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    expect(await decidirSolicitudPadre({ solicitudId: SOLICITUD, decision: 'crear', grupoId: null })).toEqual({ ok: false, message: SIN_SESION, codigo: null })
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    [{ code: '42501', message: 'sin_autoridad' }, 'No tienes permiso para decidir estas solicitudes.', 'sin_autoridad'],
    [{ code: '22023', message: 'solicitud_decidida' }, 'Esta solicitud ya fue decidida. Recarga la página.', 'solicitud_decidida'],
    [{ code: '22023', message: 'solicitud_no_encontrada' }, 'Esta solicitud ya no existe. Recarga la página.', 'solicitud_no_encontrada'],
    [{ code: '22023', message: 'coincidencia_invalida' }, 'Ese estudiante ya no coincide con la solicitud. Recarga la página.', 'coincidencia_invalida'],
    [
      { code: '42501', message: 'vinculo_restringido' },
      'No se puede aprobar: quien lo solicita tiene una restricción de custodia con este estudiante. Solo puedes rechazar la solicitud.',
      'vinculo_restringido',
    ],
    [{ code: '23505', message: 'relacion_existente' }, 'Esa persona ya tiene otra relación con este estudiante. Revísala antes de vincular.', 'relacion_existente'],
    [{ code: '22023', message: 'grupo_invalido' }, 'Elige un grupo activo de este campus y ámbito.', 'grupo_invalido'],
    [{ code: '23505', message: 'cedula_existente' }, 'Ya hay una persona con esa cédula. Revisa si es la misma o rechaza la solicitud.', 'cedula_existente'],
    [{ code: '23505', message: 'persona_en_otro_grupo' }, 'Esta persona ya está en otro grupo de este ámbito.', 'persona_en_otro_grupo'],
    [{ code: 'XX000', message: 'boom' }, 'No se pudo guardar la decisión. Inténtalo de nuevo.', null],
  ])('explains the error %o and revalidates nothing', async (error, message, codigo) => {
    rpc.mockResolvedValueOnce({ data: null, error })
    expect(await decidirSolicitudPadre({ solicitudId: SOLICITUD, decision: 'crear', grupoId: null })).toEqual({ ok: false, message, codigo })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

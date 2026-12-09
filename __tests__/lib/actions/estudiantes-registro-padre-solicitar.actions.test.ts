/**
 * The parent's side of the teen registration (odd/tasks/mis-hijos-unificado.md
 * T2b, S3, L9): opcionesRegistroAdolescente reads the parent's campuses with
 * the school years of each (estudiantes_escala_campus), and
 * solicitarRegistroAdolescente files the request with
 * estudiantes_registro_padre_solicitar. The answer is the same whether the
 * teen exists or not (never the request id or a match), and the RPC errors
 * come back in Spanish with their code.
 */
const rpc = jest.fn()
const getUser = jest.fn()
const revalidatePath = jest.fn()
const eq = jest.fn()
const select = jest.fn(() => ({ eq }))
const from = jest.fn((_tabla: string) => ({ select }))

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, rpc, from }),
}))
jest.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }))

import { opcionesRegistroAdolescente, solicitarRegistroAdolescente } from '@/lib/actions/estudiantes-registro-padre.actions'

const YO = 'b0000000-0000-4000-8000-000000000001'
const BQTO = 'c0000000-0000-4000-8000-000000000001'
const CABUDARE = 'c0000000-0000-4000-8000-000000000002'
const SIN_ESCALA = 'c0000000-0000-4000-8000-000000000003'
const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const SIN_CARGAR = 'No pudimos cargar los años escolares. Cierra y vuelve a intentar.'

const escala = (etiquetas: string[]) =>
  etiquetas.map((etiqueta, i) => ({ numero: i + 1, etiqueta, ambito_id: 'amb', ambito: i < 3 ? 'Transit' : 'Inside Out' }))

const SOLICITUD = {
  campusId: BQTO,
  anio: 2,
  nombre: '  Lucía ',
  apellido: 'Mora',
  genero: 'Femenino',
  fechaNacimiento: '2013-05-04',
  telefono: ' 0414-0000000 ',
  cedula: '',
  tipo: 'padre',
} as const

beforeEach(() => {
  rpc.mockReset()
  getUser.mockReset()
  revalidatePath.mockReset()
  eq.mockReset()
  from.mockClear()
  select.mockClear()
  getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
})

describe('opcionesRegistroAdolescente', () => {
  function conCampus(filas: unknown[]) {
    eq.mockResolvedValueOnce({ data: filas, error: null })
  }

  it('reads my campuses with their school years, principal first, and leaves out a campus without a scale', async () => {
    rpc.mockImplementation(async (nombre: string, args?: { p_campus_id: string }) => {
      if (nombre === 'get_my_internal_id') return { data: YO, error: null }
      if (args?.p_campus_id === BQTO) return { data: escala(['1er año', '2do año', '3er año', '4to año', '5to año', '6to año']), error: null }
      if (args?.p_campus_id === CABUDARE) return { data: escala(['1er año', '2do año']), error: null }
      return { data: [], error: null }
    })
    conCampus([
      { es_campus_principal: false, campus: { id: CABUDARE, nombre: 'Cabudare' } },
      { es_campus_principal: true, campus: { id: BQTO, nombre: 'Barquisimeto' } },
      { es_campus_principal: false, campus: { id: SIN_ESCALA, nombre: 'Quíbor' } },
    ])

    expect(await opcionesRegistroAdolescente()).toEqual({
      ok: true,
      data: [
        {
          id: BQTO,
          nombre: 'Barquisimeto',
          principal: true,
          grados: [
            { numero: 1, etiqueta: '1er año' },
            { numero: 2, etiqueta: '2do año' },
            { numero: 3, etiqueta: '3er año' },
            { numero: 4, etiqueta: '4to año' },
            { numero: 5, etiqueta: '5to año' },
            { numero: 6, etiqueta: '6to año' },
          ],
        },
        { id: CABUDARE, nombre: 'Cabudare', principal: false, grados: [{ numero: 1, etiqueta: '1er año' }, { numero: 2, etiqueta: '2do año' }] },
      ],
    })
    expect(from).toHaveBeenCalledWith('usuario_campus')
    expect(eq).toHaveBeenCalledWith('usuario_id', YO)
    expect(rpc).toHaveBeenCalledWith('estudiantes_escala_campus', { p_campus_id: BQTO })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('reads an empty list when none of my campuses has Estudiantes', async () => {
    rpc.mockImplementation(async (nombre: string) => (nombre === 'get_my_internal_id' ? { data: YO, error: null } : { data: [], error: null }))
    conCampus([{ es_campus_principal: true, campus: { id: SIN_ESCALA, nombre: 'Quíbor' } }])
    expect(await opcionesRegistroAdolescente()).toEqual({ ok: true, data: [] })
  })

  it.each([
    ['my person cannot be read', () => rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } })],
    [
      'my campuses cannot be read',
      () => {
        rpc.mockResolvedValueOnce({ data: YO, error: null })
        eq.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'boom' } })
      },
    ],
    [
      'a scale cannot be read',
      () => {
        rpc.mockResolvedValueOnce({ data: YO, error: null }).mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'sin_autoridad' } })
        conCampus([{ es_campus_principal: true, campus: { id: BQTO, nombre: 'Barquisimeto' } }])
      },
    ],
  ])('explains it when %s', async (_caso, preparar) => {
    preparar()
    expect(await opcionesRegistroAdolescente()).toEqual({ ok: false, message: SIN_CARGAR })
  })

  it('asks to sign in again without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    expect(await opcionesRegistroAdolescente()).toEqual({ ok: false, message: SIN_SESION })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('solicitarRegistroAdolescente', () => {
  it('files the request with the trimmed data and the chosen campus, and answers only ok', async () => {
    rpc.mockResolvedValueOnce({ data: { id: 'a0000000-0000-4000-8000-000000000001', estado: 'pendiente' }, error: null })

    expect(await solicitarRegistroAdolescente(SOLICITUD)).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('estudiantes_registro_padre_solicitar', {
      p_datos: { nombre: 'Lucía', apellido: 'Mora', genero: 'Femenino', fecha_nacimiento: '2013-05-04', anio: 2, tipo: 'padre', telefono: '0414-0000000' },
      p_campus: BQTO,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  // L5: whatever the RPC answers, the parent gets exactly {ok: true}, and nothing else is read or written.
  it('answers exactly {ok: true} and calls only estudiantes_registro_padre_solicitar', async () => {
    rpc.mockResolvedValueOnce({ data: { id: 'a0000000-0000-4000-8000-000000000001', estado: 'pendiente', coincidencias: 1 }, error: null })

    const r = await solicitarRegistroAdolescente(SOLICITUD)
    expect(r).toStrictEqual({ ok: true })
    expect(Object.keys(r)).toEqual(['ok'])
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc.mock.calls[0][0]).toBe('estudiantes_registro_padre_solicitar')
    expect(from).not.toHaveBeenCalled()
  })

  it('sends a tutor with their cédula', async () => {
    rpc.mockResolvedValueOnce({ data: { id: 'x', estado: 'pendiente' }, error: null })
    await solicitarRegistroAdolescente({ ...SOLICITUD, tipo: 'tutor', telefono: '', cedula: 'V-30.111.222' })
    expect(rpc.mock.calls[0][1].p_datos).toEqual({
      nombre: 'Lucía', apellido: 'Mora', genero: 'Femenino', fecha_nacimiento: '2013-05-04', anio: 2, tipo: 'tutor', cedula: 'V-30.111.222',
    })
  })

  it.each([
    ['no campus', { campusId: '' }, 'Elige el campus al que asiste tu hijo.', 'campus_requerido'],
    ['no school year', { anio: 0 }, 'Elige el año escolar de tu hijo.', 'anio_invalido'],
    ['no name', { nombre: '   ' }, 'Escribe el nombre y el apellido de tu hijo.', 'nombre_y_apellido_requeridos'],
    ['no surname', { apellido: '' }, 'Escribe el nombre y el apellido de tu hijo.', 'nombre_y_apellido_requeridos'],
    ['no gender', { genero: '' }, 'Elige el género de tu hijo.', 'genero_requerido'],
    ['no birth date', { fechaNacimiento: '' }, 'Escribe la fecha de nacimiento de tu hijo.', 'fecha_nacimiento_requerida'],
    ['no relation', { tipo: 'abuelo' }, 'Elige si eres su padre o madre, o su tutor.', 'tipo_relacion_invalida'],
    ['a name over 80 characters', { nombre: 'x'.repeat(81) }, 'Cada dato puede tener hasta 80 caracteres.', 'texto_muy_largo'],
  ])('refuses %s before calling', async (_caso, cambio, message, codigo) => {
    expect(await solicitarRegistroAdolescente({ ...SOLICITUD, ...cambio } as never)).toEqual({ ok: false, message, codigo })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('asks to sign in again without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    expect(await solicitarRegistroAdolescente(SOLICITUD)).toEqual({ ok: false, message: SIN_SESION, codigo: null })
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    [{ code: '42501', message: 'sin_autoridad' }, 'Solo un adulto con cuenta puede registrar a su hijo en Estudiantes.', 'sin_autoridad'],
    [{ code: '22023', message: 'datos_invalidos' }, 'Revisa los datos e inténtalo de nuevo.', 'datos_invalidos'],
    [{ code: '22023', message: 'nombre_y_apellido_requeridos' }, 'Escribe el nombre y el apellido de tu hijo.', 'nombre_y_apellido_requeridos'],
    [{ code: '22023', message: 'genero_requerido' }, 'Elige el género de tu hijo.', 'genero_requerido'],
    [{ code: '22023', message: 'fecha_nacimiento_requerida' }, 'Escribe la fecha de nacimiento de tu hijo.', 'fecha_nacimiento_requerida'],
    [{ code: '22023', message: 'edad_fuera_de_rango' }, 'Estudiantes recibe adolescentes de 11 a 17 años. Revisa la fecha de nacimiento.', 'edad_fuera_de_rango'],
    [{ code: '22023', message: 'texto_muy_largo' }, 'Cada dato puede tener hasta 80 caracteres.', 'texto_muy_largo'],
    [{ code: '22023', message: 'tipo_relacion_invalida' }, 'Elige si eres su padre o madre, o su tutor.', 'tipo_relacion_invalida'],
    [{ code: '22023', message: 'campus_requerido' }, 'Elige el campus al que asiste tu hijo.', 'campus_requerido'],
    [{ code: '22023', message: 'campus_invalido' }, 'Ese campus no está en tu cuenta. Recarga la página.', 'campus_invalido'],
    [{ code: '22023', message: 'anio_invalido' }, 'Elige el año escolar de tu hijo.', 'anio_invalido'],
    [{ code: '23505', message: 'solicitud_duplicada' }, 'Ya enviaste una solicitud para este hijo; la dirección de Estudiantes la revisará.', 'solicitud_duplicada'],
    [{ code: 'XX000', message: 'boom' }, 'No pudimos enviar la solicitud. Inténtalo de nuevo.', null],
  ])('explains the error %o', async (error, message, codigo) => {
    rpc.mockResolvedValueOnce({ data: null, error })
    expect(await solicitarRegistroAdolescente(SOLICITUD)).toEqual({ ok: false, message, codigo })
  })
})

/**
 * Server actions of recién llegados (odd/tasks/recien-llegados.md T3, T4;
 * S1, S3-S5): the person registers interest in a Grupo de Vida or in serving;
 * dirección reads the list and the funnel and marks an interest; the Dream
 * Team director sends a «Quiero servir» request to DPS / Estudiantes / Niños
 * and their leaders mark it contactado or close it. Each one goes through the
 * session client to its RPC, checks the input before calling, revalidates
 * only after a write worked and returns the RPC errors in Spanish with their
 * code.
 */
const rpc = jest.fn()
const getUser = jest.fn()
const revalidatePath = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, rpc }),
}))
jest.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }))

import {
  cerrarInteresServir,
  enviarInteresServir,
  leerBandejaInteresServir,
  leerMetricaInteresGrupoVida,
  listarInteresGrupoVida,
  marcarContactadoInteresServir,
  marcarInteresGrupoVida,
  registrarInteresGrupoVida,
  registrarInteresServir,
} from '@/lib/actions/interes.actions'

const ID = 'a0000000-0000-4000-8000-000000000001'
const AREA = 'a0000000-0000-4000-8000-000000000011'
const AREA2 = 'a0000000-0000-4000-8000-000000000012'
const SIN_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión.'
const REVISA = 'Revisa los datos e inténtalo de nuevo.'

beforeEach(() => {
  rpc.mockReset()
  getUser.mockReset()
  revalidatePath.mockReset()
  getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
})

describe('registrarInteresGrupoVida (S1)', () => {
  it('registers «Me interesa» with the trimmed preferences and refreshes Inicio', async () => {
    rpc.mockResolvedValueOnce({ data: ID, error: null })
    expect(await registrarInteresGrupoVida({ dia: 'Martes', zona: '  Zona Este ' })).toEqual({ ok: true, data: { id: ID } })
    expect(rpc).toHaveBeenCalledWith('interes_grupo_vida_registrar', { p_dia: 'Martes', p_zona: 'Zona Este' })
    expect(revalidatePath.mock.calls).toEqual([['/dashboard']])
  })

  it('leaves out a preference not given (the RPC default is NULL, so a re-registration clears it)', async () => {
    rpc.mockResolvedValueOnce({ data: ID, error: null })
    await registrarInteresGrupoVida({ dia: null, zona: '   ' })
    expect(rpc).toHaveBeenCalledWith('interes_grupo_vida_registrar', {})
  })

  it.each([
    ['an unknown day', { dia: 'Lunes ', zona: null }, 'Elige un día de la lista.', 'dia_invalido'],
    ['a zone over 80 characters', { dia: null, zona: 'x'.repeat(81) }, 'La zona puede tener hasta 80 caracteres.', 'texto_muy_largo'],
  ])('refuses %s before calling', async (_caso, input, message, codigo) => {
    expect(await registrarInteresGrupoVida(input as never)).toEqual({ ok: false, message, codigo })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    ['sin_ficha', 'No encontramos tu ficha. Escríbenos desde Ayuda.'],
    ['menor_de_edad', 'Los Grupos de Vida son para mayores de 18 años.'],
    ['ya_en_grupo_de_vida', 'Ya estás en un Grupo de Vida de esta temporada.'],
    ['dia_invalido', 'Elige un día de la lista.'],
  ])('explains %s and refreshes nothing', async (codigo, message) => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: codigo } })
    expect(await registrarInteresGrupoVida({ dia: null, zona: null })).toEqual({ ok: false, message, codigo })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('explains an unknown error', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } })
    expect(await registrarInteresGrupoVida({ dia: null, zona: null })).toEqual({ ok: false, message: 'No se pudo registrar tu interés. Inténtalo de nuevo.', codigo: null })
  })

  it('asks to sign in again without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } })
    expect(await registrarInteresGrupoVida({ dia: null, zona: null })).toEqual({ ok: false, message: SIN_SESION, codigo: null })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('dirección: listado, métrica y marcar (S3, S4)', () => {
  it('reads the list', async () => {
    rpc.mockResolvedValueOnce({
      data: [{ id: ID, usuario_id: 'u-1', nombre: 'Ana', apellido: 'Pérez', telefono: null, email: null, dia_preferido: null, zona: null, campus_id: null, created_at: '2026-12-01T10:00:00Z', estado: 'abierto', inicio_corto_plazo: false, entro_grupo_vida: false }],
      error: null,
    })
    const r = await listarInteresGrupoVida()
    expect(r.ok && r.data.map((f) => f.nombre)).toEqual(['Ana'])
    expect(rpc).toHaveBeenCalledWith('interes_grupo_vida_listado', {})
  })

  it('reads the funnel', async () => {
    rpc.mockResolvedValueOnce({ data: { totales: { interesados: 1, iniciaron_corto_plazo: 0, entraron_grupo_vida: 0, sin_accion: 1 }, por_semana: [] }, error: null })
    expect(await leerMetricaInteresGrupoVida()).toEqual({
      ok: true,
      data: { totales: { interesados: 1, iniciaronCortoPlazo: 0, entraronGrupoVida: 0, sinAccion: 1 }, porSemana: [] },
    })
    expect(rpc).toHaveBeenCalledWith('interes_grupo_vida_metrica', {})
  })

  it('returns sin_autoridad with its code, and a malformed answer as a load error', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'sin_autoridad' } })
    expect(await listarInteresGrupoVida()).toEqual({ ok: false, message: 'No tienes permiso para ver los interesados.', codigo: 'sin_autoridad' })
    rpc.mockResolvedValueOnce({ data: 'x', error: null })
    expect(await leerMetricaInteresGrupoVida()).toEqual({ ok: false, message: 'No se pudieron cargar los interesados.', codigo: null })
  })

  it.each(['ubicado', 'descartado'] as const)('marks %s and refreshes the page', async (estado) => {
    rpc.mockResolvedValueOnce({ data: null, error: null })
    expect(await marcarInteresGrupoVida({ id: ID, estado })).toEqual({ ok: true, data: null })
    expect(rpc).toHaveBeenCalledWith('interes_grupo_vida_marcar', { p_id: ID, p_estado: estado })
    expect(revalidatePath.mock.calls).toEqual([['/grupos-vida/interesados']])
  })

  it.each([
    ['a bad id', { id: 'x', estado: 'ubicado' }],
    ['another estado', { id: ID, estado: 'abierto' }],
  ])('refuses %s before calling', async (_caso, input) => {
    expect(await marcarInteresGrupoVida(input as never)).toEqual({ ok: false, message: REVISA, codigo: 'estado_invalido' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('explains a missing interest', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'interes_no_encontrado' } })
    expect(await marcarInteresGrupoVida({ id: ID, estado: 'ubicado' })).toEqual({ ok: false, message: 'Este interés ya no existe. Recarga la página.', codigo: 'interes_no_encontrado' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('registrarInteresServir (S5)', () => {
  it('sends the áreas without repeats and the trimmed comment, then refreshes Inicio', async () => {
    rpc.mockResolvedValueOnce({ data: { id: ID, estado: 'nuevo', areas: [AREA, AREA2], comentario: 'Domingos' }, error: null })
    expect(await registrarInteresServir({ areas: [AREA, AREA2, AREA], comentario: ' Domingos ' })).toEqual({ ok: true, data: { estado: 'nuevo' } })
    expect(rpc).toHaveBeenCalledWith('interes_servir_registrar', { p_areas: [AREA, AREA2], p_comentario: 'Domingos' })
    expect(revalidatePath.mock.calls).toEqual([['/dashboard']])
  })

  it('a blank comment is left out (NULL)', async () => {
    rpc.mockResolvedValueOnce({ data: { id: ID, estado: 'enviado' }, error: null })
    expect(await registrarInteresServir({ areas: [AREA], comentario: '  ' })).toEqual({ ok: true, data: { estado: 'enviado' } })
    expect(rpc).toHaveBeenCalledWith('interes_servir_registrar', { p_areas: [AREA] })
  })

  it.each([
    ['no área', { areas: [], comentario: null }, 'Elige al menos un área.', 'areas_requeridas'],
    ['a bad área id', { areas: ['x'], comentario: null }, 'Una de las áreas ya no está disponible. Recarga la página.', 'area_invalida'],
    ['a comment over 300 characters', { areas: [AREA], comentario: 'x'.repeat(301) }, 'El comentario puede tener hasta 300 caracteres.', 'texto_muy_largo'],
  ])('refuses %s before calling', async (_caso, input, message, codigo) => {
    expect(await registrarInteresServir(input)).toEqual({ ok: false, message, codigo })
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    ['falta_proximo_paso', 'Para servir, primero haz Próximo Paso.'],
    ['solo_adultos', 'Servir en el Dream Team es para mayores de 18 años.'],
    ['area_invalida', 'Una de las áreas ya no está disponible. Recarga la página.'],
  ])('explains %s', async (codigo, message) => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: codigo } })
    expect(await registrarInteresServir({ areas: [AREA], comentario: null })).toEqual({ ok: false, message, codigo })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('the inbox of «Quiero servir» (S5)', () => {
  it('reads the inbox', async () => {
    rpc.mockResolvedValueOnce({ data: { director_dream_team: true, destinos: [], solicitudes: [] }, error: null })
    expect(await leerBandejaInteresServir()).toEqual({ ok: true, data: { directorDreamTeam: true, destinos: [], solicitudes: [] } })
    expect(rpc).toHaveBeenCalledWith('interes_servir_bandeja')
  })

  it('sends a request to a ministry and refreshes the inbox and Inicio', async () => {
    rpc.mockResolvedValueOnce({ data: { id: ID, estado: 'enviado', destino: 'ninos' }, error: null })
    expect(await enviarInteresServir({ id: ID, destino: 'ninos' })).toEqual({ ok: true, data: null })
    expect(rpc).toHaveBeenCalledWith('interes_servir_enviar', { p_id: ID, p_destino: 'ninos' })
    expect(revalidatePath.mock.calls).toEqual([['/dream-team/interesados'], ['/dashboard']])
  })

  it('refuses an unknown ministry before calling', async () => {
    expect(await enviarInteresServir({ id: ID, destino: 'otro' as never })).toEqual({ ok: false, message: 'Elige DPS, Estudiantes o Niños.', codigo: 'destino_invalido' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('marks contactado and closes', async () => {
    rpc.mockResolvedValue({ data: { id: ID }, error: null })
    expect(await marcarContactadoInteresServir(ID)).toEqual({ ok: true, data: null })
    expect(await cerrarInteresServir(ID)).toEqual({ ok: true, data: null })
    expect(rpc.mock.calls).toEqual([
      ['interes_servir_contactado', { p_id: ID }],
      ['interes_servir_cerrar', { p_id: ID }],
    ])
  })

  it.each([
    ['sin_autoridad', 'No tienes permiso para atender esta solicitud.'],
    ['estado_invalido', 'Esta solicitud cambió. Recarga la página.'],
    ['solicitud_no_encontrada', 'Esta solicitud ya no existe. Recarga la página.'],
  ])('explains %s and refreshes nothing', async (codigo, message) => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: codigo } })
    expect(await cerrarInteresServir(ID)).toEqual({ ok: false, message, codigo })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('refuses a bad id before calling', async () => {
    expect(await marcarContactadoInteresServir('x')).toEqual({ ok: false, message: 'Esta solicitud ya no existe. Recarga la página.', codigo: 'solicitud_no_encontrada' })
    expect(rpc).not.toHaveBeenCalled()
  })
})

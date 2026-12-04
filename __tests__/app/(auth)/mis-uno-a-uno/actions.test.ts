/**
 * @jest-environment node
 *
 * T4 (odd/tasks/uno-a-uno.md) — server actions for /mis-uno-a-uno. The gate
 * is an authenticated session only; who may act on a 1:1 is decided by the
 * uno_a_uno_* functions (42501 / 22023 / P0002), mapped here to Spanish.
 * T7 (S7.3): both register actions carry an optional celebración (≤ 500).
 */

import {
  agendarUnoAUno,
  ajustarLineaPastor,
  cancelarUnoAUno,
  editarAcuerdo,
  guardarConfiguracion,
  leerPanelLider,
  marcarAcuerdo,
  registrarSinAgenda,
  registrarUnoAUno,
  reprogramarUnoAUno,
} from '@/app/(auth)/mis-uno-a-uno/actions'

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: jest.fn(),
}))

jest.mock('next/cache', () => ({
  revalidatePath: jest.fn(),
}))

const createSupabaseServerClientMock = jest.requireMock('@/lib/supabase/server')
  .createSupabaseServerClient as jest.Mock
const revalidatePathMock = jest.requireMock('next/cache').revalidatePath as jest.Mock

interface Setup {
  user?: { id: string } | null
  rpcResult?: { data: unknown; error: { message?: string; code?: string } | null }
}

function setup(opts: Setup = {}): { rpc: jest.Mock } {
  const rpc = jest.fn().mockResolvedValue(opts.rpcResult ?? { data: 'nuevo-id', error: null })
  createSupabaseServerClientMock.mockReset().mockResolvedValue({
    auth: {
      getUser: jest.fn().mockResolvedValue({
        data: { user: opts.user === undefined ? { id: 'auth-1' } : opts.user },
        error: null,
      }),
    },
    rpc,
  })
  return { rpc }
}

beforeEach(() => {
  revalidatePathMock.mockReset()
})

const DIRIGIDO = '11111111-1111-4111-8111-111111111111'
const UNO = '22222222-2222-4222-8222-222222222222'

const agendarInput = { dirigidoId: DIRIGIDO, fecha: '2026-10-20', hora: '18:30', lugar: '  Café Centro ' }
const sinAgendaInput = {
  dirigidoId: DIRIGIDO,
  fecha: '2026-10-10',
  hora: '09:00',
  resumen: ' Hablamos de su familia. ',
  notaPrivada: '',
  lugar: '',
}

describe('session gate', () => {
  it.each([
    ['agendarUnoAUno', () => agendarUnoAUno(agendarInput)],
    ['registrarUnoAUno', () => registrarUnoAUno({ id: UNO, resumen: 'Bien' })],
    ['registrarSinAgenda', () => registrarSinAgenda(sinAgendaInput)],
    ['reprogramarUnoAUno', () => reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00' })],
    ['cancelarUnoAUno', () => cancelarUnoAUno({ id: UNO })],
  ])('%s returns unauthorized without a session and never calls the RPC', async (_name, run) => {
    const { rpc } = setup({ user: null })
    const result = await run()
    expect(result).toEqual({ ok: false, error: 'unauthorized', message: 'Necesitas iniciar sesión.' })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })
})

describe('input validation', () => {
  it('rejects a dirigido id that is not a uuid', async () => {
    const { rpc } = setup()
    const result = await agendarUnoAUno({ ...agendarInput, dirigidoId: 'abc' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('invalid-input')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects an empty date or time', async () => {
    const { rpc } = setup()
    const result = await agendarUnoAUno({ ...agendarInput, fecha: '' })
    expect(result).toEqual({ ok: false, error: 'invalid-input', message: 'Elige la fecha y la hora.' })
    const result2 = await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '' })
    expect(result2.ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('requires a resumen to register', async () => {
    const { rpc } = setup()
    expect(await registrarUnoAUno({ id: UNO, resumen: '   ' })).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'El resumen es obligatorio.',
    })
    const result = await registrarSinAgenda({ ...sinAgendaInput, resumen: '' })
    expect(result.ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects a 1:1 id that is not a uuid', async () => {
    const { rpc } = setup()
    const result = await cancelarUnoAUno({ id: 'nope' })
    expect(result.ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    ['registrarUnoAUno', () => registrarUnoAUno({ id: UNO, resumen: 'Bien', celebracion: 'x'.repeat(501) })],
    ['registrarSinAgenda', () => registrarSinAgenda({ ...sinAgendaInput, celebracion: 'x'.repeat(501) })],
  ])('%s rejects a celebración over 500 characters', async (_name, run) => {
    const { rpc } = setup()
    expect(await run()).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'La celebración admite hasta 500 caracteres.',
    })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('accepts a celebración of exactly 500 characters', async () => {
    const { rpc } = setup({ rpcResult: { data: null, error: null } })
    expect(await registrarUnoAUno({ id: UNO, resumen: 'Bien', celebracion: 'x'.repeat(500) })).toEqual({ ok: true })
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_celebracion: 'x'.repeat(500) })
  })

  it('rejects text over the length limit', async () => {
    const { rpc } = setup()
    const result = await cancelarUnoAUno({ id: UNO, motivo: 'x'.repeat(301) })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('invalid-input')
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('happy path', () => {
  it('agendarUnoAUno sends the Caracas timestamp and the trimmed lugar', async () => {
    const { rpc } = setup()
    expect(await agendarUnoAUno(agendarInput)).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_agendar', {
      p_dirigido_id: DIRIGIDO,
      p_fecha_hora: '2026-10-20T18:30:00-04:00',
      p_lugar: 'Café Centro',
    })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  it('agendarUnoAUno leaves a blank lugar out (the function defaults it to NULL)', async () => {
    const { rpc } = setup()
    await agendarUnoAUno({ ...agendarInput, lugar: '  ' })
    expect(JSON.stringify(rpc.mock.calls[0][1])).not.toContain('p_lugar')
  })

  it('registrarUnoAUno sends the resumen and the private note', async () => {
    const { rpc } = setup({ rpcResult: { data: null, error: null } })
    expect(await registrarUnoAUno({ id: UNO, resumen: ' Bien ', notaPrivada: ' Orar por su trabajo ' })).toEqual({
      ok: true,
    })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_registrar', {
      p_id: UNO,
      p_resumen: 'Bien',
      p_nota_privada: 'Orar por su trabajo',
      p_celebracion: undefined,
    })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  it('registrarUnoAUno sends the trimmed celebración', async () => {
    const { rpc } = setup({ rpcResult: { data: null, error: null } })
    expect(await registrarUnoAUno({ id: UNO, resumen: 'Bien', celebracion: ' Se bautizó ' })).toEqual({ ok: true })
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_celebracion: 'Se bautizó' })
  })

  it('registrarSinAgenda sends the trimmed celebración', async () => {
    const { rpc } = setup()
    expect(await registrarSinAgenda({ ...sinAgendaInput, celebracion: ' Consiguió trabajo ' })).toEqual({ ok: true })
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_celebracion: 'Consiguió trabajo' })
  })

  it('registrarSinAgenda sends every field and leaves blanks out', async () => {
    const { rpc } = setup()
    expect(await registrarSinAgenda(sinAgendaInput)).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_registrar_sin_agenda', {
      p_dirigido_id: DIRIGIDO,
      p_fecha_hora: '2026-10-10T09:00:00-04:00',
      p_resumen: 'Hablamos de su familia.',
      p_nota_privada: undefined,
      p_lugar: undefined,
      p_celebracion: undefined,
    })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  it('reprogramarUnoAUno sends the new Caracas timestamp', async () => {
    const { rpc } = setup({ rpcResult: { data: null, error: null } })
    expect(await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00' })).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_reprogramar', {
      p_id: UNO,
      p_fecha_hora: '2026-10-21T10:00:00-04:00',
    })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  // T13d-5 (design 19): the optional place of reprogramar.
  it('reprogramarUnoAUno sends a new place trimmed, an empty one to clear it, and none to keep it', async () => {
    const { rpc } = setup({ rpcResult: { data: null, error: null } })
    await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00', lugar: '  Oficina de DPS ' })
    expect(rpc).toHaveBeenLastCalledWith('uno_a_uno_reprogramar', {
      p_id: UNO,
      p_fecha_hora: '2026-10-21T10:00:00-04:00',
      p_lugar: 'Oficina de DPS',
    })
    await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00', lugar: '   ' })
    expect(rpc.mock.calls[1][1]).toEqual({ p_id: UNO, p_fecha_hora: '2026-10-21T10:00:00-04:00', p_lugar: '' })
    await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00', lugar: null })
    await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00' })
    for (const [, args] of rpc.mock.calls.slice(2)) {
      expect(JSON.stringify(args)).not.toContain('p_lugar')
    }
  })

  it('reprogramarUnoAUno takes a place of 200 characters and rejects 201 without calling the database', async () => {
    const { rpc } = setup({ rpcResult: { data: null, error: null } })
    expect(await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00', lugar: 'a'.repeat(200) })).toEqual({ ok: true })
    rpc.mockClear()
    expect(await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00', lugar: 'a'.repeat(201) })).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'El lugar admite hasta 200 caracteres.',
    })
    expect(await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00', lugar: 5 as unknown as string })).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'El lugar no es válido.',
    })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('cancelarUnoAUno sends the motivo, or null when blank', async () => {
    const { rpc } = setup({ rpcResult: { data: null, error: null } })
    expect(await cancelarUnoAUno({ id: UNO, motivo: ' Viaje ' })).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_cancelar', { p_id: UNO, p_motivo: 'Viaje' })
    await cancelarUnoAUno({ id: UNO })
    expect(rpc).toHaveBeenLastCalledWith('uno_a_uno_cancelar', { p_id: UNO, p_motivo: undefined })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })
})

describe('database errors', () => {
  it('maps "No lideras a esta persona." (42501) to forbidden with that message', async () => {
    setup({ rpcResult: { data: null, error: { code: '42501', message: 'No lideras a esta persona.' } } })
    const result = await agendarUnoAUno(agendarInput)
    expect(result).toEqual({ ok: false, error: 'forbidden', message: 'No lideras a esta persona.' })
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('maps the leader-side check (42501) to forbidden', async () => {
    setup({
      rpcResult: { data: null, error: { code: '42501', message: 'Solo quien lidera este 1 a 1 puede cambiarlo.' } },
    })
    const result = await cancelarUnoAUno({ id: UNO })
    expect(result).toEqual({ ok: false, error: 'forbidden', message: 'Solo quien lidera este 1 a 1 puede cambiarlo.' })
  })

  it('maps a session error from the database (42501) to unauthorized', async () => {
    setup({ rpcResult: { data: null, error: { code: '42501', message: 'Debes iniciar sesión.' } } })
    const result = await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00' })
    expect(result).toEqual({ ok: false, error: 'unauthorized', message: 'Necesitas iniciar sesión.' })
  })

  it('never leaks an unknown 42501 message', async () => {
    setup({ rpcResult: { data: null, error: { code: '42501', message: 'permission denied for table uno_a_uno' } } })
    const result = await cancelarUnoAUno({ id: UNO })
    expect(result).toEqual({ ok: false, error: 'forbidden', message: 'No tienes permiso para hacer esto.' })
  })

  it('maps a past date (22023) to invalid-input with the database message', async () => {
    setup({ rpcResult: { data: null, error: { code: '22023', message: 'La fecha del 1 a 1 debe ser futura.' } } })
    const result = await agendarUnoAUno(agendarInput)
    expect(result).toEqual({ ok: false, error: 'invalid-input', message: 'La fecha del 1 a 1 debe ser futura.' })
  })

  it('maps a wrong state (22023) to invalid-input', async () => {
    setup({ rpcResult: { data: null, error: { code: '22023', message: 'Este 1 a 1 ya no está agendado.' } } })
    const result = await registrarUnoAUno({ id: UNO, resumen: 'Bien' })
    expect(result).toEqual({ ok: false, error: 'invalid-input', message: 'Este 1 a 1 ya no está agendado.' })
  })

  it('maps the database celebración limit (22023) to invalid-input with its message', async () => {
    setup({
      rpcResult: { data: null, error: { code: '22023', message: 'La celebración no puede superar 500 caracteres.' } },
    })
    const result = await registrarSinAgenda(sinAgendaInput)
    expect(result).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'La celebración no puede superar 500 caracteres.',
    })
  })

  it('maps not found (P0002) to not-found', async () => {
    setup({ rpcResult: { data: null, error: { code: 'P0002', message: 'No encontramos este 1 a 1.' } } })
    const result = await reprogramarUnoAUno({ id: UNO, fecha: '2026-10-21', hora: '10:00' })
    expect(result).toEqual({ ok: false, error: 'not-found', message: 'No encontramos este 1 a 1.' })
  })

  // T13d-1 passes the known P0002 messages through; any other still reads as before.
  it('keeps reading an unknown P0002 message as «No encontramos este 1 a 1.»', async () => {
    setup({ rpcResult: { data: null, error: { code: 'P0002', message: 'no rows' } } })
    const result = await cancelarUnoAUno({ id: UNO })
    expect(result).toEqual({ ok: false, error: 'not-found', message: 'No encontramos este 1 a 1.' })
  })

  it('falls back to a generic message for anything else', async () => {
    setup({ rpcResult: { data: null, error: { code: '08006', message: 'connection failure' } } })
    const result = await registrarSinAgenda(sinAgendaInput)
    expect(result).toEqual({ ok: false, error: 'unknown', message: 'No se pudo registrar el 1 a 1.' })
  })
})

// ─── T13d-1: acuerdos, parejas, configuración y línea del pastor ─────────
// (20261201100000_uno_a_uno_acuerdos.sql, 20261201110000_uno_a_uno_configuracion.sql)

const LUIS = '33333333-3333-4333-8333-333333333333'
const MARIA = '44444444-4444-4444-8444-444444444444'
const ACUERDO = '55555555-5555-4555-8555-555555555555'
const DIRECCION = '66666666-6666-4666-8666-666666666666'
const DIRECCION_2 = '77777777-7777-4777-8777-777777777777'
const PASTOR = '88888888-8888-4888-8888-888888888888'

const ok = { data: null, error: null }

describe('session gate (T13d-1 actions)', () => {
  it.each([
    ['marcarAcuerdo', () => marcarAcuerdo({ id: ACUERDO, estado: 'cumplido' })],
    ['editarAcuerdo', () => editarAcuerdo({ id: ACUERDO, texto: 'Orar' })],
    ['guardarConfiguracion', () => guardarConfiguracion({ dias: 30, direcciones: [] })],
    ['ajustarLineaPastor', () => ajustarLineaPastor({ pastorId: PASTOR, personaId: LUIS, incluido: true })],
  ])('%s returns unauthorized without a session and never calls the RPC', async (_name, run) => {
    const { rpc } = setup({ user: null })
    expect(await run()).toEqual({ ok: false, error: 'unauthorized', message: 'Necesitas iniciar sesión.' })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })
})

// S13.1: the acuerdos go one by one with the register actions.
describe('acuerdos when registering (S13.1)', () => {
  it('registrarUnoAUno sends each acuerdo trimmed, with its responsables and fecha límite', async () => {
    const { rpc } = setup({ rpcResult: ok })
    expect(
      await registrarUnoAUno({
        id: UNO,
        resumen: 'Bien',
        acuerdos: [
          { texto: '  Buscar líder de sonido ', responsables: [LUIS, MARIA], fechaLimite: '2027-02-01' },
          { texto: 'Orar juntos' },
          { texto: 'Llamar a María', responsables: [], fechaLimite: '  ' },
        ],
      }),
    ).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_registrar', {
      p_id: UNO,
      p_resumen: 'Bien',
      p_nota_privada: undefined,
      p_celebracion: undefined,
      p_acuerdos: [
        { texto: 'Buscar líder de sonido', responsables: [LUIS, MARIA], fecha_limite: '2027-02-01' },
        { texto: 'Orar juntos', responsables: [], fecha_limite: null },
        { texto: 'Llamar a María', responsables: [], fecha_limite: null },
      ],
    })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  it('registrarSinAgenda sends the acuerdos too', async () => {
    const { rpc } = setup()
    expect(await registrarSinAgenda({ ...sinAgendaInput, acuerdos: [{ texto: 'Orar', responsables: [LUIS] }] })).toEqual({
      ok: true,
    })
    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_acuerdos: [{ texto: 'Orar', responsables: [LUIS], fecha_limite: null }],
    })
  })

  it.each([
    ['without acuerdos', undefined],
    ['with an empty list', []],
  ])('leaves p_acuerdos out %s (the function defaults it to [])', async (_name, acuerdos) => {
    const { rpc } = setup({ rpcResult: ok })
    await registrarUnoAUno({ id: UNO, resumen: 'Bien', acuerdos })
    await registrarSinAgenda({ ...sinAgendaInput, acuerdos })
    expect(JSON.stringify(rpc.mock.calls[0][1])).not.toContain('p_acuerdos')
    expect(JSON.stringify(rpc.mock.calls[1][1])).not.toContain('p_acuerdos')
  })

  it.each([
    ['21 acuerdos', Array.from({ length: 21 }, () => ({ texto: 'x' })), 'Puedes registrar hasta 20 acuerdos.'],
    ['a blank text', [{ texto: 'Orar' }, { texto: '   ' }], 'Cada acuerdo necesita un texto.'],
    ['a text over 300 characters', [{ texto: 'x'.repeat(301) }], 'Un acuerdo no puede superar 300 caracteres.'],
    [
      'a responsable that is not a uuid',
      [{ texto: 'Orar', responsables: ['abc'] }],
      'El responsable de un acuerdo debe ser una persona de este 1 a 1.',
    ],
    ['a date that does not exist', [{ texto: 'Orar', fechaLimite: '2027-02-30' }], 'La fecha límite de un acuerdo no es válida.'],
    ['a date in another format', [{ texto: 'Orar', fechaLimite: '01/02/2027' }], 'La fecha límite de un acuerdo no es válida.'],
  ])('rejects %s before calling the RPC', async (_name, acuerdos, message) => {
    const { rpc } = setup()
    expect(await registrarUnoAUno({ id: UNO, resumen: 'Bien', acuerdos })).toEqual({
      ok: false,
      error: 'invalid-input',
      message,
    })
    expect(await registrarSinAgenda({ ...sinAgendaInput, acuerdos })).toEqual({ ok: false, error: 'invalid-input', message })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('accepts 20 acuerdos of exactly 300 characters', async () => {
    const { rpc } = setup({ rpcResult: ok })
    const acuerdos = Array.from({ length: 20 }, () => ({ texto: 'x'.repeat(300) }))
    expect(await registrarUnoAUno({ id: UNO, resumen: 'Bien', acuerdos })).toEqual({ ok: true })
    expect((rpc.mock.calls[0][1] as { p_acuerdos: unknown[] }).p_acuerdos).toHaveLength(20)
  })

  it('maps the database acuerdo errors (22023) to invalid-input with their message', async () => {
    setup({
      rpcResult: {
        data: null,
        error: { code: '22023', message: 'El responsable de un acuerdo debe ser una persona de este 1 a 1.' },
      },
    })
    expect(await registrarUnoAUno({ id: UNO, resumen: 'Bien', acuerdos: [{ texto: 'Orar', responsables: [LUIS] }] })).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'El responsable de un acuerdo debe ser una persona de este 1 a 1.',
    })
  })
})

// S13.18: «en pareja» or only one person of each side.
describe('the couple choice (S13.18)', () => {
  it('agendarUnoAUno sends the choice when given', async () => {
    const { rpc } = setup()
    await agendarUnoAUno({ ...agendarInput, conConyugeLider: false, conConyugeDirigido: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_agendar', {
      p_dirigido_id: DIRIGIDO,
      p_fecha_hora: '2026-10-20T18:30:00-04:00',
      p_lugar: 'Café Centro',
      p_con_conyuge_lider: false,
      p_con_conyuge_dirigido: true,
    })
  })

  it('registrarSinAgenda sends the choice when given', async () => {
    const { rpc } = setup()
    await registrarSinAgenda({ ...sinAgendaInput, conConyugeLider: true, conConyugeDirigido: false })
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_con_conyuge_lider: true, p_con_conyuge_dirigido: false })
  })

  it('leaves the choice out when omitted or null (today\'s behavior: the spouses join)', async () => {
    const { rpc } = setup()
    await agendarUnoAUno(agendarInput)
    await registrarSinAgenda({ ...sinAgendaInput, conConyugeLider: null, conConyugeDirigido: null })
    for (const [, args] of rpc.mock.calls) {
      expect(JSON.stringify(args)).not.toContain('p_con_conyuge')
    }
  })

  it('rejects a choice that is not a boolean', async () => {
    const { rpc } = setup()
    const result = await agendarUnoAUno({ ...agendarInput, conConyugeLider: 'no' as unknown as boolean })
    expect(result).toEqual({ ok: false, error: 'invalid-input', message: 'La elección de pareja no es válida.' })
    expect(rpc).not.toHaveBeenCalled()
  })
})

// S13.2, S13.19: only the leader side marks, reopens or discards.
describe('marcarAcuerdo (S13.2, S13.19)', () => {
  it.each(['cumplido', 'pendiente'] as const)('sends %s without a motivo', async (estado) => {
    const { rpc } = setup({ rpcResult: ok })
    expect(await marcarAcuerdo({ id: ACUERDO, estado })).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_acuerdo_estado', { p_id: ACUERDO, p_estado: estado, p_motivo: undefined })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  it('sends a descartado with its trimmed motivo, and leaves a blank motivo out', async () => {
    const { rpc } = setup({ rpcResult: ok })
    await marcarAcuerdo({ id: ACUERDO, estado: 'descartado', motivo: ' Ya no aplica ' })
    expect(rpc).toHaveBeenLastCalledWith('uno_a_uno_acuerdo_estado', {
      p_id: ACUERDO,
      p_estado: 'descartado',
      p_motivo: 'Ya no aplica',
    })
    await marcarAcuerdo({ id: ACUERDO, estado: 'descartado', motivo: '  ' })
    expect(JSON.stringify(rpc.mock.calls[1][1])).not.toContain('p_motivo')
  })

  it.each([
    ['an id that is not a uuid', { id: 'x', estado: 'cumplido' }, 'No encontramos este acuerdo.'],
    [
      'an unknown estado',
      { id: ACUERDO, estado: 'borrado' },
      'El estado de un acuerdo debe ser pendiente, cumplido o descartado.',
    ],
    ['a motivo over 300 characters', { id: ACUERDO, estado: 'descartado', motivo: 'x'.repeat(301) }, 'El motivo admite hasta 300 caracteres.'],
    ['a motivo without discarding', { id: ACUERDO, estado: 'cumplido', motivo: 'Porque sí' }, 'Solo un acuerdo descartado lleva motivo.'],
  ])('rejects %s before calling the RPC', async (_name, input, message) => {
    const { rpc } = setup()
    expect(await marcarAcuerdo(input as Parameters<typeof marcarAcuerdo>[0])).toEqual({
      ok: false,
      error: 'invalid-input',
      message,
    })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('accepts a motivo of exactly 300 characters', async () => {
    const { rpc } = setup({ rpcResult: ok })
    expect(await marcarAcuerdo({ id: ACUERDO, estado: 'descartado', motivo: 'x'.repeat(300) })).toEqual({ ok: true })
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_motivo: 'x'.repeat(300) })
  })

  it('maps «only the leader side» (42501) to forbidden with its message', async () => {
    setup({
      rpcResult: { data: null, error: { code: '42501', message: 'Solo quien lidera este 1 a 1 puede cambiar sus acuerdos.' } },
    })
    expect(await marcarAcuerdo({ id: ACUERDO, estado: 'cumplido' })).toEqual({
      ok: false,
      error: 'forbidden',
      message: 'Solo quien lidera este 1 a 1 puede cambiar sus acuerdos.',
    })
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('maps a forbidden transition (22023) to invalid-input with its message', async () => {
    setup({ rpcResult: { data: null, error: { code: '22023', message: 'Un acuerdo cumplido no puede pasar a descartado.' } } })
    expect(await marcarAcuerdo({ id: ACUERDO, estado: 'descartado' })).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'Un acuerdo cumplido no puede pasar a descartado.',
    })
  })

  it('maps a missing acuerdo (P0002) to not-found with its message', async () => {
    setup({ rpcResult: { data: null, error: { code: 'P0002', message: 'No encontramos este acuerdo.' } } })
    expect(await marcarAcuerdo({ id: ACUERDO, estado: 'cumplido' })).toEqual({
      ok: false,
      error: 'not-found',
      message: 'No encontramos este acuerdo.',
    })
  })

  it('falls back to a generic message for anything else', async () => {
    setup({ rpcResult: { data: null, error: { code: '08006', message: 'connection failure' } } })
    expect(await marcarAcuerdo({ id: ACUERDO, estado: 'cumplido' })).toEqual({
      ok: false,
      error: 'unknown',
      message: 'No se pudo actualizar el acuerdo.',
    })
  })
})

// S13.19: the leader side corrects texto, responsables or fecha.
describe('editarAcuerdo (S13.19)', () => {
  it('sends the trimmed text, the responsables and the fecha límite', async () => {
    const { rpc } = setup({ rpcResult: ok })
    expect(
      await editarAcuerdo({ id: ACUERDO, texto: ' Orar juntos ', responsables: [LUIS], fechaLimite: '2027-01-15' }),
    ).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_acuerdo_editar', {
      p_id: ACUERDO,
      p_texto: 'Orar juntos',
      p_responsables: [LUIS],
      p_fecha_limite: '2027-01-15',
    })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  it('sends no responsables and a null fecha límite when they are cleared (the function has no defaults)', async () => {
    const { rpc } = setup({ rpcResult: ok })
    await editarAcuerdo({ id: ACUERDO, texto: 'Orar', fechaLimite: '' })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_acuerdo_editar', {
      p_id: ACUERDO,
      p_texto: 'Orar',
      p_responsables: [],
      p_fecha_limite: null,
    })
  })

  it.each([
    ['an id that is not a uuid', { id: 'x', texto: 'Orar' }, 'No encontramos este acuerdo.'],
    ['a blank text', { id: ACUERDO, texto: '  ' }, 'Cada acuerdo necesita un texto.'],
    ['a text over 300 characters', { id: ACUERDO, texto: 'x'.repeat(301) }, 'Un acuerdo no puede superar 300 caracteres.'],
    [
      'a responsable that is not a uuid',
      { id: ACUERDO, texto: 'Orar', responsables: ['x'] },
      'El responsable de un acuerdo debe ser una persona de este 1 a 1.',
    ],
    ['an invalid date', { id: ACUERDO, texto: 'Orar', fechaLimite: '2027-13-01' }, 'La fecha límite de un acuerdo no es válida.'],
  ])('rejects %s before calling the RPC', async (_name, input, message) => {
    const { rpc } = setup()
    expect(await editarAcuerdo(input)).toEqual({ ok: false, error: 'invalid-input', message })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('maps the database error and falls back to a generic message', async () => {
    setup({ rpcResult: { data: null, error: { code: '08006', message: 'x' } } })
    expect(await editarAcuerdo({ id: ACUERDO, texto: 'Orar' })).toEqual({
      ok: false,
      error: 'unknown',
      message: 'No se pudo editar el acuerdo.',
    })
  })
})

// S13.16: the admin's expected frequency, for everybody and per dirección.
describe('guardarConfiguracion (S13.16)', () => {
  it('sends the general days and every dirección, null giving it back to the general value', async () => {
    const { rpc } = setup({ rpcResult: ok })
    expect(
      await guardarConfiguracion({
        dias: 45,
        direcciones: [
          { direccionId: DIRECCION, dias: 21 },
          { direccionId: DIRECCION_2, dias: null },
        ],
      }),
    ).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_config_guardar', {
      p_dias: 45,
      p_direcciones: [
        { direccion_id: DIRECCION, dias: 21 },
        { direccion_id: DIRECCION_2, dias: null },
      ],
    })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  it.each([7, 365])('accepts the limit %p', async (dias) => {
    const { rpc } = setup({ rpcResult: ok })
    expect(await guardarConfiguracion({ dias, direcciones: [{ direccionId: DIRECCION, dias }] })).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['6 days', { dias: 6, direcciones: [] }, 'Los días esperados deben estar entre 7 y 365.'],
    ['366 days', { dias: 366, direcciones: [] }, 'Los días esperados deben estar entre 7 y 365.'],
    ['a fraction', { dias: 10.5, direcciones: [] }, 'Los días esperados deben estar entre 7 y 365.'],
    [
      'a dirección under 7',
      { dias: 30, direcciones: [{ direccionId: DIRECCION, dias: 6 }] },
      'Los días esperados deben estar entre 7 y 365.',
    ],
    [
      'a dirección over 365',
      { dias: 30, direcciones: [{ direccionId: DIRECCION, dias: 366 }] },
      'Los días esperados deben estar entre 7 y 365.',
    ],
    ['a dirección id that is not a uuid', { dias: 30, direcciones: [{ direccionId: 'x', dias: 10 }] }, 'Esa dirección no existe.'],
    [
      'the same dirección twice',
      {
        dias: 30,
        direcciones: [
          { direccionId: DIRECCION, dias: 10 },
          { direccionId: DIRECCION, dias: null },
        ],
      },
      'Cada dirección puede aparecer una sola vez.',
    ],
    ['direcciones that are not a list', { dias: 30, direcciones: 'x' }, 'Las direcciones deben ser una lista.'],
  ])('rejects %s before calling the RPC', async (_name, input, message) => {
    const { rpc } = setup()
    expect(await guardarConfiguracion(input as Parameters<typeof guardarConfiguracion>[0])).toEqual({
      ok: false,
      error: 'invalid-input',
      message,
    })
    expect(rpc).not.toHaveBeenCalled()
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('maps «only an admin» (42501) to forbidden with its message', async () => {
    setup({
      rpcResult: { data: null, error: { code: '42501', message: 'Solo un administrador puede cambiar esta configuración.' } },
    })
    expect(await guardarConfiguracion({ dias: 30, direcciones: [] })).toEqual({
      ok: false,
      error: 'forbidden',
      message: 'Solo un administrador puede cambiar esta configuración.',
    })
  })

  it('maps an inactive dirección (22023) with its message and falls back to a generic one', async () => {
    setup({ rpcResult: { data: null, error: { code: '22023', message: 'Esa dirección no existe.' } } })
    expect(await guardarConfiguracion({ dias: 30, direcciones: [{ direccionId: DIRECCION, dias: 10 }] })).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'Esa dirección no existe.',
    })
    setup({ rpcResult: { data: null, error: { code: '08006', message: 'x' } } })
    expect(await guardarConfiguracion({ dias: 30, direcciones: [] })).toEqual({
      ok: false,
      error: 'unknown',
      message: 'No se pudo guardar la configuración.',
    })
  })
})

// S13.20: the admin adjusts a pastor's direct line.
describe('ajustarLineaPastor (S13.20)', () => {
  it.each([true, false, null])('sends incluido = %p (null goes back to the default rule)', async (incluido) => {
    const { rpc } = setup({ rpcResult: ok })
    expect(await ajustarLineaPastor({ pastorId: PASTOR, personaId: LUIS, incluido })).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_linea_pastor_ajustar', {
      p_pastor: PASTOR,
      p_persona: LUIS,
      p_incluido: incluido,
    })
    expect(revalidatePathMock).toHaveBeenCalledWith('/mis-uno-a-uno')
  })

  it.each([
    ['a pastor id that is not a uuid', { pastorId: 'x', personaId: LUIS, incluido: true }, 'Elige al pastor.'],
    ['a persona id that is not a uuid', { pastorId: PASTOR, personaId: 'x', incluido: true }, 'Elige a la persona.'],
    ['an incluido that is not true, false or null', { pastorId: PASTOR, personaId: LUIS, incluido: 'si' }, 'El ajuste no es válido.'],
    ['an omitted incluido', { pastorId: PASTOR, personaId: LUIS }, 'El ajuste no es válido.'],
  ])('rejects %s before calling the RPC', async (_name, input, message) => {
    const { rpc } = setup()
    expect(await ajustarLineaPastor(input as Parameters<typeof ajustarLineaPastor>[0])).toEqual({
      ok: false,
      error: 'invalid-input',
      message,
    })
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    ['42501', 'Solo un administrador puede cambiar esta configuración.', 'forbidden'],
    ['22023', 'Esta persona no tiene el rol de pastor.', 'invalid-input'],
    ['22023', 'El pastor y su cónyuge no pueden estar en su propia línea directa.', 'invalid-input'],
    ['P0002', 'No encontramos a esta persona.', 'not-found'],
  ])('maps %s «%s» to %s with its message', async (code, message, error) => {
    setup({ rpcResult: { data: null, error: { code, message } } })
    expect(await ajustarLineaPastor({ pastorId: PASTOR, personaId: LUIS, incluido: true })).toEqual({
      ok: false,
      error,
      message,
    })
  })

  it('falls back to a generic message for anything else', async () => {
    setup({ rpcResult: { data: null, error: { code: '08006', message: 'x' } } })
    expect(await ajustarLineaPastor({ pastorId: PASTOR, personaId: LUIS, incluido: true })).toEqual({
      ok: false,
      error: 'unknown',
      message: 'No se pudo ajustar la línea del pastor.',
    })
  })
})

// T13j (S13.26): the data of one leader panel of «Supervisión», read when the panel opens.
describe('leerPanelLider (S13.26)', () => {
  const LIDER = '33333333-3333-4333-8333-333333333333'
  const FILA = {
    lideres: [{ id: 'l-mar', nombre: 'María Laura', apellido: 'Navas' }],
    personas: [
      {
        personas: [{ id: 'p-mig', nombre: 'Miguel', apellido: 'Robles' }],
        contextos: ['Dream Team: Global Music'],
        ultimo_realizado: null,
        acuerdos_pendientes: 2,
        acuerdos_vencidos: 1,
      },
    ],
    acuerdos_cumplidos: 41,
    acuerdos_vencian: 63,
  }

  it('returns unauthorized without a session and never calls the RPC', async () => {
    const { rpc } = setup({ user: null })
    expect(await leerPanelLider(LIDER)).toEqual({ ok: false, error: 'unauthorized', message: 'Necesitas iniciar sesión.' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([['abc'], [''], [null], [5]])('rejects the id %p before calling the RPC', async (id) => {
    const { rpc } = setup()
    expect(await leerPanelLider(id as string)).toEqual({
      ok: false,
      error: 'invalid-input',
      message: 'No encontramos a este líder.',
    })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('reads uno_a_uno_supervision_lider for that leader over the 30 days of the table, and changes nothing', async () => {
    const { rpc } = setup({ rpcResult: { data: [FILA], error: null } })
    const result = await leerPanelLider(LIDER)
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_supervision_lider', { p_lider: LIDER, p_dias: 30 })
    expect(result).toEqual({
      ok: true,
      panel: {
        lideres: [{ id: 'l-mar', nombre: 'María Laura', apellido: 'Navas' }],
        acompana: [
          {
            personas: [{ id: 'p-mig', nombre: 'Miguel', apellido: 'Robles' }],
            contextos: ['Dream Team: Global Music'],
            ultimoRealizado: null,
            acuerdosPendientes: 2,
            acuerdosVencidos: 1,
          },
        ],
        acuerdosCumplidos: 41,
        acuerdosVencian: 63,
      },
    })
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('gives no panel when the database returns no row (a leader outside the chain)', async () => {
    setup({ rpcResult: { data: [], error: null } })
    expect(await leerPanelLider(LIDER)).toEqual({ ok: true, panel: null })
  })

  it('returns a generic message when the read fails, never the raw one', async () => {
    setup({ rpcResult: { data: null, error: { code: '08006', message: 'connection failure' } } })
    expect(await leerPanelLider(LIDER)).toEqual({
      ok: false,
      error: 'unknown',
      message: 'No pudimos cargar los datos de este líder.',
    })
  })

  // T13l (S13.29): a row is one fila; the panel is that fila's.
  const CONYUGE = '44444444-4444-4444-8444-444444444444'

  it.each([[LIDER], [`${LIDER}+${CONYUGE}`]])('reads the panel of the fila %s', async (fila) => {
    const { rpc } = setup({ rpcResult: { data: [FILA], error: null } })
    const result = await leerPanelLider(LIDER, fila)
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_supervision_lider', { p_lider: LIDER, p_dias: 30, p_fila: fila })
    expect(result).toMatchObject({ ok: true, panel: { acuerdosCumplidos: 41 } })
  })

  it.each([['abc'], [''], [`${LIDER}+`], [`${LIDER}+${CONYUGE}+${CONYUGE}`], [5], [null]])(
    'rejects the fila %p before calling the RPC',
    async (fila) => {
      const { rpc } = setup()
      expect(await leerPanelLider(LIDER, fila as string)).toEqual({
        ok: false,
        error: 'invalid-input',
        message: 'No encontramos a este líder.',
      })
      expect(rpc).not.toHaveBeenCalled()
    },
  )
})

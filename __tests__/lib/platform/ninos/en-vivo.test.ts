import { cargarEnVivo, leerEnVivo, resumenSalon, type SalonEnVivo } from '@/lib/platform/ninos/en-vivo'

/** «En vivo» (odd/tasks/ninos-checkin-pco.md, T5c, S11, S9.1, S7): the JSON of ninos_en_vivo and each salón's verdict. */

const salon = (over: Partial<SalonEnVivo> = {}): SalonEnVivo => ({
  id: 's1',
  nombre: 'Maternal',
  area: 'waumba',
  adentro: 10,
  capacidad: 20,
  cupoVisitantes: 2,
  abierto: true,
  esperados: 0,
  voluntariosLlegaron: 2,
  ninosPorVoluntario: 5,
  minVoluntarios: 1,
  ...over,
})

describe('leerEnVivo', () => {
  it('reads salones, totales and the lists', () => {
    const d = leerEnVivo({
      salones: [
        { id: 's1', nombre: 'Maternal', area: 'waumba', adentro: 3, capacidad: 20, cupo_visitantes: 2, abierto: true, esperados: 1, voluntarios_llegaron: 2, ninos_por_voluntario: 5, min_voluntarios: 1 },
        { nombre: 'sin id' },
      ],
      totales: { adentro: 3, salieron: 1, esperados: 1 },
      llegadas: [{ nino_id: 'n1', nombre: 'Ana', apellido: 'Pérez', salon: 'Maternal', hora: '2026-12-06T13:05:00Z' }],
      retiros: [],
      forzados: [{ nino_id: 'n2', nombre: 'Luis', apellido: 'Gil', salon: 'Maternal', hora: '2026-12-06T13:10:00Z', forzado_por: 'Rosa Díaz' }],
      movimientos: [{ nino_id: 'n3', nombre: 'Eva', apellido: 'Sol', desde: 'Maternal', hacia: 'Preescolar I', hora: '2026-12-06T13:20:00Z' }],
      custodia: [{ nino_id: 'n4', nombre: 'Lucas', apellido: 'Pérez', salon: 'Maternal' }],
    })
    expect(d?.salones).toEqual([salon({ adentro: 3, esperados: 1 })])
    expect(d?.totales).toEqual({ adentro: 3, salieron: 1, esperados: 1 })
    expect(d?.llegadas).toEqual([{ ninoId: 'n1', nombre: 'Ana Pérez', salon: 'Maternal', hora: '2026-12-06T13:05:00Z' }])
    expect(d?.forzados).toEqual([{ ninoId: 'n2', nombre: 'Luis Gil', salon: 'Maternal', hora: '2026-12-06T13:10:00Z', forzadoPor: 'Rosa Díaz' }])
    expect(d?.movimientos).toEqual([{ ninoId: 'n3', nombre: 'Eva Sol', desde: 'Maternal', hacia: 'Preescolar I', hora: '2026-12-06T13:20:00Z' }])
    expect(d?.custodia).toEqual([{ ninoId: 'n4', nombre: 'Lucas Pérez', salon: 'Maternal' }])
  })

  it('null when it is not the object', () => {
    expect(leerEnVivo(null)).toBeNull()
    expect(leerEnVivo([])).toBeNull()
  })
})

describe('resumenSalon', () => {
  it('closed wins over everything', () => {
    expect(resumenSalon(salon({ abierto: false, adentro: 25 })).estado).toBe('cerrado')
  })

  it('full at capacity (the desk offers another salón from there, S9.1), almost full from 85%', () => {
    expect(resumenSalon(salon({ adentro: 20 })).estado).toBe('lleno')
    expect(resumenSalon(salon({ adentro: 22 })).estado).toBe('lleno')
    expect(resumenSalon(salon({ adentro: 17 })).estado).toBe('casi')
    expect(resumenSalon(salon({ adentro: 16 })).estado).toBeNull()
  })

  it('volunteers needed by the salón screen rule: max(min, ceil(children / per volunteer))', () => {
    expect(resumenSalon(salon({ adentro: 11, voluntariosLlegaron: 2 }))).toMatchObject({ necesarios: 3, faltan: 1 })
    expect(resumenSalon(salon({ adentro: 0, voluntariosLlegaron: 0 }))).toMatchObject({ necesarios: 1, faltan: 1 })
    expect(resumenSalon(salon({ adentro: 10, voluntariosLlegaron: 3 }))).toMatchObject({ necesarios: 2, faltan: 0 })
  })

  it('no rule, no verdict', () => {
    expect(resumenSalon(salon({ ninosPorVoluntario: null, minVoluntarios: 0 }))).toMatchObject({ necesarios: null, faltan: 0 })
  })
})

describe('cargarEnVivo', () => {
  it('calls ninos_en_vivo with the campus and the service', async () => {
    const rpc = jest.fn().mockResolvedValue({ data: { salones: [] }, error: null })
    const r = await cargarEnVivo(rpc, 'c1', { turnoId: 't1', fecha: '2026-12-06' })
    expect(rpc).toHaveBeenCalledWith('ninos_en_vivo', { p_campus_id: 'c1', p_turno_id: 't1', p_fecha: '2026-12-06' })
    expect(r.ok && r.data.salones).toEqual([])
  })

  it('the HINT of the RPC is shown as is', async () => {
    const rpc = jest.fn().mockResolvedValue({ data: null, error: { code: '42501', message: 'sin_autoridad', hint: 'Solo coordinación.' } })
    expect(await cargarEnVivo(rpc, 'c1', { turnoId: 't1', fecha: '2026-12-06' })).toEqual({ ok: false, message: 'Solo coordinación.' })
  })

  it('without a hint, a plain sentence', async () => {
    const rpc = jest.fn().mockResolvedValue({ data: null, error: { code: 'XX', message: 'boom' } })
    expect(await cargarEnVivo(rpc, 'c1', { turnoId: 't1', fecha: '2026-12-06' })).toEqual({
      ok: false,
      message: 'No se pudo leer el check-in en vivo. Recarga la página.',
    })
  })
})

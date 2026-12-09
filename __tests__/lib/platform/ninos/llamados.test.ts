/**
 * Calls from the salón to the parent (odd/tasks/mis-hijos-unificado.md T5, S6,
 * S5), read with the caller's session from 20261208260000:
 * ninos_llamados_salon (the salón: each child inside today with its open call)
 * and mis_llamados (the parent: the open calls of their children). A 42501 is
 * "nothing to show" without logging; other failures are logged.
 */
import {
  leerLlamadosSalon,
  leerMisLlamados,
  mensajeErrorLlamado,
  MOTIVOS_LLAMADO,
  parseLlamadosSalon,
  parseMisLlamados,
  textoMotivo,
  validarLlamado,
} from '@/lib/platform/ninos/llamados'

type Respuesta = { data: unknown; error: { code?: string; message?: string } | null }
const cliente = (r: Respuesta | Error) => ({ rpc: jest.fn(() => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r))) })

const FILA_SALON = {
  checkin_id: 'c-1', nino_id: 'n-1', llamado_id: 'l-1', motivo: 'panal', nota: 'Trae pañales',
  llamado_at: '2026-12-09T13:05:00Z', atendido_at: null,
}
const FILA_MIA = {
  llamado_id: 'l-1', nino_id: 'n-1', nombre: 'Luis', salon: 'Preescolar II', motivo: 'panal', nota: 'Trae pañales',
  created_at: '2026-12-09T13:05:00Z', atendido_at: null,
}

let consola: jest.SpyInstance
beforeEach(() => {
  consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => consola.mockRestore())

describe('motivos', () => {
  it('son los cinco del SQL, con su texto', () => {
    expect(MOTIVOS_LLAMADO.map((m) => m.valor)).toEqual(['recoger', 'panal', 'consolar', 'salud', 'otro'])
    expect(textoMotivo('recoger')).toBe('Pasar a buscarlo')
    expect(textoMotivo('panal')).toBe('Cambio de pañal')
    expect(textoMotivo('consolar')).toBe('Necesita consuelo')
    expect(textoMotivo('salud')).toBe('Salud')
    expect(textoMotivo('otro')).toBe('Otro motivo')
  })

  it('un motivo desconocido se lee como «Otro motivo»', () => {
    expect(textoMotivo('fiesta')).toBe('Otro motivo')
  })
})

describe('validarLlamado', () => {
  it('pide un motivo de la lista', () => {
    expect(validarLlamado(null, '')).toBe('Elige el motivo del llamado.')
    expect(validarLlamado('fiesta', '')).toBe('Elige el motivo del llamado.')
    expect(validarLlamado('panal', '')).toBeNull()
  })

  it('la nota tiene a lo sumo 200 caracteres (sin contar los espacios de los bordes)', () => {
    expect(validarLlamado('otro', `  ${'x'.repeat(200)}  `)).toBeNull()
    expect(validarLlamado('otro', 'x'.repeat(201))).toBe('La nota es muy larga (máximo 200 caracteres).')
  })
})

describe('parseLlamadosSalon', () => {
  it('indexa por niño el check-in y su llamado abierto', () => {
    expect(parseLlamadosSalon([FILA_SALON, { checkin_id: 'c-2', nino_id: 'n-2', llamado_id: null, motivo: null, nota: null, llamado_at: null, atendido_at: null }])).toEqual({
      'n-1': { checkinId: 'c-1', llamado: { id: 'l-1', motivo: 'panal', nota: 'Trae pañales', llamadoAt: '2026-12-09T13:05:00Z', atendidoAt: null } },
      'n-2': { checkinId: 'c-2', llamado: null },
    })
  })

  it('descarta filas sin check-in o sin niño y lo que no es una lista', () => {
    expect(parseLlamadosSalon([{ ...FILA_SALON, checkin_id: null }, { ...FILA_SALON, nino_id: 5 }, 'x'])).toEqual({})
    expect(parseLlamadosSalon(null)).toEqual({})
  })
})

describe('leerLlamadosSalon', () => {
  it('pide los llamados del salón con la sesión', async () => {
    const c = cliente({ data: [FILA_SALON], error: null })
    const r = await leerLlamadosSalon(c as never, 's-1')
    expect(c.rpc).toHaveBeenCalledWith('ninos_llamados_salon', { p_salon: 's-1' })
    expect(r['n-1']?.llamado?.id).toBe('l-1')
  })

  it('cualquier falla es "sin llamados"; solo el 42501 no se registra', async () => {
    await expect(leerLlamadosSalon(cliente({ data: null, error: { code: '42501' } }) as never, 's-1')).resolves.toEqual({})
    expect(consola).not.toHaveBeenCalled()
    await expect(leerLlamadosSalon(cliente({ data: null, error: { code: '42883' } }) as never, 's-1')).resolves.toEqual({})
    await expect(leerLlamadosSalon(cliente(new Error('red caída')) as never, 's-1')).resolves.toEqual({})
    expect(consola).toHaveBeenCalledTimes(2)
  })
})

describe('parseMisLlamados', () => {
  it('lee cada llamado de mis hijos', () => {
    expect(parseMisLlamados([FILA_MIA])).toEqual([
      { id: 'l-1', ninoId: 'n-1', nombre: 'Luis', salon: 'Preescolar II', motivo: 'panal', nota: 'Trae pañales', creadoAt: '2026-12-09T13:05:00Z', atendidoAt: null },
    ])
  })

  it('descarta filas sin llamado o sin niño', () => {
    expect(parseMisLlamados([{ ...FILA_MIA, llamado_id: null }, { ...FILA_MIA, nino_id: null }, 3])).toEqual([])
    expect(parseMisLlamados({})).toEqual([])
  })
})

describe('leerMisLlamados', () => {
  it('llama al RPC con la sesión', async () => {
    const c = cliente({ data: [FILA_MIA], error: null })
    await expect(leerMisLlamados(c as never)).resolves.toHaveLength(1)
    expect(c.rpc).toHaveBeenCalledWith('mis_llamados')
  })

  it('un 42501 (menor o sin persona) es una lista vacía, sin registrar error', async () => {
    await expect(leerMisLlamados(cliente({ data: null, error: { code: '42501' } }) as never)).resolves.toEqual([])
    expect(consola).not.toHaveBeenCalled()
  })

  it('otro error o una excepción es null (no se sabe), y se registra', async () => {
    await expect(leerMisLlamados(cliente({ data: null, error: { code: '42883' } }) as never)).resolves.toBeNull()
    await expect(leerMisLlamados(cliente(new Error('red caída')) as never)).resolves.toBeNull()
    expect(consola).toHaveBeenCalledTimes(2)
  })
})

describe('mensajeErrorLlamado', () => {
  it('usa el HINT tal cual', () => {
    expect(mensajeErrorLlamado({ message: 'llamado_abierto', hint: 'Ya llamaste al padre de este niño.' })).toBe('Ya llamaste al padre de este niño.')
  })

  it('sin HINT traduce el código, o da uno genérico', () => {
    expect(mensajeErrorLlamado({ message: 'llamado_cerrado' })).toBe('Este llamado ya se cerró.')
    expect(mensajeErrorLlamado({ message: 'sin_autoridad' })).toBe('No tienes permiso para este llamado.')
    expect(mensajeErrorLlamado({ message: 'visita_terminada' })).toBe('Este niño ya no está en el salón.')
    expect(mensajeErrorLlamado(null)).toBe('No pudimos completar el llamado. Inténtalo de nuevo.')
  })
})

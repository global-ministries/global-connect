/**
 * /ninos/en-vivo (odd/tasks/ninos-checkin-pco.md, T5c, S11): the rule of
 * Eventos, Salones and Etiquetas (ninos.configurar, asked of exigirAcceso;
 * odd/tasks/guardian-unico.md, S2); campuses where the caller configures some area; the service picked
 * like the desk; ninos_en_vivo and the print stations of that campus.
 */
import type { ReactElement } from 'react'

import NinosEnVivoPage from '@/app/(auth)/ninos/en-vivo/page'

const rpc = jest.fn()
const from = jest.fn((tabla: string) => {
  const q: Record<string, unknown> = {}
  for (const op of ['select', 'eq', 'in', 'order']) q[op] = () => q
  const data = tabla === 'ninos_salones' ? [{ campus_id: 'c1' }, { campus_id: 'c2' }] : [{ id: 'c1', nombre: 'Barquisimeto' }]
  q.then = (resolve: (v: { data: unknown; error: null }) => unknown) => Promise.resolve({ data, error: null }).then(resolve)
  return q
})
const cargarTurnos = jest.fn()
const exigirAcceso = jest.fn()

jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc, from }) }))
jest.mock('@/lib/platform/ninos/turnos-servicio', () => ({ cargarTurnosDelServicio: (...a: unknown[]) => cargarTurnos(...a) }))
jest.mock('@/components/ninos/en-vivo/en-vivo-client', () => ({ EnVivoClient: () => null }))

const TURNOS = [
  { id: 't9', nombre: 'Domingo 9:00', hora: '09:00', orden: 1 },
  { id: 't11', nombre: 'Domingo 11:00', hora: '11:00', orden: 2 },
]

beforeEach(() => {
  rpc.mockReset()
  exigirAcceso.mockReset().mockResolvedValue({ ninos: { puedeOperar: true, puedeVerSalon: true, puedeConfigurar: true } })
  cargarTurnos.mockReset().mockResolvedValue({ turnos: TURNOS, fecha: '2026-12-06' })
})

function permisos(extra: (nombre: string, args: Record<string, unknown>) => unknown) {
  rpc.mockImplementation(async (nombre: string, args: Record<string, unknown>) => {
    if (nombre === 'ninos_puede_configurar_algun_area') return { data: true, error: null }
    if (nombre === 'ninos_puede_configurar_algun_area_campus') return { data: args.p_campus_id === 'c1', error: null }
    return extra(nombre, args)
  })
}

it('asks exigirAcceso for its route and reads nothing when denied (anfitriones included)', async () => {
  exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT:/dashboard?sin-acceso=1'))
  await expect(NinosEnVivoPage({ searchParams: Promise.resolve({}) })).rejects.toThrow('NEXT_REDIRECT:/dashboard?sin-acceso=1')
  expect(exigirAcceso).toHaveBeenCalledWith('/ninos/en-vivo')
  expect(rpc).not.toHaveBeenCalled()
})

it('reads ninos_en_vivo for the allowed campus and the service of the URL, and its stations', async () => {
  permisos((nombre) => {
    if (nombre === 'ninos_en_vivo') return { data: { salones: [], totales: { adentro: 0, salieron: 0, esperados: 0 } }, error: null }
    if (nombre === 'ninos_impresion_estaciones')
      return {
        data: [
          { id: 'e1', campus_id: 'c1', nombre: 'Mesa 1', ancho_mm: null, alto_mm: null, dpi: 203, activa: true, ultima_conexion: null, pendientes: 0, puede_administrar: true },
          { id: 'e2', campus_id: 'c2', nombre: 'Otra', ancho_mm: null, alto_mm: null, dpi: 203, activa: true, ultima_conexion: null, pendientes: 0, puede_administrar: false },
        ],
        error: null,
      }
    return { data: null, error: null }
  })
  const el = (await NinosEnVivoPage({ searchParams: Promise.resolve({ turno: 't11', fecha: '2026-12-06' }) })) as ReactElement<Record<string, unknown>>
  expect(cargarTurnos).toHaveBeenCalledWith(expect.anything(), ['c1'], '2026-12-06', expect.any(String))
  expect(rpc).toHaveBeenCalledWith('ninos_en_vivo', { p_campus_id: 'c1', p_turno_id: 't11', p_fecha: '2026-12-06' })
  expect(el.props.campusId).toBe('c1')
  expect(el.props.servicio).toEqual({ turnoId: 't11', fecha: '2026-12-06' })
  expect((el.props.estaciones as { id: string }[]).map((e) => e.id)).toEqual(['e1'])
  expect(el.props.datos).toMatchObject({ salones: [], totales: { adentro: 0, salieron: 0, esperados: 0 } })
  expect(el.props.errorLectura).toBeNull()
})

it('a refused or failed read is said with the HINT, not hidden', async () => {
  permisos((nombre) => {
    if (nombre === 'ninos_en_vivo') return { data: null, error: { code: '42501', message: 'sin_autoridad', hint: 'Solo coordinación o dirección de Niños de este campus ve el check-in en vivo.' } }
    return { data: [], error: null }
  })
  const el = (await NinosEnVivoPage({ searchParams: Promise.resolve({ campus: 'c1' }) })) as ReactElement<Record<string, unknown>>
  expect(el.props.datos).toBeNull()
  expect(el.props.errorLectura).toBe('Solo coordinación o dirección de Niños de este campus ve el check-in en vivo.')
})

it('without services there is nothing to read', async () => {
  cargarTurnos.mockResolvedValue({ turnos: [], fecha: '2026-12-06' })
  permisos(() => ({ data: [], error: null }))
  const el = (await NinosEnVivoPage({ searchParams: Promise.resolve({}) })) as ReactElement<Record<string, unknown>>
  expect(rpc).not.toHaveBeenCalledWith('ninos_en_vivo', expect.anything())
  expect(el.props.servicio).toEqual({ turnoId: null, fecha: '2026-12-06' })
  expect(el.props.datos).toBeNull()
})

/**
 * /dashboard/copiloto/pantalla (odd/tasks/copiloto.md T4; S1, S3): the
 * pantalla grande for admin and pastor. The page guards with exigirAcceso
 * (registry rule copiloto-pantalla), reads the church's counts and hands the
 * client screen only counts and fixed labels: no link, no name.
 */
import { render } from '@testing-library/react'

import { HECHOS_VACIOS } from '@/lib/inicio/hechos'

const exigirAcceso = jest.fn()
const cargarCopiloto = jest.fn()
const cargarHechosInicio = jest.fn()
const cargarTablero = jest.fn()
const personasDelTablero = jest.fn()
const PantallaGrande = jest.fn((_props: Record<string, unknown>) => <p>Pantalla</p>)
const getUser = jest.fn()
const supabase = { auth: { getUser } }

jest.mock('next/navigation', () => ({ redirect: (ruta: string) => { throw new Error(`redirect ${ruta}`) } }))
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => supabase }))
jest.mock('@/lib/copiloto/cargar', () => ({ ...jest.requireActual('@/lib/copiloto/cargar'), cargarCopiloto: (...a: unknown[]) => cargarCopiloto(...a) }))
jest.mock('@/lib/inicio/cargar-hechos', () => ({ cargarHechosInicio: (...a: unknown[]) => cargarHechosInicio(...a) }))
jest.mock('@/app/(auth)/dashboard/tablero', () => ({ cargarTablero: () => cargarTablero(), personasDelTablero: (t: unknown) => personasDelTablero(t) }))
jest.mock('@/components/copiloto/pantalla-grande', () => ({ PantallaGrande: (p: Record<string, unknown>) => PantallaGrande(p) }))

import PaginaPantallaGrande from '@/app/(auth)/dashboard/copiloto/pantalla/page'

const ok = <T,>(datos: T) => ({ estado: 'ok' as const, datos })
const CREDENCIALES = { roles: ['pastor'] }

describe('PaginaPantallaGrande', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    exigirAcceso.mockResolvedValue(CREDENCIALES)
    getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
    cargarTablero.mockResolvedValue({ rol: 'pastor', widgets: {}, campusId: null, contextos: null })
    personasDelTablero.mockReturnValue({ personas: 1214, nuevos: 38 })
    cargarHechosInicio.mockResolvedValue({
      ...HECHOS_VACIOS,
      usuarioId: 'u-1',
      esAdminOPastor: true,
      grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios · Centro', rol: 'Líder' }],
      pendientes: { ...HECHOS_VACIOS.pendientes, solicitudesGrupo: 5, gruposSinCasa: 3 },
    })
    cargarCopiloto.mockResolvedValue({
      alcance: 'iglesia',
      gruposVida: ok({ grupos: 62, sanos: 47, requierenAtencion: 10, enRiesgo: 5, porSemana: [] }),
      unoAUno: ok({ lideres: 52, alDia: 48, atrasados: 4 }),
      interesados: ok({ interesados: 46, cortoPlazo: 21, grupoVida: 14, porUbicar: 32 }),
      dreamTeam: { estado: 'error' },
      ninos: ok([]),
      estudiantes: ok([]),
      talleres: ok({ edicionesAbiertas: 4, inscritosActivos: 226, inscripcionesPorAprobar: 12, aprobadosSinGrupo: 5, certificadosDelMes: 9 }),
      soporte: ok({ abiertos: 3, sinAsignar: 1 }),
    })
  })

  it('se protege con su regla y lee los conteos de toda la iglesia', async () => {
    render(await PaginaPantallaGrande())

    expect(exigirAcceso).toHaveBeenCalledWith('/dashboard/copiloto/pantalla')
    expect(cargarCopiloto).toHaveBeenCalledWith(supabase, 'iglesia', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    expect(cargarHechosInicio).toHaveBeenCalledWith(supabase, { id: 'auth-1' }, CREDENCIALES)
  })

  it('a la pantalla solo llegan conteos y etiquetas fijas (S3): sin enlaces ni nombres', async () => {
    render(await PaginaPantallaGrande())

    const props = PantallaGrande.mock.calls[0][0] as { datos: Record<string, unknown>; actualizado: string }
    expect(props.datos).toMatchObject({ personas: 1214, nuevos: 38, gruposSinCasa: 3, dreamTeam: { estado: 'error' } })
    expect(props.datos).not.toHaveProperty('alcance')
    const texto = JSON.stringify(props.datos)
    expect(texto).not.toMatch(/Matrimonios|href|\/grupos-vida/)
    expect(props.datos.atencion).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'solicitudes-grupo', cantidad: 5 })]))
    expect(Date.parse(props.actualizado)).not.toBeNaN()
  })

  it('sin sesión vuelve al ingreso sin leer nada', async () => {
    getUser.mockResolvedValue({ data: { user: null } })

    await expect(PaginaPantallaGrande()).rejects.toThrow('redirect /')
    expect(cargarCopiloto).not.toHaveBeenCalled()
    expect(cargarHechosInicio).not.toHaveBeenCalled()
    expect(cargarTablero).not.toHaveBeenCalled()
  })

  it('si una lectura se rechaza, la pantalla se muestra con esos bloques sin leer', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    cargarCopiloto.mockRejectedValue(new Error('caida'))
    cargarHechosInicio.mockRejectedValue(new Error('caida'))
    cargarTablero.mockRejectedValue(new Error('caida'))
    personasDelTablero.mockReturnValue(null)

    render(await PaginaPantallaGrande())

    expect(personasDelTablero).toHaveBeenCalledWith(null)
    const props = PantallaGrande.mock.calls[0][0] as { datos: Record<string, unknown> }
    const error = { estado: 'error' }
    expect(props.datos).toEqual({
      personas: null,
      nuevos: null,
      gruposSinCasa: null,
      gruposVida: error,
      unoAUno: error,
      interesados: error,
      dreamTeam: error,
      ninos: error,
      estudiantes: error,
      talleres: error,
      soporte: error,
      atencion: [],
    })
    consola.mockRestore()
  })
})

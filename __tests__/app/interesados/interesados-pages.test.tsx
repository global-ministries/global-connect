/**
 * The recién llegados pages (RSC; odd/tasks/recien-llegados.md T4, S3-S5):
 * each passes the route guard first (exigirAcceso), loads through the server
 * actions and shows the app's not-found state to whoever the database gives
 * nothing (sin_autoridad, or no inbox of their own).
 *   /grupos-vida/interesados: the funnel for everyone the rule admits, the list
 *   only for dirección (admin, pastor, director general).
 *   /dream-team/interesados: the «Quiero servir» inbox.
 */
import React from 'react'

const notFound = jest.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})
jest.mock('next/navigation', () => ({ notFound: () => notFound() }))

const exigirAcceso = jest.fn()
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))

const listarInteresGrupoVida = jest.fn()
const leerMetricaInteresGrupoVida = jest.fn()
const leerBandejaInteresServir = jest.fn()
jest.mock('@/lib/actions/interes.actions', () => ({
  listarInteresGrupoVida: () => listarInteresGrupoVida(),
  leerMetricaInteresGrupoVida: () => leerMetricaInteresGrupoVida(),
  leerBandejaInteresServir: () => leerBandejaInteresServir(),
}))
jest.mock('@/components/interes/interesados-grupo-vida-client', () => ({ InteresadosGrupoVidaClient: (p: unknown) => <div data-props={JSON.stringify(p)} /> }))
jest.mock('@/components/interes/interesados-servir-client', () => ({ InteresadosServirClient: (p: unknown) => <div data-props={JSON.stringify(p)} /> }))

import PaginaInteresadosGrupoVida from '@/app/(auth)/grupos-vida/interesados/page'
import PaginaInteresadosServir from '@/app/(auth)/dream-team/interesados/page'

const METRICA = { totales: { interesados: 1, iniciaronCortoPlazo: 0, entraronGrupoVida: 0, sinAccion: 1 }, porSemana: [] }
const props = (el: unknown) => (el as React.ReactElement<Record<string, unknown>>).props

beforeEach(() => {
  jest.clearAllMocks()
  exigirAcceso.mockResolvedValue({ roles: ['director-general'] })
  leerMetricaInteresGrupoVida.mockResolvedValue({ ok: true, data: METRICA })
  listarInteresGrupoVida.mockResolvedValue({ ok: true, data: [{ id: 'i-1' }] })
})

describe('/grupos-vida/interesados', () => {
  it('dirección gets the funnel and the list', async () => {
    const pagina = await PaginaInteresadosGrupoVida()
    expect(exigirAcceso).toHaveBeenCalledWith('/grupos-vida/interesados')
    expect(props(pagina)).toEqual({ metrica: METRICA, interesados: [{ id: 'i-1' }], error: null })
  })

  it('a director de etapa gets only the funnel: the list is never read', async () => {
    exigirAcceso.mockResolvedValue({ roles: ['director-etapa'] })
    const pagina = await PaginaInteresadosGrupoVida()
    expect(props(pagina)).toEqual({ metrica: METRICA, interesados: null, error: null })
    expect(listarInteresGrupoVida).not.toHaveBeenCalled()
  })

  it('not found when the database gives the caller no funnel', async () => {
    exigirAcceso.mockResolvedValue({ roles: ['director-etapa'] })
    leerMetricaInteresGrupoVida.mockResolvedValue({ ok: false, message: 'No tienes permiso para ver los interesados.', codigo: 'sin_autoridad' })
    await expect(PaginaInteresadosGrupoVida()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('a failed read keeps the page with the error', async () => {
    listarInteresGrupoVida.mockResolvedValue({ ok: false, message: 'No se pudieron cargar los interesados.', codigo: null })
    expect(props(await PaginaInteresadosGrupoVida())).toEqual({ metrica: METRICA, interesados: [], error: 'No se pudieron cargar los interesados.' })
  })

  it('loads nothing when the guard leaves', async () => {
    exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT'))
    await expect(PaginaInteresadosGrupoVida()).rejects.toThrow('NEXT_REDIRECT')
    expect(leerMetricaInteresGrupoVida).not.toHaveBeenCalled()
  })
})

describe('/dream-team/interesados', () => {
  const BANDEJA = { directorDreamTeam: true, destinos: [], solicitudes: [] }

  it('hands the inbox to the screen', async () => {
    leerBandejaInteresServir.mockResolvedValue({ ok: true, data: BANDEJA })
    const pagina = await PaginaInteresadosServir()
    expect(exigirAcceso).toHaveBeenCalledWith('/dream-team/interesados')
    expect(props(pagina)).toEqual({ bandeja: BANDEJA, error: null })
  })

  it('not found for who is neither the director nor a ministry leader', async () => {
    leerBandejaInteresServir.mockResolvedValue({ ok: true, data: { directorDreamTeam: false, destinos: [], solicitudes: [] } })
    await expect(PaginaInteresadosServir()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('a failed read keeps the page with the error', async () => {
    leerBandejaInteresServir.mockResolvedValue({ ok: false, message: 'No se pudieron cargar las solicitudes.', codigo: null })
    expect(props(await PaginaInteresadosServir())).toEqual({
      bandeja: { directorDreamTeam: false, destinos: [], solicitudes: [] },
      error: 'No se pudieron cargar las solicitudes.',
    })
  })

  it('loads nothing when the guard leaves', async () => {
    exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT'))
    await expect(PaginaInteresadosServir()).rejects.toThrow('NEXT_REDIRECT')
    expect(leerBandejaInteresServir).not.toHaveBeenCalled()
  })
})

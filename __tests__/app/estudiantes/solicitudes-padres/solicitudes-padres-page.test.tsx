/**
 * /estudiantes/solicitudes-padres (RSC; odd/tasks/mis-hijos-unificado.md, T3,
 * S3): the page passes the route guard (exigirAcceso), loads the pending
 * requests through the server action and shows the app's not-found state to
 * whoever does not decide any (sin_autoridad: a group leader, a director de
 * grupo of one sub-área only). Every person is fictitious.
 */
import React from 'react'

const notFound = jest.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})
jest.mock('next/navigation', () => ({ notFound: () => notFound() }))

const exigirAcceso = jest.fn(async (_ruta: string) => ({}))
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))

const listarSolicitudesPadres = jest.fn()
jest.mock('@/lib/actions/estudiantes-registro-padre.actions', () => ({
  listarSolicitudesPadres: () => listarSolicitudesPadres(),
}))

jest.mock('@/components/estudiantes/solicitudes-padres/solicitudes-padres-client', () => ({
  SolicitudesPadresClient: (props: unknown) => <div data-props={JSON.stringify(props)} />,
}))

import SolicitudesPadresPage from '@/app/(auth)/estudiantes/solicitudes-padres/page'

const SOLICITUD = { id: 'a0000000-0000-4000-8000-000000000001', nombre: 'Lucía', apellido: 'Mora' }

beforeEach(() => {
  notFound.mockClear()
  exigirAcceso.mockClear()
  listarSolicitudesPadres.mockReset()
})

describe('/estudiantes/solicitudes-padres', () => {
  it('guards the route and hands the pending requests to the inbox', async () => {
    listarSolicitudesPadres.mockResolvedValueOnce({ ok: true, data: [SOLICITUD] })
    const pagina = (await SolicitudesPadresPage()) as React.ReactElement<{ solicitudes: unknown; error: unknown }>
    expect(exigirAcceso).toHaveBeenCalledWith('/estudiantes/solicitudes-padres')
    expect(pagina.props).toEqual({ solicitudes: [SOLICITUD], error: null })
  })

  it('shows not found to whoever decides no request', async () => {
    listarSolicitudesPadres.mockResolvedValueOnce({ ok: false, message: 'No tienes permiso para decidir estas solicitudes.', codigo: 'sin_autoridad' })
    await expect(SolicitudesPadresPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('shows the inbox with the error when loading fails', async () => {
    listarSolicitudesPadres.mockResolvedValueOnce({ ok: false, message: 'No se pudieron cargar las solicitudes.', codigo: null })
    const pagina = (await SolicitudesPadresPage()) as React.ReactElement<{ solicitudes: unknown; error: unknown }>
    expect(pagina.props).toEqual({ solicitudes: [], error: 'No se pudieron cargar las solicitudes.' })
    expect(notFound).not.toHaveBeenCalled()
  })

  it('does not load anything when the guard leaves the page', async () => {
    exigirAcceso.mockRejectedValueOnce(new Error('NEXT_REDIRECT:/dashboard?sin-acceso=1'))
    await expect(SolicitudesPadresPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(listarSolicitudesPadres).not.toHaveBeenCalled()
  })
})

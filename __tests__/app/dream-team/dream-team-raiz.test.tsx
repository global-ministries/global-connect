/**
 * /dream-team (RSC), the Equipo tab's root page (odd/tasks/sistema-diseno-v2.md,
 * L21 and T8d2): the same rule as Mi equipo (dreamTeam.miEquipo, asked of
 * exigirAcceso; odd/tasks/guardian-unico.md, S2, S3) and, for everyone it
 * lets in, the list of the Dream Team pages the navigation shows them
 * (components/navegacion/accesos-seccion.tsx).
 */
import React from 'react'
import { render, screen } from '@testing-library/react'

const notFound = jest.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})
jest.mock('next/navigation', () => ({ notFound: () => notFound() }))

const exigirAcceso = jest.fn()
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))

const isDreamTeamEnabled = jest.fn(() => true)
jest.mock('@/lib/platform/dream-team/route-access', () => ({
  isDreamTeamEnabled: () => isDreamTeamEnabled(),
}))

// The real header loads lazily; the page only hands it the title.
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ titulo }: { titulo?: string }) => <h1>{titulo}</h1>,
}))
jest.mock('@/components/navegacion/accesos-seccion', () => ({
  AccesosSeccion: ({ seccion }: { seccion: string }) => <div data-testid="accesos" data-seccion={seccion} />,
}))

import DreamTeamPage, { metadata } from '@/app/(auth)/dream-team/page'

async function renderPagina() {
  render(await DreamTeamPage())
}

beforeEach(() => {
  jest.clearAllMocks()
  isDreamTeamEnabled.mockReturnValue(true)
  exigirAcceso.mockResolvedValue({ roles: [] })
})

describe('/dream-team', () => {
  it('is titled "Dream Team" and lists the Dream Team pages', async () => {
    await renderPagina()

    expect(metadata).toEqual({ title: 'Dream Team' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Dream Team' })).toBeInTheDocument()
    expect(screen.getByTestId('accesos')).toHaveAttribute('data-seccion', 'dream-team')
    expect(exigirAcceso).toHaveBeenCalledWith('/dream-team')
  })

  it('is a 404 with Dream Team off, before the guard', async () => {
    isDreamTeamEnabled.mockReturnValue(false)
    await expect(renderPagina()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(exigirAcceso).not.toHaveBeenCalled()
  })

  it('leaves through the guard for whoever opens no Dream Team page', async () => {
    exigirAcceso.mockRejectedValue(new Error('NEXT_REDIRECT:/dashboard?sin-acceso=1'))
    await expect(renderPagina()).rejects.toThrow('NEXT_REDIRECT:/dashboard?sin-acceso=1')
    expect(screen.queryByTestId('accesos')).not.toBeInTheDocument()
  })
})

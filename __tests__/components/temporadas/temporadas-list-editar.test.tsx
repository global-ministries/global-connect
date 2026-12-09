/**
 * @jest-environment jsdom
 *
 * Editing a season is the admin's (its route rule in lib/navegacion/registro.ts):
 * the list shows the edit links only when the page says the person may open
 * them, so a pastor or a director general does not bounce off the page
 * (odd/tasks/guardian-unico.md, S6).
 */
import { render } from '@testing-library/react'

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }) }))
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }) }))

import TemporadasListClient from '@/components/temporadas/TemporadasList.client'

const ID = '11111111-1111-1111-1111-111111111111'
const TEMPORADAS = [{ id: ID, nombre: '2026-II', fecha_inicio: '2026-10-12', fecha_fin: '2027-10-10', activa: false }]

const enlacesEditar = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('a[href]'))
    .map((a) => a.getAttribute('href'))
    .filter((href) => href?.endsWith('/edit'))

describe('TemporadasListClient — edit links', () => {
  it('shows no edit link without puedeEditar', () => {
    const { container } = render(<TemporadasListClient temporadas={TEMPORADAS} userRoles={['pastor']} />)
    expect(enlacesEditar(container)).toEqual([])
  })

  it('shows the edit links, as today, with puedeEditar', () => {
    const { container } = render(<TemporadasListClient temporadas={TEMPORADAS} userRoles={['admin']} puedeEditar />)
    expect(enlacesEditar(container)).toEqual([`/grupos-vida/temporadas/${ID}/edit`, `/grupos-vida/temporadas/${ID}/edit`])
  })
})

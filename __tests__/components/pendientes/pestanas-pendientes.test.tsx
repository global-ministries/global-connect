/**
 * The switch between the sections of the unified Pendientes
 * (odd/tasks/talleres-rol.md, S5, T5): only with two sections, as links, the
 * current one with aria-current.
 */
import { render, screen, within } from '@testing-library/react'

import { PestanasPendientes } from '@/components/pendientes/pestanas-pendientes'
import { SECCIONES_PENDIENTES } from '@/components/pendientes/secciones-pendientes'

describe('PestanasPendientes', () => {
  it('links both sections and marks the current one', () => {
    render(<PestanasPendientes secciones={SECCIONES_PENDIENTES} actual="talleres" />)
    const nav = screen.getByRole('navigation', { name: 'Secciones de Pendientes' })
    const enlaces = within(nav).getAllByRole('link')
    expect(enlaces.map((enlace) => [enlace.textContent, enlace.getAttribute('href'), enlace.getAttribute('aria-current')])).toEqual([
      ['Dream Team', '/pendientes/dream-team', null],
      ['Talleres', '/pendientes/talleres', 'page'],
    ])
  })

  it('renders nothing with a single section', () => {
    const { container } = render(<PestanasPendientes secciones={SECCIONES_PENDIENTES.slice(0, 1)} actual="dream-team" />)
    expect(container).toBeEmptyDOMElement()
  })
})

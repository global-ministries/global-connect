/**
 * /mis-servicios loading (odd/tasks/pendientes-tecnicos.md, T3, S4): while the
 * page loads, its frame stays — the crumb and the title «Mi servicio» — with
 * skeleton rows (docs/design-system/patterns.md#empty-and-loading-states), as
 * its sibling routes /mis-servicios/fechas and /mis-servicios/[planId] do.
 */
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'

jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs }: { breadcrumbs?: ReactNode }) => <nav aria-label="Ubicación">{breadcrumbs}</nav>,
}))

import LoadingMisServicios from '@/app/(auth)/mis-servicios/loading'

describe('/mis-servicios loading', () => {
  it('keeps the page frame: the crumb, the title and skeleton rows', async () => {
    render(<LoadingMisServicios />)
    expect(screen.getByRole('heading', { level: 1, name: 'Mi servicio' })).toBeInTheDocument()
    expect(await screen.findByRole('navigation', { name: 'Ubicación' })).toHaveTextContent('Mi servicio')
    expect(screen.getAllByText('Mi servicio').some((el) => el.getAttribute('aria-current') === 'page')).toBe(true)
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0)
  })
})

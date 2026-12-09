/**
 * The planner breadcrumb links Temporadas only for whoever can open it
 * (odd/tasks/guardian-unico.md, S6): /grupos-vida/temporadas is direction
 * only, and a director de etapa also plans.
 */
import { render, screen } from '@testing-library/react'

import { MigasPlanner } from '@/components/grupos-vida/planner/migas-planner'

describe('<MigasPlanner>', () => {
  it('links Grupos de Vida › Temporadas › the page when the viewer opens Temporadas', () => {
    render(<MigasPlanner actual="2026-II" verTemporadas />)

    expect(screen.getByRole('link', { name: 'Grupos de Vida' })).toHaveAttribute('href', '/grupos-vida')
    expect(screen.getByRole('link', { name: 'Temporadas' })).toHaveAttribute('href', '/grupos-vida/temporadas')
    expect(screen.getByText('2026-II')).toHaveAttribute('aria-current', 'page')
  })

  it('leaves Temporadas out when the viewer cannot open it', () => {
    render(<MigasPlanner actual="Diagnóstico de cierre" temporada={{ nombre: '2026-II', href: '/grupos-vida/planificar?temporada=t-1' }} verTemporadas={false} />)

    expect(screen.queryByRole('link', { name: 'Temporadas' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '2026-II' })).toHaveAttribute('href', '/grupos-vida/planificar?temporada=t-1')
    expect(screen.getByText('Diagnóstico de cierre')).toHaveAttribute('aria-current', 'page')
  })
})

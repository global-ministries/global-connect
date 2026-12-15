/**
 * The Grupos list opens its filters in the system side panel
 * (PanelLateralSistema, docs/design-system.md) from the toolbar's Filtros
 * button (BarraHerramientas, S17 of odd/tasks/legacy-screens-anti-ai.md), named
 * with its active count; phones use BotonFiltrosMovil with the same name.
 * Both buttons expose whether the panel is open (aria-expanded, S19 a).
 */
import { fireEvent, render, screen, within } from '@testing-library/react'

let params = new URLSearchParams()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
  usePathname: () => '/grupos-vida',
  useSearchParams: () => params,
}))
jest.mock('@/hooks/use-notificaciones', () => ({
  useNotificaciones: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}))
jest.mock('@/components/ui/FiltrosGrupos', () => ({
  __esModule: true,
  default: () => <form aria-label="Filtros de búsqueda" />,
}))

import GruposListClient from '@/components/grupos/GruposList.client'

function montar() {
  return render(<GruposListClient grupos={[]} segmentos={[]} temporadas={[]} totalCount={0} pageSize={100} />)
}

describe('GruposListClient — filters panel', () => {
  beforeEach(() => {
    params = new URLSearchParams()
  })

  it('opens the filters in the side panel', async () => {
    montar()
    const boton = within(screen.getByRole('region', { name: 'Buscar y filtrar' })).getByRole('button', { name: 'Filtros' })
    const botones = screen.getAllByRole('button', { name: 'Filtros' })
    expect(botones).toHaveLength(2)
    for (const b of botones) expect(b).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(boton)

    const panel = await screen.findByRole('dialog', { name: 'Filtros de grupos' })
    for (const b of botones) expect(b).toHaveAttribute('aria-expanded', 'true')
    expect(panel).toContainElement(screen.getByRole('form', { name: 'Filtros de búsqueda' }))
    expect(panel.className).toContain('sm:max-w-[max(640px,50vw)]')
  })

  it('counts the active filters in the button name', () => {
    params = new URLSearchParams('segmentoId=s1&temporadaId=t1')
    montar()
    // The toolbar button (desktop) and the phone one carry the same name.
    expect(screen.getAllByRole('button', { name: 'Filtros, 2 activos' })).toHaveLength(2)
  })
})

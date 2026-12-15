/**
 * The Grupos list without the AI-template look (odd/tasks/legacy-screens-anti-ai.md S13): its figures are the
 * shared MetricasInicio cards (mono, es-VE, no gradient icon tiles nor sparkles), rows have no gradient filler
 * thumbnail, and the segment pill is one neutral treatment (segments are categories, not statuses).
 */
import { render, screen, within } from '@testing-library/react'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
  usePathname: () => '/grupos-vida',
  useSearchParams: () => new URLSearchParams(),
}))
jest.mock('@/hooks/use-notificaciones', () => ({
  useNotificaciones: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}))
jest.mock('@/components/ui/FiltrosGrupos', () => ({
  __esModule: true,
  default: () => <form aria-label="Filtros de búsqueda" />,
}))

import GruposListClient from '@/components/grupos/GruposList.client'

const GRUPOS = [
  { id: 'g1', nombre: 'Grupo Norte', activo: true, segmento_nombre: 'Matrimonios', miembros_count: 1100, estado_temporal: 'actual' as const },
  { id: 'g2', nombre: 'Grupo Sur', activo: false, segmento_nombre: 'Mujeres +36', miembros_count: 81, estado_temporal: 'actual' as const },
]

function montar() {
  return render(<GruposListClient grupos={GRUPOS} segmentos={[]} temporadas={[]} totalCount={2} pageSize={100} />)
}

describe('GruposListClient — métricas y filas (S13)', () => {
  it('shows the four figures as MetricasInicio cards, mono and in es-VE format', () => {
    montar()
    const grupo = screen.getByRole('group', { name: 'Resumen de grupos' })
    const metricas = grupo.querySelectorAll('[data-metrica]')
    expect(metricas).toHaveLength(4)
    expect(within(grupo).getByText('Total de grupos')).toBeInTheDocument()
    expect(within(grupo).getByText('Grupos activos')).toBeInTheDocument()
    expect(within(grupo).getByText('Nuevos este mes')).toBeInTheDocument()
    const miembros = within(grupo).getByText('Miembros en grupos').closest('[data-metrica]') as HTMLElement
    expect(within(miembros).getByText('1.181')).toHaveClass('font-mono', 'tabular-nums')
    // One set of cards for every width: no phone-only toggle to reveal them.
    expect(screen.queryByRole('button', { name: /Ver todas las estadísticas/ })).not.toBeInTheDocument()
  })

  it('renders no gradient, sparkles, lifted card nor orange filler thumbnail', () => {
    const { container } = montar()
    expect(container.querySelector('.lucide-sparkles')).toBeNull()
    expect(container.innerHTML).not.toMatch(/bg-gradient|from-orange|shadow-lg|hover:scale-105|hover:text-orange/)
  })

  it('links each group with the brand text on hover', () => {
    montar()
    for (const link of screen.getAllByRole('link', { name: /Grupo Norte/ })) {
      expect(link).toHaveClass('hover:text-brand-text')
    }
  })

  it('paints every segment pill with the one neutral treatment, no raw palette', () => {
    montar()
    for (const nombre of ['Matrimonios', 'Mujeres +36']) {
      for (const pill of screen.getAllByText(nombre)) {
        expect(pill).toHaveClass('bg-muted', 'text-muted-foreground', 'border-border')
        expect(pill.className).not.toMatch(/emerald|rose|pink|amber|sky|indigo|fuchsia|blue|violet|cyan|teal|orange|slate|green/)
      }
    }
  })
})

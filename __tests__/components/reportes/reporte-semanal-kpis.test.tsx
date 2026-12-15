/**
 * The weekly report figures (odd/tasks/legacy-screens-anti-ai.md, T1: S2, S3,
 * S4, S11): the KPIs go through MetricasInicio (mono, tabular figures), a week
 * without active groups shows «—» instead of «0 %» or «/ 0», the variation is
 * in points and not shown for the week in progress, the attention list has a
 * neutral empty state, and the trend keeps its 8 weeks.
 */
import { render, screen, within } from '@testing-library/react'

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }))
// The chart pieces keep the props the tests read; everything else renders its children.
jest.mock('recharts', () => {
  const Vacio = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>
  const piezas: Record<string, unknown> = {
    LineChart: ({ data, children }: { data: unknown; children?: React.ReactNode }) => (
      <div data-testid="tendencia" data-puntos={JSON.stringify(data)}>{children}</div>
    ),
    Line: ({ isAnimationActive }: { isAnimationActive?: boolean }) => <div data-testid="serie" data-animada={String(isAnimationActive)} />,
    Bar: ({ isAnimationActive }: { isAnimationActive?: boolean }) => <div data-testid="serie" data-animada={String(isAnimationActive)} />,
  }
  return new Proxy(piezas, { get: (obj, k: string) => obj[k] ?? Vacio })
})

import ReporteSemanal from '@/components/reportes/ReporteSemanal.client'

type Kpis = {
  porcentaje_asistencia_global: number
  variacion_semana_anterior: number
  total_reuniones_registradas: number
  total_grupos_con_reunion: number
  total_grupos_activos: number
  total_miembros_asistentes: number
  total_miembros_en_grupos: number
}

const KPIS: Kpis = {
  porcentaje_asistencia_global: 80.5,
  variacion_semana_anterior: -21.1,
  total_reuniones_registradas: 12,
  total_grupos_con_reunion: 10,
  total_grupos_activos: 12,
  total_miembros_asistentes: 1181,
  total_miembros_en_grupos: 1462,
}

function reporte(inicio: string, fin: string, kpis: Partial<Kpis> = {}, extra: Record<string, unknown> = {}) {
  return {
    semana: { inicio, fin, numero: 41 },
    kpis_globales: { ...KPIS, ...kpis },
    tendencia_asistencia_global: [],
    asistencia_por_segmento: [],
    top_5_grupos_perfectos: [],
    top_5_grupos_en_riesgo: [],
    ...extra,
  }
}

const metricas = () => screen.getByRole('group', { name: 'Indicadores de la semana' })

describe('ReporteSemanal figures', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    // Monday 14 dic 2026, 11:00 in Caracas.
    jest.setSystemTime(new Date('2026-12-14T15:00:00Z'))
  })
  afterEach(() => jest.useRealTimers())

  it('shows «—» and a neutral hint for a week without active groups, never «/ 0» nor «0 %»', () => {
    render(
      <ReporteSemanal
        reporte={reporte('2026-10-05', '2026-10-11', {
          porcentaje_asistencia_global: 0,
          variacion_semana_anterior: -21.1,
          total_reuniones_registradas: 0,
          total_grupos_con_reunion: 0,
          total_grupos_activos: 0,
          total_miembros_asistentes: 0,
          total_miembros_en_grupos: 0,
        })}
      />,
    )
    const grupo = metricas()
    expect(grupo.textContent).not.toMatch(/\/\s*0/)
    expect(grupo.textContent).not.toMatch(/0\s*%/)
    expect(grupo.textContent).not.toMatch(/pts vs\./)
    expect(within(grupo).getAllByText('—')).toHaveLength(4)
    expect(within(grupo).getAllByText('Sin grupos activos')).toHaveLength(4)
  })

  it('shows the variation in points with es-VE decimals for a past week', () => {
    const { unmount } = render(<ReporteSemanal reporte={reporte('2026-10-05', '2026-10-11')} />)
    expect(within(metricas()).getByText('-21,1 pts vs. semana anterior')).toBeInTheDocument()
    expect(within(metricas()).getByText('80,5')).toBeInTheDocument()
    expect(within(metricas()).queryByText(/-21,1%/)).toBeNull()
    unmount()
    render(<ReporteSemanal reporte={reporte('2026-10-05', '2026-10-11', { variacion_semana_anterior: 2.5 })} />)
    expect(within(metricas()).getByText('+2,5 pts vs. semana anterior')).toBeInTheDocument()
  })

  it('says «Semana en curso» with no variation for the week that contains today', () => {
    render(<ReporteSemanal reporte={reporte('2026-12-14', '2026-12-20')} />)
    const grupo = metricas()
    expect(within(grupo).getByText('Semana en curso')).toBeInTheDocument()
    expect(grupo.textContent).not.toMatch(/pts vs\./)
    expect(grupo.textContent).not.toMatch(/21,1/)
  })

  it('renders every figure in mono tabular numerals with es-VE grouping', () => {
    render(<ReporteSemanal reporte={reporte('2026-10-05', '2026-10-11')} />)
    const cifras = Array.from(metricas().querySelectorAll('.tabular-nums'))
    expect(cifras.map((c) => c.textContent)).toEqual(['80,5%', '-21,1', '1.181', '10'])
    cifras.forEach((c) => expect(c).toHaveClass('font-mono'))
  })

  it('tells a week without attendance apart from a week with every group above the threshold, without the sparkles', () => {
    const { container, unmount } = render(
      <ReporteSemanal reporte={reporte('2026-10-05', '2026-10-11', { total_grupos_con_reunion: 0, total_reuniones_registradas: 0 })} />,
    )
    expect(screen.getByText('Sin asistencia registrada esta semana')).toBeInTheDocument()
    expect(screen.queryByText(/buena asistencia/)).toBeNull()
    expect(container.querySelector('.lucide-sparkles')).toBeNull()
    unmount()
    render(<ReporteSemanal reporte={reporte('2026-10-05', '2026-10-11')} />)
    expect(screen.getByText('Ningún grupo por debajo del 70 %')).toBeInTheDocument()
    expect(screen.queryByText('Sin asistencia registrada esta semana')).toBeNull()
  })

  it('keeps the 8 weeks of the trend, a receso week left out by the report as an empty point, with no animation', () => {
    render(
      <ReporteSemanal
        reporte={reporte('2026-10-05', '2026-10-11', {}, {
          tendencia_asistencia_global: [
            { semana_inicio: '2026-08-17T00:00:00', porcentaje: 70 },
            { semana_inicio: '2026-08-24T00:00:00', porcentaje: 71 },
            { semana_inicio: '2026-08-31T00:00:00', porcentaje: 72 },
            { semana_inicio: '2026-09-07T00:00:00', porcentaje: 73 },
            { semana_inicio: '2026-09-21T00:00:00', porcentaje: 75 },
            { semana_inicio: '2026-09-28T00:00:00', porcentaje: 76 },
            { semana_inicio: '2026-10-05T00:00:00', porcentaje: 80.5 },
          ],
          asistencia_por_segmento: [{ id: 's1', nombre: 'Jóvenes', porcentaje_asistencia: 80, total_reuniones: 3 }],
        })}
      />,
    )
    const puntos = JSON.parse(screen.getByTestId('tendencia').getAttribute('data-puntos') ?? '[]') as { semana_inicio: string; porcentaje: number | null }[]
    expect(puntos.map((p) => `${p.semana_inicio}:${p.porcentaje}`)).toEqual([
      '2026-08-17:70', '2026-08-24:71', '2026-08-31:72', '2026-09-07:73',
      '2026-09-14:null', '2026-09-21:75', '2026-09-28:76', '2026-10-05:80.5',
    ])
    expect(screen.getByText('Tendencia de Asistencia (8 semanas)')).toBeInTheDocument()
    const series = screen.getAllByTestId('serie')
    expect(series).toHaveLength(2)
    series.forEach((s) => expect(s).toHaveAttribute('data-animada', 'false'))
  })
})

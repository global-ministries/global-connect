/**
 * Risk dashboard (odd/tasks/legacy-screens-anti-ai.md T2: S6, S11, S12, S14):
 * the health levels are a KPI strip and labelled bars (no donut), the trend is
 * a plain line, every chart series renders without animation, figures use
 * tabular numerals, the table rows are dense, "∞" is never shown, and the
 * list of people to contact comes before the charts.
 */
import { render, screen, within } from '@testing-library/react'

// Each recharts export renders a marker with its name and its isAnimationActive prop.
jest.mock('recharts', () => {
  const marcador = (nombre: string) => {
    const Componente = ({ children, isAnimationActive }: { children?: React.ReactNode; isAnimationActive?: boolean }) => (
      <div data-recharts={nombre} data-animacion={String(isAnimationActive)}>{children}</div>
    )
    return Componente
  }
  return new Proxy({}, { get: (_objetivo, nombre) => marcador(String(nombre)) })
})

import DashboardRiesgoClient from '@/components/reportes/DashboardRiesgo.client'
import type { DashboardRiesgo } from '@/lib/types/asistencia-avanzada.types'

const datos: DashboardRiesgo = {
  total_grupos: 14,
  grupos_sin_reunion_esta_semana: 2,
  miembros_criticos: 3,
  miembros_en_riesgo: 5,
  miembros_en_atencion: 12,
  miembros_sanos: 37,
  total_miembros: 57,
  solicitudes_pendientes: 4,
  visitantes_del_mes: 9,
  top_5_grupos_riesgo: [{ grupo_id: 'g1', grupo_nombre: 'Grupo Norte', criticos: 2, riesgo_total: 3, total_miembros: 11 }],
  tendencia_asistencia_4_semanas: [
    { semana: '16 Nov', pct: 71 },
    { semana: '23 Nov', pct: 68 },
  ],
  distribucion_riesgo: [],
  miembros_criticos_detalle: [
    { usuario_id: 'u1', nombre: 'Persona Uno', grupo_nombre: 'Grupo Norte', grupo_id: 'g1', semanas_ausente: 99, pct_asistencia: 0, nivel_riesgo: 'critico' },
    { usuario_id: 'u2', nombre: 'Persona Dos', grupo_nombre: 'Grupo Sur', grupo_id: 'g2', semanas_ausente: 9, pct_asistencia: 45, nivel_riesgo: 'riesgo' },
  ],
  segmentos_riesgo: [{ segmento_nombre: 'Jóvenes', criticos: 1, riesgo: 2, atencion: 3, normal: 10, total: 16 }],
  grupos_sin_reunion_detalle: [{ grupo_id: 'g3', grupo_nombre: 'Grupo Este', lider_nombre: 'Líder Este' }],
}

function dibujar() {
  return render(<DashboardRiesgoClient data={datos} />)
}

describe('DashboardRiesgoClient', () => {
  it('shows the levels as a KPI strip with status labels and the share of the total, without icon chips', () => {
    dibujar()
    const kpis = screen.getByRole('group', { name: 'Miembros por nivel de salud' })
    for (const etiqueta of ['Sanos', 'Atención', 'En riesgo', 'Críticos']) {
      expect(within(kpis).getByText(etiqueta)).toBeInTheDocument()
    }
    expect(within(kpis).getByText('65% del total')).toBeInTheDocument()
    expect(kpis.querySelector('svg')).toBeNull()
  })

  it('renders the distribution as labelled bars with each count and share, never a donut', () => {
    const { container } = dibujar()
    expect(container.querySelector('.recharts-pie, [data-recharts="Pie"], [data-recharts="PieChart"]')).toBeNull()
    const lista = screen.getByRole('list', { name: 'Distribución de salud' })
    const filas = within(lista).getAllByRole('listitem')
    expect(filas.map((fila) => fila.textContent)).toEqual(['Sanos3765%', 'Atención1221%', 'En riesgo59%', 'Críticos35%'])
    for (const fila of filas) expect(fila.querySelector('[data-barra]')).not.toBeNull()
  })

  it('draws the trend as a plain line and renders every chart series without animation', () => {
    const { container } = dibujar()
    expect(container.querySelector('[data-recharts="Area"], [data-recharts="AreaChart"]')).toBeNull()
    expect(container.querySelector('[data-recharts="Line"]')).not.toBeNull()
    const series = container.querySelectorAll('[data-recharts="Line"], [data-recharts="Area"], [data-recharts="Bar"], [data-recharts="Pie"]')
    for (const serie of Array.from(series)) expect(serie).toHaveAttribute('data-animacion', 'false')
  })

  it('sets every figure in tabular numerals', () => {
    const { container } = dibujar()
    // A leaf whose text is a number, a percentage or a number and a unit («12 sem»).
    const esCifra = (texto: string) => /^\d[\d.,]* ?%?$/.test(texto) || /^\d[\d.,]* \S+$/.test(texto)
    const cifras = Array.from(container.querySelectorAll('*')).filter(
      (el) => el.children.length === 0 && esCifra((el.textContent ?? '').trim()),
    )
    expect(cifras.length).toBeGreaterThan(10)
    const sinTabular = cifras.filter((el) => !el.closest('.tabular-nums')).map((el) => el.textContent)
    expect(sinTabular).toEqual([])
  })

  it('never shows "∞" and says when there is no attendance on record', () => {
    const { container } = dibujar()
    expect(container.textContent).not.toContain('∞')
    // Desktop table and phone list.
    expect(screen.getAllByText('Sin asistencia registrada')).toHaveLength(2)
  })

  it('keeps the no-attendance text on one line in the table (a wrap doubled the row height)', () => {
    dibujar()
    const enTabla = screen.getAllByText('Sin asistencia registrada').find((el) => el.closest('td'))
    expect(enTabla).toHaveClass('whitespace-nowrap')
    // "Ver grupo" wrapped to two lines in the narrow last column too.
    const verGrupo = screen.getAllByRole('link', { name: /Ver grupo/ }).find((el) => el.closest('td'))
    expect(verGrupo).toHaveClass('whitespace-nowrap')
  })

  it('keeps the risk table rows dense (py-2)', () => {
    const { container } = dibujar()
    const celdas = Array.from(container.querySelectorAll('tbody td'))
    expect(celdas.length).toBeGreaterThan(0)
    for (const celda of celdas) expect(celda.className).not.toMatch(/\bpy-3\b/)
    expect(screen.getByRole('cell', { name: 'Persona Uno' }).className).toMatch(/\bpy-2\b/)
    // Production names and group names wrapped to two lines (rows of 57px).
    expect(screen.getByRole('cell', { name: 'Persona Uno' })).toHaveClass('whitespace-nowrap')
    const grupo = screen.getByRole('cell', { name: 'Persona Uno' }).nextElementSibling
    expect(grupo).toHaveClass('whitespace-nowrap')
  })

  it('puts the people to contact before the distribution and the trend', () => {
    dibujar()
    const contactar = screen.getByRole('heading', { name: /atención urgente/i })
    const distribucion = screen.getByRole('heading', { name: /distribución de salud/i })
    const tendencia = screen.getByRole('heading', { name: /tendencia de asistencia/i })
    expect(contactar.compareDocumentPosition(distribucion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(contactar.compareDocumentPosition(tendencia) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

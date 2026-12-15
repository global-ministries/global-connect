/**
 * MetricasAtencion — the attention metrics that ARE the filter (docs/
 * design-system/components.md, "Attention metrics"; prototype `.metric`).
 * Each card is a real `<button aria-pressed>`: dot, label, mono value,
 * proportion bar and hint. 4 columns on desktop, 2×2 on tablet and phone;
 * on phone (below md) the bar and the hint are hidden.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { MetricasAtencion, type MetricaAtencion } from '@/components/ui/metricas-atencion'

const METRICAS: MetricaAtencion[] = [
  { id: 'activos', etiqueta: 'Sirviendo', valor: 30, total: 40, pista: '75% del equipo', tono: 'success', activa: false },
  { id: 'porActivar', etiqueta: 'Por activar', valor: 4, total: 40, pista: 'postulados y en orientación', tono: 'info', activa: true },
  { id: 'sinCuenta', etiqueta: 'Sin cuenta', valor: 0, total: 40, tono: 'warning', activa: false },
  { id: 'sinTurno', etiqueta: 'Sin turno', valor: 1234, tono: 'danger', activa: false },
]

function renderMetricas(onAlternar = jest.fn()) {
  render(<MetricasAtencion metricas={METRICAS} onAlternar={onAlternar} etiqueta="Necesitan atención" />)
  return onAlternar
}

describe('MetricasAtencion', () => {
  it('groups one toggle button per metric under the given name', () => {
    renderMetricas()
    const grupo = screen.getByRole('group', { name: 'Necesitan atención' })
    const botones = within(grupo).getAllByRole('button')
    expect(botones).toHaveLength(4)
    botones.forEach((boton) => expect(boton).toHaveAttribute('type', 'button'))
  })

  it('names each button by its label, value and hint, and reflects activa in aria-pressed', () => {
    renderMetricas()
    expect(screen.getByRole('button', { name: 'Sirviendo 30 75% del equipo' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Por activar 4 postulados y en orientación' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Sin cuenta 0' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('calls onAlternar with the metric id', async () => {
    const onAlternar = renderMetricas()
    await userEvent.click(screen.getByRole('button', { name: /^Sin turno/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Por activar/ }))
    expect(onAlternar.mock.calls).toEqual([['sinTurno'], ['porActivar']])
  })

  it('renders the value as a mono tabular number, zero included', () => {
    renderMetricas()
    const cero = within(screen.getByRole('button', { name: /^Sin cuenta/ })).getByText('0')
    expect(cero).toHaveClass('font-mono', 'tabular-nums')
    expect(within(screen.getByRole('button', { name: /^Sin turno/ })).getByText('1.234')).toHaveClass('font-mono')
  })

  // S9 (odd/tasks/legacy-screens-anti-ai.md): numbers read like the home's metrics, es-VE thousands.
  it('formats a number with es-VE thousands separators', () => {
    render(
      <MetricasAtencion
        etiqueta="Métricas"
        onAlternar={() => {}}
        metricas={[{ id: 'a', etiqueta: 'Miembros', valor: 1181, total: 1462, tono: 'info', activa: false }]}
      />,
    )
    const boton = screen.getByRole('button', { name: 'Miembros 1.181' })
    expect(within(boton).getByText('1.181')).toHaveClass('font-mono', 'tabular-nums')
    expect(within(boton).queryByText('1181')).toBeNull()
  })

  it('draws the proportion bar from valor / total, hidden below md', () => {
    renderMetricas()
    const barra = screen.getByRole('button', { name: /^Sirviendo/ }).querySelector('[data-barra]')
    expect(barra).toHaveAttribute('aria-hidden', 'true')
    expect(barra).toHaveClass('hidden', 'md:block')
    expect(barra?.querySelector('[data-relleno]')).toHaveStyle({ width: '75%' })
    expect(barra?.querySelector('[data-relleno]')).toHaveClass('bg-success')
  })

  it('omits the bar without a total and the hint without a pista', () => {
    renderMetricas()
    expect(screen.getByRole('button', { name: /^Sin turno/ }).querySelector('[data-barra]')).toBeNull()
    expect(screen.getByRole('button', { name: /^Sin cuenta/ }).querySelector('[data-pista]')).toBeNull()
  })

  it('caps the bar at 100% and treats total 0 as empty', () => {
    render(
      <MetricasAtencion
        etiqueta="Métricas"
        onAlternar={() => {}}
        metricas={[
          { id: 'a', etiqueta: 'Más', valor: 12, total: 10, tono: 'info', activa: false },
          { id: 'b', etiqueta: 'Nada', valor: 3, total: 0, tono: 'muted', activa: false },
        ]}
      />,
    )
    expect(screen.getByRole('button', { name: /^Más/ }).querySelector('[data-relleno]')).toHaveStyle({ width: '100%' })
    expect(screen.getByRole('button', { name: /^Nada/ }).querySelector('[data-relleno]')).toHaveStyle({ width: '0%' })
  })

  it('hides the hint on phones', () => {
    renderMetricas()
    const pista = within(screen.getByRole('button', { name: /^Sirviendo/ })).getByText('75% del equipo')
    expect(pista).toHaveClass('hidden', 'md:block')
  })

  it('lays out 2 columns below lg and 4 from lg', () => {
    renderMetricas()
    expect(screen.getByRole('group', { name: 'Necesitan atención' })).toHaveClass('grid', 'grid-cols-2', 'lg:grid-cols-4')
  })

  it('marks the pressed card with the single brand tint: a 1.5px inset ring on phone, the brand border from md', () => {
    renderMetricas()
    const activa = screen.getByRole('button', { name: /^Por activar/ })
    expect(activa).toHaveClass('bg-brand-tint', 'md:border-brand')
    expect(activa).toHaveClass('max-md:ring-[1.5px]', 'max-md:ring-inset', 'max-md:ring-brand', 'border-transparent')
    const inactiva = screen.getByRole('button', { name: /^Sirviendo/ })
    expect(inactiva).not.toHaveClass('bg-brand-tint')
    expect(inactiva).toHaveClass('bg-card')
    expect(activa).toHaveClass('focus-ring')
    expect(activa.className).not.toContain('brand-accent')
  })

  // T13d-1 (S13.23): a metric may carry a text instead of a number, e.g. the
  // leader's own status «Hace 1 día» / «Aún ninguno».
  describe('a text value', () => {
    function renderTexto() {
      render(
        <MetricasAtencion
          etiqueta="Tu seguimiento"
          onAlternar={() => {}}
          metricas={[
            { id: 'ultimo', etiqueta: 'Tu último 1 a 1', valor: 'Hace 1 día', total: 10, pista: 'Cada 30 días', tono: 'success', activa: false },
            { id: 'vencidos', etiqueta: 'Acuerdos vencidos', valor: 2, tono: 'danger', activa: false },
          ]}
        />,
      )
    }

    it('renders in the sans font, 16px on a 26px line below md and 17px on the 30px line of the numbers from md, on one truncated line', () => {
      renderTexto()
      const texto = within(screen.getByRole('button', { name: /^Tu último 1 a 1/ })).getByText('Hace 1 día')
      expect(texto).toHaveClass(
        'font-sans',
        'font-semibold',
        'text-base',
        'leading-[26px]',
        'md:text-[17px]',
        'md:leading-[30px]',
        'truncate',
        'text-foreground',
      )
      expect(texto).not.toHaveClass('font-mono')
      expect(texto).not.toHaveClass('tabular-nums')
    })

    it('is part of the button name and draws no proportion bar', () => {
      renderTexto()
      const boton = screen.getByRole('button', { name: 'Tu último 1 a 1 Hace 1 día Cada 30 días' })
      expect(boton.querySelector('[data-barra]')).toBeNull()
    })

    it('leaves a number next to it exactly as before', () => {
      renderTexto()
      const numero = within(screen.getByRole('button', { name: /^Acuerdos vencidos/ })).getByText('2')
      expect(numero.className).toBe(
        'font-mono text-[26px] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums md:text-3xl',
      )
    })
  })

  // T13i (S13.25): a label too long for a phone card carries a short one for below md.
  describe('a short label', () => {
    function renderCorta() {
      render(
        <MetricasAtencion
          etiqueta="Resumen de líderes"
          onAlternar={() => {}}
          metricas={[
            {
              id: 'vencidos',
              etiqueta: 'Con acuerdos vencidos',
              etiquetaCorta: 'Con vencidos',
              valor: 9,
              total: 85,
              pista: '14 acuerdos vencidos',
              tono: 'danger',
              activa: false,
            },
            { id: 'lideres', etiqueta: 'Líderes', valor: 85, total: 85, pista: 'Toda tu cadena', tono: 'info', activa: false },
          ]}
        />,
      )
    }

    it('keeps the full label as the accessible name at every width', () => {
      renderCorta()
      expect(screen.getByRole('button', { name: 'Con acuerdos vencidos 9 14 acuerdos vencidos' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Con vencidos/ })).not.toBeInTheDocument()
    })

    it('shows the short label below md and the full one from md, the dot once at each width', () => {
      renderCorta()
      const boton = screen.getByRole('button', { name: /^Con acuerdos vencidos/ })
      const corta = within(boton).getByText('Con vencidos').closest('[aria-hidden="true"]')
      expect(corta).toHaveClass('md:hidden')
      // A3: aria-hidden sits on an ordinary span, never on one with display: contents.
      expect(corta?.tagName).toBe('SPAN')
      expect(corta).not.toHaveClass('contents')
      const completa = within(boton).getByText('Con acuerdos vencidos').closest('.max-md\\:sr-only')
      expect(completa).not.toBeNull()
      expect(completa).not.toContainElement(corta as HTMLElement)
      expect(corta?.querySelectorAll('[data-punto]')).toHaveLength(1)
      expect(completa?.querySelectorAll('[data-punto]')).toHaveLength(1)
    })

    it('leaves a card without it exactly as before: one status dot and one label', () => {
      renderCorta()
      const boton = screen.getByRole('button', { name: 'Líderes 85 Toda tu cadena' })
      expect(boton.querySelectorAll('[data-punto]')).toHaveLength(1)
      const estado = boton.firstElementChild as HTMLElement
      expect(estado.tagName).toBe('SPAN')
      expect(estado).toHaveClass('inline-flex', 'min-w-0', 'text-[13px]', 'text-muted-foreground')
      expect(estado).not.toHaveClass('max-md:sr-only')
      expect(estado).not.toHaveAttribute('aria-hidden')
      expect(within(estado).getByText('Líderes').className).toBe('min-w-0 truncate')
      expect(boton.querySelector('.md\\:hidden')).toBeNull()
    })
  })
})

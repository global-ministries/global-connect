'use client'

/**
 * The copiloto's charts (odd/tasks/copiloto.md T4; design `.ch`), recharts
 * through the system's ChartContainer (components/ui/chart.tsx), colors from
 * the chart tokens. Each chart is one image named with every value
 * («Asistencia …: 70% la semana del 12 oct, …»), so a screen reader gets the
 * numbers the bars and points show. `grande` is the pantalla grande's size.
 */
import type { ReactElement } from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from 'recharts'

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { cn } from '@/lib/utils'

const CONFIG_ASISTENCIA = { porcentaje: { label: 'Asistencia', color: 'var(--color-brand)' } } satisfies ChartConfig
const CONFIG_DOMINGOS = {
  ninos: { label: 'Niños', color: 'var(--chart-1)' },
  estudiantes: { label: 'Estudiantes', color: 'var(--chart-2)' },
} satisfies ChartConfig

export type PuntoGrafico = { readonly etiqueta: string; readonly valor: number | null }

export function GraficoAsistencia({ titulo, puntos, grande = false, className }: { readonly titulo: string; readonly puntos: readonly PuntoGrafico[]; readonly grande?: boolean; readonly className?: string }): ReactElement {
  const datos = puntos.map((p) => ({ semana: p.etiqueta, porcentaje: p.valor }))
  const nombre = `${titulo}: ${puntos.map((p) => `${p.valor === null ? 'sin reportes' : `${p.valor}%`} la semana del ${p.etiqueta}`).join(', ')}`
  const letra = grande ? 20 : 12
  return (
    <ChartContainer config={CONFIG_ASISTENCIA} role="img" aria-label={nombre} className={cn('aspect-auto w-full', grande ? 'h-full min-h-60' : 'h-60', className)}>
      <LineChart data={datos} margin={{ top: letra * 2, right: letra, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="semana" tickLine={false} axisLine={false} tick={{ fontSize: letra }} />
        <YAxis tickLine={false} axisLine={false} width={letra * 3.4} tick={{ fontSize: letra }} unit="%" domain={['dataMin - 5', 'dataMax + 5']} allowDecimals={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Line dataKey="porcentaje" type="monotone" stroke="var(--color-porcentaje)" strokeWidth={grande ? 4 : 2} dot={{ r: grande ? 5 : 3 }} connectNulls isAnimationActive={false}>
          <LabelList dataKey="porcentaje" position="top" fontSize={letra} formatter={(v: number | null) => (v === null ? '' : `${v}%`)} className="fill-foreground" />
        </Line>
      </LineChart>
    </ChartContainer>
  )
}

// A Sunday missing in one series (the other has it) is empty, not 0.
const SIN_REGISTRO = 'sin registro'

export type DomingoGrafico = { readonly etiqueta: string; readonly ninos: number | null; readonly estudiantes: number | null }

export function GraficoDomingos({ titulo, domingos, grande = false, className }: { readonly titulo: string; readonly domingos: readonly DomingoGrafico[]; readonly grande?: boolean; readonly className?: string }): ReactElement {
  const conNinos = domingos.some((d) => d.ninos !== null)
  const conEstudiantes = domingos.some((d) => d.estudiantes !== null)
  const nombre = `${titulo}: ${domingos
    .map((d) => [d.etiqueta, conNinos && `Niños ${d.ninos ?? SIN_REGISTRO}`, conEstudiantes && `Estudiantes ${d.estudiantes ?? SIN_REGISTRO}`].filter(Boolean).join(', '))
    .join('; ')}`
  const letra = grande ? 20 : 12
  return (
    <ChartContainer config={CONFIG_DOMINGOS} role="img" aria-label={nombre} className={cn('aspect-auto w-full', grande ? 'h-full min-h-60' : 'h-60', className)}>
      <BarChart data={[...domingos]} margin={{ top: letra * 2, right: letra, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tick={{ fontSize: letra }} />
        <YAxis tickLine={false} axisLine={false} width={letra * 3} tick={{ fontSize: letra }} allowDecimals={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        {conNinos && (
          <Bar dataKey="ninos" fill="var(--color-ninos)" radius={3} isAnimationActive={false}>
            <LabelList dataKey="ninos" position="top" fontSize={letra} className="fill-foreground" />
          </Bar>
        )}
        {conEstudiantes && (
          <Bar dataKey="estudiantes" fill="var(--color-estudiantes)" radius={3} isAnimationActive={false}>
            <LabelList dataKey="estudiantes" position="top" fontSize={letra} className="fill-foreground" />
          </Bar>
        )}
      </BarChart>
    </ChartContainer>
  )
}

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
// Niños per program (odd/tasks/copiloto.md T5, artboard 10): ninos_salones.area waumba and upstreet.
const CONFIG_PROGRAMAS = {
  waumba: { label: 'Waumba Land', color: 'var(--chart-1)' },
  upstreet: { label: 'UpStreet', color: 'var(--chart-2)' },
} satisfies ChartConfig

/**
 * `vacio`: what a point without a value means in the chart's name (default «sin reportes»). `receso`: a receso week
 * (odd/tasks/recesos-y-temporadas.md T4, S1), no point and «Receso» under it instead of its date.
 */
export type PuntoGrafico = { readonly etiqueta: string; readonly valor: number | null; readonly vacio?: string; readonly receso?: boolean }

export function GraficoAsistencia({ titulo, puntos, grande = false, className }: { readonly titulo: string; readonly puntos: readonly PuntoGrafico[]; readonly grande?: boolean; readonly className?: string }): ReactElement {
  const datos = puntos.map((p) => ({ semana: p.etiqueta, porcentaje: p.valor }))
  const nombre = `${titulo}: ${puntos.map((p) => `${p.valor === null ? (p.vacio ?? 'sin reportes') : `${p.valor}%`} la semana del ${p.etiqueta}`).join(', ')}`
  const recesos = new Set(puntos.filter((p) => p.receso).map((p) => p.etiqueta))
  const letra = grande ? 20 : 12
  return (
    <ChartContainer config={CONFIG_ASISTENCIA} role="img" aria-label={nombre} className={cn('aspect-auto w-full', grande ? 'h-full min-h-60' : 'h-60', className)}>
      <LineChart data={datos} margin={{ top: letra * 2, right: letra, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="semana" tickLine={false} axisLine={false} tick={{ fontSize: letra }} tickFormatter={(semana: string) => (recesos.has(semana) ? 'Receso' : semana)} />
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

export type DomingoProgramasGrafico = { readonly etiqueta: string; readonly waumba: number; readonly upstreet: number }

/**
 * Distinct children per Sunday of each program side by side, one image named with every value. Not stacked: a
 * child in both programs that day would make a stacked bar count them twice (S6); the day's total is ninos_iglesia_serie.
 */
export function GraficoProgramas({ titulo, domingos, className }: { readonly titulo: string; readonly domingos: readonly DomingoProgramasGrafico[]; readonly className?: string }): ReactElement {
  const nombre = `${titulo}: ${domingos.map((d) => `${d.etiqueta}, Waumba Land ${d.waumba}, UpStreet ${d.upstreet}`).join('; ')}`
  return (
    <ChartContainer config={CONFIG_PROGRAMAS} role="img" aria-label={nombre} className={cn('aspect-auto h-60 w-full', className)}>
      <BarChart data={[...domingos]} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
        <YAxis tickLine={false} axisLine={false} width={36} tick={{ fontSize: 12 }} allowDecimals={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="waumba" fill="var(--color-waumba)" radius={3} isAnimationActive={false} />
        <Bar dataKey="upstreet" fill="var(--color-upstreet)" radius={3} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  )
}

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

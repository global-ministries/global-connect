'use client'

/**
 * The month mini calendar beside the agenda (odd/tasks/uno-a-uno.md, S13.8;
 * design/uno-a-uno-acuerdos/07): a mark on the days with a 1:1 (brand when the
 * user leads, muted when the user is led), today outlined, and the selected
 * day pressed. Tapping a day shows only that day in the agenda; tapping it
 * again shows everything. Weeks start on Monday.
 */

import type { ReactElement } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { BotonSistema } from '@/components/ui/sistema-diseno'
import type { DiaConUnoAUno } from '@/lib/uno-a-uno/seguimiento'
import { cn } from '@/lib/utils'

import { diaDeSemana, MESES_LARGOS, moverMes } from './modelo'

const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const

function diasDelMes(mes: string): number {
  const [y, m] = mes.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

interface Props {
  /** YYYY-MM. */
  readonly mes: string
  readonly marcas: readonly DiaConUnoAUno[]
  readonly hoy: string
  readonly seleccionado: string | null
  readonly onMes: (mes: string) => void
  readonly onDia: (fecha: string | null) => void
}

export function CalendarioMes({ mes, marcas, hoy, seleccionado, onMes, onDia }: Props): ReactElement {
  const [y, m] = mes.split('-').map(Number)
  const titulo = `${MESES_LARGOS[m - 1].charAt(0).toUpperCase()}${MESES_LARGOS[m - 1].slice(1)} ${y}`
  const vacios = (diaDeSemana(`${mes}-01`) + 6) % 7
  const porDia = new Map(marcas.map((d) => [d.dia, d]))
  const total = diasDelMes(mes)

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <BotonSistema type="button" variante="ghost" tamaño="sm" soloIcono icono={ChevronLeft} aria-label="Mes anterior" onClick={() => onMes(moverMes(mes, -1))} />
        <h3 className="text-sm font-semibold text-foreground" aria-live="polite">
          {titulo}
        </h3>
        <BotonSistema type="button" variante="ghost" tamaño="sm" soloIcono icono={ChevronRight} aria-label="Mes siguiente" onClick={() => onMes(moverMes(mes, 1))} />
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {DIAS.map((d, i) => (
          <span key={i} aria-hidden className="text-xs text-muted-foreground">
            {d}
          </span>
        ))}
        {Array.from({ length: vacios }, (_, i) => (
          <span key={`v${i}`} aria-hidden />
        ))}
        {Array.from({ length: total }, (_, i) => {
          const dia = i + 1
          const fecha = `${mes}-${String(dia).padStart(2, '0')}`
          const marca = porDia.get(dia)
          const pulsado = seleccionado === fecha
          const etiqueta = [
            `${dia} de ${MESES_LARGOS[m - 1]}`,
            marca?.lidero ? 'un 1 a 1' : null,
            marca?.meLideran ? 'un 1 a 1 donde te lideran' : null,
          ]
            .filter(Boolean)
            .join(', ')
          return (
            <button
              key={fecha}
              type="button"
              aria-label={etiqueta}
              aria-pressed={pulsado}
              aria-current={fecha === hoy ? 'date' : undefined}
              onClick={() => onDia(pulsado ? null : fecha)}
              className={cn(
                'focus-ring relative mx-auto grid size-9 place-items-center rounded-full font-mono text-sm tabular-nums transition-colors touch-manipulation pointer-coarse:size-11',
                pulsado ? 'bg-foreground text-background' : 'text-foreground hover:bg-accent',
                fecha === hoy && !pulsado && 'ring-1 ring-brand',
                marca && 'font-semibold',
              )}
            >
              {dia}
              {marca ? (
                <span aria-hidden className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 gap-0.5">
                  {marca.lidero ? <span className="size-1 rounded-full bg-info" /> : null}
                  {marca.meLideran ? <span className="size-1 rounded-full bg-muted-foreground" /> : null}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
      <div aria-hidden className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-info" />
          Tú lideras
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-muted-foreground" />
          Te lideran
        </span>
      </div>
    </div>
  )
}

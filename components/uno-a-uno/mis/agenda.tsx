'use client'

/**
 * The agenda of «Mis 1 a 1» by day (odd/tasks/uno-a-uno.md, S13.8;
 * design/uno-a-uno-acuerdos/07, 11): each 1:1 with the date block, who it is
 * with, which side the user is on, the time, the place and its pending
 * acuerdos. On the leader side a scheduled one carries Registrar, Reprogramar
 * and Cancelar from md; on phones the row opens the person's panel, which
 * holds the same actions (one drawer per item). A 1:1 where the user is led
 * is read-only.
 */

import type { ReactElement } from 'react'
import { ChevronRight, Clock, ListChecks, MapPin } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { PuntoEstado } from '@/components/ui/punto-estado'
import { BadgeSistema, BotonSistema } from '@/components/ui/sistema-diseno'
import type { DiaAgenda } from '@/lib/uno-a-uno/seguimiento'
import { nombresDe, type UnoAUno } from '@/lib/uno-a-uno/vista'
import { cn } from '@/lib/utils'

import { useAbrirAccion } from './acciones'
import { fechaLarga, horaDe, nombreCompleto, otroLado } from './modelo'
import { BloqueFecha } from './partes'

function FilaAgenda({
  u,
  fecha,
  primeraDelDia,
  onAbrirPersona,
}: {
  readonly u: UnoAUno
  readonly fecha: string
  readonly primeraDelDia: boolean
  readonly onAbrirPersona: (personaId: string) => void
}): ReactElement {
  const abrir = useAbrirAccion()
  const esLider = u.miLado === 'lider'
  const otros = otroLado(u)
  const nombres = nombresDe(otros)
  const pendientes = u.acuerdosPendientes ?? 0
  const lado = esLider ? 'Tú lideras' : u.lideres.length > 1 ? 'Te lideran' : 'Te lidera'

  return (
    <li className="relative flex min-w-0 gap-3 py-3">
      <BloqueFecha fecha={fecha} className={cn('hidden md:grid', !primeraDelDia && 'md:invisible')} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="w-20 shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground md:hidden">{horaDe(u.fechaHora)}</span>
          <AvatarIniciales nombres={otros.map(nombreCompleto)} className="size-8 text-xs" />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{nombres}</p>
          <BadgeSistema variante={esLider ? 'info' : 'default'} tamaño="sm" className="max-md:hidden">
            {lado}
          </BadgeSistema>
          {esLider ? <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground md:hidden" /> : null}
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground max-md:pl-[8.25rem]">
          <span className="inline-flex items-center gap-1 max-md:hidden">
            <Clock aria-hidden className="size-3.5" />
            {horaDe(u.fechaHora)}
          </span>
          <span className="md:hidden">{lado}</span>
          {u.lugar ? (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">{u.lugar}</span>
            </span>
          ) : null}
          {pendientes > 0 ? (
            <span className="inline-flex items-center gap-1">
              <ListChecks aria-hidden className="size-3.5" />
              {pendientes === 1 ? '1 acuerdo pendiente' : `${pendientes} acuerdos pendientes`}
            </span>
          ) : null}
          {u.estado !== 'agendado' ? (
            <PuntoEstado
              tono={u.estado === 'realizado' ? 'success' : 'muted'}
              etiqueta={u.estado === 'realizado' ? 'Realizado' : 'Cancelado'}
              className="text-xs"
            />
          ) : null}
        </p>
        {esLider && u.estado === 'agendado' ? (
          <div className="mt-2.5 hidden flex-wrap items-center gap-2 md:flex">
            <BotonSistema
              type="button"
              variante="primario"
              tamaño="sm"
              aria-label={`Registrar 1 a 1 con ${nombres}`}
              onClick={() => abrir({ tipo: 'registrar', unoAUno: u })}
            >
              Registrar
            </BotonSistema>
            <BotonSistema
              type="button"
              variante="outline"
              tamaño="sm"
              aria-label={`Reprogramar 1 a 1 con ${nombres}`}
              onClick={() => abrir({ tipo: 'reprogramar', unoAUno: u })}
            >
              Reprogramar
            </BotonSistema>
            <BotonSistema
              type="button"
              variante="ghost"
              tamaño="sm"
              aria-label={`Cancelar 1 a 1 con ${nombres}`}
              onClick={() => abrir({ tipo: 'cancelar', unoAUno: u })}
            >
              Cancelar
            </BotonSistema>
          </div>
        ) : null}
      </div>
      {esLider && otros[0] ? (
        <button
          type="button"
          aria-label={`Abrir 1 a 1 con ${nombres}, ${fechaLarga(fecha)}`}
          onClick={() => onAbrirPersona(otros[0].id)}
          className="focus-ring absolute inset-0 rounded-xl touch-manipulation active:bg-accent/40 md:hidden"
        />
      ) : null}
    </li>
  )
}

interface Props {
  readonly dias: readonly DiaAgenda[]
  readonly onAbrirPersona: (personaId: string) => void
}

export function AgendaUnoAUno({ dias, onAbrirPersona }: Props): ReactElement {
  return (
    <ol aria-label="Agenda" className="grid gap-1">
      {dias.map((dia) => (
        <li key={dia.fecha}>
          <h3 className="px-1 pt-2 text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground md:sr-only">
            {fechaLarga(dia.fecha)}
          </h3>
          <ul className="divide-y divide-border/60">
            {dia.unoAUnos.map((u, i) => (
              <FilaAgenda key={u.id} u={u} fecha={dia.fecha} primeraDelDia={i === 0} onAbrirPersona={onAbrirPersona} />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

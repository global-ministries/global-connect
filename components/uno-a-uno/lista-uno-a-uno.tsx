/**
 * The history of «Mis 1 a 1» (odd/tasks/uno-a-uno.md, T4, T7; T13d-2,
 * design/uno-a-uno-acuerdos/06, 07): realizados and cancelados, latest first,
 * each with the date, who it was with, its state and how many acuerdos it
 * left. Only on the leader side, «Ver lo registrado» unfolds the resumen, the
 * private note, the celebración and the motivo of a cancelled one
 * (mis_uno_a_uno already nulls them for the dirigido side, S7.3); the
 * dirigido side, and the member view always (`soloLectura`), get the history
 * and nothing the leader wrote. The first `visibles` rows show; the rest fold
 * under «Ver los N». Server-safe.
 */

import type { ReactElement } from 'react'
import { Lock } from 'lucide-react'

import { PuntoEstado } from '@/components/ui/punto-estado'
import { agruparUnoAUno, nombresDe, type UnoAUno } from '@/lib/uno-a-uno/vista'

import { CelebracionUnoAUno, Detalle } from './detalles-uno-a-uno'
import { fechaConAnio, fechaDe, otroLado } from './mis/modelo'

function Registrado({ u }: { readonly u: UnoAUno }): ReactElement | null {
  const partes = [u.resumen, u.notaPrivada, u.celebracion, u.estado === 'cancelado' ? u.motivoCancelacion : null]
  if (!partes.some(Boolean)) return null
  return (
    <details className="group mt-2">
      <summary className="focus-ring inline-flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-brand-text md:min-h-8">
        Ver lo registrado
      </summary>
      <div className="mt-1 grid gap-2">
        {u.estado === 'realizado' && u.resumen ? (
          <p className="text-sm whitespace-pre-line text-foreground [overflow-wrap:anywhere]">{u.resumen}</p>
        ) : null}
        {u.estado === 'realizado' && u.notaPrivada ? (
          <div className="rounded-lg bg-muted/50 p-3">
            <Detalle icono={Lock}>Nota privada</Detalle>
            <p className="mt-1 text-sm whitespace-pre-line text-foreground [overflow-wrap:anywhere]">{u.notaPrivada}</p>
          </div>
        ) : null}
        {u.celebracion ? <CelebracionUnoAUno texto={u.celebracion} /> : null}
        {u.estado === 'cancelado' && u.motivoCancelacion ? (
          <p className="text-sm text-muted-foreground">{`Motivo: ${u.motivoCancelacion}`}</p>
        ) : null}
      </div>
    </details>
  )
}

function Fila({ u, soloLectura }: { readonly u: UnoAUno; readonly soloLectura: boolean }): ReactElement {
  const total = u.acuerdosTotal ?? 0
  const lado = u.miLado === 'lider' ? 'Tú lideras' : u.lideres.length > 1 ? 'Te lideran' : 'Te lidera'
  return (
    <li className="grid min-w-0 gap-x-4 gap-y-1 py-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
      <span className="font-mono text-xs tabular-nums text-muted-foreground sm:pt-0.5">{fechaConAnio(fechaDe(u.fechaHora))}</span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{`Con ${nombresDe(otroLado(u))}`}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[lado, total > 0 ? (total === 1 ? '1 acuerdo' : `${total} acuerdos`) : null].filter(Boolean).join(' · ')}
        </p>
        {!soloLectura && u.miLado === 'lider' ? <Registrado u={u} /> : null}
      </div>
      <PuntoEstado
        tono={u.estado === 'realizado' ? 'success' : 'muted'}
        etiqueta={u.estado === 'realizado' ? 'Realizado' : 'Cancelado'}
        className="text-xs"
      />
    </li>
  )
}

interface Props {
  readonly lista: readonly UnoAUno[]
  readonly etiqueta: string
  /** The member view: never anything the leader wrote. */
  readonly soloLectura?: boolean
  /** How many rows show before «Ver los N»; all when absent. */
  readonly visibles?: number
}

export function ListaUnoAUno({ lista, etiqueta, soloLectura = false, visibles }: Props): ReactElement {
  const { realizados, cancelados } = agruparUnoAUno(lista)
  const historial = [...realizados, ...cancelados].sort(
    (a, b) => new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime(),
  )
  const primeras = visibles === undefined ? historial : historial.slice(0, visibles)
  const resto = visibles === undefined ? [] : historial.slice(visibles)
  return (
    <div>
      <ul aria-label={etiqueta} className="divide-y divide-border/60">
        {primeras.map((u) => (
          <Fila key={u.id} u={u} soloLectura={soloLectura} />
        ))}
      </ul>
      {resto.length > 0 ? (
        <details className="group">
          <summary className="focus-ring inline-flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-brand-text">
            {`Ver los ${historial.length}`}
          </summary>
          <ul aria-label={`${etiqueta}, anteriores`} className="divide-y divide-border/60">
            {resto.map((u) => (
              <Fila key={u.id} u={u} soloLectura={soloLectura} />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}

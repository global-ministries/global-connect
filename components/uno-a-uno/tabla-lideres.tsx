'use client'

/**
 * The leaders of the supervision view (odd/tasks/uno-a-uno.md, T8), after
 * the first Dream Team → Servidores table (now `ListaResponsiva`):
 *
 *   - from `md` up, a table with sortable header buttons (`aria-sort` on the
 *     active column) — Líder, Qué lidera, Dirigidos, Realizados, Agendados,
 *     Último 1 a 1 (S8.3);
 *   - below `md`, one compact row per leader with the same data (S8.4).
 *
 * Both keep the "Sin 1 a 1 en N días" mark and say "Nunca" without a last 1:1.
 * T13d-3: the mark follows the server's atrasado with the row's own days
 * (S13.16, S13.23), «Acuerdos pendientes» with a «n vencidos» tag (S13.7),
 * and every row opens the leader's panel. T13l (S13.29): a row is one fila (a
 * person, or a couple in what they lead together), so one person can be in
 * two rows; rows are keyed by fila.
 */

import type { ReactElement } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

import { BadgeSistema, TarjetaSistema } from '@/components/ui/sistema-diseno'
import { cn } from '@/lib/utils'
import { formatearFecha } from '@/lib/uno-a-uno/fecha'
import { filaDeLider, nombreDeLider } from '@/lib/uno-a-uno/supervision'
import { DIAS_SUPERVISION_LIDERES, type LiderSupervisado } from '@/lib/uno-a-uno/vista'

import { cantidadDe } from './supervision/acuerdos-solo-lectura'
import {
  estaAtrasado,
  textoSinUnoAUno,
  type ColumnaSupervision,
  type OrdenSupervision,
} from './supervision/lideres-supervision'

export const ANILLO =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-background'

// A real button stretched over its row (ListaResponsiva's pattern), so the whole row opens the panel.
const ESTIRADO = "after:absolute after:inset-0 after:content-['']"

const COLUMNAS: readonly { columna: ColumnaSupervision; etiqueta: string }[] = [
  { columna: 'lider', etiqueta: 'Líder' },
  { columna: 'rol', etiqueta: 'Rol' },
  { columna: 'contextos', etiqueta: 'Qué lidera' },
  { columna: 'dirigidos', etiqueta: 'Dirigidos' },
  { columna: 'realizados', etiqueta: `Realizados (${DIAS_SUPERVISION_LIDERES} días)` },
  { columna: 'agendados', etiqueta: 'Agendados' },
  { columna: 'ultimo', etiqueta: 'Último 1 a 1' },
  { columna: 'acuerdos', etiqueta: 'Acuerdos pendientes' },
]

function ultimoDe(lider: LiderSupervisado): string {
  return formatearFecha(lider.ultimoRealizado) || 'Nunca'
}

function MarcaSinUnoAUno({ lider }: { lider: LiderSupervisado }): ReactElement | null {
  if (!estaAtrasado(lider)) return null
  return (
    <BadgeSistema variante="warning" tamaño="sm" className="whitespace-nowrap">
      {textoSinUnoAUno(lider)}
    </BadgeSistema>
  )
}

function MarcaVencidos({ lider }: { lider: LiderSupervisado }): ReactElement | null {
  const vencidos = lider.acuerdosVencidos ?? 0
  if (vencidos === 0) return null
  return (
    <BadgeSistema variante="error" tamaño="sm" className="whitespace-nowrap">
      {cantidadDe(vencidos, 'vencido', 'vencidos')}
    </BadgeSistema>
  )
}

/** The count of pendientes with the vencidos tag; «Ninguno» without any, «—» when the row does not carry them. */
function AcuerdosPendientes({ lider }: { lider: LiderSupervisado }): ReactElement {
  if (lider.acuerdosPendientes === undefined) return <span className="text-sm text-muted-foreground">—</span>
  if (lider.acuerdosPendientes === 0 && !lider.acuerdosVencidos) {
    return <span className="text-sm text-muted-foreground">Ninguno</span>
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-sm tabular-nums text-foreground">{lider.acuerdosPendientes}</span>
      <MarcaVencidos lider={lider} />
    </div>
  )
}

type AbrirLider = (lider: LiderSupervisado) => void

function BotonAbrir({ lider, onAbrir, nombre }: { lider: LiderSupervisado; onAbrir: AbrirLider; nombre: string }): ReactElement {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`Abrir supervisión de ${nombre}`}
      onClick={() => onAbrir(lider)}
      className={cn('rounded-sm text-left', ESTIRADO, ANILLO)}
    >
      <span className="text-[15px] font-medium text-foreground">{nombre}</span>
    </button>
  )
}

interface TablaLideresProps {
  readonly lideres: readonly LiderSupervisado[]
  readonly orden: OrdenSupervision
  readonly onOrdenar: (columna: ColumnaSupervision) => void
  readonly onAbrir: AbrirLider
}

function Encabezado({
  columna,
  etiqueta,
  orden,
  onOrdenar,
}: (typeof COLUMNAS)[number] & Omit<TablaLideresProps, 'lideres' | 'onAbrir'>): ReactElement {
  const sentido = orden?.columna === columna ? orden.sentido : null
  return (
    <th
      scope="col"
      aria-sort={sentido ? (sentido === 'asc' ? 'ascending' : 'descending') : undefined}
      className="px-4 py-2 text-xs font-medium uppercase tracking-wider text-muted-foreground"
    >
      <button
        type="button"
        onClick={() => onOrdenar(columna)}
        aria-label={`Ordenar por ${etiqueta.toLowerCase()}`}
        className={cn(
          '-mx-2 flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-left uppercase tracking-wider transition-colors hover:bg-accent',
          sentido ? 'text-foreground' : 'text-muted-foreground',
          ANILLO,
        )}
      >
        {etiqueta}
        {sentido === 'asc' ? <ChevronUp className="h-3 w-3" aria-hidden="true" /> : null}
        {sentido === 'desc' ? <ChevronDown className="h-3 w-3" aria-hidden="true" /> : null}
      </button>
    </th>
  )
}

export function TablaLideres({ lideres, orden, onOrdenar, onAbrir }: TablaLideresProps): ReactElement {
  return (
    <TarjetaSistema className="hidden overflow-x-auto p-0 md:block">
      <table aria-label="Líderes" className="w-full">
        <thead>
          <tr className="border-b border-border text-left">
            {COLUMNAS.map((c) => (
              <Encabezado key={c.columna} {...c} orden={orden} onOrdenar={onOrdenar} />
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {lideres.map((lider) => (
            <tr key={filaDeLider(lider)} className="relative cursor-pointer hover:bg-accent/50">
              <td className="px-4 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <BotonAbrir lider={lider} onAbrir={onAbrir} nombre={nombreDeLider(lider)} />
                  <MarcaSinUnoAUno lider={lider} />
                </div>
              </td>
              <td className="whitespace-nowrap px-4 py-2 text-sm text-foreground">{lider.rol}</td>
              <td className="px-4 py-2 text-sm text-muted-foreground">{lider.contextos.join(', ') || '—'}</td>
              <td className="px-4 py-2 text-sm tabular-nums text-foreground">{lider.dirigidos}</td>
              <td className="px-4 py-2 text-sm tabular-nums text-foreground">{lider.realizados}</td>
              <td className="px-4 py-2 text-sm tabular-nums text-foreground">{lider.agendados}</td>
              <td className="whitespace-nowrap px-4 py-2 text-sm text-muted-foreground">{ultimoDe(lider)}</td>
              <td className="px-4 py-2">
                <AcuerdosPendientes lider={lider} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TarjetaSistema>
  )
}

export function ListaLideres({ lideres, onAbrir }: { lideres: readonly LiderSupervisado[]; onAbrir: AbrirLider }): ReactElement {
  return (
    <TarjetaSistema className="p-0 md:hidden">
      <ul aria-label="Líderes en lista" className="divide-y divide-border">
        {lideres.map((lider) => {
          const nombre = nombreDeLider(lider)
          return (
            <li key={filaDeLider(lider)} aria-label={nombre} className="relative space-y-0.5 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <BotonAbrir lider={lider} onAbrir={onAbrir} nombre={nombre} />
                <MarcaSinUnoAUno lider={lider} />
                <MarcaVencidos lider={lider} />
              </div>
              <p className="text-sm text-foreground">{lider.rol}</p>
              {lider.contextos.length > 0 ? (
                <p className="text-sm text-muted-foreground">{lider.contextos.join(', ')}</p>
              ) : null}
              <p className="text-xs tabular-nums text-muted-foreground">
                {`Dirigidos ${lider.dirigidos} · Realizados ${lider.realizados} · Agendados ${lider.agendados} · Último: ${ultimoDe(lider)}`}
              </p>
              {lider.acuerdosPendientes !== undefined ? (
                <p className="text-xs tabular-nums text-muted-foreground">{`Acuerdos pendientes ${lider.acuerdosPendientes}`}</p>
              ) : null}
            </li>
          )
        })}
      </ul>
    </TarjetaSistema>
  )
}

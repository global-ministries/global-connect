'use client'

/**
 * The panel of one leader of «Supervisión» (odd/tasks/uno-a-uno.md, T13d-3,
 * S13.7, S13.3; design 08-supervision-escritorio): side panel «xl» from md,
 * bottom sheet on phones. Built only from what the tab already has — the
 * leader's row and the recent 1:1s where someone of the row leads — so it
 * shows the four numbers, the overdue acuerdos (read-only, who is
 * responsible and with whom), the recent 1:1s with resumen, celebración and
 * their acuerdos read-only (T13e), and says that the private note is never
 * shown. «A quién acompaña» per
 * person needs data no RPC of this view returns, so it is not here.
 */

import { useId, type ReactElement, type ReactNode } from 'react'
import { Lock } from 'lucide-react'

import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { cn } from '@/lib/utils'
import { formatearFecha } from '@/lib/uno-a-uno/fecha'
import { nombreDeLider } from '@/lib/uno-a-uno/supervision'
import {
  DIAS_SUPERVISION_LIDERES,
  DIAS_SUPERVISION_RECIENTES,
  nombresDe,
  type LiderSupervisado,
  type UnoAUnoSupervisado,
} from '@/lib/uno-a-uno/vista'

import { CelebracionUnoAUno } from '../detalles-uno-a-uno'
import { EstadoUnoAUnoPunto, ListaAcuerdosSoloLectura } from './acuerdos-solo-lectura'
import { acuerdosVencidosDe, recientesDeLider } from './lideres-supervision'

export const TITULO_BLOQUE = 'text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground'

export function BloquePanel({
  titulo,
  extra,
  children,
}: {
  titulo: string
  extra?: ReactNode
  children: ReactNode
}): ReactElement {
  const id = useId()
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={id} className={TITULO_BLOQUE}>
          {titulo}
        </h3>
        {extra}
      </div>
      {children}
    </section>
  )
}

function Numeros({ lider, nombre }: { lider: LiderSupervisado; nombre: string }): ReactElement {
  const vencidos = lider.acuerdosVencidos ?? 0
  const numeros: readonly { etiqueta: string; valor: number; peligro?: boolean }[] = [
    { etiqueta: 'Su primera línea', valor: lider.dirigidos },
    { etiqueta: `Realizados (${DIAS_SUPERVISION_LIDERES} días)`, valor: lider.realizados },
    { etiqueta: 'Acuerdos pendientes', valor: lider.acuerdosPendientes ?? 0 },
    { etiqueta: 'Vencidos', valor: vencidos, peligro: vencidos > 0 },
  ]
  return (
    <ul
      aria-label={`Números de ${nombre}`}
      className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border @lg:grid-cols-4"
    >
      {numeros.map(({ etiqueta, valor, peligro }) => (
        <li key={etiqueta} className="grid content-start gap-1 bg-card p-3">
          <span className="text-xs text-muted-foreground">{etiqueta}</span>
          <span
            className={cn(
              'font-mono text-2xl font-semibold leading-none tabular-nums',
              peligro ? 'text-danger-text' : 'text-foreground',
            )}
          >
            {valor}
          </span>
        </li>
      ))}
    </ul>
  )
}

function UnoAUnoReciente({ u }: { u: UnoAUnoSupervisado }): ReactElement {
  const motivo = u.estado === 'cancelado' ? u.motivoCancelacion : null
  const acuerdos = u.acuerdos ?? []
  return (
    <li className="grid gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[13px] tabular-nums text-muted-foreground">{formatearFecha(u.fechaHora)}</span>
        <EstadoUnoAUnoPunto estado={u.estado} />
      </div>
      <p className="text-sm text-foreground">
        <strong className="font-semibold">{`Con ${nombresDe(u.dirigidos)}.`}</strong>
        {u.resumen ? <span className="whitespace-pre-line">{` ${u.resumen}`}</span> : null}
      </p>
      {u.celebracion ? <CelebracionUnoAUno texto={u.celebracion} /> : null}
      {motivo ? <p className="text-[13px] text-muted-foreground">{`Motivo: ${motivo}`}</p> : null}
      {acuerdos.length > 0 ? (
        <div className="grid gap-2 rounded-md border border-border/60 px-3 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">
            Acuerdos · <span className="font-mono tabular-nums">{acuerdos.length}</span>
          </p>
          <ListaAcuerdosSoloLectura acuerdos={acuerdos.map((acuerdo) => ({ acuerdo }))} />
        </div>
      ) : null}
    </li>
  )
}

interface PanelLiderProps {
  readonly lider: LiderSupervisado
  readonly recientes: readonly UnoAUnoSupervisado[]
  readonly abierto: boolean
  readonly onAbiertoChange: (abierto: boolean) => void
}

export function PanelLider({ lider, recientes, abierto, onAbiertoChange }: PanelLiderProps): ReactElement {
  const nombre = nombreDeLider(lider)
  const suyos = recientesDeLider(lider, recientes)
  const vencidos = acuerdosVencidosDe(suyos)
  const faltanVencidos = (lider.acuerdosVencidos ?? 0) > vencidos.length

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={onAbiertoChange}
      titulo={nombre}
      descripcion={[lider.rol, ...lider.contextos].join(' · ')}
      ancho="xl"
    >
      <div className="space-y-6">
        <Numeros lider={lider} nombre={nombre} />

        <BloquePanel
          titulo={`Acuerdos vencidos · ${vencidos.length}`}
          extra={<span className="text-xs text-muted-foreground">Solo lectura</span>}
        >
          {vencidos.length > 0 ? <ListaAcuerdosSoloLectura acuerdos={vencidos} /> : null}
          {vencidos.length === 0 && !faltanVencidos ? (
            <p className="text-sm text-muted-foreground">Ningún acuerdo vencido.</p>
          ) : null}
          {faltanVencidos ? (
            <p className="text-[13px] text-muted-foreground">
              {`Solo se listan los de sus 1 a 1 de los últimos ${DIAS_SUPERVISION_RECIENTES} días.`}
            </p>
          ) : null}
        </BloquePanel>

        <BloquePanel titulo="1 a 1 recientes">
          {suyos.length > 0 ? (
            <ol className="divide-y divide-border/60">
              {suyos.map((u) => (
                <UnoAUnoReciente key={u.id} u={u} />
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">{`Sin 1 a 1 en los últimos ${DIAS_SUPERVISION_RECIENTES} días.`}</p>
          )}
          <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
            {`La nota privada de ${nombre} nunca se muestra en Supervisión.`}
          </p>
        </BloquePanel>
      </div>
    </DetalleResponsivo>
  )
}

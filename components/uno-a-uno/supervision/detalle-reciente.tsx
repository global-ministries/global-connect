/**
 * What one recent 1:1 of «Supervisión» shows once its row expands in place
 * (odd/tasks/uno-a-uno.md, T13k S13.28; until T13k it was a side panel,
 * T13d-3): what the chain may read — resumen, celebración, the motivo of a
 * cancelled 1:1 — and, for a realizado, its acuerdos read-only with state,
 * responsable and date (S13.3). The row itself already says who with whom,
 * date, estado and place. There is no private note to show:
 * UnoAUnoSupervisado has none, and nothing here reads one.
 */

import type { ReactElement } from 'react'

import { cn } from '@/lib/utils'
import { nombresDe, type UnoAUnoSupervisado } from '@/lib/uno-a-uno/vista'

import { CelebracionUnoAUno } from '../detalles-uno-a-uno'
import { ListaAcuerdosSoloLectura } from './acuerdos-solo-lectura'
import { BloquePanel } from './panel-lider'

/** «Ana Pérez → Luis Gómez y María Gómez». */
export function tituloUnoAUno(u: UnoAUnoSupervisado): string {
  return `${nombresDe(u.lideres)} → ${nombresDe(u.dirigidos)}`
}

interface DetalleRecienteProps {
  readonly unoAUno: UnoAUnoSupervisado
  /** The id its row's disclosure button points at (aria-controls). */
  readonly id: string
}

export function DetalleReciente({ unoAUno: u, id }: DetalleRecienteProps): ReactElement {
  const motivo = u.estado === 'cancelado' ? u.motivoCancelacion : null
  const acuerdos = u.acuerdos ?? []
  const escrito = Boolean(u.resumen || u.celebracion || motivo)
  const conAcuerdos = u.estado === 'realizado'

  return (
    <div id={id} className={cn('grid gap-6', escrito && conAcuerdos && 'lg:grid-cols-2')}>
      {escrito ? (
        <div className="min-w-0 space-y-2">
          {u.resumen ? <p className="whitespace-pre-line text-sm text-foreground">{u.resumen}</p> : null}
          {u.celebracion ? <CelebracionUnoAUno texto={u.celebracion} /> : null}
          {motivo ? <p className="text-[13px] text-muted-foreground">{`Motivo: ${motivo}`}</p> : null}
        </div>
      ) : null}

      {conAcuerdos ? (
        <BloquePanel
          titulo={`Acuerdos · ${acuerdos.length}`}
          extra={<span className="text-xs text-muted-foreground">Solo lectura</span>}
        >
          {acuerdos.length > 0 ? (
            <ListaAcuerdosSoloLectura acuerdos={acuerdos.map((acuerdo) => ({ acuerdo }))} />
          ) : (
            <p className="text-sm text-muted-foreground">Sin acuerdos.</p>
          )}
        </BloquePanel>
      ) : null}

      {!escrito && !conAcuerdos ? <p className="text-sm text-muted-foreground">No hay nada escrito en este 1 a 1.</p> : null}
    </div>
  )
}

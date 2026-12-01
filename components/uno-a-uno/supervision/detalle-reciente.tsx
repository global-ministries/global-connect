'use client'

/**
 * The detail of one recent 1:1 of «Supervisión» (odd/tasks/uno-a-uno.md,
 * T13d-3, S13.3, S7.2): side panel «xl» from md, bottom sheet on phones,
 * with what the chain may read — who with whom, date, estado, place,
 * resumen, celebración, motivo — and, for a realizado, its acuerdos
 * read-only. There is no private note to show: UnoAUnoSupervisado has none.
 */

import type { ReactElement } from 'react'
import { MapPin } from 'lucide-react'

import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { formatearFechaHora } from '@/lib/uno-a-uno/fecha'
import { nombresDe, type UnoAUnoSupervisado } from '@/lib/uno-a-uno/vista'

import { CelebracionUnoAUno, Detalle } from '../detalles-uno-a-uno'
import { EstadoUnoAUnoPunto, ListaAcuerdosSoloLectura } from './acuerdos-solo-lectura'
import { BloquePanel } from './panel-lider'

/** «Ana Pérez → Luis Gómez y María Gómez». */
export function tituloUnoAUno(u: UnoAUnoSupervisado): string {
  return `${nombresDe(u.lideres)} → ${nombresDe(u.dirigidos)}`
}

interface DetalleRecienteProps {
  readonly unoAUno: UnoAUnoSupervisado
  readonly abierto: boolean
  readonly onAbiertoChange: (abierto: boolean) => void
}

export function DetalleReciente({ unoAUno: u, abierto, onAbiertoChange }: DetalleRecienteProps): ReactElement {
  const motivo = u.estado === 'cancelado' ? u.motivoCancelacion : null
  const acuerdos = u.acuerdos ?? []

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={onAbiertoChange}
      titulo={tituloUnoAUno(u)}
      descripcion={formatearFechaHora(u.fechaHora)}
      ancho="xl"
    >
      <div className="space-y-6">
        <div className="space-y-2">
          <EstadoUnoAUnoPunto estado={u.estado} />
          {u.lugar ? <Detalle icono={MapPin}>{u.lugar}</Detalle> : null}
          {u.resumen ? <p className="whitespace-pre-line text-sm text-foreground">{u.resumen}</p> : null}
          {u.celebracion ? <CelebracionUnoAUno texto={u.celebracion} /> : null}
          {motivo ? <p className="text-[13px] text-muted-foreground">{`Motivo: ${motivo}`}</p> : null}
        </div>

        {u.estado === 'realizado' ? (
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
      </div>
    </DetalleResponsivo>
  )
}

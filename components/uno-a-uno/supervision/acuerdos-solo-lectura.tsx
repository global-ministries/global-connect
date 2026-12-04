/**
 * Read-only pieces of «Supervisión» (odd/tasks/uno-a-uno.md, T13d-3, S13.3,
 * S13.7): the estado of a 1:1 and of an acuerdo as a status dot with its
 * label, and the list of acuerdos with who is responsible, the fecha límite
 * and, when given, the 1:1 they come from. The chain only reads acuerdos:
 * there is nothing to tick, edit or discard here.
 */

import type { ReactElement } from 'react'

import { PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import { formatearFecha } from '@/lib/uno-a-uno/fecha'
import { nombresDe, type AcuerdoSupervisado, type EstadoUnoAUno, type UnoAUnoSupervisado } from '@/lib/uno-a-uno/vista'

const ESTADO_UNO_A_UNO: Record<EstadoUnoAUno, { etiqueta: string; tono: TonoEstado }> = {
  agendado: { etiqueta: 'Agendado', tono: 'info' },
  realizado: { etiqueta: 'Realizado', tono: 'success' },
  cancelado: { etiqueta: 'Cancelado', tono: 'muted' },
}

export function EstadoUnoAUnoPunto({
  estado,
  ocultarEtiquetaEnMovil,
}: {
  estado: EstadoUnoAUno
  /** Phone inset rows (mobile.md): the label hides below md and stays for screen readers. */
  ocultarEtiquetaEnMovil?: boolean
}): ReactElement {
  const { etiqueta, tono } = ESTADO_UNO_A_UNO[estado]
  return <PuntoEstado tono={tono} etiqueta={etiqueta} ocultarEtiquetaEnMovil={ocultarEtiquetaEnMovil} />
}

/** «1 acuerdo», «3 acuerdos»; the same for any noun with a regular plural. */
export function cantidadDe(cantidad: number, singular: string, plural: string): string {
  return `${cantidad} ${cantidad === 1 ? singular : plural}`
}

/** A YYYY-MM-DD day as «22 nov 2026»: noon UTC is the same day in Caracas. */
function formatearDia(fecha: string): string {
  return formatearFecha(`${fecha}T12:00:00Z`)
}

function estadoDeAcuerdo(acuerdo: AcuerdoSupervisado): { etiqueta: string; tono: TonoEstado } {
  if (acuerdo.estado === 'cumplido') return { etiqueta: 'Cumplido', tono: 'success' }
  if (acuerdo.estado === 'descartado') return { etiqueta: 'Descartado', tono: 'muted' }
  return acuerdo.vencido ? { etiqueta: 'Vencido', tono: 'danger' } : { etiqueta: 'Pendiente', tono: 'warning' }
}

function textoFecha(acuerdo: AcuerdoSupervisado): string | null {
  if (!acuerdo.fechaLimite) return null
  const dia = formatearDia(acuerdo.fechaLimite)
  if (acuerdo.estado !== 'pendiente') return `Fecha límite: ${dia}`
  return acuerdo.vencido ? `Venció el ${dia}` : `Vence el ${dia}`
}

export interface AcuerdoLeido {
  readonly acuerdo: AcuerdoSupervisado
  /** The 1:1 it comes from, to say who agreed it with whom; omit inside that 1:1's own detail. */
  readonly unoAUno?: UnoAUnoSupervisado
}

function ItemAcuerdo({ acuerdo, unoAUno }: AcuerdoLeido): ReactElement {
  const estado = estadoDeAcuerdo(acuerdo)
  const meta = [
    acuerdo.responsables.length > 0 ? `Responsable: ${nombresDe(acuerdo.responsables)}` : null,
    textoFecha(acuerdo),
  ].filter((parte): parte is string => parte !== null)
  return (
    <li className="grid gap-1 py-3 first:pt-0 last:pb-0">
      <p className="text-sm text-foreground">{acuerdo.texto}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
        <PuntoEstado tono={estado.tono} etiqueta={estado.etiqueta} />
        {meta.map((parte) => (
          <span key={parte} className={acuerdo.vencido && parte.startsWith('Venció') ? 'text-danger-text' : undefined}>
            {parte}
          </span>
        ))}
      </div>
      {unoAUno ? (
        <p className="text-xs text-muted-foreground">
          {`${nombresDe(unoAUno.lideres)} con ${nombresDe(unoAUno.dirigidos)} · ${formatearFecha(unoAUno.fechaHora)}`}
        </p>
      ) : null}
    </li>
  )
}

export function ListaAcuerdosSoloLectura({ acuerdos }: { acuerdos: readonly AcuerdoLeido[] }): ReactElement {
  return (
    <ol className="divide-y divide-border/60">
      {acuerdos.map((item, indice) => (
        <ItemAcuerdo key={`${item.unoAUno?.id ?? ''}-${indice}`} {...item} />
      ))}
    </ol>
  )
}

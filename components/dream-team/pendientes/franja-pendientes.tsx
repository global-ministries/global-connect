/**
 * Pendientes — the "% en orden" bar and the strip of Mi equipo
 * (odd/tasks/dream-team-pendientes-director.md, T4, S6; the strip of artboards
 * design/pendientes-director/03 and 04, without B's "Pendientes" tab).
 *
 * `FranjaPendientes` sits at the top of Mi equipo on every tab: the "% en
 * orden", the urgent counts (only those above 0, as dot + label) and what is
 * missing to raise the "% en orden" (`MotivosSinOrden`), linking to
 * /dream-team/pendientes. Nothing when the summary could not be read, or when
 * there is neither a person nor an urgent item in scope.
 *
 * Server-safe: no hooks; the only handler is the optional `onElegir` a client
 * caller passes to `MotivosSinOrden`.
 */
import Link from 'next/link'
import { Fragment, type MouseEvent, type ReactElement } from 'react'
import { ChevronRight } from 'lucide-react'

import { BotonSistema, TarjetaSistema } from '@/components/ui/sistema-diseno'
import { PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import { contarUrgentes, type ResumenPendientes } from '@/lib/platform/dream-team/pendientes'
import { TITULO_PENDIENTE, motivosSinOrden, type GrupoPendientes } from '@/lib/platform/dream-team/pendientes-vista'

export const RUTA_PENDIENTES = '/dream-team/pendientes'

const plural = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`

/** The urgent counts above 0, as the strip and the page summary name them (S7). */
export function urgentesDe(resumen: ResumenPendientes): { readonly texto: string; readonly tono: TonoEstado }[] {
  const urgentes: { texto: string; tono: TonoEstado }[] = []
  if (resumen.areasSinServidores > 0) {
    urgentes.push({ texto: plural(resumen.areasSinServidores, 'puesto sin servidores', 'puestos sin servidores'), tono: 'danger' })
  }
  if (resumen.solicitudes > 0) {
    urgentes.push({ texto: plural(resumen.solicitudes, 'solicitud de cambio de área', 'solicitudes de cambio de área'), tono: 'info' })
  }
  if (resumen.invitacionesVencidas > 0) {
    urgentes.push({ texto: plural(resumen.invitacionesVencidas, 'invitación vencida', 'invitaciones vencidas'), tono: 'warning' })
  }
  // odd/tasks/dream-team-asistencia.md S6: the next 7 days below the área's minimum.
  if (resumen.urgentesTurnos > 0) {
    urgentes.push({ texto: plural(resumen.urgentesTurnos, 'turno sin cubrir', 'turnos sin cubrir'), tono: 'danger' })
  }
  return urgentes
}

/** "83%" over a 6px bar; the bar is an image named "83% en orden". */
export function BarraEnOrden({ porcentaje, className }: { readonly porcentaje: number; readonly className?: string }): ReactElement {
  return (
    <span role="img" aria-label={`${porcentaje}% en orden`} className={`block h-1.5 overflow-hidden rounded-full bg-muted ${className ?? ''}`}>
      <span
        className="block h-full rounded-full bg-success transition-[width] duration-500 ease-[var(--ease-out-quint)]"
        style={{ width: `${porcentaje}%` }}
      />
    </span>
  )
}

/**
 * Under the "% en orden" (odd/tasks/en-orden-claro.md S2): how many people are
 * not in order and why, most first, each reason linking to its Pendientes
 * filter, and what "en orden" means. Nothing when everyone is in order or
 * there are no people. On Pendientes itself `onElegir` applies the filter in
 * place (a plain click; a modified click still follows the link).
 */
export function MotivosSinOrden({
  resumen,
  onElegir,
  className,
}: {
  readonly resumen: ResumenPendientes
  readonly onElegir?: (grupo: GrupoPendientes | null) => void
  readonly className?: string
}): ReactElement | null {
  const sinOrden = resumen.personasTotal - resumen.personasEnOrden
  const motivos = motivosSinOrden(resumen)
  if (resumen.porcentaje === null || sinOrden <= 0 || motivos.length === 0) return null
  const elegir = (grupo: GrupoPendientes | null) => (evento: MouseEvent<HTMLAnchorElement>) => {
    if (!onElegir || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return
    evento.preventDefault()
    onElegir(grupo)
  }

  return (
    <div role="group" aria-label="Qué falta para subir el % en orden" className={`grid min-w-0 gap-1 ${className ?? ''}`}>
      <p className="text-[13px] text-foreground">
        <strong className="font-mono font-semibold tabular-nums">{sinOrden}</strong>
        {sinOrden === 1 ? ' persona no está en orden.' : ' personas no están en orden.'} Para subirlo:
      </p>
      <ul className="flex min-w-0 flex-wrap gap-x-3">
        {motivos.map((motivo) => (
          <li key={motivo.clave} className="flex min-w-0 flex-wrap items-center gap-x-1">
            <Link
              href={motivo.grupo ? `${RUTA_PENDIENTES}?grupo=${motivo.grupo}` : RUTA_PENDIENTES}
              onClick={onElegir ? elegir(motivo.grupo) : undefined}
              className="focus-ring inline-flex min-h-11 items-center rounded-lg px-1 text-[13px] font-medium text-brand-text touch-manipulation"
            >
              <span className="font-mono tabular-nums">{motivo.cantidad}</span> {motivo.texto}
            </Link>
            {motivo.detalle.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {motivo.detalle.map((falta, i) => (
                  <Fragment key={falta.tipo}>
                    {i > 0 && ' · '}
                    {TITULO_PENDIENTE[falta.tipo]} <span className="font-mono tabular-nums">{falta.cantidad}</span>
                  </Fragment>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Una persona está en orden cuando no le falta nada: turno, cuenta, ficha completa y servicio activo.
      </p>
    </div>
  )
}

export function FranjaPendientes({ resumen }: { readonly resumen: ResumenPendientes | null | undefined }): ReactElement | null {
  // Nothing to say without people and without urgentes.
  if (!resumen || (resumen.personasTotal === 0 && contarUrgentes(resumen) === 0)) return null
  const urgentes = urgentesDe(resumen)
  const totalUrgentes = contarUrgentes(resumen)

  return (
    <TarjetaSistema role="region" aria-label="Estado de tu equipo" className="p-4">
      <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:gap-5">
        {resumen.porcentaje !== null && (
          <div className="grid min-w-0 gap-1.5 md:w-44 md:shrink-0">
            <p className="text-sm text-muted-foreground">
              <strong className="mr-1.5 font-mono text-2xl font-semibold tracking-[-0.02em] text-foreground tabular-nums">
                {resumen.porcentaje}%
              </strong>
              en orden
            </p>
            <BarraEnOrden porcentaje={resumen.porcentaje} />
          </div>
        )}
        <div className="grid min-w-0 flex-1 gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Urgente</p>
          {urgentes.length > 0 ? (
            <ul className="flex min-w-0 flex-wrap gap-x-4 gap-y-1">
              {urgentes.map((urgente) => (
                <li key={urgente.texto} className="min-w-0">
                  <PuntoEstado tono={urgente.tono} etiqueta={urgente.texto} />
                </li>
              ))}
            </ul>
          ) : (
            <PuntoEstado tono="success" etiqueta="Nada urgente" />
          )}
        </div>
        <BotonSistema asChild variante="outline" tamaño="sm" className="md:shrink-0">
          <Link
            href={RUTA_PENDIENTES}
            aria-label={totalUrgentes > 0 ? `Ver pendientes, ${plural(totalUrgentes, 'urgente', 'urgentes')}` : 'Ver pendientes'}
          >
            Ver pendientes
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </BotonSistema>
      </div>
      <MotivosSinOrden resumen={resumen} className="mt-3 border-t border-border/60 pt-3" />
    </TarjetaSistema>
  )
}

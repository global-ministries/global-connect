'use client'

/**
 * Dream Team › Asistencia — one server row of the planilla
 * (odd/tasks/dream-team-asistencia.md, T4, S3-S5), the row of the Niños and
 * Estudiantes volunteer planillas: avatar and name, the sub-área («Vino de
 * extra» for an extra, «Avisó en DPS» for a DPS notice), the estado and the
 * marks «Justificado» · «Ausente» next to the «Presente» circle (MarcasFila).
 * A mark is only changed, never cleared, so the caller ignores a tap on the
 * active one. Read-only: the estado alone.
 */
import type { ReactElement } from 'react'

import { MarcasFila } from '@/components/estudiantes/planificacion/marcas'
import { CLASE_AVATAR_FILA, CLASE_FILA, CLASE_LINEA } from '@/components/estudiantes/planificacion/region-datos'
import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import { nombreFila, type EstadoAsistencia, type FilaAsistencia } from '@/lib/platform/dream-team/asistencia'
import { cn } from '@/lib/utils'

/** Servidor · Estado · Marcar. */
const COLUMNAS_FILA = 'md:grid-cols-[minmax(0,1fr)_170px_auto]'

const ESTADO: Readonly<Record<EstadoAsistencia, { readonly texto: string; readonly tono: TonoEstado; readonly clase: string }>> = {
  presente: { texto: 'Presente', tono: 'success', clase: 'text-success-text' },
  justificado: { texto: 'Justificado', tono: 'warning', clase: 'text-warning-text' },
  ausente: { texto: 'Ausente', tono: 'danger', clase: 'text-danger-text' },
}

const SIN_MARCAR = { texto: 'Sin marcar', tono: 'muted' as const, clase: 'text-muted-foreground' }

interface Props {
  readonly fila: FilaAsistencia
  readonly editable: boolean
  readonly onMarcar: (fila: FilaAsistencia, estado: EstadoAsistencia) => void
}

export function FilaServidorAsistencia({ fila, editable, onMarcar }: Props): ReactElement {
  const nombre = nombreFila(fila)
  const efectivo = fila.estadoEfectivo ? ESTADO[fila.estadoEfectivo] : SIN_MARCAR
  // Unmarked but justified by DPS, or absent once the window closed: the estado says it was not a mark.
  const etiqueta = fila.estadoEfectivo && !fila.estado ? `${efectivo.texto} · sin marcar` : efectivo.texto
  return (
    <li data-testid={`servidor-${fila.servicioId}`} className={cn(CLASE_LINEA, CLASE_FILA, COLUMNAS_FILA)}>
      <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-2.5">
        <AvatarIniciales nombres={[nombre]} className={CLASE_AVATAR_FILA} />
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold text-foreground md:text-sm" title={nombre}>
            {nombre}
          </span>
          <span className="block truncate text-[13px] text-muted-foreground md:text-xs">
            {fila.subarea}
            {!fila.esperado && ' · Vino de extra'}
            {fila.justificadoPorDps && <span className="font-medium text-warning-text"> · Avisó en DPS</span>}
            <span className="md:hidden">
              {' · '}
              <span className={cn('font-medium', efectivo.clase)}>{etiqueta}</span>
            </span>
          </span>
        </span>
      </div>
      <span className="hidden md:block">
        <PuntoEstado tono={efectivo.tono} etiqueta={etiqueta} />
      </span>
      {editable ? (
        <MarcasFila
          nombre={nombre}
          secundarias={(['justificado', 'ausente'] as const).map((e) => ({
            texto: ESTADO[e].texto,
            tono: ESTADO[e].tono as 'warning' | 'danger',
            activa: fila.estado === e,
            onClick: () => onMarcar(fila, e),
          }))}
          presente={fila.estado === 'presente'}
          onPresente={() => onMarcar(fila, 'presente')}
        />
      ) : (
        <span aria-hidden="true" />
      )}
    </li>
  )
}

'use client'

/**
 * Niños › Voluntarios — one volunteer row in the planning style
 * (odd/tasks/ninos-checkin-pco.md, T5b; `.fi` of
 * design/ninos-checkin-pco/11, `.r` of 12): avatar and name (a tap opens the
 * volunteer's panel), rol, the estado, and the marks «Avisó» · «Faltó» next to
 * the big «Llegó» circle, the same marks as Estudiantes and DPS. A second tap
 * on the active mark clears it (the caller decides that). Read-only: no marks,
 * only the estado. The estado carries the hour of the mark (T5b2): «Llegó
 * 09:05», «Avisó · 07:50», «Faltó · marcado 09:05».
 */
import type { ReactElement } from 'react'

import { MarcaLlegada } from '@/components/dps/marca-llegada'
import { MarcaTexto } from '@/components/estudiantes/planificacion/marcas'
import { CLASE_AVATAR_FILA, CLASE_FILA, CLASE_LINEA } from '@/components/estudiantes/planificacion/region-datos'
import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import { nombreCompleto, type EstadoAsistencia, type FilaVoluntario } from '@/lib/platform/ninos/voluntarios'
import { textoMarca } from '@/lib/platform/ninos/voluntarios-salones'
import { cn } from '@/lib/utils'

/** Voluntario · Estado · Marcar. */
export const COLUMNAS_FILA = 'md:grid-cols-[minmax(0,1fr)_170px_auto]'

const ESTADO: Readonly<Record<EstadoAsistencia, { readonly texto: string; readonly tono: TonoEstado; readonly clase: string }>> = {
  presente: { texto: 'Llegó', tono: 'success', clase: 'text-success-text' },
  justificado: { texto: 'Avisó', tono: 'warning', clase: 'text-warning-text' },
  ausente: { texto: 'Faltó', tono: 'danger', clase: 'text-danger-text' },
}

type Props = {
  fila: FilaVoluntario
  editable: boolean
  onMarcar: (fila: FilaVoluntario, estado: EstadoAsistencia) => void
  onAbrir: (fila: FilaVoluntario) => void
}

export function FilaVoluntarioItem({ fila, editable, onMarcar, onAbrir }: Props): ReactElement {
  const nombre = nombreCompleto(fila)
  const estado = fila.estado ? ESTADO[fila.estado] : { texto: 'Sin marcar', tono: 'muted' as const, clase: 'text-muted-foreground' }
  const marca = textoMarca(fila)
  const rol = fila.esperado ? fila.rol : `${fila.rol} · Vino sin convocatoria`
  return (
    <li data-testid={`voluntario-${fila.servicio_id}`} className={cn(CLASE_LINEA, CLASE_FILA, COLUMNAS_FILA)}>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => onAbrir(fila)}
        className="focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-md text-left md:gap-2.5"
      >
        <AvatarIniciales nombres={[nombre]} className={CLASE_AVATAR_FILA} />
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold text-foreground md:text-sm" title={nombre}>
            {nombre}
          </span>
          <span className="block truncate text-[13px] text-muted-foreground md:text-xs">
            {rol}
            <span className="md:hidden">
              {' · '}
              <span className={cn('font-medium tabular-nums', estado.clase)}>{marca}</span>
            </span>
          </span>
        </span>
      </button>
      <span className="hidden md:block">
        <PuntoEstado tono={estado.tono} etiqueta={marca} className="tabular-nums" />
      </span>
      {editable ? (
        <div role="group" aria-label={`Asistencia de ${nombre}`} className="relative z-10 flex shrink-0 items-center justify-end gap-0.5">
          {(['justificado', 'ausente'] as const).map((e) => (
            <MarcaTexto
              key={e}
              texto={ESTADO[e].texto}
              nombre={nombre}
              tono={ESTADO[e].tono as 'warning' | 'danger'}
              activa={fila.estado === e}
              onClick={() => onMarcar(fila, e)}
            />
          ))}
          <MarcaLlegada nombre={nombre} llego={fila.estado === 'presente'} onClick={() => onMarcar(fila, 'presente')} />
        </div>
      ) : (
        <span aria-hidden="true" />
      )}
    </li>
  )
}

'use client'

/**
 * The attendance form of a Grupo de Vida with the receso notice above it
 * (odd/tasks/recesos-y-temporadas.md T4, S1, S2). The page reads the week of
 * the starting date; each date the leader picks is read again
 * (obtenerRecesoSemanaGrupo) and only the answer for the last one shows. A
 * failed read is no notice: recording is never blocked.
 */
import { useCallback, useRef, useState, type ComponentProps, type ReactElement } from 'react'

import RegistroAsistenciaAvanzado from '@/components/grupos/RegistroAsistenciaAvanzado.client'
import { obtenerRecesoSemanaGrupo } from '@/lib/actions/asistencia-avanzada.actions'
import type { RecesoSemanaGrupo } from '@/lib/grupos-vida/recesos/semana-grupo'

import { AvisoRecesoAsistencia } from './aviso-receso'

type Props = Omit<ComponentProps<typeof RegistroAsistenciaAvanzado>, 'onFechaCambio'> & {
  /** The week of the starting date, read by the page. */
  readonly recesoInicial: RecesoSemanaGrupo | null
}

export function RegistroAsistenciaConReceso({ recesoInicial, ...formulario }: Props): ReactElement {
  const [receso, setReceso] = useState(recesoInicial)
  const ultima = useRef(0)
  const { grupoId } = formulario

  const cambiarFecha = useCallback(
    (fecha: string) => {
      const pedido = ++ultima.current
      const responder = (r: RecesoSemanaGrupo | null) => {
        if (pedido === ultima.current) setReceso(r)
      }
      obtenerRecesoSemanaGrupo(grupoId, fecha).then(responder, () => responder(null))
    },
    [grupoId],
  )

  return (
    <div>
      {/* Always in the tree, so a notice that appears after a date change is announced. */}
      <div role="status">{receso && <AvisoRecesoAsistencia receso={receso} className="mb-6" />}</div>
      <RegistroAsistenciaAvanzado {...formulario} onFechaCambio={cambiarFecha} />
    </div>
  )
}

/**
 * The leader's notice when recording attendance in a receso week
 * (odd/tasks/recesos-y-temporadas.md T4, S1, S2: "que no sea un obstaculo
 * pasar la asistencia" … "el lider sabe que estan en vacaciones"). Never
 * blocks: it only says the attendance is kept but does not count. No new
 * styles: AvisoFormulario info. Server-safe; RegistroAsistenciaConReceso puts
 * it in a polite live region so a date change is announced.
 */
import type { ReactElement } from 'react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import type { RecesoSemanaGrupo } from '@/lib/grupos-vida/recesos/semana-grupo'

export const AVISO_RECESO = 'Están en vacaciones: esta asistencia se guarda pero no cuenta en las estadísticas'

export function AvisoRecesoAsistencia({ receso, className }: { readonly receso: RecesoSemanaGrupo; readonly className?: string }): ReactElement {
  return (
    <AvisoFormulario tono="info" className={className}>
      <p className="font-medium">{AVISO_RECESO}</p>
      {receso.motivo && <p className="mt-1 text-muted-foreground">Motivo: {receso.motivo}</p>}
    </AvisoFormulario>
  )
}

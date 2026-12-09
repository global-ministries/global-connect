/**
 * Reserved place of «Mis servicios» (odd/tasks/home-por-rol.md S2): the DPS
 * card (`<TarjetaMisServicios inicial hoy />`, design/dps-avisos/04 and 07,
 * not redesigned here) and, next to it, «Tu equipo» of Dream Team
 * (`<TarjetaTuEquipo enlace />`, odd/tasks/mi-servicio-dream-team.md S3),
 * stacked. With neither the slot is empty and takes no room; `#mis-servicios`
 * is the target of the «Confirmar tus servicios» row of «Para responder».
 */
import type { ReactElement, ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function RanuraMisServicios({ children, className }: { readonly children?: ReactNode; readonly className?: string }): ReactElement {
  return (
    <div id="mis-servicios" className={cn('grid scroll-mt-20 grid-cols-1 gap-[22px] *:min-w-0 empty:hidden md:gap-7', className)}>
      {children}
    </div>
  )
}

/**
 * The two views of /mis-uno-a-uno for whoever supervises (odd/tasks/uno-a-uno.md,
 * T7; T13d-2): "Mis 1 a 1" and "Supervisión". Links to ?vista= instead of
 * client tabs, so the page stays a server component and each view loads only
 * its own data; the look is the system's route tabs (TabsSistema, through
 * components/ninos/pestanas-sistema.ts), the current one with aria-current.
 * Full width on phones.
 */

import type { ReactElement } from 'react'
import Link from 'next/link'

import { clasePestana, LISTA_PESTANAS } from '@/components/ninos/pestanas-sistema'
import { cn } from '@/lib/utils'
import type { VistaUnoAUno } from '@/lib/uno-a-uno/vista'

import { RUTA_MIS_UNO_A_UNO } from './uno-a-uno-menu-item'

const PESTANAS: readonly { vista: VistaUnoAUno; etiqueta: string; href: string }[] = [
  { vista: 'mis', etiqueta: 'Mis 1 a 1', href: RUTA_MIS_UNO_A_UNO },
  { vista: 'supervision', etiqueta: 'Supervisión', href: `${RUTA_MIS_UNO_A_UNO}?vista=supervision` },
]

export function PestanasUnoAUno({ vista }: { vista: VistaUnoAUno }): ReactElement {
  return (
    <nav aria-label="Vistas de Mis 1 a 1" className={cn(LISTA_PESTANAS, 'flex w-full md:inline-flex md:w-auto')}>
      {PESTANAS.map((pestana) => {
        const activa = pestana.vista === vista
        return (
          <Link
            key={pestana.vista}
            href={pestana.href}
            aria-current={activa ? 'page' : undefined}
            className={cn(clasePestana(activa), 'flex-1 justify-center md:flex-none')}
          >
            {pestana.etiqueta}
          </Link>
        )
      })}
    </nav>
  )
}

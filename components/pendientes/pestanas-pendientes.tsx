/**
 * The switch between the sections of Pendientes (odd/tasks/talleres-rol.md,
 * S5, T5), only for whoever may open both. Links instead of client tabs, so
 * each section stays its own server page and loads only its data; the look is
 * the system's route tabs (TabsSistema, through
 * components/ninos/pestanas-sistema.ts), the current one with aria-current.
 * Full width on phones.
 */
import type { ReactElement } from 'react'
import Link from 'next/link'

import { clasePestana, LISTA_PESTANAS } from '@/components/ninos/pestanas-sistema'
import { cn } from '@/lib/utils'

import type { IdSeccionPendientes, SeccionPendientes } from './secciones-pendientes'

export interface PestanasPendientesProps {
  /** The sections the viewer may open (seccionesVisibles). */
  readonly secciones: readonly SeccionPendientes[]
  readonly actual: IdSeccionPendientes
}

export function PestanasPendientes({ secciones, actual }: PestanasPendientesProps): ReactElement | null {
  if (secciones.length < 2) return null
  return (
    <nav aria-label="Secciones de Pendientes" className={cn(LISTA_PESTANAS, 'flex w-full md:inline-flex md:w-auto')}>
      {secciones.map((seccion) => {
        const activa = seccion.id === actual
        return (
          <Link
            key={seccion.id}
            href={seccion.href}
            aria-current={activa ? 'page' : undefined}
            className={cn(clasePestana(activa), 'flex-1 justify-center md:flex-none')}
          >
            {seccion.etiqueta}
          </Link>
        )
      })}
    </nav>
  )
}

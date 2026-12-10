/**
 * Dream Team › Asistencia — the crumbs of its two pages
 * (odd/tasks/dream-team-asistencia.md, T4): «Dream Team / Asistencia» and
 * «Dream Team / Asistencia / Configuración», the same markup as the other
 * Dream Team screens (Pendientes, Mi equipo). Server-safe.
 */
import type { ReactElement } from 'react'
import Link from 'next/link'

import { RUTA_ASISTENCIA } from '@/lib/platform/dream-team/asistencia'

export function MigasAsistencia({ configuracion = false }: { readonly configuracion?: boolean }): ReactElement {
  const separador = (
    <span aria-hidden="true" className="px-0.5 text-muted-foreground/60">
      /
    </span>
  )
  return (
    <nav aria-label="Ubicación">
      <ol className="flex min-w-0 flex-wrap items-center gap-0.5 text-sm">
        <li className="flex min-w-0 items-center gap-0.5">
          <span className="truncate px-2 py-1.5 text-muted-foreground">Dream Team</span>
        </li>
        <li className="flex min-w-0 items-center gap-0.5">
          {separador}
          {configuracion ? (
            <Link href={RUTA_ASISTENCIA} className="focus-ring truncate rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:text-foreground">
              Asistencia
            </Link>
          ) : (
            <span aria-current="page" className="truncate px-2 py-1.5 font-semibold text-foreground">
              Asistencia
            </span>
          )}
        </li>
        {configuracion && (
          <li className="flex min-w-0 items-center gap-0.5">
            {separador}
            <span aria-current="page" className="truncate px-2 py-1.5 font-semibold text-foreground">
              Configuración
            </span>
          </li>
        )}
      </ol>
    </nav>
  )
}

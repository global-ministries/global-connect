'use client'

/**
 * «Ver todos» of «Próximos cumpleaños» (odd/tasks/feedback-engels.md, S2):
 * the home shows five; this opens the whole list the home already loaded
 * (the side panel from md, the bottom sheet on a phone). The rows come from
 * the section (seccion-cumpleanos.tsx), rendered on the server.
 */
import { useState, type ReactElement, type ReactNode } from 'react'

import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'

import { CLASE_ENLACE_SECCION } from './partes-inicio'

export function VerTodosCumpleanos({ total, children }: { readonly total: number; readonly children: ReactNode }): ReactElement {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={CLASE_ENLACE_SECCION}>
        Ver todos<span className="sr-only"> los cumpleaños</span>
      </button>
      <DetalleResponsivo abierto={abierto} onCambioAbierto={setAbierto} titulo="Próximos cumpleaños" descripcion={
          <>
            <span className="font-mono tabular-nums">{total}</span> personas
          </>
        }>
        {children}
      </DetalleResponsivo>
    </>
  )
}

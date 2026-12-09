'use client'

import { createContext, useContext, type ReactNode } from 'react'

/**
 * Whether the user has linked children in Niños or Estudiantes
 * (odd/tasks/mis-hijos-unificado.md S2, mis_hijos_resumen()). The (auth)
 * layout computes it once, server-side, and provides it here so the menu
 * shows "Mis hijos". Outside the provider it is false (fails closed).
 */
const MisHijosAccesoContext = createContext<boolean>(false)

export function MisHijosAccesoProvider({
  tieneHijos,
  children,
}: {
  readonly tieneHijos: boolean
  readonly children: ReactNode
}) {
  return <MisHijosAccesoContext.Provider value={tieneHijos}>{children}</MisHijosAccesoContext.Provider>
}

export const useMisHijosAcceso = (): boolean => useContext(MisHijosAccesoContext)

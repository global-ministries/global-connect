'use client'

import { createContext, useContext, type ReactNode } from 'react'

/**
 * Whether the user is in at least one active taller grupo as líder or
 * voluntario (odd/tasks/talleres-rol.md S4, contarMisGruposTalleres). The
 * (auth) layout computes it once, server-side, and provides it here so the
 * menu lists Talleres' "Mis grupos". Outside the provider it is false (fails
 * closed).
 */
const TalleresMisGruposAccesoContext = createContext<boolean>(false)

export function TalleresMisGruposAccesoProvider({
  tieneGrupos,
  children,
}: {
  readonly tieneGrupos: boolean
  readonly children: ReactNode
}) {
  return <TalleresMisGruposAccesoContext.Provider value={tieneGrupos}>{children}</TalleresMisGruposAccesoContext.Provider>
}

export const useTalleresMisGruposAcceso = (): boolean => useContext(TalleresMisGruposAccesoContext)

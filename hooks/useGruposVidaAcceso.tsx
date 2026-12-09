'use client'

import { createContext, useContext, type ReactNode } from 'react'

import { SIN_ACCESO_GRUPOS_VIDA, type AccesoGruposVida } from '@/lib/navegacion/grupos-vida'

/**
 * Whether the user belongs or belonged to a Grupo de Vida
 * (odd/tasks/guardian-unico.md, S8) and leads one now
 * (odd/tasks/gdv-lider-miembro.md, S1). The (auth) layout computes it once,
 * server-side (resolverCredenciales), and provides it here so the menu shows
 * "Grupos de Vida" to a member with a group and "Casas Anfitrionas" and
 * "Mis solicitudes" to a leader. Outside the provider it is false (fails closed).
 */
const GruposVidaAccesoContext = createContext<AccesoGruposVida>(SIN_ACCESO_GRUPOS_VIDA)

export function GruposVidaAccesoProvider({
  acceso,
  children,
}: {
  readonly acceso: AccesoGruposVida
  readonly children: ReactNode
}) {
  return <GruposVidaAccesoContext.Provider value={acceso}>{children}</GruposVidaAccesoContext.Provider>
}

export const useGruposVidaAcceso = (): AccesoGruposVida => useContext(GruposVidaAccesoContext)

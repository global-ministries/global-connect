"use client"

import { useMemo } from 'react'

import { useDpsMenuItem } from '@/components/dps/dps-menu-item'
import { useEstudiantesMenuItem } from '@/components/estudiantes/estudiantes-menu-item'
import { componerNavegacion, paginasTalleres, type EntradaMenu } from '@/components/navegacion/componer-navegacion'
import { useNinosMenuItem } from '@/components/ninos/ninos-menu-item'
import { useDreamTeamMenuItem } from '@/components/ui/dream-team-menu-item'
import { usePlatformNavigationViewItems } from '@/components/ui/platform-navigation-view-items'
import { useTalleresMenuItem } from '@/components/ui/talleres-menu-item'
import { useUnoAUnoMenuItem } from '@/components/uno-a-uno/uno-a-uno-menu-item'
import { useCachedAccessCredentials } from '@/hooks/useCachedAccessCredentials'
import { useCurrentUser } from '@/hooks/useCurrentUser'
import { useDreamTeamAcceso } from '@/hooks/useDreamTeamAcceso'
import { useGruposVidaAcceso } from '@/hooks/useGruposVidaAcceso'
import { useMisHijosAcceso } from '@/hooks/useMisHijosAcceso'
import type { CredencialesNavegacion, HechosAcceso } from '@/lib/navegacion/registro'
import { isDreamTeamEnabledClient } from '@/lib/platform/dream-team/navigation'

export type { EntradaMenu }
export { esEntradaTalleres } from '@/components/ui/talleres-menu-item'

/**
 * The signed-in user's roles and support capabilities, keeping the last known
 * set while the session reloads (hooks/useCachedAccessCredentials), plus the
 * server-fed Mis hijos fact (hooks/useMisHijosAcceso) the registry entry reads.
 */
export function useCredencialesNavegacion(): CredencialesNavegacion & Pick<HechosAcceso, 'misHijos'> {
  const { usuario, roles, supportCapabilities = [], loading } = useCurrentUser()
  const rolesEfectivos = useCachedAccessCredentials({ values: roles, loading, isSignedIn: !!usuario })
  const capacidadesEfectivas = useCachedAccessCredentials({ values: supportCapabilities, loading, isSignedIn: !!usuario })
  // Keyed on the contents, not the array identity: callers may hand a fresh
  // array on every render (the `= []` default above does), and the entry lists
  // derived from these credentials feed effects that set state.
  const misHijos = useMisHijosAcceso()
  const clave = `${rolesEfectivos.join(',')}|${capacidadesEfectivas.join(',')}|${misHijos}`
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recomputed only when the contents change (see above)
  return useMemo(() => ({ roles: rolesEfectivos, supportCapabilities: capacidadesEfectivas, misHijos }), [clave])
}

/**
 * The visible navigation for the sidebar, the phone tab bar and its "Más"
 * sheet (components/navegacion/componer-navegacion.ts): the main list in its
 * current order, the footer and account links, the entries by section, the
 * phone tabs and the "Más" sheet contents.
 */
export function useEntradasNavegacion() {
  const { usuario, platformSession } = useCurrentUser()
  const credencialesSesion = useCredencialesNavegacion()
  // Server-fed (hooks/useGruposVidaAcceso): «Grupos de Vida» for a member who belongs or belonged to a group.
  const gruposVida = useGruposVidaAcceso()
  // Server-fed (hooks/useDreamTeamAcceso): «Mi servicio» for whoever has an active servicio (odd/tasks/mi-servicio-dream-team.md, S4).
  const { puedeRegistrar, tieneServicio } = useDreamTeamAcceso()
  const habilitado = isDreamTeamEnabledClient()
  const credenciales = useMemo(
    () => ({ ...credencialesSesion, gruposVida, dreamTeam: { habilitado, puedeRegistrar, tieneServicio } }),
    [credencialesSesion, gruposVida, habilitado, puedeRegistrar, tieneServicio],
  )
  const plataforma = usePlatformNavigationViewItems(platformSession)
  const dreamTeam = useDreamTeamMenuItem(platformSession)
  const ninos = useNinosMenuItem()
  // Server-fed facts (hooks/useEstudiantesAcceso): Mi grupo · En vivo · Grupos.
  const estudiantes = useEstudiantesMenuItem()
  // Server-fed facts (hooks/useDpsAcceso) and the session's grants: Asistencia · Configuración.
  const dps = useDpsMenuItem(platformSession)
  // Server-fed flags (hooks/useUnoAUnoAcceso): whoever leads, supervises or takes part in a 1:1.
  const unoAUno = useUnoAUnoMenuItem()
  // Talleres' own flags (NEXT_PUBLIC_TALLERES_*), not the platform navigation flag: any signed-in user.
  const talleresMenu = useTalleresMenuItem(!!usuario || !!platformSession)
  const talleres = useMemo(
    () => paginasTalleres((platformSession?.capabilities ?? []).map((capacidad) => capacidad.key)),
    [platformSession],
  )

  const navegacion = useMemo(
    () => componerNavegacion({ credenciales, dreamTeam, ninos, estudiantes, dps, unoAUno, talleresMenu, plataforma, talleres }),
    [credenciales, dreamTeam, ninos, estudiantes, dps, unoAUno, talleresMenu, plataforma, talleres],
  )

  return { ...navegacion, platformSession }
}

"use client"

import { useMemo } from 'react'
import { ClipboardCheck, Inbox } from 'lucide-react'

import { useDpsMenuItem } from '@/components/dps/dps-menu-item'
import { useEstudiantesMenuItem } from '@/components/estudiantes/estudiantes-menu-item'
import { componerNavegacion, paginasTalleres, type EntradaMenu } from '@/components/navegacion/componer-navegacion'
import { useNinosMenuItem } from '@/components/ninos/ninos-menu-item'
import { buildDreamTeamMenuItem, useDreamTeamMenuItem, type DreamTeamMenuChild, type DreamTeamMenuItem } from '@/components/ui/dream-team-menu-item'
import { usePlatformNavigationViewItems } from '@/components/ui/platform-navigation-view-items'
import { useTalleresMenuItem } from '@/components/ui/talleres-menu-item'
import { useUnoAUnoMenuItem } from '@/components/uno-a-uno/uno-a-uno-menu-item'
import { useCachedAccessCredentials } from '@/hooks/useCachedAccessCredentials'
import { useCurrentUser } from '@/hooks/useCurrentUser'
import { useDreamTeamAcceso } from '@/hooks/useDreamTeamAcceso'
import { useGruposVidaAcceso } from '@/hooks/useGruposVidaAcceso'
import { useMisHijosAcceso } from '@/hooks/useMisHijosAcceso'
import { useTalleresMisGruposAcceso } from '@/hooks/useTalleresMisGruposAcceso'
import { permiteRegla, type CredencialesNavegacion, type HechosAcceso } from '@/lib/navegacion/registro'
import { RUTA_ASISTENCIA } from '@/lib/platform/dream-team/asistencia'
import { isDreamTeamEnabledClient } from '@/lib/platform/dream-team/navigation'

export type { EntradaMenu }
export { esEntradaTalleres } from '@/components/ui/talleres-menu-item'

/**
 * The signed-in user's roles and support capabilities, keeping the last known
 * set while the session reloads (hooks/useCachedAccessCredentials), plus the
 * facts the registry entries read: the server-fed Mis hijos fact
 * (hooks/useMisHijosAcceso), the platform session and the Dream Team flag with
 * who may register people, for «Pendientes» (odd/tasks/talleres-rol.md S5,
 * T5b), and who has an active servicio, for «Mi servicio»
 * (odd/tasks/mi-servicio-dream-team.md, S4), and who may take attendance in
 * some área, for «Asistencia» (odd/tasks/dream-team-asistencia.md, T4), and who
 * handles «Quiero servir» requests, for «Interesados en servir»
 * (odd/tasks/recien-llegados.md, T4), all server-fed (hooks/useDreamTeamAcceso).
 * Without a session those facts are a no.
 */
export function useCredencialesNavegacion(): CredencialesNavegacion &
  Pick<HechosAcceso, 'misHijos' | 'platformSession' | 'dreamTeam'> {
  const { usuario, roles, supportCapabilities = [], platformSession = null, loading } = useCurrentUser()
  const rolesEfectivos = useCachedAccessCredentials({ values: roles, loading, isSignedIn: !!usuario })
  const capacidadesEfectivas = useCachedAccessCredentials({ values: supportCapabilities, loading, isSignedIn: !!usuario })
  // Keyed on the contents, not the array identity: callers may hand a fresh
  // array on every render (the `= []` default above does), and the entry lists
  // derived from these credentials feed effects that set state.
  const misHijos = useMisHijosAcceso()
  const habilitado = isDreamTeamEnabledClient()
  const { puedeRegistrar, tieneServicio, pasaAsistencia, atiendeInteresServir } = useDreamTeamAcceso()
  const clave = `${rolesEfectivos.join(',')}|${capacidadesEfectivas.join(',')}|${misHijos}|${habilitado}|${puedeRegistrar}|${tieneServicio}|${pasaAsistencia}|${atiendeInteresServir}`
  return useMemo(
    () => ({
      roles: rolesEfectivos,
      supportCapabilities: capacidadesEfectivas,
      misHijos,
      platformSession,
      dreamTeam: { habilitado, puedeRegistrar, tieneServicio, pasaAsistencia, atiendeInteresServir },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recomputed only when the contents or the session change (see above)
    [clave, platformSession],
  )
}

/** «Asistencia» under Dream Team (odd/tasks/dream-team-asistencia.md, T4, S2). */
const HIJA_ASISTENCIA = {
  id: 'dt-asistencia',
  label: 'Asistencia',
  href: RUTA_ASISTENCIA,
  icon: ClipboardCheck,
  descripcion: 'Pasa asistencia de los servidores de tu área',
}

/** «Interesados en servir» under Dream Team (odd/tasks/recien-llegados.md, T4, S5). */
const HIJA_INTERESADOS = {
  id: 'dt-interesados',
  label: 'Interesados en servir',
  href: '/dream-team/interesados',
  icon: Inbox,
  descripcion: 'Personas que quieren servir en DPS, Estudiantes o Niños',
}

/**
 * The Dream Team group with the children decided by server facts last:
 * «Asistencia» when the person may take attendance somewhere, «Interesados en
 * servir» when they handle those requests. Someone with only these (no other
 * Dream Team page) gets a group of its own whose root is the first of them:
 * they cannot open /dream-team.
 */
export function conHijasPropias(dreamTeam: DreamTeamMenuItem | null, hijas: readonly DreamTeamMenuChild[]): DreamTeamMenuItem | null {
  if (hijas.length === 0) return dreamTeam
  if (dreamTeam) return { ...dreamTeam, children: [...dreamTeam.children, ...hijas] }
  const solo = buildDreamTeamMenuItem(hijas)
  return solo && { ...solo, hrefRaiz: hijas[0].href, children: [...hijas] }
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
  const credenciales = useMemo(() => ({ ...credencialesSesion, gruposVida }), [credencialesSesion, gruposVida])
  const plataforma = usePlatformNavigationViewItems(platformSession)
  const dreamTeamBase = useDreamTeamMenuItem(platformSession)
  // Server-fed (hooks/useDreamTeamAcceso), behind the registry key so Dream Team off hides it too.
  const pasaAsistencia = useMemo(() => permiteRegla({ acceso: ['dreamTeam.asistencia'] }, credenciales), [credenciales])
  const atiendeInteresServir = useMemo(() => permiteRegla({ acceso: ['dreamTeam.interesServir'] }, credenciales), [credenciales])
  const dreamTeam = useMemo(
    () => conHijasPropias(dreamTeamBase, [...(pasaAsistencia ? [HIJA_ASISTENCIA] : []), ...(atiendeInteresServir ? [HIJA_INTERESADOS] : [])]),
    [dreamTeamBase, pasaAsistencia, atiendeInteresServir],
  )
  const ninos = useNinosMenuItem()
  // Server-fed facts (hooks/useEstudiantesAcceso): Mi grupo · En vivo · Grupos.
  const estudiantes = useEstudiantesMenuItem()
  // Server-fed facts (hooks/useDpsAcceso) and the session's grants: Asistencia · Configuración.
  const dps = useDpsMenuItem(platformSession)
  // Server-fed flags (hooks/useUnoAUnoAcceso): whoever leads, supervises or takes part in a 1:1.
  const unoAUno = useUnoAUnoMenuItem()
  // Talleres' own flags (NEXT_PUBLIC_TALLERES_*), not the platform navigation flag: any signed-in user.
  const talleresMenu = useTalleresMenuItem(!!usuario || !!platformSession)
  // Server-fed fact (hooks/useTalleresMisGruposAcceso): "Mis grupos" only for who is in a taller grupo.
  const misGruposTalleres = useTalleresMisGruposAcceso()
  const talleres = useMemo(
    () => paginasTalleres((platformSession?.capabilities ?? []).map((capacidad) => capacidad.key), misGruposTalleres),
    [platformSession, misGruposTalleres],
  )

  const navegacion = useMemo(
    () => componerNavegacion({ credenciales, dreamTeam, ninos, estudiantes, dps, unoAUno, talleresMenu, plataforma, talleres }),
    [credenciales, dreamTeam, ninos, estudiantes, dps, unoAUno, talleresMenu, plataforma, talleres],
  )
  // Pendientes carries the Dream Team urgentes count only for who sees its Dream Team section; Talleres has none.
  const urgentesDreamTeam = useMemo(() => permiteRegla({ acceso: ['dreamTeam.pendientes'] }, credenciales), [credenciales])

  return { ...navegacion, platformSession, urgentesDreamTeam }
}

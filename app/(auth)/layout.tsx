import React from "react"
import { HeaderMovil } from "@/components/ui/header-movil"
import { MenuInferiorMovil } from "@/components/ui/menu-inferior-movil"
import { CampusProvider } from "@/hooks/useCampus"
import { BrandingProvider } from "@/hooks/useBranding"
import { CurrentUserProvider } from "@/hooks/useCurrentUser"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { createSupabaseServerClient, createSupabaseServerClientOrNull } from "@/lib/supabase/server"
import { DreamTeamAccesoProvider } from "@/hooks/useDreamTeamAcceso"
import { NinosAccesoProvider } from "@/hooks/useNinosAcceso"
import { EstudiantesAccesoProvider } from "@/hooks/useEstudiantesAcceso"
import { DpsAccesoProvider } from "@/hooks/useDpsAcceso"
import { UnoAUnoAccesoProvider } from "@/hooks/useUnoAUnoAcceso"
import { GruposVidaAccesoProvider } from "@/hooks/useGruposVidaAcceso"
import { MisHijosAccesoProvider } from "@/hooks/useMisHijosAcceso"
import { TalleresMisGruposAccesoProvider } from "@/hooks/useTalleresMisGruposAcceso"
import { resolverCredenciales } from "@/lib/navegacion/acceso"
import { contarMisGruposTalleres } from "@/lib/platform/talleres/inicio"

interface PropiedadesLayoutTablero {
  children: React.ReactNode
}

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>

const DEFAULT_BRANDING = { logoLightUrl: null as string | null, logoDarkUrl: null as string | null, faviconUrl: null as string | null }

async function resolveBranding(supabase: SupabaseServerClient) {
  // Obtener datos de branding para pasar a sidebar/header
  let branding = DEFAULT_BRANDING
  try {
    const { data } = await supabase
      .from("configuracion_plataforma")
      .select("logo_light_url, logo_dark_url, favicon_url")
      .limit(1)
      .single()
    if (data) {
      branding = {
        logoLightUrl: data.logo_light_url,
        logoDarkUrl: data.logo_dark_url,
        faviconUrl: data.favicon_url,
      }
    }
  } catch {
    // Usar defaults
  }
  return branding
}

export default async function LayoutTablero({ children }: PropiedadesLayoutTablero) {
  // This layout renders for every authenticated page, so building the
  // Supabase client must degrade instead of crashing the whole (auth) route
  // group if it ever throws (a missing cookies() context, a misconfigured
  // env) — createSupabaseServerClient() used to live inside resolveBranding's
  // own try/catch for exactly this reason. `null` here means default
  // branding; resolverCredenciales degrades the same way on its own (no
  // facts, and a `null` snapshot that CurrentUserProvider answers with its
  // normal client-side load).
  const supabase = await createSupabaseServerClientOrNull()
  // Branding and the request credentials (lib/navegacion/acceso.ts) are
  // independent server reads, resolved together. The credentials — the
  // current-user snapshot (see lib/auth/currentUserSnapshot.ts) and the menu
  // facts the database decides (Niños, Estudiantes, Mis 1 a 1, DPS, who may
  // register people in Dream Team, who has a Dream Team servicio, who may take Dream Team attendance, who handles «Quiero servir» requests, who belongs to a Grupo de Vida, who has linked children) — are read once per request and are the
  // same ones each page's exigirAcceso decides with, so the menu and the
  // pages never disagree and no RPC runs twice. Each fact fails closed.
  // Talleres' "Mis grupos" (odd/tasks/talleres-rol.md S4): the person's taller
  // grupos, counted once per request (the home reads the same count); a failed
  // count hides the entry, never the layout.
  const credencialesPromesa = resolverCredenciales()
  const [branding, credenciales, misGruposTalleres] = await Promise.all([
    supabase ? resolveBranding(supabase) : Promise.resolve(DEFAULT_BRANDING),
    credencialesPromesa,
    credencialesPromesa
      .then((c) => contarMisGruposTalleres(c.snapshot?.usuario?.id ?? null))
      .catch(() => 0),
  ])
  const { snapshot: initialCurrentUser, ninos: ninosAcceso, estudiantes: estudiantesAcceso, unoAUno: unoAUnoAcceso, dps: dpsAcceso } = credenciales

  return (
    // CurrentUserProvider wraps CampusProvider because CampusProvider reads
    // the roles from useCurrentUser instead of fetching them a second time.
    <BrandingProvider branding={branding}>
      {/* resolveCurrentUserSnapshot returns null when it could not resolve
          (not the same as signed out — see its doc comment); falling back
          to `undefined` here reproduces the pre-snapshot behaviour:
          loading starts true and the client fetch runs as a normal load. */}
      <CurrentUserProvider initial={initialCurrentUser ?? undefined}>
        <DreamTeamAccesoProvider puedeRegistrar={credenciales.dreamTeam.puedeRegistrar} tieneServicio={credenciales.dreamTeam.tieneServicio}
          pasaAsistencia={credenciales.dreamTeam.pasaAsistencia === true} atiendeInteresServir={credenciales.dreamTeam.atiendeInteresServir === true}>
          <NinosAccesoProvider puedeOperar={ninosAcceso.puedeOperar} puedeVerSalon={ninosAcceso.puedeVerSalon}
            puedeConfigurar={ninosAcceso.puedeConfigurar} puedeMarcarVoluntarios={ninosAcceso.puedeMarcarVoluntarios}>
            <EstudiantesAccesoProvider acceso={estudiantesAcceso}>
            <DpsAccesoProvider acceso={dpsAcceso}>
            <UnoAUnoAccesoProvider acceso={unoAUnoAcceso}>
            <GruposVidaAccesoProvider acceso={credenciales.gruposVida}>
            <MisHijosAccesoProvider tieneHijos={credenciales.misHijos}>
            <TalleresMisGruposAccesoProvider tieneGrupos={misGruposTalleres > 0}>
            <CampusProvider>
              <div className="min-h-screen bg-[var(--surface-primary)]">
                <HeaderMovil />
                {/* Clears the mobile top bar (inset + 52px) and bottom bar (inset + 64px). */}
                <div className="pt-[calc(max(env(safe-area-inset-top),12px)_+_3.25rem)] pb-[calc(max(env(safe-area-inset-bottom),8px)_+_4rem)] md:pt-0 md:pb-0">
                  <DashboardLayout>{children}</DashboardLayout>
                </div>
                <MenuInferiorMovil />
              </div>
            </CampusProvider>
            </TalleresMisGruposAccesoProvider>
            </MisHijosAccesoProvider>
            </GruposVidaAccesoProvider>
            </UnoAUnoAccesoProvider>
            </DpsAccesoProvider>
            </EstudiantesAccesoProvider>
          </NinosAccesoProvider>
        </DreamTeamAccesoProvider>
      </CurrentUserProvider>
    </BrandingProvider>
  )
}
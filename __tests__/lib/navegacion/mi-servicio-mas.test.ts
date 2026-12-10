/**
 * Probes of "Mi servicio" in the phone navigation (odd/tasks/mi-servicio-dream-team.md, S4):
 * the tab order, and that every Dream Team page stays reachable from "Más"
 * when Mi servicio pushes Equipo out of the tabs, built with the same builders
 * the shell uses (componerNavegacion).
 */
import { componerNavegacion } from '@/components/navegacion/componer-navegacion'
import { buildNinosMenuItem, getNinosNavItems } from '@/components/ninos/ninos-menu-item'
import { buildDreamTeamMenuItem } from '@/components/ui/dream-team-menu-item'
import { filasDeMas } from '@/lib/navegacion/secciones'
import { DREAM_TEAM_NAV_ITEMS, getDreamTeamNavItems } from '@/lib/platform/dream-team/navigation'
import type { PlatformSession } from '@/lib/platform/session/types'

// A Dream Team director (every Dream Team page) who also serves and belongs to a group.
const sesion: PlatformSession = {
  personaId: 'persona-1',
  subjectAuthId: 'auth-1',
  globalRoles: ['miembro'],
  contexts: [],
  capabilities: [{ key: 'dream_team.direct', experience: 'dream_team', scopeType: 'equipo', scopeId: 'equipo-1', source: 'dream-team' }],
}

function navegacion({ ninos }: { ninos: boolean }) {
  return componerNavegacion({
    credenciales: {
      roles: ['miembro'],
      supportCapabilities: [],
      platformSession: sesion,
      dreamTeam: { habilitado: true, puedeRegistrar: false, tieneServicio: true },
      gruposVida: { pertenece: true },
    },
    dreamTeam: buildDreamTeamMenuItem(getDreamTeamNavItems(sesion, true)),
    ninos: buildNinosMenuItem(getNinosNavItems({ puedeOperar: ninos, puedeVerSalon: ninos, puedeConfigurar: false, puedeMarcarVoluntarios: false })),
    unoAUno: null,
    plataforma: [],
  })
}

const hrefsDreamTeam = DREAM_TEAM_NAV_ITEMS.map((item) => item.href)

describe('Mi servicio in the phone navigation (S4)', () => {
  it('orders the tabs Inicio, Grupos, Mi servicio, Niños', () => {
    expect(navegacion({ ninos: true }).pestanas.map((pestana) => pestana.id)).toEqual(['dashboard', 'grupos-vida', 'mi-servicio', 'ninos'])
  })

  it('lists every Dream Team page in "Más" when Equipo is pushed out of the tabs', () => {
    const { pestanas, mas } = navegacion({ ninos: true })
    expect(pestanas.map((pestana) => pestana.id)).not.toContain('dream-team')
    // Pendientes left the group for one General entry for Dream Team and Talleres (odd/tasks/talleres-rol.md T5b).
    expect(hrefsDreamTeam).toEqual([
      '/dream-team/mi-equipo',
      '/admin/dream-team/servidores',
      '/admin/dream-team/estructura',
    ])
    const hrefsMas = filasDeMas(mas).map((fila) => (fila as { href: string }).href)
    for (const href of [...hrefsDreamTeam, '/pendientes']) expect(hrefsMas).toContain(href)
  })

  it('gives Dream Team no block in "Más" when Equipo is a tab', () => {
    const { pestanas, mas } = navegacion({ ninos: false })
    expect(pestanas.map((pestana) => pestana.id)).toContain('dream-team')
    expect(mas.subpaginas.map((bloque) => bloque.grupo.id)).not.toContain('dream-team')
  })
})

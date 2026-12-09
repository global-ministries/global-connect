/**
 * The sections of Pendientes, one page for Dream Team and Talleres
 * (odd/tasks/talleres-rol.md, S5, T5). Each section is the existing screen
 * at its own route. Who sees it is the fact its menu item always had
 * (lib/navegacion/registro.ts): Dream Team, dreamTeam.pendientes (its route
 * rule too); Talleres, talleres.pendientes, the Talleres submenu's rule, while
 * its route stays open as every Talleres page (odd/tasks/talleres-rol.md L9).
 * So the page never widens either audience.
 */
import { permiteRegla, type ClaveAcceso, type CredencialesNavegacion, type HechosAcceso } from '@/lib/navegacion/registro'

export const RUTA_PENDIENTES = '/pendientes'

export type IdSeccionPendientes = 'dream-team' | 'talleres'

export interface SeccionPendientes {
  readonly id: IdSeccionPendientes
  readonly etiqueta: string
  readonly href: string
  readonly acceso: ClaveAcceso
}

/** In the order /pendientes opens them. */
export const SECCIONES_PENDIENTES: readonly SeccionPendientes[] = [
  { id: 'dream-team', etiqueta: 'Dream Team', href: '/pendientes/dream-team', acceso: 'dreamTeam.pendientes' },
  { id: 'talleres', etiqueta: 'Talleres', href: '/pendientes/talleres', acceso: 'talleres.pendientes' },
]

/** The sections these credentials see, by each section's fact. */
export function seccionesVisibles(credenciales: CredencialesNavegacion & Partial<HechosAcceso>): SeccionPendientes[] {
  return SECCIONES_PENDIENTES.filter((seccion) => permiteRegla({ acceso: [seccion.acceso] }, credenciales))
}

/** `ruta` with the page's query, so a redirect keeps filters and the open item. */
export function conConsulta(ruta: string, params: Readonly<Record<string, string | readonly string[] | undefined>>): string {
  const consulta = new URLSearchParams()
  for (const [clave, valor] of Object.entries(params)) {
    for (const uno of typeof valor === 'string' ? [valor] : (valor ?? [])) consulta.append(clave, uno)
  }
  const texto = consulta.toString()
  return texto ? `${ruta}?${texto}` : ruta
}

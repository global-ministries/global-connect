/**
 * The sections of Pendientes, one page for Dream Team and Talleres
 * (odd/tasks/talleres-rol.md, S5, T5). Each section is the existing screen
 * at its own route, and who sees it is that route's rule in the registry
 * (lib/navegacion/registro.ts), so the page never widens either audience.
 */
import { permiteRegla, reglaDeRuta, type CredencialesNavegacion, type HechosAcceso } from '@/lib/navegacion/registro'

export const RUTA_PENDIENTES = '/pendientes'

export type IdSeccionPendientes = 'dream-team' | 'talleres'

export interface SeccionPendientes {
  readonly id: IdSeccionPendientes
  readonly etiqueta: string
  readonly href: string
}

/** In the order /pendientes opens them. */
export const SECCIONES_PENDIENTES: readonly SeccionPendientes[] = [
  { id: 'dream-team', etiqueta: 'Dream Team', href: '/pendientes/dream-team' },
  { id: 'talleres', etiqueta: 'Talleres', href: '/pendientes/talleres' },
]

/** The sections these credentials may open, by the rule of each section's route. */
export function seccionesVisibles(credenciales: CredencialesNavegacion & Partial<HechosAcceso>): SeccionPendientes[] {
  return SECCIONES_PENDIENTES.filter((seccion) => {
    const regla = reglaDeRuta(seccion.href)
    return regla !== null && permiteRegla(regla, credenciales)
  })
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

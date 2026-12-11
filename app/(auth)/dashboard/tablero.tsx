/**
 * What the home still reads from the previous dashboard
 * (odd/tasks/home-por-rol.md T4): obtener_datos_dashboard for the whole
 * church, the copiloto's people totals for admin and pastor
 * (odd/tasks/copiloto.md T4) from its widgets, the birthdays and the
 * «Contextos visibles» behind the platform flag. The campus selector is gone
 * (odd/tasks/copiloto.md L4): a gc_campus_activo cookie still in the browser
 * never narrows it. Loaded only with «A tu cargo» or the copiloto; a failure
 * leaves both without it, never the page.
 */
import type { ReactNode } from 'react'

import { ContextosVisibles } from '@/components/inicio/contextos-visibles'
import { getDashboardPlatformNavigationFlags, resolveDashboardContextualAccess } from '@/lib/dashboard/contextual-navigation'
import type { PersonasIglesia } from '@/lib/copiloto/datos'
import { obtenerDatosDashboard } from '@/lib/dashboard/obtenerDatosDashboard'

const ROLES_IGLESIA = new Set(['admin', 'pastor'])

export type Tablero = {
  rol: string
  widgets: Record<string, unknown>
  contextos: ReactNode
}

export async function cargarTablero(): Promise<Tablero | null> {
  try {
    const data = await obtenerDatosDashboard()
    const items = await resolveDashboardContextualAccess(data.platformSession, getDashboardPlatformNavigationFlags())
    return {
      rol: data.rol,
      widgets: data.widgets,
      contextos: items.length > 0 ? <ContextosVisibles items={items} /> : null,
    }
  } catch (error) {
    console.error('Inicio: no se pudo leer el tablero:', error instanceof Error ? error.message : error)
    return null
  }
}

const objeto = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

const numero = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

/**
 * Personas and nuevos del mes from kpis_globales, only when
 * obtener_datos_dashboard answered as admin or pastor: a director general's
 * widgets are their segmentos, never shown as the church (S7). The rest of
 * the old «Visión general» comes from the copiloto's own RPCs
 * (odd/tasks/copiloto.md T4): Grupos de Vida from gdv_iglesia_salud and the
 * servidores activos from dream_team_iglesia_resumen.
 */
export function personasDelTablero(tablero: Pick<Tablero, 'rol' | 'widgets'> | null): PersonasIglesia | null {
  if (!tablero || !ROLES_IGLESIA.has(tablero.rol)) return null
  const kpis = objeto(tablero.widgets.kpis_globales)
  const valor = (clave: string) => numero(objeto(kpis?.[clave])?.valor)
  return { personas: valor('total_miembros'), nuevos: valor('nuevos_miembros_mes') }
}

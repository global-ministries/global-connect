/**
 * What the home still reads from the previous dashboard
 * (odd/tasks/home-por-rol.md T4): obtener_datos_dashboard, narrowed to the
 * campus of the gc_campus_activo cookie, the copiloto's people totals for
 * admin and pastor (odd/tasks/copiloto.md T4) from its widgets, the
 * birthdays and the «Contextos visibles» behind the platform flag.
 * Loaded only with «A tu cargo» or the copiloto; a failure leaves both
 * without it, never the page.
 */
import type { ReactNode } from 'react'
import { cookies } from 'next/headers'

import { ContextosVisibles } from '@/components/inicio/contextos-visibles'
import { getDashboardPlatformNavigationFlags, resolveDashboardContextualAccess } from '@/lib/dashboard/contextual-navigation'
import type { PersonasIglesia } from '@/lib/copiloto/datos'
import { obtenerDatosDashboard } from '@/lib/dashboard/obtenerDatosDashboard'

// Written by CampusProvider (hooks/useCampus.tsx). The sidebar no longer picks a campus (odd/tasks/copiloto.md L4);
// a cookie already set keeps narrowing the first paint.
const CAMPUS_COOKIE = 'gc_campus_activo'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ROLES_CAMPUS = new Set(['admin', 'pastor'])

// The cookie is client-controlled, so only a well-formed uuid is accepted; it narrows the
// first paint to the selected campus and is never used for access control.
async function leerCampusInicial(): Promise<string | null> {
  const valor = (await cookies()).get(CAMPUS_COOKIE)?.value
  return valor && UUID_RE.test(valor) ? valor : null
}

export type Tablero = {
  rol: string
  widgets: Record<string, unknown>
  campusId: string | null
  contextos: ReactNode
}

export async function cargarTablero(): Promise<Tablero | null> {
  try {
    const data = await obtenerDatosDashboard(await leerCampusInicial())
    const items = await resolveDashboardContextualAccess(data.platformSession, getDashboardPlatformNavigationFlags())
    return {
      rol: data.rol,
      widgets: data.widgets,
      campusId: data.campusId ?? null,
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
  if (!tablero || !ROLES_CAMPUS.has(tablero.rol)) return null
  const kpis = objeto(tablero.widgets.kpis_globales)
  const valor = (clave: string) => numero(objeto(kpis?.[clave])?.valor)
  return { personas: valor('total_miembros'), nuevos: valor('nuevos_miembros_mes') }
}

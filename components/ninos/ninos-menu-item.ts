import { useMemo } from 'react'
import type { ComponentType } from 'react'
import { Baby, CalendarClock, ChartColumn, ClipboardCheck, DoorOpen, House, Printer, QrCode, Radio, UserCheck, UsersRound } from 'lucide-react'

import { useNinosAcceso, type NinosAcceso } from '@/hooks/useNinosAcceso'

/**
 * The "Niños" section of the sidebar (odd/tasks/ninos-checkin.md, N6), built
 * like the Dream Team one (components/ui/dream-team-menu-item.ts). Who sees
 * which entry comes from the server-fed flags in hooks/useNinosAcceso.
 */

type IconComponent = ComponentType<{ className?: string }>

export interface NinosMenuChild {
  id: string
  label: string
  href: string
  icon?: IconComponent
}

export interface NinosMenuItem {
  id: string
  label: string
  icon: IconComponent
  href: string
  children: NinosMenuChild[]
}

export function getNinosNavItems(acceso: NinosAcceso): NinosMenuChild[] {
  const items: NinosMenuChild[] = []
  if (acceso.puedeOperar) {
    items.push({ id: 'ninos-checkin', label: 'Check-in', href: '/ninos/checkin', icon: ClipboardCheck })
    items.push({ id: 'ninos-familias', label: 'Familias', href: '/ninos/familias', icon: UsersRound })
  }
  // Same gate as /ninos/eventos, /ninos/salones, /ninos/etiquetas and /ninos/en-vivo: ninos_puede_configurar_algun_area()
  // (the pages then check the campus with ninos_puede_configurar_algun_area_campus).
  // "Salones de check-in" (the rules) is not "Salones" (/ninos/salon, the roster).
  if (acceso.puedeConfigurar) {
    items.push({ id: 'ninos-eventos', label: 'Eventos', href: '/ninos/eventos', icon: CalendarClock })
    items.push({ id: 'ninos-salones', label: 'Salones de check-in', href: '/ninos/salones', icon: DoorOpen })
    items.push({ id: 'ninos-etiquetas', label: 'Etiquetas', href: '/ninos/etiquetas', icon: Printer })
    items.push({ id: 'ninos-en-vivo', label: 'En vivo', href: '/ninos/en-vivo', icon: Radio })
  }
  // Same gate as /ninos/salon: ninos.verSalon (guardian-unico S6).
  if (acceso.puedeVerSalon) {
    items.push({ id: 'ninos-salon', label: 'Salones', href: '/ninos/salon', icon: House })
  }
  // Same gate as /ninos/voluntarios: ninos_puede_marcar_voluntarios_algun_area().
  if (acceso.puedeMarcarVoluntarios) {
    items.push({ id: 'ninos-voluntarios', label: 'Voluntarios', href: '/ninos/voluntarios', icon: UserCheck })
  }
  // Same gate as /ninos/cartel: ninos_puede_operar_algun_area().
  if (acceso.puedeOperar) {
    items.push({ id: 'ninos-cartel', label: 'Cartel QR', href: '/ninos/cartel', icon: QrCode })
  }
  // Same gate as /ninos/reportes: configurers see every report; volunteer markers see
  // only the volunteer report, scoped to the teams they mark.
  if (acceso.puedeConfigurar || acceso.puedeMarcarVoluntarios) {
    items.push({ id: 'ninos-reportes', label: 'Reportes', href: '/ninos/reportes', icon: ChartColumn })
  }
  return items
}

/** The section, or null when the user sees none of its entries. */
export function buildNinosMenuItem(items: readonly NinosMenuChild[]): NinosMenuItem | null {
  if (items.length === 0) return null
  return { id: 'ninos', label: 'Niños', icon: Baby, href: items[0].href, children: [...items] }
}

export function useNinosMenuItem(): NinosMenuItem | null {
  const { puedeOperar, puedeVerSalon, puedeConfigurar, puedeMarcarVoluntarios } = useNinosAcceso()
  return useMemo(
    () => buildNinosMenuItem(getNinosNavItems({ puedeOperar, puedeVerSalon, puedeConfigurar, puedeMarcarVoluntarios })),
    [puedeOperar, puedeVerSalon, puedeConfigurar, puedeMarcarVoluntarios],
  )
}

/** Inserts the section right after `afterId` (Dream Team, else Grupos de Vida), or last. */
export function insertNinosMenuItem<T extends { id: string }>(items: readonly T[], ninos: T | null): T[] {
  const result = [...items]
  if (!ninos) return result
  let i = result.findIndex((item) => item.id === 'dream-team')
  if (i === -1) i = result.findIndex((item) => item.id === 'grupos-vida')
  result.splice(i === -1 ? result.length : i + 1, 0, ninos)
  return result
}

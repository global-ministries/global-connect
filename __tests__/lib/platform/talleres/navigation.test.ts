/**
 * PR17 — DT-071 — Pure helper tests for talleres navigation.
 *
 * Tests the data layer (getTalleresNavItems, groupTalleresNavItems,
 * TALLERES_NAV_ITEMS table invariants, resolveTalleresNavViewItems).
 * Hook tests live in a separate file using @jest-environment node.
 *
 * T10 (odd/tasks/talleres-consolidar-pantallas.md) — rewritten. Every
 * role-prefixed OLD item (Coordinación, Dirección, the líder's own Mis
 * Grupos/Próximas Sesiones, the admin wizard, the admin-keyed global
 * inscripciones view) is deleted along with its old screen; the table
 * now holds only the 5 items backing the approved ~12-route tree:
 * talleres_participante_explorar, talleres_participante_mi_recorrido,
 * talleres_pendientes, talleres_reportes, talleres_temporadas.
 *
 * R3l (odd/tasks/talleres-rediseno.md, L11) — Temporadas is hidden from
 * Talleres: talleres_temporadas is no longer a nav item (its route
 * redirects to the catálogo; the data and actions stay).
 *
 * fix/talleres-nav-catalogo — T10 also dropped the entry pointing at
 * the catalog itself, /talleres (T2), leaving it reachable only by
 * typing the URL. `talleres_catalogo` restores it as the first item,
 * open to any authenticated user, grouped under P alongside it.
 */

import {
  TALLERES_NAV_ITEMS,
  getTalleresNavItems,
  type TalleresNavItemId,
} from '@/lib/platform/talleres/route-access'
import {
  groupTalleresNavItems,
} from '@/lib/platform/talleres/navigation'
import {
  resolveTalleresNavViewItems,
} from '@/components/ui/platform-talleres-navigation-view-items'

// ─── getTalleresNavItems — capability filter ──────────────────────────────

describe('getTalleresNavItems — capability filter', () => {
  it('user with no capabilities sees only the 3 P items (odd/tasks/talleres-autoinscripcion.md, criterion 7)', () => {
    // The participant items (Catálogo / Explorar / Mi Recorrido) are open
    // to ANY authenticated member — a member joins with zero talleres
    // capabilities and self-enrolling is how they become a participant.
    // fix/talleres-nav-catalogo — Catálogo (/talleres) restores the entry
    // T10 dropped for the T2 screen.
    const items = getTalleresNavItems([], { isEnabled: true })
    expect(items.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
    ])
  })

  it('metrics.read holder sees P (always) + talleres_pendientes (T6) + talleres_reportes (T7)', () => {
    // Both are keyed to metrics.read: the one capability BOTH coordinador
    // and director are auto-granted, so one nav item (one href -> one
    // requiredCapability) can gate a page meant for either role.
    const items = getTalleresNavItems(
      ['talleres_crecimiento.metrics.read'],
      { isEnabled: true },
    )
    expect(items.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
      'talleres_pendientes',
      'talleres_reportes',
    ])
  })

  it('R3l — director.read holder sees only the 3 P items: no Temporadas entry', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.director.read'],
      { isEnabled: true },
    )
    expect(items.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
    ])
    expect(items.map((i) => i.label)).not.toContain('Temporadas')
    expect(items.map((i) => i.href)).not.toContain('/talleres/temporadas')
  })

  it('admin.manage alone sees only the 3 P items — no admin-only item exists anymore (the abstracto wizard is deleted)', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.admin.manage'],
      { isEnabled: true },
    )
    expect(items.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
    ])
  })

  it('coordinator.read alone sees only the 3 P items — every old Coordinación item is deleted', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.coordinator.read'],
      { isEnabled: true },
    )
    expect(items.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
    ])
  })

  it('lead.read alone sees only the 3 P items — Mis Grupos/Próximas Sesiones are deleted (their content lives in the /talleres catalog now)', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.lead.read'],
      { isEnabled: true },
    )
    expect(items.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
    ])
  })

  it('director.read + metrics.read sees the full union: P + pendientes + reportes (R3l: no temporadas)', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.director.read', 'talleres_crecimiento.metrics.read'],
      { isEnabled: true },
    )
    expect(items.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
      'talleres_pendientes',
      'talleres_reportes',
    ])
  })

  it('canonical order is preserved (matches TALLERES_NAV_ITEMS order)', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.director.read', 'talleres_crecimiento.metrics.read'],
      { isEnabled: true },
    )
    const orderInTable = TALLERES_NAV_ITEMS.map((i) => i.id)
    const returnedOrder = items.map((i) => i.id)
    let cursor = 0
    for (const id of returnedOrder) {
      while (cursor < orderInTable.length && orderInTable[cursor] !== id) cursor++
      expect(cursor).toBeLessThan(orderInTable.length)
      cursor++
    }
  })
})

describe('getTalleresNavItems — kill switch', () => {
  it('returns empty array when feature flag is off, regardless of caps', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.director.read'],
      { isEnabled: false },
    )
    expect(items).toEqual([])
  })

  it('returns empty array when the flag is off even with zero capabilities (P items stay hidden too)', () => {
    const items = getTalleresNavItems([], { isEnabled: false })
    expect(items).toEqual([])
  })
})

// T11 (odd/tasks/talleres-configuracion-del-taller.md, flow audit) —
// "Mis grupos" is data-gated (≥1 grupo as líder/voluntario), never by
// capability alone (a real líder can hold zero talleres capabilities).
describe('getTalleresNavItems — talleres_mis_grupos (T11)', () => {
  it('is absent by default (hasMisGrupos omitted), even with zero capabilities', () => {
    const items = getTalleresNavItems([], { isEnabled: true })
    expect(items.map((i) => i.id)).not.toContain('talleres_mis_grupos')
  })

  it('is absent when hasMisGrupos is explicitly false, even for a director', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.director.read', 'talleres_crecimiento.metrics.read'],
      { isEnabled: true, hasMisGrupos: false },
    )
    expect(items.map((i) => i.id)).not.toContain('talleres_mis_grupos')
  })

  it('appears when hasMisGrupos is true, even with zero capabilities', () => {
    const items = getTalleresNavItems([], { isEnabled: true, hasMisGrupos: true })
    expect(items.map((i) => i.id)).toContain('talleres_mis_grupos')
    const item = items.find((i) => i.id === 'talleres_mis_grupos')
    expect(item?.href).toBe('/talleres#mis-grupos-heading')
  })
})

// ─── groupTalleresNavItems — role grouping ────────────────────────────────

describe('groupTalleresNavItems — role grouping', () => {
  it('omits groups with zero items', () => {
    const items = getTalleresNavItems([], { isEnabled: true })
    const groups = groupTalleresNavItems(items)
    expect(groups.length).toBe(1)
    expect(groups[0]?.id).toBe('P')
    expect(groups[0]?.title).toBe('Para Mí')
  })

  it('T6 — groups talleres_pendientes under its own "Pendientes" bucket (never dropped for lacking a P/D prefix)', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.metrics.read'],
      { isEnabled: true },
    )
    const groups = groupTalleresNavItems(items)
    const byId = Object.fromEntries(groups.map((g) => [g.id, g]))
    expect(byId['B']?.title).toBe('Pendientes')
    expect(byId['B']?.items.map((i) => i.id)).toEqual(['talleres_pendientes'])
  })

  it('T7 — groups talleres_reportes under its own "Reportes" bucket, separate from Pendientes', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.metrics.read'],
      { isEnabled: true },
    )
    const groups = groupTalleresNavItems(items)
    const byId = Object.fromEntries(groups.map((g) => [g.id, g]))
    expect(byId['R']?.title).toBe('Reportes')
    expect(byId['R']?.items.map((i) => i.id)).toEqual(['talleres_reportes'])
    expect(byId['B']?.items.map((i) => i.id)).toEqual(['talleres_pendientes'])
  })

  it('R3l — a director gets no "Dirección" group: Temporadas, its only item, is hidden', () => {
    const items = getTalleresNavItems(
      ['talleres_crecimiento.director.read'],
      { isEnabled: true },
    )
    const groups = groupTalleresNavItems(items)
    expect(groups.map((g) => g.id)).toEqual(['P'])
  })

  it('T10: L, C, A groups never appear when hasMisGrupos is not set — no other surviving item maps to them', () => {
    const items = getTalleresNavItems(
      [
        'talleres_crecimiento.lead.read',
        'talleres_crecimiento.coordinator.read',
        'talleres_crecimiento.director.read',
        'talleres_crecimiento.metrics.read',
        'talleres_crecimiento.admin.manage',
      ],
      { isEnabled: true },
    )
    const groups = groupTalleresNavItems(items)
    const groupIds = groups.map((g) => g.id)
    expect(groupIds).not.toContain('L')
    expect(groupIds).not.toContain('C')
    expect(groupIds).not.toContain('A')
    // R3l — no D either: Temporadas, its only item, is hidden.
    expect(groupIds.sort()).toEqual(['B', 'P', 'R'].sort())
  })

  it('T11: the L "Como Líder" bucket appears when hasMisGrupos is true, holding only talleres_mis_grupos', () => {
    const items = getTalleresNavItems([], { isEnabled: true, hasMisGrupos: true })
    const groups = groupTalleresNavItems(items)
    const byId = Object.fromEntries(groups.map((g) => [g.id, g]))
    expect(byId['L']?.title).toBe('Como Líder')
    expect(byId['L']?.items.map((i) => i.id)).toEqual(['talleres_mis_grupos'])
  })

  it('preserves canonical order within the P group, catalog first (fix/talleres-nav-catalogo)', () => {
    const items = getTalleresNavItems([], { isEnabled: true })
    const groups = groupTalleresNavItems(items)
    const pGroup = groups.find((g) => g.id === 'P')
    expect(pGroup?.items.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
    ])
  })
})

// ─── Resolver (SSR / RSC variant) ──────────────────────────────────────────

describe('resolveTalleresNavViewItems — SSR / RSC variant', () => {
  it('returns grouped items synchronously when flag is on', () => {
    const groups = resolveTalleresNavViewItems({
      sessionCapabilities: [],
      isEnabled: true,
    })
    expect(groups.length).toBe(1)
    expect(groups[0]?.id).toBe('P')
  })

  it('returns empty when flag is off (kill switch wins)', () => {
    const groups = resolveTalleresNavViewItems({
      sessionCapabilities: ['talleres_crecimiento.director.read'],
      isEnabled: false,
    })
    expect(groups).toEqual([])
  })
})

// ─── Table invariants ─────────────────────────────────────────────────────

describe('TALLERES_NAV_ITEMS — table invariants', () => {
  it('holds exactly the 6 items backing the approved route tree (T10 + fix/talleres-nav-catalogo + T11 mis grupos; R3l hides Temporadas)', () => {
    expect(TALLERES_NAV_ITEMS.map((i) => i.id)).toEqual([
      'talleres_catalogo',
      'talleres_participante_explorar',
      'talleres_participante_mi_recorrido',
      'talleres_pendientes',
      'talleres_reportes',
      'talleres_mis_grupos',
    ])
    expect(TALLERES_NAV_ITEMS.some((i) => i.href.startsWith('/talleres/temporadas'))).toBe(false)
  })

  it('every item id is unique', () => {
    const ids = TALLERES_NAV_ITEMS.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('every non-participant item requires a valid talleres_crecimiento capability', () => {
    const capPattern = /^talleres_crecimiento\.[a-z._]+$/
    for (const item of TALLERES_NAV_ITEMS) {
      if (item.requiredCapability === null) continue
      expect(item.requiredCapability).toMatch(capPattern)
    }
  })

  it('every P (participante) item has requiredCapability: null (any authenticated member — criterion 7)', () => {
    const participantItems = TALLERES_NAV_ITEMS.filter((i) =>
      i.id.startsWith('talleres_participante_'),
    )
    expect(participantItems.length).toBe(2)
    for (const item of participantItems) {
      expect(item.requiredCapability).toBeNull()
    }
  })

  it('no non-participant item has requiredCapability: null, except the catalog and talleres_mis_grupos', () => {
    for (const item of TALLERES_NAV_ITEMS) {
      if (item.id.startsWith('talleres_participante_')) continue
      // fix/talleres-nav-catalogo — talleres_catalogo is also open to any
      // authenticated user (T2's own decision), same as the participante
      // items, despite not sharing their id prefix.
      if (item.id === 'talleres_catalogo') continue
      // T11 — talleres_mis_grupos's `requiredCapability: null` is a
      // placeholder: getTalleresNavItems never reaches the null-means-
      // "open to anyone" branch for it, it is filtered by `hasMisGrupos`
      // instead (a real líder can hold zero capabilities, so this can
      // never be a capability string).
      if (item.id === 'talleres_mis_grupos') continue
      expect(item.requiredCapability).not.toBeNull()
    }
  })

  it('every href is /talleres (the catalog), starts with /talleres/, is an in-page anchor on /talleres or is the Talleres section of Pendientes (talleres-rol T5) — no /admin/talleres/... item survives T10', () => {
    for (const item of TALLERES_NAV_ITEMS) {
      expect(
        item.href === '/talleres' ||
          item.href.startsWith('/talleres/') ||
          item.href.startsWith('/talleres#') ||
          item.href === '/pendientes/talleres',
      ).toBe(true)
    }
  })

  it('every TalleresNavItemId is mapped to a role group', () => {
    const allIds = new Set<TalleresNavItemId>(
      TALLERES_NAV_ITEMS.map((i) => i.id) as TalleresNavItemId[],
    )
    expect(allIds.size).toBe(TALLERES_NAV_ITEMS.length)
    // T6/T7/T8 — talleres_pendientes, talleres_reportes and
    // talleres_temporadas are exact-id exceptions (see groupIdForItemId
    // in navigation.ts): none of them belongs to a single role-prefixed
    // bucket by id shape, only by meaning. fix/talleres-nav-catalogo adds
    // talleres_catalogo for the same reason — it groups under P by
    // meaning (the module's home), not by the `talleres_participante_`
    // id prefix.
    const exactIdExceptions = new Set<TalleresNavItemId>([
      'talleres_catalogo',
      'talleres_pendientes',
      'talleres_reportes',
      // T11 — talleres_mis_grupos groups under L by meaning (the líder's
      // own shortcut), not by an id prefix, same reasoning as the three above.
      'talleres_mis_grupos',
    ])
    for (const id of allIds) {
      const matches = id.startsWith('talleres_participante_') || exactIdExceptions.has(id)
      expect(matches).toBe(true)
    }
  })
})

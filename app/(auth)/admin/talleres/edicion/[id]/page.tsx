/**
 * T10 (odd/tasks/talleres-consolidar-pantallas.md) — REQUIERE_PUENTE
 * bridge, replacing this route's old read-only projection screen
 * (cohorte, período general, inscripciones, certificados, transition
 * actions). `/talleres/[taller]/[edicion]` (T4) is its replacement; this
 * page's only job now is resolving the edición id to that new path and
 * redirecting there — no lookup a static next.config.mjs redirect could
 * do, since the old URL never carried the taller slug the new tree
 * threads into the path (rutas.ts's REQUIERE_PUENTE).
 *
 * `./actions.ts` (openExistingEdicionAction) stays alive:
 * `components/talleres/open-edicion-button.tsx` still imports it
 * directly, and that component is used by the NEW
 * `/talleres/[taller]/[edicion]` page too. Its sibling
 * closeExistingEdicionAction was removed in T4 (odd/tasks/talleres-
 * temporadas-y-ediciones.md) — see that file's own header.
 */

import { redirect } from 'next/navigation'

import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { isTalleresEnabled } from '@/lib/platform/talleres/flags'
import { resolveEdicionBridge } from '@/lib/platform/talleres/bridges'
import { rutaCatalogo } from '@/lib/platform/talleres/rutas'

interface RouteContext {
  readonly params: Promise<{ readonly id: string }>
}

export default async function EdicionBridgePage(ctx: RouteContext) {
  // Open to any session (the registry's RUTAS_ABIERTAS).
  await exigirAcceso('/admin/talleres/edicion/[id]')
  const { id } = await ctx.params

  if (isTalleresEnabled()) {
    const supabase = await createSupabaseServerClient()
    const destino = await resolveEdicionBridge(supabase, id)
    if (destino) redirect(destino)
  }

  // Not found, RLS-denied, or the flag is off — never a 404 (acceptance
  // criterion 1): fall back to the catalog, which itself renders the
  // disabled-module card when the flag is off.
  redirect(rutaCatalogo())
}

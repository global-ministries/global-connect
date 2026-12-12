/**
 * Who gets the copiloto and what stays in «Lo tuyo» (odd/tasks/copiloto.md
 * T4, T5; S1, S2, S4, S5; L7, L9, L12). Pure: from the facts and the
 * sections decidirSecciones already chose.
 *
 * Admin and pastor get the whole church; the director general (his
 * director_general_segmentos, the fact the home already reads) his segmentos;
 * a director of a dirección (direcciones: their director servicio on a line-1
 * root or an área of Experiencia) the copiloto of that dirección, line 1
 * first when they direct two (ORDEN_DIRECCIONES). Anyone else: null, the
 * home is unchanged. Who already had a copiloto keeps it.
 *
 * «Lo tuyo» is the person's home without what the copiloto shows, so nothing
 * repeats and nothing is lost:
 * - «Para responder» keeps only the items the copiloto does not cover for
 *   the scope (PENDIENTES_DEL_COPILOTO, PENDIENTES_DE_LA_DIRECCION). With
 *   «Mis servicios» a service to confirm goes up as «Te toca responder»
 *   (teTocaResponder) and its «Confirmar tus servicios» row leaves; without
 *   it the row stays. «Mis servicios» stays for Próximos and the equipo.
 * - While the copiloto's «En vivo» shows (enVivo; the pastor's, Experiencia's
 *   and Niños'), «Niños hoy» of operación or coordinación keeps its entry
 *   points without the totals «En vivo» already shows (sinConteosEnVivo); a
 *   líder de salón keeps his salón.
 * - The director general's segmentos and every «1 a 1 atrasados» are in the
 *   copiloto (his Grupos de Vida, «Líderes atrasados con sus 1 a 1»). A
 *   director keeps their área in «A tu cargo» (its Próximo Paso list is where
 *   «Marcar Próximo Paso» leads).
 */
import { enVivo, PENDIENTES_DEL_COPILOTO, type EnVivo } from '@/lib/copiloto/atencion'
import { PENDIENTES_DE_LA_DIRECCION } from '@/lib/copiloto/atencion-direccion'
import type { AlcanceCopiloto } from '@/lib/copiloto/datos'

import type { SeccionInicio, TipoPendiente } from './decidir-secciones'
import type { Direccion, HechosInicio } from './hechos'

type Comun = {
  /** DPS services waiting for an answer, shown on top as «Te toca responder»; 0 for none. */
  readonly teTocaResponder: number
  /** The copiloto's «En vivo»: null when its scope has none or no turno is live; the same decision as sinConteosEnVivo. */
  readonly enVivo: EnVivo | null
  readonly loTuyo: SeccionInicio[]
}

export type DecisionCopiloto = Comun & ({ readonly alcance: AlcanceCopiloto } | { readonly alcance: 'direccion'; readonly direccion: Direccion })

/** Line 1 first (Experiencia, Conexión, Grupos de Vida), then the direcciones under Experiencia. */
export const ORDEN_DIRECCIONES: readonly Direccion[] = ['experiencia', 'conexion', 'grupos-vida', 'ninos', 'dps', 'estudiantes']

/** The direcciones whose copiloto shows «En vivo» (06, 07, 10, 11). */
const DIRECCIONES_EN_VIVO: readonly Direccion[] = ['experiencia', 'ninos', 'estudiantes']

function quien(h: HechosInicio): { alcance: AlcanceCopiloto } | { alcance: 'direccion'; direccion: Direccion } | null {
  if (h.esAdminOPastor) return { alcance: 'iglesia' }
  if (h.segmentosDirigidos.length > 0) return { alcance: 'director-general' }
  const direccion = ORDEN_DIRECCIONES.find((d) => h.direcciones.includes(d))
  return direccion ? { alcance: 'direccion', direccion } : null
}

export function decidirCopiloto(h: HechosInicio, secciones: readonly SeccionInicio[]): DecisionCopiloto | null {
  const decision = quien(h)
  if (!decision) return null
  const teTocaResponder = secciones.find((s) => s.id === 'mis-servicios')?.porConfirmar ?? 0
  const delCopiloto: readonly TipoPendiente[] = decision.alcance === 'direccion' ? PENDIENTES_DE_LA_DIRECCION[decision.direccion] : PENDIENTES_DEL_COPILOTO[decision.alcance]
  const cubiertos = new Set<string>([...delCopiloto, ...(teTocaResponder > 0 ? ['servicios-por-confirmar'] : [])])
  const muestraEnVivo = decision.alcance === 'direccion' ? DIRECCIONES_EN_VIVO.includes(decision.direccion) : decision.alcance === 'iglesia'
  const vivo = muestraEnVivo ? enVivo(h) : null

  const loTuyo = secciones.flatMap((s): SeccionInicio[] => {
    switch (s.id) {
      case 'para-responder': {
        const items = s.items.filter((i) => !cubiertos.has(i.tipo))
        return items.length > 0 ? [{ ...s, items }] : []
      }
      case 'ninos-hoy':
        return vivo && s.salones.length === 0 ? [{ ...s, sinConteosEnVivo: true }] : [s]
      case 'a-cargo': {
        const cargos = decision.alcance === 'director-general' ? s.cargos.filter((c) => c.tipo !== 'segmento') : s.cargos
        return cargos.length > 0 ? [{ ...s, cargos }] : []
      }
      case 'uno-a-uno-atrasados':
        return []
      default:
        return [s]
    }
  })
  return { ...decision, teTocaResponder, enVivo: vivo, loTuyo }
}

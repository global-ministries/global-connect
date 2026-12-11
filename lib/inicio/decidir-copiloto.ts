/**
 * Who gets the copiloto and what stays in «Lo tuyo» (odd/tasks/copiloto.md
 * T4; S1, S2, S5; L9, L12). Pure: from the facts and the sections
 * decidirSecciones already chose.
 *
 * Admin and pastor get the whole church; the director general (his
 * director_general_segmentos, the fact the home already reads) his segmentos.
 * Anyone else: null, the home is unchanged.
 *
 * «Lo tuyo» is the person's home without what the copiloto shows, so nothing
 * repeats and nothing is lost:
 * - «Para responder» keeps only the items the copiloto does not cover for
 *   the scope (PENDIENTES_DEL_COPILOTO). With «Mis servicios» a service to
 *   confirm goes up as «Te toca responder» (teTocaResponder) and its
 *   «Confirmar tus servicios» row leaves; without it the row stays.
 *   «Mis servicios» stays for Próximos and the equipo.
 * - While the copiloto's «En vivo» shows (enVivo), the pastor's «Niños hoy»
 *   of operación or coordinación keeps its entry points without the totals
 *   «En vivo» already shows (sinConteosEnVivo); a líder de salón keeps his
 *   salón.
 * - The director general's segmentos and every «1 a 1 atrasados» are in the
 *   copiloto (his Grupos de Vida, «Líderes atrasados con sus 1 a 1»).
 */
import { enVivo, PENDIENTES_DEL_COPILOTO } from '@/lib/copiloto/atencion'
import type { AlcanceCopiloto } from '@/lib/copiloto/datos'

import type { SeccionInicio } from './decidir-secciones'
import type { HechosInicio } from './hechos'

export type DecisionCopiloto = {
  readonly alcance: AlcanceCopiloto
  /** DPS services waiting for an answer, shown on top as «Te toca responder»; 0 for none. */
  readonly teTocaResponder: number
  readonly loTuyo: SeccionInicio[]
}

export function decidirCopiloto(h: HechosInicio, secciones: readonly SeccionInicio[]): DecisionCopiloto | null {
  const alcance: AlcanceCopiloto | null = h.esAdminOPastor ? 'iglesia' : h.segmentosDirigidos.length > 0 ? 'director-general' : null
  if (!alcance) return null
  const teTocaResponder = secciones.find((s) => s.id === 'mis-servicios')?.porConfirmar ?? 0
  const cubiertos = new Set<string>([...PENDIENTES_DEL_COPILOTO[alcance], ...(teTocaResponder > 0 ? ['servicios-por-confirmar'] : [])])
  const conEnVivo = alcance === 'iglesia' && enVivo(h) !== null

  const loTuyo = secciones.flatMap((s): SeccionInicio[] => {
    switch (s.id) {
      case 'para-responder': {
        const items = s.items.filter((i) => !cubiertos.has(i.tipo))
        return items.length > 0 ? [{ ...s, items }] : []
      }
      case 'ninos-hoy':
        return conEnVivo && s.salones.length === 0 ? [{ ...s, sinConteosEnVivo: true }] : [s]
      case 'a-cargo': {
        const cargos = alcance === 'director-general' ? s.cargos.filter((c) => c.tipo !== 'segmento') : s.cargos
        return cargos.length > 0 ? [{ ...s, cargos }] : []
      }
      case 'uno-a-uno-atrasados':
        return []
      default:
        return [s]
    }
  })
  return { alcance, teTocaResponder, loTuyo }
}

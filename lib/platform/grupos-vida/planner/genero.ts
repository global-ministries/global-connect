/**
 * Planner — who is in a group whose segment is not for their gender
 * (odd/tasks/recesos-y-temporadas.md, T5; S5 «Avisar y listar para
 * corregir», S7). The segment's gender comes from segmentos.genero (read by
 * datos.ts onto planner_temporadas().segmentos), the person's from
 * planner_banco.genero; the rule is lib/grupos-vida/genero/genero.ts. The
 * single source for the board warning (avisos.ts) and the closing diagnosis
 * (diagnostico.ts). A warning, never a blocker.
 *
 * Pure: no Supabase, no React.
 */
import { generoNoCoincide, motivoNoCoincide, type GeneroSegmento } from '@/lib/grupos-vida/genero/genero'

import { personasDelGrupo } from './grupo'
import { nombrePersona } from './textos'
import type { GrupoTablero, PersonaBanco, SegmentoPlanner } from './tipos'

export interface FueraDeGenero {
  readonly usuarioId: string
  readonly persona: string
  readonly grupoId: string
  readonly grupo: string
  readonly segmento: string
  /** "Juan Pérez es hombre y Mujeres +36 es para mujeres". */
  readonly motivo: string
}

/** Segment id → gender, for the segments whose gender is known. */
export const generosDeSegmentos = (segmentos: readonly SegmentoPlanner[]): ReadonlyMap<string, GeneroSegmento> =>
  new Map(segmentos.flatMap((s): [string, GeneroSegmento][] => (s.genero ? [[s.id, s.genero]] : [])))

/** Everyone in `grupos` whose bank gender does not match the gender of their group's segment, group by group. */
export function personasFueraDeGenero(
  grupos: readonly GrupoTablero[],
  fichas: ReadonlyMap<string, Pick<PersonaBanco, 'genero'>>,
  generos: ReadonlyMap<string, GeneroSegmento>,
): FueraDeGenero[] {
  return grupos.flatMap((grupo) => {
    const generoSegmento = generos.get(grupo.segmento_id)
    if (!generoSegmento) return []
    return personasDelGrupo(grupo).flatMap((p) => {
      const genero = fichas.get(p.usuario_id)?.genero
      if (!genero || !generoNoCoincide(generoSegmento, genero)) return []
      const persona = nombrePersona(p)
      return [
        {
          usuarioId: p.usuario_id,
          persona,
          grupoId: grupo.grupo_id,
          grupo: grupo.nombre,
          segmento: grupo.segmento_nombre,
          motivo: motivoNoCoincide(persona, genero, grupo.segmento_nombre, generoSegmento),
        },
      ]
    })
  })
}

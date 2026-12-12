/**
 * Género por segmento (odd/tasks/recesos-y-temporadas.md, T5; S5 «Avisar y
 * listar para corregir», S7). segmentos.genero (migration
 * 20261208500000_segmentos_genero.sql) says who a segment's groups are for;
 * a person does not match when a man is in a segment for women or a woman in
 * a segment for men. «Otro», no gender and mixto segments never do — the
 * same rule as gdv_genero_no_coincide(). It is a warning, never a blocker.
 *
 * Pure: no Supabase, no React.
 */

export const GENEROS_SEGMENTO = ['mujeres', 'hombres', 'mixto'] as const
export type GeneroSegmento = (typeof GENEROS_SEGMENTO)[number]

export const ETIQUETA_GENERO_SEGMENTO: Readonly<Record<GeneroSegmento, string>> = {
  mujeres: 'Mujeres',
  hombres: 'Hombres',
  mixto: 'Mixto',
}

export const leerGeneroSegmento = (valor: unknown): GeneroSegmento | null =>
  GENEROS_SEGMENTO.find((genero) => genero === valor) ?? null

/** usuarios.genero (enum_genero as text) that does not belong in each segment gender. */
const NO_CORRESPONDE: Readonly<Record<GeneroSegmento, string | null>> = {
  mujeres: 'Masculino',
  hombres: 'Femenino',
  mixto: null,
}

/** Whether a person of `persona` (usuarios.genero) does not match a segment of `segmento`. */
export function generoNoCoincide(segmento: GeneroSegmento | null | undefined, persona: string | null | undefined): boolean {
  if (!segmento || !persona) return false
  return NO_CORRESPONDE[segmento] === persona
}

const QUIEN: Readonly<Record<string, string>> = { Masculino: 'hombre', Femenino: 'mujer' }

/** "Juan Pérez es hombre y Mujeres +36 es para mujeres". */
export const motivoNoCoincide = (persona: string, generoPersona: string, segmento: string, generoSegmento: GeneroSegmento): string =>
  `${persona} es ${QUIEN[generoPersona] ?? generoPersona.toLowerCase()} y ${segmento} es para ${generoSegmento}`

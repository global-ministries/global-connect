/**
 * Género por segmento (odd/tasks/recesos-y-temporadas.md, T5; S5 «Avisar y
 * listar para corregir», S7): a segment is for mujeres, hombres or mixto; a
 * man in a segment for women, or a woman in a segment for men, does not
 * match. «Otro», no gender and mixto segments never do. Nothing blocks.
 */
import {
  ETIQUETA_GENERO_SEGMENTO,
  GENEROS_SEGMENTO,
  generoNoCoincide,
  leerGeneroSegmento,
  motivoNoCoincide,
} from '@/lib/grupos-vida/genero/genero'

describe('leerGeneroSegmento', () => {
  it.each(GENEROS_SEGMENTO)('reads %s', (genero) => {
    expect(leerGeneroSegmento(genero)).toBe(genero)
  })

  it.each(['Mujeres', 'otro', '', null, undefined, 1])('anything else (%p) is null', (valor) => {
    expect(leerGeneroSegmento(valor)).toBeNull()
  })

  it('labels each one', () => {
    expect(ETIQUETA_GENERO_SEGMENTO).toEqual({ mujeres: 'Mujeres', hombres: 'Hombres', mixto: 'Mixto' })
  })
})

describe('generoNoCoincide', () => {
  it('a man in a segment for women, a woman in a segment for men', () => {
    expect(generoNoCoincide('mujeres', 'Masculino')).toBe(true)
    expect(generoNoCoincide('hombres', 'Femenino')).toBe(true)
  })

  it.each([
    ['mujeres', 'Femenino'],
    ['hombres', 'Masculino'],
    ['mujeres', 'Otro'],
    ['hombres', 'Otro'],
    ['mujeres', null],
    ['mixto', 'Masculino'],
    ['mixto', 'Femenino'],
    [null, 'Masculino'],
    [undefined, 'Femenino'],
  ] as const)('%p with %p matches', (segmento, persona) => {
    expect(generoNoCoincide(segmento, persona)).toBe(false)
  })
})

describe('motivoNoCoincide', () => {
  it('says who and which segment', () => {
    expect(motivoNoCoincide('Juan Pérez', 'Masculino', 'Mujeres +36', 'mujeres')).toBe('Juan Pérez es hombre y Mujeres +36 es para mujeres')
    expect(motivoNoCoincide('Ana Gil', 'Femenino', 'Hombres', 'hombres')).toBe('Ana Gil es mujer y Hombres es para hombres')
  })
})

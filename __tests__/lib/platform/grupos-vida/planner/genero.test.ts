/**
 * Planner — género por segmento (odd/tasks/recesos-y-temporadas.md, T5; S5
 * «Avisar y listar para corregir», S7 "en grupos de mujeres aparecian
 * hombres"): a person placed in a group whose segment is not for their
 * gender is a warning (genero_no_coincide) on the group and on the person,
 * never a blocker; the closing diagnosis lists them.
 */
import { calcularAvisos, type Aviso, type SegmentoPlanner } from '@/lib/platform/grupos-vida/planner'
import { diagnosticarCierre } from '@/lib/platform/grupos-vida/planner/diagnostico'
import { LOCALIDADES, bancoDe, enGrupo, grupo, grupoCompleto, persona } from '@/lib/platform/grupos-vida/planner/__fixtures__/planner'

const SEGMENTOS: SegmentoPlanner[] = [
  { id: 'seg-muj', nombre: 'Mujeres +36', genero: 'mujeres' },
  { id: 'seg-hom', nombre: 'Hombres', genero: 'hombres' },
  { id: 'seg-mat', nombre: 'Matrimonios', genero: 'mixto' },
]

const mujeres = grupoCompleto({ grupo_id: 'g-muj', nombre: 'Mujeres +36 - 1', segmento_id: 'seg-muj', segmento_nombre: 'Mujeres +36' })
const hombres = grupoCompleto({ grupo_id: 'g-hom', nombre: 'Hombres - 1', segmento_id: 'seg-hom', segmento_nombre: 'Hombres' })
const mixto = grupoCompleto({ grupo_id: 'g-mat', segmento_id: 'seg-mat' })

/** The bank of the groups with these genders (everyone else Femenino in Mujeres, Masculino in Hombres). */
const banco = (generos: Record<string, string | null>) => {
  const base = bancoDe([mujeres, hombres, mixto])
  return base.map((p) => {
    const propio = p.grupo_actual_id === 'g-muj' ? 'Femenino' : p.grupo_actual_id === 'g-hom' ? 'Masculino' : 'Otro'
    return { ...p, genero: p.usuario_id in generos ? generos[p.usuario_id] : propio }
  })
}

const deGenero = (avisos: Aviso[]): Aviso[] => avisos.filter((a) => a.tipo === 'genero_no_coincide')

describe('genero_no_coincide (planner warning)', () => {
  it('warns on a man in a group for women, with the group and the person', () => {
    // m1 is in Mujeres (the fixture gives the same ids to every group: keep one group here).
    const avisos = calcularAvisos({ grupos: [mujeres], banco: bancoDe([mujeres]).map((p) => ({ ...p, genero: p.usuario_id === 'm1' ? 'Masculino' : 'Femenino' })), localidades: LOCALIDADES, segmentos: SEGMENTOS })
    expect(deGenero(avisos)).toEqual([
      { tipo: 'genero_no_coincide', grupoIds: ['g-muj'], personaIds: ['m1'], mensaje: 'm1 Pérez es hombre y Mujeres +36 es para mujeres' },
    ])
  })

  it('warns on a woman leading a group for men', () => {
    const avisos = calcularAvisos({ grupos: [hombres], banco: bancoDe([hombres]).map((p) => ({ ...p, genero: p.usuario_id === 'l1' ? 'Femenino' : 'Masculino' })), localidades: LOCALIDADES, segmentos: SEGMENTOS })
    expect(deGenero(avisos).map((a) => [a.grupoIds, a.personaIds, a.mensaje])).toEqual([[['g-hom'], ['l1'], 'l1 Pérez es mujer y Hombres es para hombres']])
  })

  it('never warns on Otro, no gender, a mixto segment or a segment without gender', () => {
    const otros = (genero: string | null) => bancoDe([mujeres]).map((p) => ({ ...p, genero }))
    expect(deGenero(calcularAvisos({ grupos: [mujeres], banco: otros('Otro'), localidades: LOCALIDADES, segmentos: SEGMENTOS }))).toEqual([])
    expect(deGenero(calcularAvisos({ grupos: [mujeres], banco: otros(null), localidades: LOCALIDADES, segmentos: SEGMENTOS }))).toEqual([])
    const enMixto = bancoDe([mixto]).map((p) => ({ ...p, genero: 'Masculino' }))
    expect(deGenero(calcularAvisos({ grupos: [mixto], banco: enMixto, localidades: LOCALIDADES, segmentos: SEGMENTOS }))).toEqual([])
    const sinGenero = bancoDe([mujeres]).map((p) => ({ ...p, genero: 'Masculino' }))
    expect(deGenero(calcularAvisos({ grupos: [mujeres], banco: sinGenero, localidades: LOCALIDADES, segmentos: [{ id: 'seg-muj', nombre: 'Mujeres +36' }] }))).toEqual([])
    expect(deGenero(calcularAvisos({ grupos: [mujeres], banco: sinGenero, localidades: LOCALIDADES }))).toEqual([])
  })

  it('warns on every role, one warning per person', () => {
    const g = grupo({ grupo_id: 'g-muj', segmento_id: 'seg-muj', segmento_nombre: 'Mujeres +36', lideres: [enGrupo('l1')], aprendices: [enGrupo('a1')], miembros: [enGrupo('m1')] })
    const avisos = calcularAvisos({ grupos: [g], banco: bancoDe([g]).map((p) => ({ ...p, genero: 'Masculino' })), localidades: LOCALIDADES, segmentos: SEGMENTOS })
    expect(deGenero(avisos).map((a) => a.personaIds)).toEqual([['l1'], ['a1'], ['m1']])
  })

  it('leaves out a cancelled group, as the closing diagnosis does', () => {
    const cancelado = { ...mujeres, estado_ciclo: 'cancelado' }
    const enCancelado = bancoDe([cancelado]).map((p) => ({ ...p, genero: 'Masculino' }))
    expect(deGenero(calcularAvisos({ grupos: [cancelado], banco: enCancelado, localidades: LOCALIDADES, segmentos: SEGMENTOS }))).toEqual([])
  })

  it('does not change the other warnings', () => {
    const sin = calcularAvisos({ grupos: [mujeres, hombres, mixto], banco: banco({}), localidades: LOCALIDADES, segmentos: SEGMENTOS })
    expect(deGenero(sin)).toEqual([])
    const sinSegmentos = calcularAvisos({ grupos: [mujeres, hombres, mixto], banco: banco({}), localidades: LOCALIDADES })
    expect(sin).toEqual(sinSegmentos)
  })
})

describe('diagnosticarCierre: fueraDeGenero', () => {
  const generos = new Map([
    ['seg-muj', 'mujeres' as const],
    ['seg-hom', 'hombres' as const],
    ['seg-mat', 'mixto' as const],
  ])
  const muj = grupo({ grupo_id: 'g1', nombre: 'Mujeres +36 - 1', segmento_id: 'seg-muj', segmento_nombre: 'Mujeres +36', lideres: [enGrupo('l1')], miembros: [enGrupo('juan'), enGrupo('ana')] })
  const hom = grupo({ grupo_id: 'g2', nombre: 'Hombres - 1', segmento_id: 'seg-hom', segmento_nombre: 'Hombres', lideres: [enGrupo('l2')], miembros: [enGrupo('rosa')] })
  const cancelado = grupo({ grupo_id: 'g3', nombre: 'Cancelado', segmento_id: 'seg-muj', segmento_nombre: 'Mujeres +36', estado_ciclo: 'cancelado', miembros: [enGrupo('pedro')] })
  const fichas = [
    persona({ usuario_id: 'l1', genero: 'Femenino' }),
    persona({ usuario_id: 'juan', genero: 'Masculino' }),
    persona({ usuario_id: 'ana', genero: 'Femenino' }),
    persona({ usuario_id: 'l2', genero: 'Masculino' }),
    persona({ usuario_id: 'rosa', genero: 'Femenino' }),
    persona({ usuario_id: 'pedro', genero: 'Masculino' }),
  ]

  it('lists who is in a group whose segment is not for their gender, without the cancelled groups', () => {
    expect(diagnosticarCierre([muj, hom, cancelado], fichas, generos).fueraDeGenero).toEqual([
      { usuarioId: 'juan', persona: 'juan Pérez', grupoId: 'g1', grupo: 'Mujeres +36 - 1', segmento: 'Mujeres +36', motivo: 'juan Pérez es hombre y Mujeres +36 es para mujeres' },
      { usuarioId: 'rosa', persona: 'rosa Pérez', grupoId: 'g2', grupo: 'Hombres - 1', segmento: 'Hombres', motivo: 'rosa Pérez es mujer y Hombres es para hombres' },
    ])
  })

  it('is empty without the segments\' genders', () => {
    expect(diagnosticarCierre([muj, hom], fichas).fueraDeGenero).toEqual([])
  })
})

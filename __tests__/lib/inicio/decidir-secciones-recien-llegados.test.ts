/**
 * Recién llegados on the home (odd/tasks/recien-llegados.md T3; S1, S5, S6):
 * «Explorar» adds «Grupo de Vida» for an adult in no current group who does
 * not direct Grupos de Vida, and «Quiero servir» for an adult who neither
 * serves nor has something in charge: to Próximo Paso when they have not done
 * it, else the áreas form. The Talleres tile suggests Próximo Paso first to
 * whoever has not done it. Whoever must act on «Quiero servir» requests gets
 * them in «Para responder».
 */
import { decidirSecciones, type SeccionInicio } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'

const hechos = (h: Partial<HechosInicio> = {}): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', hizoProximoPaso: true, ...h })
const explorar = (h: HechosInicio) => decidirSecciones(h).find((s): s is Extract<SeccionInicio, { id: 'explorar' }> => s.id === 'explorar')
const tiles = (h: HechosInicio) => explorar(h)?.tiles
const miembro = [{ grupoId: 'g-1', nombre: 'G', rol: 'Miembro' as const }]
const servicio = (nivel = 'voluntario') => ({ servicioId: 's-1', equipoId: 'eq-1', nivel })

describe('Explorar · Grupo de Vida (S1)', () => {
  it('an adult in no current group gets it after Talleres', () => {
    expect(tiles(hechos())).toEqual(['talleres', 'grupo-vida', 'servir'])
  })

  it('a member, colíder or leader of a current group does not', () => {
    for (const rol of ['Miembro', 'Colíder', 'Líder'] as const) {
      expect(tiles(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol }] }))).not.toContain('grupo-vida')
    }
  })

  it('a minor does not', () => {
    expect(tiles(hechos({ esMayorDeEdad: false }))).toEqual(['talleres'])
  })

  it('whoever directs Grupos de Vida (etapa, segmento, admin or pastor) does not', () => {
    expect(tiles(hechos({ etapasDirigidas: ['sl-1'] }))).not.toContain('grupo-vida')
    expect(tiles(hechos({ segmentosDirigidos: ['seg-1'] }))).not.toContain('grupo-vida')
    expect(tiles(hechos({ esAdminOPastor: true }))).not.toContain('grupo-vida')
  })

  it('someone who serves but is in no group still gets it', () => {
    expect(tiles(hechos({ serviciosActivos: [servicio()] }))).toEqual(['talleres', 'grupo-vida'])
  })

  it('without a usuarios row the home has no tile to register from', () => {
    expect(tiles(hechos({ usuarioId: null }))).toEqual(['talleres'])
  })
})

describe('Explorar · Quiero servir (S5)', () => {
  it('without Próximo Paso it goes to Próximo Paso', () => {
    expect(tiles(hechos({ hizoProximoPaso: false, grupos: miembro }))).toEqual(['talleres', 'servir-proximo-paso'])
  })

  it('with Próximo Paso, or unknown, it opens the áreas form', () => {
    expect(tiles(hechos({ grupos: miembro }))).toEqual(['talleres', 'servir'])
    expect(tiles(hechos({ hizoProximoPaso: null, grupos: miembro }))).toEqual(['talleres', 'servir'])
  })

  it('whoever serves, is convocado in DPS, has something in charge or is admin/pastor does not get it', () => {
    expect(tiles(hechos({ grupos: miembro, serviciosActivos: [servicio()] }))).toEqual(['talleres'])
    expect(tiles(hechos({ grupos: miembro, convocadoEnDps: true }))).toEqual(['talleres'])
    expect(tiles(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Líder' }] }))).toEqual(['talleres'])
    expect(tiles(hechos({ etapasDirigidas: ['sl-1'] }))).toEqual(['talleres'])
    expect(tiles(hechos({ esAdminOPastor: true }))).toEqual(['talleres'])
  })

  it('a minor does not get it', () => {
    expect(tiles(hechos({ esMayorDeEdad: false, grupos: miembro }))).toEqual(['talleres'])
  })
})

describe('Explorar · Talleres sugiere Próximo Paso (S6)', () => {
  it('suggests Próximo Paso only to who has not done it', () => {
    expect(explorar(hechos({ hizoProximoPaso: false }))?.proximoPasoSugerido).toBe(true)
    expect(explorar(hechos({ hizoProximoPaso: true }))?.proximoPasoSugerido).toBe(false)
    expect(explorar(hechos({ hizoProximoPaso: null }))?.proximoPasoSugerido).toBe(false)
  })

  it('Explorar stays last', () => {
    expect(decidirSecciones(hechos({ hizoProximoPaso: false })).at(-1)?.id).toBe('explorar')
  })
})

describe('Para responder · Quiero servir (S5)', () => {
  it('the requests to act on, after the Dream Team pendientes', () => {
    const h = hechos({ grupos: miembro, pendientes: { ...HECHOS_VACIOS.pendientes, dreamTeam: 3, interesServir: 2, inscripcionesTaller: 1 } })
    const items = decidirSecciones(h).find((s): s is Extract<SeccionInicio, { id: 'para-responder' }> => s.id === 'para-responder')?.items
    expect(items).toEqual([
      { tipo: 'dream-team', cantidad: 3 },
      { tipo: 'interes-servir', cantidad: 2 },
      { tipo: 'inscripciones-taller', cantidad: 1 },
    ])
  })

  it('none to act on, no item', () => {
    expect(decidirSecciones(hechos()).map((s) => s.id)).not.toContain('para-responder')
  })
})

/**
 * Talleres on the home per role (odd/tasks/talleres-rol.md T3, S1-S3):
 * decidirSecciones gives the participant «Mis talleres», the leader their
 * groups in «A tu cargo» and their pending attendance and reports in «Para
 * responder», coordination its non-zero counts, and nothing to whoever has
 * none of it («Explorar» stays for everyone).
 */
import { decidirSecciones, type SeccionInicio } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'
import type { GrupoLideradoTaller, MisTalleresInicio } from '@/lib/platform/talleres/inicio'

const hechos = (h: Partial<HechosInicio> = {}): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', hizoProximoPaso: true, ...h })
const ids = (h: HechosInicio) => decidirSecciones(h).map((s) => s.id)
const seccion = <I extends SeccionInicio['id']>(h: HechosInicio, id: I) =>
  decidirSecciones(h).find((s): s is Extract<SeccionInicio, { id: I }> => s.id === id)

const MIS_TALLERES: MisTalleresInicio = {
  talleres: [{ inscripcionId: 'i-1', taller: 'Matrimonios', edicion: 'Ene 2027', estado: 'aprobado', grupo: 'Grupo A', proximaClase: '2026-12-10', hora: '19:30' }],
  certificados: [],
}

const grupo = (g: Partial<GrupoLideradoTaller> = {}): GrupoLideradoTaller => ({
  grupoId: 'g-1',
  grupo: 'Grupo A',
  taller: 'Matrimonios',
  tallerSlug: 'matrimonios',
  edicionId: 'e-1',
  edicion: 'Ene 2027',
  proximaClase: '2026-12-10',
  participantes: 12,
  asistenciasPendientes: 0,
  reportesSinFirmar: 0,
  ...g,
})

describe('decidirSecciones · sin nada de Talleres', () => {
  it('no agrega ningún bloque y conserva Explorar talleres', () => {
    const lista = ids(hechos())
    expect(lista).not.toContain('mis-talleres')
    expect(lista).not.toContain('a-cargo')
    expect(lista).not.toContain('para-responder')
    expect(seccion(hechos(), 'explorar')?.tiles).toEqual(['talleres'])
  })
})

describe('decidirSecciones · participante (S1)', () => {
  it('«Mis talleres» con sus talleres en curso, y Explorar sigue al final', () => {
    const h = hechos({ misTalleres: MIS_TALLERES })
    expect(seccion(h, 'mis-talleres')).toEqual({ id: 'mis-talleres', talleres: MIS_TALLERES.talleres, certificados: [] })
    const lista = ids(h)
    expect(lista[lista.length - 1]).toBe('explorar')
  })

  it('solo un certificado nuevo también muestra la sección', () => {
    const certificados = [{ id: 'c-1', taller: 'Próximo Paso', fecha: '2026-12-01' }]
    expect(seccion(hechos({ misTalleres: { talleres: [], certificados } }), 'mis-talleres')).toEqual({ id: 'mis-talleres', talleres: [], certificados })
  })

  it('va después de los grupos y antes de los cumpleaños', () => {
    const lista = ids(hechos({ misTalleres: MIS_TALLERES, grupos: [{ grupoId: 'gv-1', nombre: 'Matrimonios', rol: 'Miembro' }] }))
    expect(lista.indexOf('grupo-miembro')).toBeLessThan(lista.indexOf('mis-talleres'))
    expect(lista.indexOf('mis-talleres')).toBeLessThan(lista.indexOf('cumpleanos'))
  })
})

describe('decidirSecciones · líder de taller (S2)', () => {
  it('cada grupo en «A tu cargo»', () => {
    const g = grupo()
    expect(seccion(hechos({ talleresLidera: [g] }), 'a-cargo')?.cargos).toEqual([{ tipo: 'grupo-taller', grupo: g }])
  })

  it('sin pendientes no agrega «Para responder»', () => {
    expect(ids(hechos({ talleresLidera: [grupo()] }))).not.toContain('para-responder')
  })

  it('asistencias y reportes en «Para responder», a la página del grupo cuando es uno', () => {
    const h = hechos({
      talleresLidera: [grupo({ asistenciasPendientes: 2, reportesSinFirmar: 1 })],
      pendientes: { ...HECHOS_VACIOS.pendientes, asistenciasTaller: 2, reportesTallerSinEnviar: 1 },
    })
    expect(seccion(h, 'para-responder')?.items).toEqual([
      { tipo: 'asistencias-taller', cantidad: 2, href: '/talleres/matrimonios/e-1/g-1' },
      { tipo: 'reportes-taller-sin-enviar', cantidad: 1, href: '/talleres/matrimonios/e-1/g-1' },
    ])
  })

  it('con varios grupos pendientes la suma va a «Mis grupos»', () => {
    const h = hechos({
      talleresLidera: [grupo({ asistenciasPendientes: 1 }), grupo({ grupoId: 'g-2', asistenciasPendientes: 3 })],
      pendientes: { ...HECHOS_VACIOS.pendientes, asistenciasTaller: 4 },
    })
    expect(seccion(h, 'para-responder')?.items).toEqual([{ tipo: 'asistencias-taller', cantidad: 4 }])
  })

  it('sin slug o edición no arma la ruta del grupo', () => {
    const h = hechos({
      talleresLidera: [grupo({ tallerSlug: null, asistenciasPendientes: 1 })],
      pendientes: { ...HECHOS_VACIOS.pendientes, asistenciasTaller: 1 },
    })
    expect(seccion(h, 'para-responder')?.items).toEqual([{ tipo: 'asistencias-taller', cantidad: 1 }])
  })
})

describe('decidirSecciones · coordinación (S3)', () => {
  it('solo los conteos que no son cero, en su orden', () => {
    const h = hechos({
      pendientes: { ...HECHOS_VACIOS.pendientes, inscripcionesTaller: 4, retirosTaller: 0, aprobadosSinGrupoTaller: 3, reportesTallerPorRevisar: 5, edicionesAbiertasTaller: 2 },
    })
    expect(seccion(h, 'para-responder')?.items).toEqual([
      { tipo: 'inscripciones-taller', cantidad: 4 },
      { tipo: 'aprobados-sin-grupo-taller', cantidad: 3 },
      { tipo: 'reportes-taller-por-revisar', cantidad: 5 },
      { tipo: 'ediciones-abiertas-taller', cantidad: 2 },
    ])
    expect(ids(h)).not.toContain('a-cargo')
  })

  it('todo en cero no muestra nada', () => {
    expect(ids(hechos())).not.toContain('para-responder')
  })
})

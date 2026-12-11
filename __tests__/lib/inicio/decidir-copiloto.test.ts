/**
 * Who gets the copiloto and what stays in «Lo tuyo» (odd/tasks/copiloto.md
 * T4; S1, S2, S5; L9, L12): admin and pastor the whole church, the director
 * general his segmentos; everyone else keeps the home as it was. «Lo tuyo»
 * is the personal home without what the copiloto already shows, so nothing
 * repeats; a service to confirm goes up as «Te toca responder».
 */
import { decidirCopiloto } from '@/lib/inicio/decidir-copiloto'
import { decidirSecciones, type SeccionInicio } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio, type PendientesInicio } from '@/lib/inicio/hechos'

type Ajustes = Omit<Partial<HechosInicio>, 'pendientes'> & { pendientes?: Partial<PendientesInicio> }

const hechos = (a: Ajustes = {}): HechosInicio => ({
  ...HECHOS_VACIOS,
  usuarioId: 'u-1',
  hizoProximoPaso: true,
  ...a,
  pendientes: { ...HECHOS_VACIOS.pendientes, ...a.pendientes },
})

const decidir = (h: HechosInicio) => decidirCopiloto(h, decidirSecciones(h))
const ids = (s: readonly SeccionInicio[]) => s.map((x) => x.id)
const responder = (s: readonly SeccionInicio[]) => s.find((x) => x.id === 'para-responder')

describe('decidirCopiloto · quién lo recibe', () => {
  it('admin o pastor: toda la iglesia', () => {
    expect(decidir(hechos({ esAdminOPastor: true }))?.alcance).toBe('iglesia')
  })

  it('director general: sus segmentos (S2)', () => {
    expect(decidir(hechos({ segmentosDirigidos: ['seg-1'] }))?.alcance).toBe('director-general')
  })

  it('admin que además dirige un segmento: gana la iglesia', () => {
    expect(decidir(hechos({ esAdminOPastor: true, segmentosDirigidos: ['seg-1'] }))?.alcance).toBe('iglesia')
  })

  it.each([
    ['miembro', hechos({ grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Miembro' }] })],
    ['líder', hechos({ grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Líder' }] })],
    ['directora de etapa', hechos({ etapasDirigidas: ['sl-1'] })],
    ['directora de área', hechos({ serviciosActivos: [{ servicioId: 's-1', equipoId: 'eq-1', nivel: 'director' }] })],
  ])('%s: sin copiloto, su inicio no cambia', (_perfil, h) => {
    expect(decidir(h)).toBeNull()
  })
})

describe('decidirCopiloto · Lo tuyo (S5)', () => {
  it('pastor: «Para responder» queda solo con lo personal; lo de la dirección está en «Requiere atención hoy»', () => {
    const h = hechos({
      esAdminOPastor: true,
      grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Líder' }],
      pendientes: { reportesSinCargar: 1, solicitudesGrupo: 5, casasPorRevisar: 3, ticketsAbiertos: 2, dreamTeam: 4, inscripcionesTaller: 6, gruposSinCasa: 2 },
    })

    const d = decidir(h)

    expect(responder(d?.loTuyo ?? [])).toEqual({ id: 'para-responder', items: [{ tipo: 'reportes-sin-cargar', cantidad: 1, grupoId: 'g-1' }] })
    expect(ids(d?.loTuyo ?? [])).toEqual(['pasar-asistencia', 'para-responder', 'a-cargo', 'notas-lideres', 'cumpleanos', 'explorar'])
  })

  it('sin nada personal que responder, no hay «Para responder»', () => {
    const d = decidir(hechos({ esAdminOPastor: true, pendientes: { solicitudesGrupo: 5, ticketsAbiertos: 2 } }))
    expect(ids(d?.loTuyo ?? [])).not.toContain('para-responder')
  })

  it('un servicio por confirmar sube a «Te toca responder» y su fila sale de «Para responder» (L12)', () => {
    const d = decidir(
      hechos({ esAdminOPastor: true, serviciosActivos: [{ servicioId: 's-1', equipoId: 'eq-1', nivel: 'voluntario' }], serviciosPorConfirmar: 1, pendientes: { reportesSinCargar: 1 } }),
    )

    expect(d?.teTocaResponder).toBe(1)
    expect(responder(d?.loTuyo ?? [])?.items.map((i) => i.tipo)).toEqual(['reportes-sin-cargar'])
    // «Mis servicios» stays in «Lo tuyo» for Próximos and «Próximos turnos del equipo».
    expect(ids(d?.loTuyo ?? [])).toContain('mis-servicios')
  })

  it('sin servicio por confirmar, nada sube', () => {
    expect(decidir(hechos({ esAdminOPastor: true }))?.teTocaResponder).toBe(0)
  })

  it('pastor: «Niños hoy» de coordinación queda en «En vivo»; el salón propio queda en Lo tuyo', () => {
    const coordinador = hechos({ esAdminOPastor: true, ninos: { coordinador: { enVivo: [], turnosSinCubrir: 0 } } })
    expect(ids(decidir(coordinador)?.loTuyo ?? [])).not.toContain('ninos-hoy')

    const salon = { salonId: 's', salon: 'Bebés', campusId: null, turnoId: 't', turno: 'Primer servicio', hora: '09:00', ninosDentro: 1, conAlertas: 0, precheckLlegando: 0, voluntariosEsperados: 1, voluntariosPresentes: 1 }
    const lider = hechos({ esAdminOPastor: true, ninos: { salones: [salon] } })
    expect(ids(decidir(lider)?.loTuyo ?? [])).toContain('ninos-hoy')
  })

  it('director general: su segmento y sus 1 a 1 están en el copiloto; su grupo y lo demás en Lo tuyo', () => {
    const h = hechos({
      segmentosDirigidos: ['seg-1'],
      etapasDirigidas: ['sl-1'],
      unoAUnoAtrasados: 2,
      grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Miembro' }],
      hijos: 1,
      pendientes: { solicitudesGrupo: 2, casasPorRevisar: 1, gruposSinCasa: 1, lideresSinReporte: 3 },
    })

    const d = decidir(h)

    const aCargo = d?.loTuyo.find((s) => s.id === 'a-cargo')
    expect(aCargo).toEqual({ id: 'a-cargo', cargos: [{ tipo: 'etapa', directorEtapaId: 'sl-1' }] })
    expect(ids(d?.loTuyo ?? [])).not.toContain('uno-a-uno-atrasados')
    // Grupos sin casa is not in his copiloto (artboard 04): it stays his.
    expect(responder(d?.loTuyo ?? [])?.items.map((i) => i.tipo)).toEqual(['grupos-sin-casa'])
    expect(ids(d?.loTuyo ?? [])).toEqual(expect.arrayContaining(['mis-hijos', 'grupo-miembro', 'cumpleanos']))
  })

  it('director general solo con su segmento: sin «A tu cargo»', () => {
    expect(ids(decidir(hechos({ segmentosDirigidos: ['seg-1'] }))?.loTuyo ?? [])).not.toContain('a-cargo')
  })
})

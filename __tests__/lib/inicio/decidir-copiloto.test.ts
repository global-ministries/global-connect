/**
 * Who gets the copiloto and what stays in «Lo tuyo» (odd/tasks/copiloto.md
 * T4; S1, S2, S5; L9, L12): admin and pastor the whole church, the director
 * general his segmentos; everyone else keeps the home as it was. «Lo tuyo»
 * is the personal home without what the copiloto already shows, so nothing
 * repeats; a service to confirm goes up as «Te toca responder».
 */
import { decidirCopiloto } from '@/lib/inicio/decidir-copiloto'
import { decidirSecciones, type SeccionInicio } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type Direccion, type HechosInicio, type PendientesInicio } from '@/lib/inicio/hechos'
import { parseResumenNinosInicio } from '@/lib/platform/ninos/inicio'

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

  it('sin «Mis servicios» no hay «Te toca responder»: la fila de servicios por confirmar queda en «Para responder»', () => {
    const d = decidir(hechos({ esAdminOPastor: true, serviciosPorConfirmar: 1, pendientes: { reportesSinCargar: 1 } }))

    expect(d?.teTocaResponder).toBe(0)
    expect(ids(d?.loTuyo ?? [])).not.toContain('mis-servicios')
    expect(responder(d?.loTuyo ?? [])?.items).toEqual([
      { tipo: 'reportes-sin-cargar', cantidad: 1 },
      { tipo: 'servicios-por-confirmar', cantidad: 1 },
    ])
  })

  it('pastor que coordina u opera Niños: con «En vivo» arriba, «Niños hoy» queda con sus atajos y sin esos totales; sin nadie adentro, completo', () => {
    const turno = { campus_id: 'c-1', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', salieron: 0, esperados: 7, voluntarios_faltantes: 2 }
    const operador = { prechecks: [{ campus_id: 'c-1', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', pendientes: 6 }] }
    const conNinos = (adentro: number) =>
      hechos({ esAdminOPastor: true, ninos: parseResumenNinosInicio({ operador, coordinador: { en_vivo: [{ ...turno, adentro }], turnos_sin_cubrir: 3 } }) })
    const ninosHoy = (h: HechosInicio) => decidir(h)?.loTuyo.find((s) => s.id === 'ninos-hoy')

    const enServicio = conNinos(40)
    expect(ninosHoy(enServicio)).toEqual({ ...decidirSecciones(enServicio).find((s) => s.id === 'ninos-hoy'), sinConteosEnVivo: true })

    const antes = conNinos(0)
    expect(ninosHoy(antes)).toEqual(decidirSecciones(antes).find((s) => s.id === 'ninos-hoy'))
    expect(ninosHoy(antes)).not.toHaveProperty('sinConteosEnVivo')
  })

  it('pastor líder de salón: su salón queda en Lo tuyo', () => {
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

// odd/tasks/copiloto.md T5 (S4, S5, L7, L9; artboards 06-11).
describe('decidirCopiloto · copilotos de dirección', () => {
  const directora = (direccion: Direccion, a: Ajustes = {}) =>
    hechos({ direcciones: [direccion], serviciosActivos: [{ servicioId: 's-1', equipoId: `eq-${direccion}`, nivel: 'director' }], ...a })

  it.each<Direccion>(['experiencia', 'conexion', 'grupos-vida', 'ninos', 'dps', 'estudiantes'])('%s: el copiloto de su dirección', (direccion) => {
    expect(decidir(directora(direccion))).toMatchObject({ alcance: 'direccion', direccion })
  })

  it('quien dirige dos: gana la línea 1 (Experiencia antes que Niños)', () => {
    expect(decidir(hechos({ direcciones: ['ninos', 'experiencia'] }))).toMatchObject({ alcance: 'direccion', direccion: 'experiencia' })
  })

  it('admin o pastor, o director general, que además dirige: su copiloto de siempre', () => {
    expect(decidir(directora('ninos', { esAdminOPastor: true }))?.alcance).toBe('iglesia')
    expect(decidir(directora('grupos-vida', { segmentosDirigidos: ['seg-1'] }))?.alcance).toBe('director-general')
  })

  it('su «Para responder» de dirección pasa a «Requiere atención hoy»; lo personal queda', () => {
    const d = decidir(directora('ninos', { grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Líder' }], pendientes: { reportesSinCargar: 1, marcarProximoPaso: 3, interesServir: 3, dreamTeam: 4 } }))

    expect(responder(d?.loTuyo ?? [])?.items).toEqual([{ tipo: 'reportes-sin-cargar', cantidad: 1, grupoId: 'g-1' }])
  })

  it('Conexión: sus talleres pasan a la atención; Grupos de Vida: reportes, solicitudes, casas y grupos sin casa', () => {
    const talleres = { inscripcionesTaller: 2, retirosTaller: 1, aprobadosSinGrupoTaller: 1, reportesTallerPorRevisar: 1, edicionesAbiertasTaller: 3, reportesTallerSinEnviar: 1 }
    expect(responder(decidir(directora('conexion', { pendientes: talleres }))?.loTuyo ?? [])?.items.map((i) => i.tipo)).toEqual(['reportes-taller-sin-enviar'])

    const gdv = { lideresSinReporte: 2, solicitudesGrupo: 1, casasPorRevisar: 1, gruposSinCasa: 1, dreamTeam: 2 }
    // A Dirección de GdV who also directs a Dream Team área keeps its pendientes: not in this copiloto.
    expect(responder(decidir(directora('grupos-vida', { pendientes: gdv }))?.loTuyo ?? [])?.items.map((i) => i.tipo)).toEqual(['dream-team'])
  })

  it('nada se pierde (S5): cada sección de su inicio sigue en «Lo tuyo», salvo los 1 a 1 que muestra Liderazgo', () => {
    const h = directora('experiencia', {
      grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Líder' }, { grupoId: 'g-2', nombre: 'B', rol: 'Miembro' }],
      etapasDirigidas: ['sl-1'],
      unoAUnoAtrasados: 2,
      hijos: 1,
      convocadoEnDps: true,
      misTalleres: { talleres: [], certificados: [{ id: 'c-1', taller: 'Mujer de Hoy', fecha: '2026-12-01' }] },
      pendientes: { reportesSinCargar: 1 },
    })
    const antes = ids(decidirSecciones(h))

    const d = decidir(h)

    expect(ids(d?.loTuyo ?? [])).toEqual(antes.filter((id) => id !== 'uno-a-uno-atrasados'))
    // His Dream Team área keeps its block (and the «Marcar Próximo Paso» list it anchors).
    expect(d?.loTuyo.find((s) => s.id === 'a-cargo')).toEqual(decidirSecciones(h).find((s) => s.id === 'a-cargo'))
  })

  it('Niños en vivo: «Niños hoy» queda con sus atajos, sin los totales que ya muestra el copiloto', () => {
    const turno = { campus_id: 'c-1', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', salieron: 0, esperados: 7, voluntarios_faltantes: 2, adentro: 40 }
    const h = directora('ninos', { ninos: parseResumenNinosInicio({ coordinador: { en_vivo: [turno], turnos_sin_cubrir: 0 } }) })
    expect(decidir(h)?.loTuyo.find((s) => s.id === 'ninos-hoy')).toMatchObject({ sinConteosEnVivo: true })
    expect(decidir(h)?.enVivo).toMatchObject({ hora: '09:00:00', ninosAdentro: 40 })
    // Conexión shows no En vivo: the section stays whole.
    const conexion = directora('conexion', { ninos: h.ninos })
    expect(decidir(conexion)?.loTuyo.find((s) => s.id === 'ninos-hoy')).not.toHaveProperty('sinConteosEnVivo')
    expect(decidir(conexion)?.enVivo).toBeNull()
  })
})

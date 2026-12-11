import { decidirSecciones, type SeccionInicio } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio, type PendientesInicio } from '@/lib/inicio/hechos'

// odd/tasks/home-por-rol.md T2 (S1, S3, S6, S7, S8). The ten profiles are PERFILES of
// design/home-por-rol/_generar.mjs; their design keys map to section ids below.

const CLAVE: Record<string, SeccionInicio['id']> = {
  a: 'pasar-asistencia',
  '1': 'para-responder',
  '2': 'mis-servicios',
  '3': 'mis-hijos',
  '4': 'a-cargo',
  '4b': 'grupo-miembro',
  '6': 'proximos-pasos',
  n: 'notas-lideres',
  c: 'cumpleanos',
  x: 'explorar',
}

type Ajustes = Omit<Partial<HechosInicio>, 'pendientes'> & { pendientes?: Partial<PendientesInicio> }

function hechos(ajustes: Ajustes = {}): HechosInicio {
  return {
    ...HECHOS_VACIOS,
    usuarioId: 'u-1',
    perfilCompleto: true,
    hizoProximoPaso: true,
    ...ajustes,
    pendientes: { ...HECHOS_VACIOS.pendientes, ...ajustes.pendientes },
  }
}

const ids = (h: HechosInicio) => decidirSecciones(h).map((s) => s.id)
const seccion = <I extends SeccionInicio['id']>(h: HechosInicio, id: I) =>
  decidirSecciones(h).find((s): s is Extract<SeccionInicio, { id: I }> => s.id === id)

const servicio = (nivel: string | null = 'voluntario', equipoId = 'eq-1') => ({ servicioId: `s-${equipoId}`, equipoId, nivel })

describe('decidirSecciones · para responder (S1)', () => {
  it('no aparece sin pendientes', () => {
    expect(ids(hechos())).not.toContain('para-responder')
  })

  it('aparece con un pendiente fuera de Mis servicios', () => {
    expect(seccion(hechos({ pendientes: { solicitudesGrupo: 2 } }), 'para-responder')).toEqual({
      id: 'para-responder',
      items: [{ tipo: 'solicitudes-grupo', cantidad: 2 }],
    })
  })

  it('no aparece si el único pendiente es un servicio por confirmar', () => {
    expect(ids(hechos({ serviciosActivos: [servicio()], serviciosPorConfirmar: 1 }))).toEqual(['mis-servicios', 'cumpleanos', 'explorar'])
  })

  it('suma al final una fila que salta a Mis servicios cuando hay servicios por confirmar', () => {
    const h = hechos({ serviciosActivos: [servicio()], serviciosPorConfirmar: 1, pendientes: { reportesSinCargar: 1, ticketsAbiertos: 3 } })
    expect(seccion(h, 'para-responder')?.items).toEqual([
      { tipo: 'reportes-sin-cargar', cantidad: 1 },
      { tipo: 'tickets', cantidad: 3 },
      { tipo: 'servicios-por-confirmar', cantidad: 1 },
    ])
  })

  it('ordena los pendientes por urgencia', () => {
    const h = hechos({ pendientes: { ticketsAbiertos: 1, dreamTeam: 4, gruposSinCasa: 1, casasPorRevisar: 3, solicitudesGrupo: 5, reportesSinCargar: 2 } })
    expect(seccion(h, 'para-responder')?.items.map((i) => i.tipo)).toEqual([
      'reportes-sin-cargar', 'solicitudes-grupo', 'casas-por-revisar', 'grupos-sin-casa', 'dream-team', 'tickets',
    ])
  })
})

// odd/tasks/gdv-lider-miembro.md, S2: what a leader uses most every week, always at the top.
describe('decidirSecciones · pasar asistencia (gdv-lider-miembro S2)', () => {
  const lider = (grupoId: string, nombre: string | null) => ({ grupoId, nombre, rol: 'Líder' as const })

  it('el Líder de un grupo lo tiene primero, con su grupo', () => {
    const h = hechos({ grupos: [lider('g-1', 'Hombres +36')], pendientes: { solicitudesGrupo: 2 }, hijos: 1 })
    expect(ids(h)[0]).toBe('pasar-asistencia')
    expect(seccion(h, 'pasar-asistencia')).toEqual({ id: 'pasar-asistencia', grupos: [{ grupoId: 'g-1', nombre: 'Hombres +36' }] })
  })

  it('con varios grupos, uno por grupo y en su orden', () => {
    const h = hechos({ grupos: [lider('g-1', 'A'), { grupoId: 'g-2', nombre: 'B', rol: 'Miembro' }, lider('g-3', null)] })
    expect(seccion(h, 'pasar-asistencia')?.grupos).toEqual([{ grupoId: 'g-1', nombre: 'A' }, { grupoId: 'g-3', nombre: null }])
  })

  it('siempre está aunque no deba reportes', () => {
    expect(ids(hechos({ grupos: [lider('g-1', 'A')] }))).toContain('pasar-asistencia')
  })

  it('no lo tienen el Colíder, el Miembro ni quien solo dirige', () => {
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Colíder' }] }))).not.toContain('pasar-asistencia')
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Miembro' }] }))).not.toContain('pasar-asistencia')
    expect(ids(hechos({ etapasDirigidas: ['sl-1'], segmentosDirigidos: ['seg-1'], esAdminOPastor: true }))).not.toContain('pasar-asistencia')
  })

  it('los reportes sin cargar apuntan al grupo cuando lidera uno solo', () => {
    const uno = hechos({ grupos: [lider('g-1', 'A'), { grupoId: 'g-2', nombre: 'B', rol: 'Miembro' }], pendientes: { reportesSinCargar: 1, solicitudesGrupo: 2 } })
    expect(seccion(uno, 'para-responder')?.items).toEqual([
      { tipo: 'reportes-sin-cargar', cantidad: 1, grupoId: 'g-1' },
      { tipo: 'solicitudes-grupo', cantidad: 2 },
    ])
  })

  it('con varios grupos o ninguno, los reportes sin cargar no apuntan a un grupo', () => {
    const varios = hechos({ grupos: [lider('g-1', 'A'), lider('g-2', 'B')], pendientes: { reportesSinCargar: 2 } })
    expect(seccion(varios, 'para-responder')?.items).toEqual([{ tipo: 'reportes-sin-cargar', cantidad: 2 }])
    const director = hechos({ etapasDirigidas: ['sl-1'], pendientes: { reportesSinCargar: 4 } })
    expect(seccion(director, 'para-responder')?.items).toEqual([{ tipo: 'reportes-sin-cargar', cantidad: 4 }])
  })
})

describe('decidirSecciones · pendientes de directores (S5, S7)', () => {
  it('suma líderes sin reporte y Próximo Paso por marcar después de los reportes propios', () => {
    const h = hechos({ pendientes: { reportesSinCargar: 1, lideresSinReporte: 4, marcarProximoPaso: 3 } })
    expect(seccion(h, 'para-responder')?.items.map((i) => i.tipo)).toEqual([
      'reportes-sin-cargar',
      'lideres-sin-reporte',
      'marcar-proximo-paso',
    ])
  })
})

describe('decidirSecciones · mis servicios (S1, S2)', () => {
  it('aparece con un servicio activo de Dream Team', () => {
    expect(seccion(hechos({ serviciosActivos: [servicio()] }), 'mis-servicios')).toEqual({ id: 'mis-servicios', porConfirmar: 0 })
  })

  it('aparece si está convocado en un plan DPS', () => {
    expect(ids(hechos({ convocadoEnDps: true }))).toContain('mis-servicios')
  })

  it('no aparece si no sirve', () => {
    expect(ids(hechos())).not.toContain('mis-servicios')
  })
})

describe('decidirSecciones · mis hijos (S1)', () => {
  it('aparece con al menos un hijo', () => {
    expect(seccion(hechos({ hijos: 2 }), 'mis-hijos')).toEqual({ id: 'mis-hijos', cantidad: 2 })
  })

  it('no aparece sin hijos', () => {
    expect(ids(hechos({ hijos: 0 }))).not.toContain('mis-hijos')
  })
})

// odd/tasks/mis-hijos-unificado.md S1: an adult with no linked children (Niños or Estudiantes)
// answers once; the question stays until answered and never comes back after «No» or children.
describe('decidirSecciones · pregunta de hijos (mis-hijos-unificado S1)', () => {
  it('aparece al adulto sin hijos vinculados que no ha respondido, donde iría Mis hijos', () => {
    const h = hechos({ respuestaHijos: null, hijos: 0, serviciosActivos: [servicio()], grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Líder' }] })
    expect(seccion(h, 'pregunta-hijos')).toEqual({ id: 'pregunta-hijos' })
    expect(ids(h)).toEqual(['pasar-asistencia', 'mis-servicios', 'pregunta-hijos', 'a-cargo', 'cumpleanos', 'explorar'])
  })

  it('no aparece después de responder «No» ni «Sí»', () => {
    expect(ids(hechos({ respuestaHijos: 'no', hijos: 0 }))).not.toContain('pregunta-hijos')
    expect(ids(hechos({ respuestaHijos: 'si', hijos: 0 }))).not.toContain('pregunta-hijos')
  })

  it('no aparece con hijos vinculados: tiene Mis hijos', () => {
    const h = hechos({ respuestaHijos: null, hijos: 1 })
    expect(ids(h)).not.toContain('pregunta-hijos')
    expect(ids(h)).toContain('mis-hijos')
  })

  it('no aparece a un menor ni cuando no se pudo saber la respuesta', () => {
    expect(ids(hechos({ respuestaHijos: null, hijos: 0, esMayorDeEdad: false }))).not.toContain('pregunta-hijos')
    expect(ids(hechos({ respuestaHijos: undefined, hijos: 0 }))).not.toContain('pregunta-hijos')
  })

  // Every combination of the answer (no / not answered / unknown), linked children and adult:
  // Mis hijos with children; the question only to an adult with none who has not answered.
  it.each([
    ['no', 0, true, null],
    ['no', 0, false, null],
    ['no', 2, true, 'mis-hijos'],
    ['no', 2, false, 'mis-hijos'],
    [null, 0, true, 'pregunta-hijos'],
    [null, 0, false, null],
    [null, 2, true, 'mis-hijos'],
    [null, 2, false, 'mis-hijos'],
    [undefined, 0, true, null],
    [undefined, 0, false, null],
    [undefined, 2, true, 'mis-hijos'],
    [undefined, 2, false, 'mis-hijos'],
  ] as const)('respuesta %p, %p hijos, adulto %p → %p', (respuestaHijos, hijos, esMayorDeEdad, esperada) => {
    const deHijos = ids(hechos({ respuestaHijos, hijos, esMayorDeEdad })).filter((id) => id === 'mis-hijos' || id === 'pregunta-hijos')
    expect(deHijos).toEqual(esperada ? [esperada] : [])
  })
})

describe('decidirSecciones · a cargo (S6, S7, S8)', () => {
  it('el Líder de un grupo lo tiene a cargo', () => {
    expect(seccion(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Líder' }] }), 'a-cargo')?.cargos).toEqual([
      { tipo: 'grupo-lider', grupoId: 'g-1', nombre: 'Hombres +36' },
    ])
  })

  it('el Colíder no tiene nada a cargo', () => {
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Colíder' }] }))).not.toContain('a-cargo')
  })

  it('la directora de etapa tiene su etapa a cargo', () => {
    expect(seccion(hechos({ etapasDirigidas: ['sl-1'] }), 'a-cargo')?.cargos).toEqual([{ tipo: 'etapa', directorEtapaId: 'sl-1' }])
  })

  it('el director general tiene su segmento a cargo', () => {
    expect(seccion(hechos({ segmentosDirigidos: ['seg-1'] }), 'a-cargo')?.cargos).toEqual([{ tipo: 'segmento', segmentoId: 'seg-1' }])
  })

  it('el director de área lo es por el nivel de su servicio, no por un rol global', () => {
    const h = hechos({ serviciosActivos: [servicio('director', 'eq-ninos'), servicio('voluntario', 'eq-host')] })
    expect(seccion(h, 'a-cargo')?.cargos).toEqual([{ tipo: 'area-dream-team', equipoId: 'eq-ninos', servicioId: 's-eq-ninos' }])
  })

  it('el coordinador de área también tiene su área a cargo (S16.2)', () => {
    const h = hechos({ serviciosActivos: [servicio('coordinador', 'eq-host')] })
    expect(seccion(h, 'a-cargo')?.cargos).toEqual([{ tipo: 'area-dream-team', equipoId: 'eq-host', servicioId: 's-eq-host' }])
  })

  it('un servicio de nivel voluntario, líder o desconocido no tiene un área a cargo', () => {
    expect(ids(hechos({ serviciosActivos: [servicio('voluntario'), servicio('lider', 'eq-2'), servicio(null, 'eq-3')] }))).not.toContain('a-cargo')
  })

  it('junta varios cargos en una sola sección, en orden', () => {
    const h = hechos({
      grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Líder' }],
      etapasDirigidas: ['sl-1'],
      segmentosDirigidos: ['seg-1'],
      serviciosActivos: [servicio('director')],
    })
    expect(seccion(h, 'a-cargo')?.cargos.map((c) => c.tipo)).toEqual(['grupo-lider', 'etapa', 'segmento', 'area-dream-team'])
    expect(ids(h).filter((id) => id === 'a-cargo')).toHaveLength(1)
  })
})

describe('decidirSecciones · grupo donde soy miembro (S6)', () => {
  it('el Miembro ve su grupo', () => {
    expect(seccion(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios', rol: 'Miembro' }] }), 'grupo-miembro')).toEqual({
      id: 'grupo-miembro', grupoId: 'g-1', nombre: 'Matrimonios', soloLectura: false,
    })
  })

  it('el Colíder lo ve como miembro, en solo lectura', () => {
    expect(seccion(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres', rol: 'Colíder' }] }), 'grupo-miembro')?.soloLectura).toBe(true)
  })

  it('un líder que es miembro de otro grupo ve las dos tarjetas', () => {
    const h = hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres', rol: 'Líder' }, { grupoId: 'g-2', nombre: 'Matrimonios', rol: 'Miembro' }] })
    expect(ids(h)).toEqual(['pasar-asistencia', 'a-cargo', 'grupo-miembro', 'cumpleanos', 'explorar'])
    expect(seccion(h, 'grupo-miembro')?.grupoId).toBe('g-2')
  })

  it('da una sección por grupo', () => {
    const h = hechos({ grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Miembro' }, { grupoId: 'g-2', nombre: 'B', rol: 'Colíder' }] })
    expect(decidirSecciones(h).filter((s) => s.id === 'grupo-miembro')).toEqual([
      { id: 'grupo-miembro', grupoId: 'g-1', nombre: 'A', soloLectura: false },
      { id: 'grupo-miembro', grupoId: 'g-2', nombre: 'B', soloLectura: true },
    ])
  })
})

// odd/tasks/copiloto.md T4: the copiloto (lib/inicio/decidir-copiloto.ts) replaces «Visión general».
describe('decidirSecciones · sin visión general (copiloto T4)', () => {
  it('admin y pastor ya no reciben «Visión general»: su vista de la iglesia es el copiloto', () => {
    expect(ids(hechos({ esAdminOPastor: true }))).not.toContain('vision-general')
  })

  it('el director general sigue con su segmento en «A tu cargo»', () => {
    const h = hechos({ segmentosDirigidos: ['seg-1'] })
    expect(ids(h)).not.toContain('vision-general')
    expect(ids(h)).toContain('a-cargo')
  })
})

describe('decidirSecciones · próximos pasos (S3)', () => {
  it('quien no hizo Próximo Paso lo ve primero y destacado, sin Dream Team', () => {
    const pasos = seccion(hechos({ hizoProximoPaso: false }), 'proximos-pasos')?.pasos
    expect(pasos?.[0]).toEqual({ id: 'proximo-paso', hecho: false, destacado: true })
    expect(pasos?.map((p) => p.id)).not.toContain('servir-dream-team')
  })

  it('no ofrece unirse a un grupo de vida', () => {
    const pasos = seccion(hechos({ hizoProximoPaso: false, perfilCompleto: false }), 'proximos-pasos')?.pasos ?? []
    expect(pasos.map((p) => p.id)).toEqual(['proximo-paso', 'completar-perfil', 'talleres'])
  })

  it('quien hizo Próximo Paso y no sirve no ve un paso de Dream Team (S13)', () => {
    expect(ids(hechos({ hizoProximoPaso: true }))).not.toContain('proximos-pasos')
    expect(seccion(hechos({ hizoProximoPaso: true, perfilCompleto: false }), 'proximos-pasos')?.pasos).toEqual([
      { id: 'completar-perfil', hecho: false },
      { id: 'proximo-paso', hecho: true },
    ])
  })

  it('pide completar el perfil si faltan datos', () => {
    const pasos = seccion(hechos({ perfilCompleto: false, serviciosActivos: [servicio()] }), 'proximos-pasos')?.pasos
    expect(pasos).toEqual([{ id: 'completar-perfil', hecho: false }, { id: 'proximo-paso', hecho: true }])
  })

  it('no aparece si no le falta nada', () => {
    expect(ids(hechos({ serviciosActivos: [servicio()] }))).not.toContain('proximos-pasos')
  })

  it('a quien ya tiene algo a cargo o es admin/pastor no le ofrece servir', () => {
    expect(ids(hechos({ etapasDirigidas: ['sl-1'] }))).not.toContain('proximos-pasos')
    expect(ids(hechos({ esAdminOPastor: true }))).not.toContain('proximos-pasos')
  })

  it('si no se pudo saber si hizo Próximo Paso, no lo pide ni ofrece servir', () => {
    expect(ids(hechos({ hizoProximoPaso: null }))).toEqual(['cumpleanos', 'explorar'])
  })
})

describe('decidirSecciones · datos heredados sin el hito de Próximo Paso (L8)', () => {
  it('quien ya sirve no ve Próximo Paso destacado', () => {
    const h = hechos({ hizoProximoPaso: false, serviciosActivos: [servicio()] })
    expect(seccion(h, 'proximos-pasos')).toBeUndefined()
  })

  it('quien tiene algo a cargo o es admin/pastor tampoco lo ve', () => {
    const lider = hechos({ hizoProximoPaso: false, grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Líder' }] })
    const pastor = hechos({ hizoProximoPaso: false, esAdminOPastor: true })
    expect(seccion(lider, 'proximos-pasos')).toBeUndefined()
    expect(seccion(pastor, 'proximos-pasos')).toBeUndefined()
  })

  it('el miembro que no sirve ni tiene cargo sí lo ve destacado', () => {
    const h = hechos({ hizoProximoPaso: false, grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Miembro' }] })
    expect(seccion(h, 'proximos-pasos')?.pasos[0]).toEqual({ id: 'proximo-paso', hecho: false, destacado: true })
  })
})

describe('decidirSecciones · explorar (S15)', () => {
  it('siempre va al final', () => {
    const lista = ids(hechos({ esAdminOPastor: true, hijos: 1, pendientes: { ticketsAbiertos: 1 } }))
    expect(lista.at(-1)).toBe('explorar')
  })

  // mis-hijos-unificado S1: the children question replaces «Inscribir a mis hijos»; after «No» nothing about children shows.
  // recien-llegados S1, S5: besides Talleres only «Grupo de Vida» and «Quiero servir» (decidir-secciones-recien-llegados.test.ts).
  it('nadie ve «Inscribir a mis hijos»: Talleres primero y nada de hijos', () => {
    for (const h of [
      hechos({ hizoProximoPaso: false }),
      hechos({ esMayorDeEdad: true, hijos: 0 }),
      hechos({ respuestaHijos: null, hijos: 0 }),
      hechos({ respuestaHijos: 'no', hijos: 0 }),
      hechos({ respuestaHijos: 'si', hijos: 0 }),
      hechos({ hijos: 2 }),
      hechos({ esMayorDeEdad: false, hijos: 0 }),
    ]) {
      const tiles = seccion(h, 'explorar')?.tiles ?? []
      expect(tiles[0]).toBe('talleres')
      for (const tile of tiles) expect(['talleres', 'grupo-vida', 'servir', 'servir-proximo-paso']).toContain(tile)
    }
  })

  it('nunca ofrece Próximo Paso, Dream Team, Grupos de Vida ni Niños', () => {
    for (const h of [
      hechos({ hizoProximoPaso: false }),
      hechos({ hizoProximoPaso: null }),
      hechos({ serviciosActivos: [servicio('director')] }),
      hechos({ esAdminOPastor: true }),
      hechos({ convocadoEnDps: true }),
      hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Miembro' }] }),
    ]) {
      for (const tile of ['proximo-paso', 'dream-team', 'grupos-vida', 'ninos']) {
        expect(seccion(h, 'explorar')?.tiles).not.toContain(tile)
      }
    }
  })
})

describe('decidirSecciones · Dream Team solo con servicio (S13)', () => {
  it('sin servicio nadie ve Dream Team en el inicio', () => {
    for (const h of [
      hechos({ hizoProximoPaso: true }),
      hechos({ hizoProximoPaso: null }),
      hechos({ hizoProximoPaso: true, grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Colíder' }] }),
      hechos({ hizoProximoPaso: true, grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Líder' }] }),
      hechos({ esAdminOPastor: true }),
    ]) {
      expect(JSON.stringify(decidirSecciones(h))).not.toMatch(/dream-team/)
    }
  })

  it('el servidor tiene Mis servicios en el inicio', () => {
    expect(ids(hechos({ serviciosActivos: [servicio()] }))).toContain('mis-servicios')
  })
})

describe('decidirSecciones · notas de líderes (S11)', () => {
  it('las ven la directora de etapa, el director general y admin/pastor', () => {
    expect(ids(hechos({ etapasDirigidas: ['sl-1'] }))).toContain('notas-lideres')
    expect(ids(hechos({ segmentosDirigidos: ['seg-1'] }))).toContain('notas-lideres')
    expect(ids(hechos({ esAdminOPastor: true }))).toContain('notas-lideres')
  })

  it('no las ven el líder, el colíder, el miembro ni el director de área', () => {
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Líder' }] }))).not.toContain('notas-lideres')
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Colíder' }] }))).not.toContain('notas-lideres')
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Miembro' }] }))).not.toContain('notas-lideres')
    expect(ids(hechos({ serviciosActivos: [servicio('director')] }))).not.toContain('notas-lideres')
  })

  it('van justo después de «A tu cargo»', () => {
    const h = hechos({ segmentosDirigidos: ['seg-1'], grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Miembro' }] })
    expect(ids(h)).toEqual(['a-cargo', 'notas-lideres', 'grupo-miembro', 'cumpleanos', 'explorar'])
  })
})

describe('decidirSecciones · próximos cumpleaños (S12)', () => {
  it('los ven el líder, la directora de etapa, el director general y admin/pastor', () => {
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Líder' }] }))).toContain('cumpleanos')
    expect(ids(hechos({ etapasDirigidas: ['sl-1'] }))).toContain('cumpleanos')
    expect(ids(hechos({ segmentosDirigidos: ['seg-1'] }))).toContain('cumpleanos')
    expect(ids(hechos({ esAdminOPastor: true }))).toContain('cumpleanos')
  })

  it('el miembro y el colíder ven los de su grupo (S14a)', () => {
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Miembro' }] }))).toEqual(['grupo-miembro', 'cumpleanos', 'explorar'])
    expect(ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'G', rol: 'Colíder' }] }))).toEqual(['grupo-miembro', 'cumpleanos', 'explorar'])
  })

  it('una sola sección aunque la persona lidere un grupo y sea miembro de otros', () => {
    const h = hechos({ grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Líder' }, { grupoId: 'g-2', nombre: 'B', rol: 'Miembro' }, { grupoId: 'g-3', nombre: 'C', rol: 'Colíder' }] })
    expect(ids(h).filter((id) => id === 'cumpleanos')).toHaveLength(1)
  })

  it('también sin grupo actual ni cargo: los de sus grupos anteriores (gdv-lider-miembro S4); vacía, la pantalla la oculta', () => {
    expect(ids(hechos({}))).toContain('cumpleanos')
    expect(ids(hechos({ serviciosActivos: [servicio('director')] }))).toContain('cumpleanos')
  })

  it('van después de los grupos', () => {
    expect(ids(hechos({ esAdminOPastor: true }))).toEqual(['notas-lideres', 'cumpleanos', 'explorar'])
    const lider = hechos({ grupos: [{ grupoId: 'g-1', nombre: 'A', rol: 'Líder' }, { grupoId: 'g-2', nombre: 'B', rol: 'Miembro' }] })
    expect(ids(lider)).toEqual(['pasar-asistencia', 'a-cargo', 'grupo-miembro', 'cumpleanos', 'explorar'])
  })
})

// Facts of each design profile (design/home-por-rol/_generar.mjs, PERFILES).
const PERFILES: Array<[string, HechosInicio, string[], string[]]> = [
  ['01 Miembro nuevo', hechos({ hizoProximoPaso: false, perfilCompleto: false }), ['c', '6', 'x'], ['talleres', 'grupo-vida', 'servir-proximo-paso']],
  ['02 Asiste pero no sirve', hechos({ hizoProximoPaso: false, grupos: [{ grupoId: 'g-mat', nombre: 'Matrimonios · Zona Este', rol: 'Miembro' }] }), ['4b', 'c', '6', 'x'], ['talleres', 'servir-proximo-paso']],
  ['03 Padre o madre', hechos({ hizoProximoPaso: false, hijos: 2 }), ['3', 'c', '6', 'x'], ['talleres', 'grupo-vida', 'servir-proximo-paso']],
  ['04 Servidor con servicio por confirmar', hechos({
    serviciosActivos: [servicio('voluntario', 'eq-prod')], serviciosPorConfirmar: 1,
    grupos: [{ grupoId: 'g-jp', nombre: 'Jóvenes profesionales · Centro', rol: 'Miembro' }],
  }), ['2', '4b', 'c', 'x'], ['talleres']],
  ['05 Líder de grupo que además sirve', hechos({
    serviciosActivos: [servicio('voluntario', 'eq-bienvenida')], serviciosPorConfirmar: 1,
    grupos: [{ grupoId: 'g-h36', nombre: 'Hombres +36 · Cabudare Este', rol: 'Líder' }, { grupoId: 'g-mat', nombre: 'Matrimonios · Zona Este', rol: 'Miembro' }],
    pendientes: { reportesSinCargar: 1, solicitudesGrupo: 2 },
  }), ['a', '1', '2', '4', '4b', 'c', 'x'], ['talleres']],
  ['06 Directora de área', hechos({
    serviciosActivos: [servicio('director', 'eq-ninos')], hijos: 1, pendientes: { dreamTeam: 16 },
  }), ['1', '2', '3', '4', 'c', 'x'], ['talleres', 'grupo-vida']],
  ['07 Admin o pastor', hechos({
    esAdminOPastor: true, pendientes: { casasPorRevisar: 3, solicitudesGrupo: 5, reportesSinCargar: 11, ticketsAbiertos: 2 },
  }), ['1', 'n', 'c', 'x'], ['talleres']],
  // Hizo Próximo Paso and has the profile complete: without «Servir en Dream Team» (S13) nothing is pending.
  ['08 Colíder de grupo', hechos({ grupos: [{ grupoId: 'g-h36', nombre: 'Hombres +36 · Cabudare Este', rol: 'Colíder' }] }), ['4b', 'c', 'x'], ['talleres', 'servir']],
  ['09 Directora de etapa', hechos({
    etapasDirigidas: ['sl-mujeres36'], pendientes: { reportesSinCargar: 4, solicitudesGrupo: 2, gruposSinCasa: 1 },
  }), ['1', '4', 'n', 'c', 'x'], ['talleres']],
  ['10 Director general', hechos({
    segmentosDirigidos: ['seg-matrimonios'], grupos: [{ grupoId: 'g-ros', nombre: 'Matrimonios +36 · La Rosaleda', rol: 'Miembro' }],
    pendientes: { solicitudesGrupo: 5, casasPorRevisar: 2, reportesSinCargar: 7 },
  }), ['1', '4', 'n', '4b', 'c', 'x'], ['talleres']],
]

describe('decidirSecciones · perfiles del diseño', () => {
  it.each(PERFILES)('%s', (_perfil, h, claves) => {
    expect(ids(h)).toEqual(claves.map((k) => CLAVE[k]))
  })

  // S15, S16 (4): Talleres for everyone, so the home is never empty; recien-llegados S1, S5 add Grupo de Vida and Quiero servir.
  it.each(PERFILES)('%s · Explorar', (_perfil, h, _claves, tiles) => {
    expect(seccion(h, 'explorar')?.tiles).toEqual(tiles)
  })

  it('coordinadora de área (S16.2): su área a cargo y el pendiente de Próximo Paso, como una directora', () => {
    const coordinadora = hechos({ serviciosActivos: [servicio('coordinador', 'eq-ninos')], hijos: 1, pendientes: { marcarProximoPaso: 2 } })
    expect(ids(coordinadora)).toEqual(['para-responder', 'mis-servicios', 'mis-hijos', 'a-cargo', 'cumpleanos', 'explorar'])
    expect(seccion(coordinadora, 'para-responder')?.items).toEqual([{ tipo: 'marcar-proximo-paso', cantidad: 2 }])
  })
})

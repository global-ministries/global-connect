/**
 * /dashboard (app/(auth)/dashboard/page.tsx): the sections come from the
 * person's facts and each one loads only when present. Admin, pastor and
 * director general get the copiloto with «Lo tuyo» (odd/tasks/copiloto.md T4).
 */
import React from 'react'
import { render, screen, within } from '@testing-library/react'

import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'
import { mapMiServicio } from '@/lib/platform/dream-team/mi-servicio'

const cargarHechosInicio = jest.fn()
const cargarGruposMiembro = jest.fn()
const cargarCumpleanosGrupos = jest.fn()
const cargarTablero = jest.fn()
const personasDelTablero = jest.fn()
const cargarCopiloto = jest.fn()
const cargarDireccion = jest.fn()
const cargarACargo = jest.fn()
const cargarMisHijosDashboard = jest.fn()
const cargarMisServiciosPanel = jest.fn()
const cargarMiServicioDreamTeam = jest.fn()
const cargarNotasLideres = jest.fn()
const cargarTalleresAbiertos = jest.fn()
const cargarExplorar = jest.fn()
const getUser = jest.fn()
const supabase = { auth: { getUser } }
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect ${ruta}`)
})

// The Niños and Estudiantes credentials the (auth) layout already resolved (odd/tasks/ninos-estudiantes-rol.md T4).
const CREDENCIALES = {
  ninos: { puedeOperar: false, puedeVerSalon: true, puedeConfigurar: false, puedeMarcarVoluntarios: false },
  estudiantes: { grupos: 1, lidera: true, vivo: false, gestiona: false },
}

jest.mock('next/navigation', () => ({ redirect: (ruta: string) => redirect(ruta) }))
const resolverCredenciales = jest.fn(async () => CREDENCIALES)
jest.mock('@/lib/navegacion/acceso', () => ({ resolverCredenciales: () => resolverCredenciales() }))
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => supabase }))
jest.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { nombre: 'Carlos Mendoza' }, error: null }) }) }) }),
  }),
}))
jest.mock('@/lib/inicio/cargar-hechos', () => ({ cargarHechosInicio: (...a: unknown[]) => cargarHechosInicio(...a) }))
jest.mock('@/lib/inicio/cargar-grupos-miembro', () => ({ cargarGruposMiembro: (...a: unknown[]) => cargarGruposMiembro(...a) }))
jest.mock('@/lib/inicio/cargar-cumpleanos', () => ({
  ...jest.requireActual('@/lib/inicio/cargar-cumpleanos'),
  cargarCumpleanosGrupos: (...a: unknown[]) => cargarCumpleanosGrupos(...a),
}))
jest.mock('@/app/(auth)/dashboard/tablero', () => ({
  cargarTablero: () => cargarTablero(),
  personasDelTablero: (...a: unknown[]) => personasDelTablero(...a),
}))
jest.mock('@/lib/copiloto/cargar', () => ({ ...jest.requireActual('@/lib/copiloto/cargar'), cargarCopiloto: (...a: unknown[]) => cargarCopiloto(...a) }))
jest.mock('@/lib/copiloto/cargar-direccion', () => ({ ...jest.requireActual('@/lib/copiloto/cargar-direccion'), cargarDireccion: (...a: unknown[]) => cargarDireccion(...a) }))
jest.mock('recharts', () => {
  const Vacio = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>
  return new Proxy({}, { get: () => Vacio })
})
jest.mock('@/lib/inicio/cargar-a-cargo', () => ({ ...jest.requireActual('@/lib/inicio/cargar-a-cargo'), cargarACargo: (...a: unknown[]) => cargarACargo(...a) }))
jest.mock('@/lib/inicio/cargar-notas-lideres', () => ({ cargarNotasLideres: (...a: unknown[]) => cargarNotasLideres(...a) }))
jest.mock('@/lib/inicio/cargar-talleres-abiertos', () => ({ cargarTalleresAbiertos: (...a: unknown[]) => cargarTalleresAbiertos(...a) }))
jest.mock('@/app/(auth)/dashboard/mis-hijos-dashboard', () => ({ cargarMisHijosDashboard: () => cargarMisHijosDashboard() }))
jest.mock('@/components/mis-servicios/cargar-mis-servicios', () => ({ cargarMisServiciosPanel: () => cargarMisServiciosPanel() }))
jest.mock('@/components/mis-servicios/cargar-mi-servicio', () => ({ cargarMiServicioDreamTeam: (...a: unknown[]) => cargarMiServicioDreamTeam(...a) }))
jest.mock('@/components/mis-servicios/tarjeta-mis-servicios', () => ({
  TarjetaMisServicios: ({ inicial, ninosHoy = [] }: { inicial: { porResponder: number }; ninosHoy?: unknown[] }) => (
    <h2>
      Mis servicios · {inicial.porResponder}
      {ninosHoy.length > 0 && ` · Niños ${ninosHoy.length}`}
    </h2>
  ),
}))
jest.mock('@/components/dashboard/TarjetaMisHijosDashboard', () => ({ TarjetaMisHijosDashboard: () => <h2>Mis hijos</h2> }))
jest.mock('@/components/inicio/pregunta-hijos', () => ({ PreguntaHijos: () => <h2>Pregunta de hijos</h2> }))
// odd/tasks/recien-llegados.md T3: the data of Explorar's «Grupo de Vida» and «Quiero servir», and their client tiles.
jest.mock('@/lib/inicio/cargar-explorar', () => ({ cargarExplorar: (...a: unknown[]) => cargarExplorar(...a) }))
jest.mock('@/components/inicio/tile-interes', () => ({
  TileInteres: ({ tile, datos }: { tile: string; datos: unknown }) => <button type="button" data-datos={JSON.stringify(datos)}>{`Tile ${tile}`}</button>,
}))
jest.mock('@/components/navegacion/aviso-sin-acceso', () => ({ AvisoSinAcceso: () => <p data-testid="aviso-sin-acceso" /> }))
jest.mock('@/components/ui/sistema-diseno', () => ({
  ...jest.requireActual('@/components/ui/sistema-diseno'),
  PaginaSistema: ({ children, acciones }: { children: React.ReactNode; acciones?: React.ReactNode }) => (
    <main>
      {acciones}
      {children}
    </main>
  ),
}))

import PaginaInicio from '@/app/(auth)/dashboard/page'

const hechos = (h: Partial<HechosInicio>): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', ...h })

const ok = <T,>(datos: T) => ({ estado: 'ok' as const, datos })
// What cargarCopiloto returns for each scope (lib/copiloto/cargar.ts); the director general has no church-only blocks.
function copiloto(alcance: string) {
  const iglesia = alcance === 'iglesia'
  return {
    alcance,
    gruposVida: ok({ grupos: 62, sanos: 47, requierenAtencion: 0, enRiesgo: 0, porSemana: [{ semana: '2026-11-30', porcentaje: 76, presentes: 486, gruposConReporte: 62, gruposActivos: 62 }] }),
    unoAUno: ok({ lideres: 52, alDia: 52, atrasados: 0 }),
    interesados: ok({ interesados: 46, cortoPlazo: 21, grupoVida: 14, porUbicar: 32 }),
    dreamTeam: iglesia ? ok({ servidoresActivos: 268, personas: 270, personasEnOrden: 219, porcentajeEnOrden: 81, pendientes: [], turnosSinCubrir: 0 }) : null,
    ninos: iglesia ? ok([{ fecha: '2026-12-06', valor: 162 }]) : null,
    estudiantes: iglesia ? ok([{ fecha: '2026-12-06', valor: 88 }]) : null,
    talleres: iglesia ? ok({ edicionesAbiertas: 4, inscritosActivos: 226, inscripcionesPorAprobar: 0, aprobadosSinGrupo: 5, certificadosDelMes: 9 }) : null,
    soporte: iglesia ? ok({ abiertos: 0, sinAsignar: 0 }) : null,
  }
}

// What cargarDireccion returns for the Dirección de Niños (lib/copiloto/cargar-direccion.ts, T5).
function direccionNinos(direccion: string) {
  return {
    ...jest.requireActual('@/lib/copiloto/cargar-direccion').direccionSinLeer(direccion),
    unoAUno: ok({ lideres: 7, alDia: 6, atrasados: 1 }),
    dreamTeam: ok({ servidoresActivos: 56, personas: 60, personasEnOrden: 47, porcentajeEnOrden: 79, pendientes: [], turnosSinCubrir: 0 }),
    areas: ok([]),
    ninos: ok([{ fecha: '2026-12-06', valor: 162 }]),
    programasNinos: ok([{ fecha: '2026-12-06', primeraVez: 6, waumba: 112, upstreet: 50 }]),
    coberturaNinos: ok({ fecha: '2026-12-13', puestos: 0, puestosCubiertos: 0, porcentaje: null, turnosSinCubrir: 0, areas: [] }),
  }
}

describe('PaginaInicio', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } })
    cargarGruposMiembro.mockResolvedValue({})
    cargarCumpleanosGrupos.mockResolvedValue([])
    cargarTablero.mockResolvedValue({ rol: 'miembro', widgets: {}, campusId: null, contextos: null })
    personasDelTablero.mockReturnValue(null)
    cargarCopiloto.mockImplementation(async (_s: unknown, alcance: string) => copiloto(alcance))
    cargarDireccion.mockImplementation(async (_s: unknown, direccion: string) => direccionNinos(direccion))
    cargarACargo.mockResolvedValue([])
    cargarMisHijosDashboard.mockResolvedValue(null)
    cargarMisServiciosPanel.mockResolvedValue(null)
    cargarMiServicioDreamTeam.mockResolvedValue([])
    cargarNotasLideres.mockResolvedValue([])
    cargarTalleresAbiertos.mockResolvedValue(null)
    cargarExplorar.mockResolvedValue({ grupoVida: null, servir: null })
  })

  it('si las credenciales fallan, el inicio carga igual sin roles', async () => {
    resolverCredenciales.mockRejectedValueOnce(new Error('caida'))
    cargarHechosInicio.mockResolvedValue(hechos({ grupos: [], hizoProximoPaso: false }))

    render(await PaginaInicio())

    expect(screen.getAllByRole('heading', { level: 1, name: 'Hola, Carlos' }).length).toBeGreaterThan(0)
    expect(cargarHechosInicio).toHaveBeenCalledWith(expect.anything(), expect.anything(), undefined)
  })

  it('miembro de un grupo: carga su grupo y no el tablero', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios', rol: 'Miembro' }], hizoProximoPaso: false }))

    render(await PaginaInicio())

    expect(screen.getAllByRole('heading', { level: 1, name: 'Hola, Carlos' }).length).toBeGreaterThan(0)
    expect(cargarGruposMiembro).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ authId: 'auth-1', usuarioId: 'u-1', grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios' }] }))
    expect(cargarTablero).not.toHaveBeenCalled()
    expect(cargarACargo).not.toHaveBeenCalled()
    // odd/tasks/copiloto.md T4: everyone else keeps the home without the copiloto.
    expect(cargarCopiloto).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 2, name: 'Mi grupo de vida' })).toBeInTheDocument()
  })

  it('miembro: los cumpleaños de su grupo, sin leer el tablero (S14a)', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios', rol: 'Miembro' }] }))
    cargarCumpleanosGrupos.mockResolvedValue([{ id: 'u-2', nombre: 'Ana Pérez', fecha: '2026-11-12', contexto: 'Matrimonios' }])

    render(await PaginaInicio())

    expect(cargarCumpleanosGrupos).toHaveBeenCalledWith(supabase, expect.objectContaining({ authId: 'auth-1', usuarioId: 'u-1', grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios' }] }))
    expect(cargarTablero).not.toHaveBeenCalled()
    const cumpleanos = screen.getByRole('region', { name: 'Próximos cumpleaños' })
    expect(within(cumpleanos).getByText('Ana Pérez')).toBeInTheDocument()
    expect(within(cumpleanos).getByText('Matrimonios')).toBeInTheDocument()
  })

  it('líder que además es miembro de otro grupo: una sección con ambos, sin repetir personas', async () => {
    cargarHechosInicio.mockResolvedValue(
      hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Líder' }, { grupoId: 'g-2', nombre: 'Matrimonios', rol: 'Miembro' }] }),
    )
    cargarTablero.mockResolvedValue({
      rol: 'lider',
      widgets: { proximos_cumpleanos_grupo: [{ id: 'u-9', nombre_completo: 'Ramón Pérez', proximo: '2026-11-12' }] },
      campusId: null,
      contextos: null,
    })
    cargarCumpleanosGrupos.mockResolvedValue([
      { id: 'u-9', nombre: 'Ramón Pérez', fecha: '2026-11-12', contexto: 'Matrimonios' },
      { id: 'u-2', nombre: 'Ana Pérez', fecha: '2026-11-13', contexto: 'Matrimonios' },
    ])

    render(await PaginaInicio())

    expect(cargarCumpleanosGrupos).toHaveBeenCalledWith(supabase, expect.objectContaining({ grupos: [{ grupoId: 'g-2', nombre: 'Matrimonios' }] }))
    expect(screen.getAllByRole('region', { name: 'Próximos cumpleaños' })).toHaveLength(1)
    const filas = within(screen.getByRole('region', { name: 'Próximos cumpleaños' })).getAllByRole('listitem')
    expect(filas.map((f) => f.textContent)).toEqual([expect.stringContaining('Ramón Pérez'), expect.stringContaining('Ana Pérez')])
    expect(filas[0]).toHaveTextContent('Hombres +36')
  })

  it('directora de etapa sin grupo propio también pide cumpleaños (grupos anteriores y etiquetas, S4)', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ etapasDirigidas: ['sl-1'] }))

    render(await PaginaInicio())

    expect(cargarCumpleanosGrupos).toHaveBeenCalledTimes(1)
  })

  // odd/tasks/copiloto.md T4 (S1, S5): the copiloto replaces «Visión general».
  it('admin: el copiloto de toda la iglesia con «Lo tuyo», «Modo reunión» y los contextos', async () => {
    const tablero = { rol: 'admin', widgets: {}, campusId: null, contextos: <p>Contextos de la sesión</p> }
    cargarTablero.mockResolvedValue(tablero)
    personasDelTablero.mockReturnValue({ personas: 1214, nuevos: 38 })
    cargarHechosInicio.mockResolvedValue(hechos({ esAdminOPastor: true, pendientes: { ...HECHOS_VACIOS.pendientes, gruposSinCasa: 4, solicitudesGrupo: 5 } }))

    render(await PaginaInicio())

    expect(cargarCopiloto).toHaveBeenCalledWith(supabase, 'iglesia', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    expect(personasDelTablero).toHaveBeenCalledWith(tablero)
    expect(cargarACargo).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'Visión general' })).not.toBeInTheDocument()
    const atencion = screen.getByRole('region', { name: 'Requiere atención hoy' })
    expect(within(atencion).getByRole('link', { name: /Solicitudes para unirse a un grupo/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Grupos de Vida' })).getByRole('link', { name: /4 sin casa anfitriona/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Lo tuyo' })).getByRole('region', { name: 'Explorar' })).toBeInTheDocument()
    expect(screen.getByText('Contextos de la sesión')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Modo reunión' })).toHaveAttribute('href', '/dashboard/copiloto/pantalla')
  })

  it('director general: el copiloto de su alcance, sin su segmento repetido ni «Modo reunión» (S2)', async () => {
    cargarTablero.mockResolvedValue({ rol: 'director-general', widgets: {}, campusId: null, contextos: null })
    cargarHechosInicio.mockResolvedValue(hechos({ segmentosDirigidos: ['seg-1'], etapasDirigidas: ['sl-1'] }))
    cargarACargo.mockResolvedValue([null])

    render(await PaginaInicio())

    expect(cargarCopiloto).toHaveBeenCalledWith(supabase, 'director-general', expect.any(String))
    // His segmento is the copiloto; only the etapa stays in «Lo tuyo».
    expect(cargarACargo).toHaveBeenCalledWith(supabase, expect.objectContaining({ cargos: [{ tipo: 'etapa', directorEtapaId: 'sl-1' }] }))
    expect(screen.getByRole('region', { name: 'Grupos de Vida de tu alcance' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Dream Team' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Modo reunión' })).not.toBeInTheDocument()
  })

  it('pastor con un servicio por confirmar: «Te toca responder» arriba con la tarjeta de DPS; su equipo queda en «Lo tuyo»', async () => {
    const servicio = { servicioId: 's-1', equipoId: 'eq-1', nivel: 'voluntario' }
    cargarHechosInicio.mockResolvedValue(hechos({ esAdminOPastor: true, serviciosActivos: [servicio] }))
    cargarMisServiciosPanel.mockResolvedValue({ servicios: [{}], avisos: [], porResponder: 1, fechasBloqueadas: 0 })

    render(await PaginaInicio())

    const teToca = screen.getByRole('region', { name: 'Te toca responder' })
    expect(within(teToca).getByRole('heading', { level: 2, name: 'Mis servicios · 1' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { name: /Mis servicios/ })).toHaveLength(1)
  })

  // odd/tasks/copiloto.md T5 (S4, S5): a director gets the copiloto of their dirección, keeping their home in «Lo tuyo».
  describe('copiloto de dirección', () => {
    const directora = (a: Partial<HechosInicio> = {}) =>
      hechos({
        direcciones: ['ninos'],
        serviciosActivos: [{ servicioId: 's-1', equipoId: 'eq-ninos', nivel: 'director' }],
        hijos: 1,
        pendientes: { ...HECHOS_VACIOS.pendientes, marcarProximoPaso: 3, reportesSinCargar: 1 },
        grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios', rol: 'Líder' }],
        ...a,
      })

    it('directora de Niños: su copiloto, con lo de su área en «Requiere atención hoy» y todo lo suyo en «Lo tuyo»', async () => {
      cargarHechosInicio.mockResolvedValue(directora())
      cargarACargo.mockResolvedValue([null, null])
      cargarMisHijosDashboard.mockResolvedValue({ hijos: [{ id: 'n-1', nombre: 'Sofía' }], prechecks: {} })

      render(await PaginaInicio())

      expect(cargarDireccion).toHaveBeenCalledWith(supabase, 'ninos')
      expect(cargarCopiloto).not.toHaveBeenCalled()
      expect(screen.getAllByText((_t, el) => el?.textContent === '2 temas requieren atención hoy · Dirección de Niños').length).toBeGreaterThan(0)
      const atencion = screen.getByRole('region', { name: 'Requiere atención hoy' })
      expect(within(atencion).getByRole('link', { name: /Marcar Próximo Paso/ })).toBeInTheDocument()
      expect(within(atencion).getByRole('link', { name: /Líderes atrasados con sus 1 a 1/ })).toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'Niños por domingo' })).toBeInTheDocument()
      // Nothing lost (S5): her group, her área, her child and her own report stay hers.
      const loTuyo = screen.getByRole('region', { name: 'Lo tuyo' })
      expect(within(loTuyo).getByRole('heading', { name: 'Mis hijos' })).toBeInTheDocument()
      expect(cargarACargo).toHaveBeenCalledWith(
        supabase,
        expect.objectContaining({ cargos: [{ tipo: 'grupo-lider', grupoId: 'g-1', nombre: 'Matrimonios' }, { tipo: 'area-dream-team', equipoId: 'eq-ninos', servicioId: 's-1' }] }),
      )
      expect(within(loTuyo).getByRole('link', { name: /Reportes de asistencia sin cargar/ })).toBeInTheDocument()
      expect(within(loTuyo).queryByText('Marcar Próximo Paso')).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Modo reunión' })).not.toBeInTheDocument()
    })

    it('si su copiloto se rechaza, cada bloque muestra su error y «Lo tuyo» sigue', async () => {
      const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
      cargarHechosInicio.mockResolvedValue(directora())
      cargarDireccion.mockRejectedValue(new Error('caida'))

      render(await PaginaInicio())

      const atencion = screen.getByRole('region', { name: 'Requiere atención hoy' })
      expect(within(atencion).getByText('No pudimos leer: Dream Team, 1 a 1, Cobertura de Niños')).toBeInTheDocument()
      // Nothing lost (S5): the home's pendientes the dirección covers stay in «Requiere atención hoy», not in «Lo tuyo».
      expect(within(atencion).getByRole('link', { name: /Marcar Próximo Paso/ })).toHaveTextContent('3')
      expect(within(screen.getByRole('region', { name: 'Lo tuyo' })).queryByText('Marcar Próximo Paso')).not.toBeInTheDocument()
      expect(within(screen.getByRole('region', { name: 'Voluntarios' })).getByText('No pudimos leer la cobertura de Niños')).toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'Lo tuyo' })).toBeInTheDocument()
      consola.mockRestore()
    })

    // «En vivo» and «Niños hoy» without its totals come from the same decision (decidirCopiloto).
    it.each([
      ['ninos', true],
      ['experiencia', true],
      ['estudiantes', true],
      ['conexion', false],
      ['grupos-vida', false],
      ['dps', false],
    ] as const)('con un turno en vivo, la dirección %s muestra «En vivo»: %s', async (direccion, muestra) => {
      const enCurso = { campusId: 'c', turnoId: 't-1', turno: 'Primer servicio', hora: '09:00', adentro: 40, salieron: 0, esperados: 45, voluntariosFaltantes: 1 }
      const estudiante = { ambitoId: 'a', ambito: null, campusId: null, campus: null, turnoId: 't-1', turno: 'Primer servicio', hora: '09:00', fecha: null, grupos: 6, presentes: 61, ausentes: 3, visitantes: 2, sinMarcar: 0 }
      cargarHechosInicio.mockResolvedValue(
        directora({
          direcciones: [direccion],
          ninos: { coordinador: { turnosSinCubrir: 0, enVivo: [enCurso] } },
          estudiantes: { subarea: { enVivo: [estudiante], voluntarios: [], totales: [] } },
        } as Partial<HechosInicio>),
      )

      render(await PaginaInicio())

      expect(cargarDireccion).toHaveBeenCalledWith(supabase, direccion)
      if (muestra) expect(screen.getByRole('region', { name: /^En vivo/ })).toBeInTheDocument()
      else expect(screen.queryByRole('region', { name: /^En vivo/ })).not.toBeInTheDocument()
    })

    it('un coordinador de área (sin dirección) conserva su inicio sin copiloto', async () => {
      cargarHechosInicio.mockResolvedValue(hechos({ serviciosActivos: [{ servicioId: 's-1', equipoId: 'eq-1', nivel: 'coordinador' }] }))

      render(await PaginaInicio())

      expect(cargarDireccion).not.toHaveBeenCalled()
      expect(screen.queryByRole('region', { name: 'Lo tuyo' })).not.toBeInTheDocument()
    })
  })

  // A loader that rejects degrades its own part, never the whole home.
  it('si el copiloto se rechaza, cada bloque muestra su error y el inicio sigue', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    cargarHechosInicio.mockResolvedValue(hechos({ esAdminOPastor: true }))
    cargarCopiloto.mockRejectedValue(new Error('caida'))

    render(await PaginaInicio())

    expect(screen.getAllByRole('heading', { level: 1, name: 'Hola, Carlos' }).length).toBeGreaterThan(0)
    const atencion = screen.getByRole('region', { name: 'Requiere atención hoy' })
    expect(within(atencion).getByText('No pudimos leer: Grupos de Vida, Dream Team, Talleres, 1 a 1, Soporte')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Lo tuyo' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Modo reunión' })).toBeInTheDocument()
    consola.mockRestore()
  })

  it('si los hechos se rechazan, el inicio se muestra igual, sin secciones de rol', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    cargarHechosInicio.mockRejectedValue(new Error('caida'))

    render(await PaginaInicio())

    expect(screen.getAllByRole('heading', { level: 1, name: 'Hola, Carlos' }).length).toBeGreaterThan(0)
    expect(cargarCopiloto).not.toHaveBeenCalled()
    consola.mockRestore()
  })

  it('si el tablero se rechaza, el copiloto sigue sin los totales de personas', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    cargarHechosInicio.mockResolvedValue(hechos({ esAdminOPastor: true }))
    cargarTablero.mockRejectedValue(new Error('caida'))

    render(await PaginaInicio())

    expect(personasDelTablero).toHaveBeenCalledWith(null)
    expect(screen.getByRole('region', { name: 'Requiere atención hoy' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Lo tuyo' })).toBeInTheDocument()
    consola.mockRestore()
  })

  it('líder: carga sus cargos y muestra su grupo', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Líder' }] }))
    cargarACargo.mockResolvedValue([
      { tipo: 'grupo-lider', grupoId: 'g-1', nombre: 'Hombres +36', proximaReunion: null, lugar: null, miembros: 12, ultimaReunion: null, ausentes: [], nuevos: 0 },
    ])

    render(await PaginaInicio())

    expect(cargarACargo).toHaveBeenCalledWith(supabase, {
      authId: 'auth-1',
      usuarioId: 'u-1',
      hoy: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      cargos: [{ tipo: 'grupo-lider', grupoId: 'g-1', nombre: 'Hombres +36' }],
    })
    expect(cargarCopiloto).not.toHaveBeenCalled()
    expect(cargarNotasLideres).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 2, name: 'Grupo que lidero' })).toBeInTheDocument()
  })

  it('líder: los cumpleaños de su grupo en su propia sección, con el grupo como contexto (S12)', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Líder' }] }))
    cargarTablero.mockResolvedValue({
      rol: 'lider',
      widgets: { proximos_cumpleanos_grupo: [{ id: 'u-9', nombre_completo: 'Ramón Pérez', proximo: '2026-11-12' }] },
      campusId: null,
      contextos: null,
    })

    render(await PaginaInicio())

    const cumpleanos = screen.getByRole('region', { name: 'Próximos cumpleaños' })
    expect(within(cumpleanos).getByText('Ramón Pérez')).toBeInTheDocument()
    // Labelled by tipo, as the members' list (gdv-lider-miembro S4).
    expect(within(cumpleanos).getByText('Grupo de Vida · Hombres +36')).toBeInTheDocument()
  })

  it('directora de etapa: carga las notas de líderes y los cumpleaños de su alcance (S11, S12)', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ etapasDirigidas: ['sl-1'] }))
    cargarTablero.mockResolvedValue({
      rol: 'director-etapa',
      widgets: { proximos_cumpleanos_alcance: [{ id: 'u-9', nombre_completo: 'Gladys Piña', proximo: '2026-11-12' }] },
      campusId: null,
      contextos: null,
    })
    cargarNotasLideres.mockResolvedValue([
      { eventoId: 'e-1', grupoId: 'g-1', grupo: 'El Ujano', nota: 'Oramos por Gladys', lider: 'Yelitza Rodríguez', presentes: 9, total: 12, fecha: '2026-11-05' },
    ])

    render(await PaginaInicio())

    expect(cargarNotasLideres).toHaveBeenCalledWith(supabase, 'auth-1')
    expect(within(screen.getByRole('region', { name: 'Notas de líderes' })).getByText('Oramos por Gladys')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Próximos cumpleaños' })).getByText('Gladys Piña')).toBeInTheDocument()
  })

  it('si las notas no cargan, solo se oculta ese bloque; si el tablero falla, solo los cumpleaños', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ segmentosDirigidos: ['seg-1'] }))
    cargarTablero.mockResolvedValue({ rol: 'director-general', widgets: { proximos_cumpleanos: [{ id: 'u-9', nombre_completo: 'Ana Pérez', proximo: '2026-11-12' }] }, campusId: null, contextos: null })
    cargarNotasLideres.mockResolvedValue([])

    const { unmount } = render(await PaginaInicio())

    expect(screen.queryByRole('region', { name: 'Notas de líderes' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Próximos cumpleaños' })).toBeInTheDocument()
    unmount()

    cargarTablero.mockResolvedValue(null)
    cargarNotasLideres.mockResolvedValue([
      { eventoId: 'e-1', grupoId: 'g-1', grupo: 'El Ujano', nota: 'Oramos por Gladys', lider: null, presentes: null, total: null, fecha: '2026-11-05' },
    ])

    render(await PaginaInicio())

    expect(screen.getByRole('region', { name: 'Notas de líderes' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Próximos cumpleaños' })).not.toBeInTheDocument()
  })

  it('si el tablero no carga, los cargos y el resto siguen', async () => {
    cargarTablero.mockResolvedValue(null)
    cargarHechosInicio.mockResolvedValue(hechos({ etapasDirigidas: ['sl-1'] }))
    cargarACargo.mockResolvedValue([null])

    render(await PaginaInicio())

    expect(screen.queryByRole('heading', { name: /Mi etapa/ })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Explorar' })).toBeInTheDocument()
  })

  it('con hijos muestra la tarjeta de Mis hijos', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ hijos: 1 }))
    cargarMisHijosDashboard.mockResolvedValue({ hijos: [{ id: 'n-1', nombre: 'Sofía' }], prechecks: {} })

    render(await PaginaInicio())

    expect(screen.getByRole('heading', { level: 2, name: 'Mis hijos' })).toBeInTheDocument()
  })

  // odd/tasks/mis-hijos-unificado.md S1: the children question until the adult answers.
  it('sin hijos y sin responder muestra la pregunta de hijos; tras responder, no', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ respuestaHijos: null, hijos: 0 }))
    const { unmount } = render(await PaginaInicio())
    expect(screen.getByRole('heading', { level: 2, name: 'Pregunta de hijos' })).toBeInTheDocument()
    unmount()

    cargarHechosInicio.mockResolvedValue(hechos({ respuestaHijos: 'no', hijos: 0 }))
    render(await PaginaInicio())
    expect(screen.queryByRole('heading', { level: 2, name: 'Pregunta de hijos' })).toBeNull()
  })

  it('convocado en DPS: muestra Mis servicios en su lugar y lo suma a Para responder (S2)', async () => {
    cargarMisServiciosPanel.mockResolvedValue({ servicios: [{}], avisos: [], porResponder: 2, fechasBloqueadas: 0 })
    cargarHechosInicio.mockResolvedValue(hechos({ pendientes: { ...HECHOS_VACIOS.pendientes, solicitudesGrupo: 1 } }))

    const { container } = render(await PaginaInicio())

    const ranura = container.querySelector('#mis-servicios') as HTMLElement
    expect(within(ranura).getByRole('heading', { level: 2, name: 'Mis servicios · 2' })).toBeInTheDocument()
    expect(container.querySelector('a[href="#mis-servicios"]')).not.toBeNull()
  })

  // odd/tasks/ninos-estudiantes-rol.md T4, T5 (S1, S5).
  it('pasa a los hechos las credenciales de Niños y Estudiantes que ya resolvió el menú', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({}))

    render(await PaginaInicio())

    expect(cargarHechosInicio).toHaveBeenCalledWith(supabase, { id: 'auth-1' }, CREDENCIALES)
  })

  it('el salón de Niños de hoy va en Mis servicios aunque no haya servicios de DPS (S1)', async () => {
    cargarHechosInicio.mockResolvedValue(
      hechos({
        serviciosActivos: [{ servicioId: 'sv-1', equipoId: 'eq-1', nivel: 'voluntario' }],
        ninosHoy: [{ turnoId: 't-1', turno: 'Primer servicio', hora: '09:00:00', salonId: 's-1', salon: 'Bebés', rol: null }],
      }),
    )

    const { container } = render(await PaginaInicio())

    const ranura = container.querySelector('#mis-servicios') as HTMLElement
    expect(within(ranura).getByRole('heading', { level: 2, name: 'Mis servicios · 0 · Niños 1' })).toBeInTheDocument()
  })

  it('un líder solo de Estudiantes carga su cargo sin leer el tablero (S5)', async () => {
    const grupo = { grupoId: 'ge-1', nombre: 'Varones 1er año', horario: [], miembros: 14, visitantes: 3, visitantesPorConfirmar: 0 }
    cargarHechosInicio.mockResolvedValue(hechos({ estudiantes: { lidera: [grupo] } }))

    render(await PaginaInicio())

    expect(cargarACargo).toHaveBeenCalledWith(supabase, expect.objectContaining({ cargos: [{ tipo: 'grupo-estudiantes', grupo }] }))
    expect(cargarTablero).not.toHaveBeenCalled()
  })

  // odd/tasks/talleres-rol.md T3 (S2): the taller group brings its own counts.
  it('un líder solo de un grupo de taller carga su cargo sin leer el tablero (S2)', async () => {
    const grupo = {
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
    }
    cargarHechosInicio.mockResolvedValue(hechos({ talleresLidera: [grupo] }))

    render(await PaginaInicio())

    expect(cargarACargo).toHaveBeenCalledWith(supabase, expect.objectContaining({ cargos: [{ tipo: 'grupo-taller', grupo }] }))
    expect(cargarTablero).not.toHaveBeenCalled()
  })

  // odd/tasks/mi-servicio-dream-team.md, S3: «Tu equipo» next to the DPS card, only with an active servicio.
  describe('«Tu equipo» (S3)', () => {
    const SERVICIO_ACTIVO = { servicioId: '11111111-1111-4111-8111-111111111111', equipoId: '22222222-2222-4222-8222-222222222222', nivel: 'voluntario' }
    const MI_SERVICIO = mapMiServicio([
      {
        servicio_id: SERVICIO_ACTIVO.servicioId,
        equipo: { id: SERVICIO_ACTIVO.equipoId, nombre: 'Cámaras', ruta: ['Producción', 'Cámaras'] },
        rol: { nombre: 'Operador de cámara', nivel: 'voluntario' },
        turnos: [{ id: '33333333-3333-4333-8333-333333333333', nombre: 'Primer servicio', dia_semana: 0, hora: '09:00', tipo: 'semanal', frecuencia: 'semanal', fechas: [] }],
        companeros: [{ persona_id: '44444444-4444-4444-8444-444444444444', nombre: 'Ana', apellido: 'Pérez', rol: 'Líder' }],
      },
    ])

    it('un servidor ve su equipo, rol y próximas tres fechas en la ranura, junto a DPS', async () => {
      cargarHechosInicio.mockResolvedValue(hechos({ serviciosActivos: [SERVICIO_ACTIVO] }))
      cargarMisServiciosPanel.mockResolvedValue({ servicios: [{}], avisos: [], porResponder: 1, fechasBloqueadas: 0 })
      cargarMiServicioDreamTeam.mockResolvedValue(MI_SERVICIO)

      const { container } = render(await PaginaInicio())

      expect(cargarMiServicioDreamTeam).toHaveBeenCalledWith(supabase)
      const ranura = container.querySelector('#mis-servicios') as HTMLElement
      expect(within(ranura).getByRole('heading', { level: 2, name: 'Mis servicios · 1' })).toBeInTheDocument()
      const equipo = within(ranura).getByRole('region', { name: 'Próximos turnos del equipo' })
      expect(within(equipo).getByRole('article', { name: 'Cámaras' })).toHaveTextContent('Operador de cámara')
      expect(within(equipo).getAllByRole('listitem')).toHaveLength(3)
      expect(within(equipo).getByRole('link', { name: 'Ver mi servicio' })).toHaveAttribute('href', '/mis-servicios')
      // The teammates stay on /mis-servicios.
      expect(within(equipo).queryByText('Ana Pérez')).toBeNull()
    })

    it('sin servicio activo no la pide', async () => {
      cargarHechosInicio.mockResolvedValue(hechos({}))

      render(await PaginaInicio())

      expect(cargarMiServicioDreamTeam).not.toHaveBeenCalled()
      expect(screen.queryByRole('region', { name: 'Próximos turnos del equipo' })).toBeNull()
    })

    it('si no carga, no hay tarjeta y la de DPS sigue', async () => {
      cargarHechosInicio.mockResolvedValue(hechos({ serviciosActivos: [SERVICIO_ACTIVO] }))
      cargarMisServiciosPanel.mockResolvedValue({ servicios: [{}], avisos: [], porResponder: 1, fechasBloqueadas: 0 })
      cargarMiServicioDreamTeam.mockResolvedValue(null)

      render(await PaginaInicio())

      expect(screen.queryByRole('region', { name: 'Próximos turnos del equipo' })).toBeNull()
      expect(screen.getByRole('heading', { level: 2, name: 'Mis servicios · 1' })).toBeInTheDocument()
    })
  })

  it('sin servicios ni avisos no muestra Mis servicios', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({}))

    render(await PaginaInicio())

    expect(screen.queryByRole('heading', { name: /Mis servicios/ })).toBeNull()
  })

  // S15: the Talleres tile says how many have open enrollment, read with the person's client.
  it('Explorar: cuenta los talleres con inscripción abierta para la persona', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ hizoProximoPaso: true, hijos: 1 }))
    cargarTalleresAbiertos.mockResolvedValue(3)

    render(await PaginaInicio())

    expect(cargarTalleresAbiertos).toHaveBeenCalledWith(supabase, { hizoProximoPaso: true })
    const explorar = screen.getByRole('region', { name: 'Explorar' })
    expect(within(explorar).getByRole('link', { name: /Talleres/ })).toHaveTextContent('3 con inscripción abierta')
    expect(within(explorar).queryByRole('link', { name: /Inscribir a mis hijos/ })).toBeNull()
  })

  it('Explorar: si no se pudo contar, «Ver talleres»', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({}))

    render(await PaginaInicio())

    expect(within(screen.getByRole('region', { name: 'Explorar' })).getByRole('link', { name: /Talleres/ })).toHaveTextContent('Ver talleres')
  })

  // odd/tasks/recien-llegados.md T3 (S1, S5): the tiles' data only for the tiles present, handed to each tile.
  it('Explorar de recién llegados: carga Grupo de Vida y Quiero servir y se los pasa a sus tiles', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ hizoProximoPaso: true }))
    const grupoVida = { mio: null, cortoPlazo: [{ id: 't-1', slug: 'parejas', nombre: 'Parejas', abierto: true }] }
    const servir = { mia: null, areas: [] }
    cargarExplorar.mockResolvedValue({ grupoVida, servir })

    render(await PaginaInicio())

    expect(cargarExplorar).toHaveBeenCalledWith(supabase, ['talleres', 'grupo-vida', 'servir'])
    const explorar = screen.getByRole('region', { name: 'Explorar' })
    expect(within(explorar).getByRole('button', { name: 'Tile grupo-vida' })).toHaveAttribute('data-datos', JSON.stringify(grupoVida))
    expect(within(explorar).getByRole('button', { name: 'Tile servir' })).toHaveAttribute('data-datos', JSON.stringify(servir))
  })

  it('Explorar: sin Próximo Paso, Quiero servir lleva allí y no lee las áreas', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({ hizoProximoPaso: false, grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios', rol: 'Miembro' }] }))

    render(await PaginaInicio())

    expect(cargarExplorar).not.toHaveBeenCalled()
    const explorar = screen.getByRole('region', { name: 'Explorar' })
    expect(within(explorar).getByRole('link', { name: /Quiero servir/ })).toHaveAttribute('href', '/proximo-paso')
    expect(within(explorar).getByRole('link', { name: /Talleres/ })).toHaveTextContent('Sugerido: Próximo Paso')
  })

  it('sin sesión va a / (no existe /login, S4)', async () => {
    getUser.mockResolvedValue({ data: { user: null } })

    await expect(PaginaInicio()).rejects.toThrow('redirect /')
    expect(redirect).toHaveBeenCalledWith('/')
    expect(cargarHechosInicio).not.toHaveBeenCalled()
  })

  it('al volver de una página negada muestra el aviso (S3); sin la marca, no', async () => {
    cargarHechosInicio.mockResolvedValue(hechos({}))

    const { unmount } = render(await PaginaInicio({ searchParams: Promise.resolve({ 'sin-acceso': '1' }) }))
    expect(screen.getByTestId('aviso-sin-acceso')).toBeInTheDocument()
    unmount()

    render(await PaginaInicio({ searchParams: Promise.resolve({}) }))
    expect(screen.queryByTestId('aviso-sin-acceso')).not.toBeInTheDocument()
  })
})

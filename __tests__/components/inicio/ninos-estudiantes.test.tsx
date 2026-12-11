/**
 * Niños and Estudiantes on the home per role (odd/tasks/ninos-estudiantes-rol.md
 * T5, S1-S5). The sections come from decidirSecciones and the facts from the
 * RPC payloads through the loaders' parse, as on the page; the payloads carry
 * a child's and a student's name that must never reach the screen (S4, S5).
 * Every person is fictitious.
 */
import { render, screen, within } from '@testing-library/react'

import { PantallaInicio } from '@/components/inicio/pantalla-inicio'
import { TarjetaMisServicios } from '@/components/mis-servicios/tarjeta-mis-servicios'
import type { DatosCargo } from '@/lib/inicio/cargar-a-cargo'
import { decidirCopiloto } from '@/lib/inicio/decidir-copiloto'
import { decidirSecciones } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'
import { leerMisServicios } from '@/lib/platform/dps/avisos'
import { parseMiGrupoEstudiantes, parseResumenEstudiantesInicio } from '@/lib/platform/estudiantes/inicio'
import { parseMiServicioNinosHoy, parseResumenNinosInicio } from '@/lib/platform/ninos/inicio'

jest.mock('@/lib/actions/dps-avisos.actions', () => ({ responderServicioDps: jest.fn(), marcarAvisoVistoDps: jest.fn() }))
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }) }))

const hechos = (h: Partial<HechosInicio>): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', hizoProximoPaso: true, ...h })

const NINO = 'Sofía Pérez'
const ESTUDIANTE = 'Mateo Díaz'

const SALON_RAW = {
  salon_id: 's-1',
  salon: 'Exploradores',
  campus_id: 'c-1',
  turno_id: 't-1',
  turno: 'Primer servicio',
  hora: '09:00:00',
  ninos_dentro: 12,
  con_alertas: 2,
  precheck_llegando: 3,
  voluntarios_esperados: 5,
  voluntarios_presentes: 4,
  nino: NINO,
  alergias: 'Maní',
}
const OPERADOR_RAW = { prechecks: [{ campus_id: 'c-1', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', pendientes: 6, padre: NINO }] }
const COORDINADOR_RAW = {
  en_vivo: [{ campus_id: 'c-1', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', adentro: 40, salieron: 5, esperados: 7, voluntarios_faltantes: 2 }],
  turnos_sin_cubrir: 3,
}

function pintar(h: HechosInicio, extra: { misServicios?: React.ReactNode; misHijos?: React.ReactNode } = {}) {
  const secciones = decidirSecciones(h)
  const aCargo = secciones.find((s) => s.id === 'a-cargo')?.cargos as DatosCargo[] | undefined
  return render(<PantallaInicio nombre="Daniela Rojas" hoy="2026-12-06" secciones={secciones} aCargo={aCargo} {...extra} />)
}

const region = (nombre: string | RegExp) => screen.getByRole('region', { name: nombre })
const enlace = (dentro: HTMLElement, nombre: string | RegExp) => within(dentro).getByRole('link', { name: nombre })

describe('Niños hoy (S2-S4)', () => {
  it('líder de salón: atajo a su salón y solo conteos, sin nombres ni alergias', () => {
    const { container } = pintar(hechos({ ninos: parseResumenNinosInicio({ salones: [SALON_RAW] }) }))

    const salon = region(/Niños hoy · Exploradores/)
    expect(enlace(salon, 'Abrir salón')).toHaveAttribute('href', '/ninos/salon?salon=s-1&turno=t-1')
    const metricas = within(salon).getByRole('group', { name: /Métricas/ })
    expect(within(metricas).getByText('Dentro').closest('[data-metrica]')).toHaveTextContent('12')
    expect(within(metricas).getByText('Con alertas').closest('[data-metrica]')).toHaveTextContent('2')
    expect(within(metricas).getByText('Pre-check llegando').closest('[data-metrica]')).toHaveTextContent('3')
    expect(within(metricas).getByText('Voluntarios').closest('[data-metrica]')).toHaveTextContent('4')
    expect(within(salon).getByText(/de 5 esperados/)).toBeInTheDocument()
    expect(container).not.toHaveTextContent(NINO)
    expect(container).not.toHaveTextContent('Maní')
  })

  it('operador: atajos Check-in y Cartel QR y los pre-checks pendientes', () => {
    const { container } = pintar(hechos({ ninos: parseResumenNinosInicio({ salones: [SALON_RAW], operador: OPERADOR_RAW }) }))

    const mesa = region(/Niños hoy · Check-in/)
    expect(enlace(mesa, 'Check-in')).toHaveAttribute('href', '/ninos/checkin')
    expect(enlace(mesa, 'Cartel QR')).toHaveAttribute('href', '/ninos/cartel')
    expect(within(mesa).getByText(/Primer servicio/).closest('[data-metrica]')).toHaveTextContent('6')
    // Who operates sees every room: no room block.
    expect(screen.queryByRole('region', { name: /Niños hoy · Exploradores/ })).toBeNull()
    expect(container).not.toHaveTextContent(NINO)
  })

  it('coordinador: En vivo, voluntarios faltantes, turnos sin cubrir y atajos Eventos / Reportes', () => {
    pintar(hechos({ ninos: parseResumenNinosInicio({ operador: OPERADOR_RAW, coordinador: COORDINADOR_RAW }) }))

    const vivo = region(/Niños hoy · En vivo/)
    expect(enlace(vivo, 'Eventos')).toHaveAttribute('href', '/ninos/eventos')
    expect(enlace(vivo, 'Reportes')).toHaveAttribute('href', '/ninos/reportes')
    const metricas = within(vivo).getByRole('group', { name: /Métricas/ })
    expect(within(metricas).getByText('Adentro').closest('[data-metrica]')).toHaveTextContent('40')
    expect(within(metricas).getByText('Pre-checks').closest('[data-metrica]')).toHaveTextContent('7')
    expect(within(metricas).getByText('Voluntarios faltantes').closest('[data-metrica]')).toHaveTextContent('2')
    expect(within(metricas).getByText('Turnos sin cubrir').closest('[data-metrica]')).toHaveTextContent('3')
    expect(enlace(vivo, /Primer servicio/)).toHaveAttribute('href', '/ninos/en-vivo?campus=c-1&turno=t-1')
    // The coordinator who also operates keeps the desk shortcuts.
    expect(region(/Niños hoy · Check-in/)).toBeInTheDocument()
  })

  // odd/tasks/copiloto.md T4: the pastor's copiloto shows the live totals in «En vivo»; «Niños hoy» in «Lo tuyo» keeps the entry points.
  it('pastor con el copiloto y «En vivo» arriba: atajos, turnos y turnos sin cubrir, sin repetir los totales de En vivo', () => {
    const h = hechos({ esAdminOPastor: true, ninos: parseResumenNinosInicio({ operador: OPERADOR_RAW, coordinador: COORDINADOR_RAW }) })
    const secciones = decidirCopiloto(h, decidirSecciones(h))?.loTuyo ?? []
    render(<PantallaInicio nombre="Daniela Rojas" hoy="2026-12-06" secciones={secciones} enColumna />)

    const vivo = region(/Niños hoy · En vivo/)
    expect(enlace(vivo, 'Ver En vivo')).toHaveAttribute('href', '/ninos/en-vivo')
    expect(enlace(vivo, 'Eventos')).toHaveAttribute('href', '/ninos/eventos')
    expect(enlace(vivo, 'Reportes')).toHaveAttribute('href', '/ninos/reportes')
    expect(enlace(vivo, /Primer servicio/)).toHaveAttribute('href', '/ninos/en-vivo?campus=c-1&turno=t-1')
    const metricas = within(vivo).getByRole('group', { name: /Métricas/ })
    expect(within(metricas).getByText('Turnos sin cubrir').closest('[data-metrica]')).toHaveTextContent('3')
    expect(within(metricas).queryByText('Adentro')).toBeNull()
    expect(within(metricas).queryByText('Pre-checks')).toBeNull()
    expect(within(metricas).queryByText('Voluntarios faltantes')).toBeNull()

    const mesa = region(/Niños hoy · Check-in/)
    expect(enlace(mesa, 'Check-in')).toHaveAttribute('href', '/ninos/checkin')
    expect(enlace(mesa, 'Cartel QR')).toHaveAttribute('href', '/ninos/cartel')
    expect(within(mesa).getByText(/Primer servicio/).closest('[data-metrica]')).toHaveTextContent('6')
    expect(within(mesa).queryByText('6 pre-checks pendientes')).toBeNull()
    expect(within(mesa).getByText('1 turno hoy')).toBeInTheDocument()
  })

  it('va después de Mis servicios y antes de Mis hijos', () => {
    pintar(
      hechos({ serviciosActivos: [{ servicioId: 'sv-1', equipoId: 'eq-1', nivel: 'voluntario' }], hijos: 1, ninos: parseResumenNinosInicio({ coordinador: COORDINADOR_RAW }) }),
      { misServicios: <p>Servicios</p>, misHijos: <p>Hijos</p> },
    )
    const servicios = document.getElementById('mis-servicios')!
    const ninos = region(/Niños hoy · En vivo/)
    const hijos = screen.getByText('Hijos')
    expect(servicios.compareDocumentPosition(ninos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(ninos.compareDocumentPosition(hijos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sin roles no aparece', () => {
    pintar(hechos({}))
    expect(screen.queryByRole('region', { name: /Niños hoy/ })).toBeNull()
  })
})

describe('Mis servicios con el salón del día (S1)', () => {
  const SIN_DPS = leerMisServicios({ servicios: [], avisos: [], por_responder: 0, fechas_bloqueadas: 0 })
  const HOY = parseMiServicioNinosHoy([
    { turno_id: 't-1', turno: 'Primer servicio', hora: '09:00:00', salon_id: 's-1', salon: 'Bebés', rol: 'Maestro' },
    { turno_id: 't-2', turno: 'Segundo servicio', hora: '11:30:00', salon_id: null, salon: null, rol: null },
  ])

  it('muestra el turno, la hora y el salón de hoy, o la mesa de anfitriones', () => {
    render(<TarjetaMisServicios inicial={SIN_DPS} hoy="2026-12-06" ninosHoy={HOY} />)

    const tarjeta = screen.getByRole('region', { name: 'Mis servicios' })
    expect(within(tarjeta).getByText('Hoy: Primer servicio 9:00 · Salón Bebés')).toBeInTheDocument()
    expect(within(tarjeta).getByText('Hoy: Segundo servicio 11:30 · Anfitriones / mesa')).toBeInTheDocument()
    expect(within(tarjeta).getByText('Maestro')).toBeInTheDocument()
    // Only Niños: no DPS link to blocked dates.
    expect(within(tarjeta).queryByRole('link', { name: /Fechas que no puedo servir/ })).toBeNull()
  })

  it('sin servicios de DPS ni de Niños no se muestra', () => {
    const { container } = render(<TarjetaMisServicios inicial={SIN_DPS} hoy="2026-12-06" ninosHoy={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('Estudiantes (S5)', () => {
  const MI_GRUPO = parseMiGrupoEstudiantes({
    grupos: [
      {
        id: 'ge-9',
        nombre: 'Chicas 2do año',
        subarea: 'Inside Out',
        zona: 'Salón 3',
        horario: [
          { nombre: 'Primer servicio', dia_semana: 0, hora: '09:00' },
          { nombre: 'Segundo servicio', dia_semana: 0, hora: '11:30' },
        ],
        lideres: [{ nombre: 'Ana', apellido: 'Rojas' }],
      },
    ],
  })
  const RESUMEN = parseResumenEstudiantesInicio({
    lidera: [{ grupo_id: 'ge-1', nombre: 'Varones 1er año', horario: [{ nombre: null, dia_semana: 5, hora: '19:00' }], miembros: 14, visitantes: 3, visitantes_por_confirmar: 2, estudiante: ESTUDIANTE }],
    subarea: {
      en_vivo: [{ ambito_id: 'a-1', ambito: 'Transit', campus_id: 'c-1', campus: 'Centro', turno_id: 't-1', turno: 'Primer servicio', hora: '09:00', fecha: '2026-12-06', grupos: 6, presentes: 40, ausentes: 8, visitantes: 4, sin_marcar: 2 }],
      voluntarios: [{ turno_id: 't-1', turno: 'Primer servicio', campus_id: 'c-1', hora: '09:00', fecha: '2026-12-06', esperados: 9, presentes: 7 }],
      totales: [{ subarea_id: 's-1', subarea: 'Transit 1', ambito: 'Transit', campus_id: 'c-1', campus: 'Centro', grupos: 6, miembros: 80, visitantes: 10 }],
    },
    coordinacion: { grupos_sin_lider: 2, promocion_pendiente: 1 },
  })

  it('estudiante: «Tu grupo» con nombre, horario, lugar y líderes adultos', () => {
    pintar(hechos({ gruposEstudiantes: MI_GRUPO }))

    const grupo = region('Tu grupo')
    expect(within(grupo).getByRole('heading', { name: 'Chicas 2do año' })).toBeInTheDocument()
    expect(within(grupo).getByText('Líder: Ana Rojas')).toBeInTheDocument()
    expect(within(grupo).getByText('Domingo 9:00 am y 11:30 am')).toBeInTheDocument()
    expect(within(grupo).getByText('Salón 3')).toBeInTheDocument()
    expect(within(grupo).getByText('Inside Out')).toBeInTheDocument()
  })

  it('líder: tarjeta en «A tu cargo» con hora, miembros, visitantes y «Pasar asistencia»; visitantes por confirmar en «Para responder»', () => {
    const { container } = pintar(hechos({ estudiantes: { lidera: RESUMEN.lidera }, pendientes: { ...HECHOS_VACIOS.pendientes, visitantesPorConfirmar: 2 } }))

    const grupo = region(/Grupo de estudiantes que lidero/)
    expect(within(grupo).getByRole('heading', { name: 'Varones 1er año' })).toBeInTheDocument()
    expect(within(grupo).getByText('Viernes 7:00 pm')).toBeInTheDocument()
    expect(enlace(grupo, 'Pasar asistencia')).toHaveAttribute('href', '/estudiantes/grupos/ge-1')
    const metricas = within(grupo).getByRole('group', { name: /Métricas/ })
    expect(within(metricas).getByText('Miembros').closest('[data-metrica]')).toHaveTextContent('14')
    expect(within(metricas).getByText('Visitantes').closest('[data-metrica]')).toHaveTextContent('3')
    expect(within(metricas).getByText('Por confirmar').closest('[data-metrica]')).toHaveTextContent('2')

    const responder = region('Para responder')
    expect(within(responder).getByRole('link', { name: /Visitantes por confirmar/ })).toHaveAttribute('href', '/estudiantes')
    expect(container).not.toHaveTextContent(ESTUDIANTE)
  })

  it('entrenador / director: En vivo, voluntarios del turno, totales de su sub-área y Reportes, sin coordinación', () => {
    pintar(hechos({ estudiantes: { subarea: RESUMEN.subarea } }))

    const subarea = region(/Estudiantes · Transit 1/)
    expect(enlace(subarea, 'Reportes')).toHaveAttribute('href', '/estudiantes/reportes')
    expect(enlace(subarea, 'En vivo')).toHaveAttribute('href', '/estudiantes/vivo')
    const metricas = within(subarea).getByRole('group', { name: /Métricas/ })
    expect(within(metricas).getByText('Presentes').closest('[data-metrica]')).toHaveTextContent('40')
    expect(within(metricas).getByText('Ausentes').closest('[data-metrica]')).toHaveTextContent('8')
    expect(within(metricas).getByText('Sin marcar').closest('[data-metrica]')).toHaveTextContent('2')
    expect(within(subarea).getByText('6 grupos · 80 miembros · 10 visitantes')).toBeInTheDocument()
    expect(enlace(subarea, /Primer servicio · 9:00 am/)).toHaveAttribute('href', '/estudiantes/voluntarios')
    expect(within(subarea).getByText('7 de 9 presentes')).toBeInTheDocument()
    expect(within(subarea).queryByText(/sin líder/)).toBeNull()
  })

  it('coordinador: + grupos sin líder y promoción pendiente', () => {
    pintar(hechos({ estudiantes: { subarea: RESUMEN.subarea, coordinacion: RESUMEN.coordinacion } }))

    const subarea = region(/Estudiantes · Transit 1/)
    expect(enlace(subarea, /2 grupos sin líder/)).toHaveAttribute('href', '/estudiantes/grupos')
    expect(enlace(subarea, /Promoción pendiente/)).toHaveAttribute('href', '/estudiantes/promocion')
  })
})

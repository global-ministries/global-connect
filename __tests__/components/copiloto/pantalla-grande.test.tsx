/**
 * The copiloto's pantalla grande (odd/tasks/copiloto.md T4; S1, S3; L6;
 * artboards 03 fija and 05 rotando): counts only, «Actualizado hace N min»
 * and a refresh every 60 s, a Fija / Rotando switch; rotating shows one view
 * every 20 s with a pause, and respects prefers-reduced-motion.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'

import { PantallaGrande } from '@/components/copiloto/pantalla-grande'
import type { DatosPantalla } from '@/lib/copiloto/atencion'
import type { ResumenDreamTeam } from '@/lib/copiloto/datos'

const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
jest.mock('recharts', () => {
  const Vacio = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>
  return new Proxy({}, { get: () => Vacio })
})

const ok = <T,>(datos: T) => ({ estado: 'ok' as const, datos })
const dia = (inicio: number, i: number) => new Date(Date.UTC(2026, 9, inicio + i * 7)).toISOString().slice(0, 10)

const DATOS: DatosPantalla = {
  personas: 1214,
  nuevos: 38,
  gruposSinCasa: 3,
  gruposVida: ok({
    grupos: 62,
    sanos: 47,
    requierenAtencion: 10,
    enRiesgo: 5,
    porSemana: [70, 71, 72, 72, 74, 75, 74, 76].map((porcentaje, i) => ({ semana: dia(12, i), porcentaje, presentes: 486, gruposConReporte: 52, gruposActivos: [60, 60, 61, 61, 62, 62, 62, 62][i] })),
  }),
  unoAUno: ok({ lideres: 52, alDia: 48, atrasados: 4 }),
  interesados: ok({ interesados: 46, cortoPlazo: 21, grupoVida: 14, porUbicar: 32 }),
  dreamTeam: ok({ servidoresActivos: 268, personas: 270, personasEnOrden: 219, porcentajeEnOrden: 81, pendientes: [{ tipo: 'sin_cuenta', etiqueta: 'Sin cuenta', cantidad: 22 }], turnosSinCubrir: 7 }),
  ninos: ok([142, 151, 134, 152, 151, 154, 151, 162].map((valor, i) => ({ fecha: dia(18, i), valor }))),
  estudiantes: ok([78, 83, 74, 84, 83, 86, 79, 88].map((valor, i) => ({ fecha: dia(18, i), valor }))),
  talleres: ok({ edicionesAbiertas: 4, inscritosActivos: 226, inscripcionesPorAprobar: 12, aprobadosSinGrupo: 5, certificadosDelMes: 9 }),
  soporte: ok({ abiertos: 3, sinAsignar: 1 }),
  atencion: [
    { id: 'turnos-sin-cubrir', titulo: 'Turnos sin cubrir', detalle: 'Próximos 7 días · Dream Team', cantidad: 7, tono: 'danger' },
    { id: 'lideres-atrasados', titulo: 'Líderes atrasados con sus 1 a 1', detalle: 'Pasaron más días de los esperados para su cargo sin hacer 1 a 1 con alguien de su equipo', cantidad: 4, tono: 'warning' },
  ],
}

const AHORA = new Date('2026-12-10T14:00:00Z')

function movimientoReducido(reducido: boolean) {
  window.matchMedia = jest.fn((query: string) => ({
    matches: reducido && query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })) as unknown as typeof window.matchMedia
}

function pintar(actualizado = AHORA.toISOString()) {
  return render(<PantallaGrande datos={DATOS} actualizado={actualizado} hoy="2026-12-10" />)
}

const vista = () => screen.getByRole('group', { name: /de 5:/ })

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(AHORA)
  refresh.mockClear()
  movimientoReducido(false)
})
afterEach(() => jest.useRealTimers())

describe('PantallaGrande · fija', () => {
  it('arranca fija: resumen, gráficos y lo que requiere atención, en conteos', () => {
    pintar()

    expect(screen.getByRole('button', { name: 'Fija' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Rotando' })).toHaveAttribute('aria-pressed', 'false')
    const resumen = screen.getByRole('list', { name: 'Resumen' })
    expect(within(resumen).getByText('1.214')).toBeInTheDocument()
    expect(within(resumen).getByText('268')).toBeInTheDocument()
    const atencion = screen.getByRole('region', { name: 'Requiere atención' })
    expect(within(atencion).getByText('Turnos sin cubrir')).toBeInTheDocument()
    expect(within(atencion).getByText('7')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pausar' })).not.toBeInTheDocument()
  })

  it('un domingo que falta en una serie queda vacío, no en 0', () => {
    render(<PantallaGrande datos={{ ...DATOS, estudiantes: ok(DATOS.estudiantes?.estado === 'ok' ? DATOS.estudiantes.datos.slice(0, -1) : []) }} actualizado={AHORA.toISOString()} hoy="2026-12-10" />)

    const grafico = screen.getByRole('img', { name: /^Niños y Estudiantes por domingo/ })
    expect(grafico).toHaveAccessibleName(expect.stringContaining('29 nov, Niños 151, Estudiantes 79; 6 dic, Niños 162, Estudiantes sin registro'))
  })

  it('un bloque leído pero vacío dice que no hay registros; uno que falló, que no pudimos leerlo', () => {
    render(<PantallaGrande datos={{ ...DATOS, ninos: ok([]), dreamTeam: { estado: 'error' } }} actualizado={AHORA.toISOString()} hoy="2026-12-10" />)

    const resumen = screen.getByRole('list', { name: 'Resumen' })
    const tile = (etiqueta: string) => within(resumen).getByText(etiqueta).closest('li') as HTMLElement
    expect(tile('Niños')).toHaveTextContent('—')
    expect(tile('Niños')).toHaveTextContent('Sin registros todavía')
    expect(tile('Niños')).not.toHaveTextContent('No pudimos leerlo')
    expect(tile('Servidores activos')).toHaveTextContent('No pudimos leerlo')
  })

  it('solo conteos (S3): ningún enlace a personas, solo «Salir» al inicio', () => {
    pintar()
    expect(screen.getAllByRole('link').map((l) => [l.textContent, l.getAttribute('href')])).toEqual([['Salir', '/dashboard']])
  })
})

describe('PantallaGrande · Grupos de Vida (S7, S8): solo conteos', () => {
  const NINGUNO: DatosPantalla = {
    ...DATOS,
    gruposVida: ok({
      grupos: 62,
      sanos: 0,
      requierenAtencion: 62,
      enRiesgo: 0,
      porSemana: [{ semana: '2026-11-30', porcentaje: 0, presentes: 0, gruposConReporte: 0, gruposActivos: 62 }],
    }),
  }
  const ultimaSemana = (s: { porcentaje: number | null; presentes: number; gruposConReporte: number; gruposActivos: number; enReceso?: number; reunidosEnReceso?: number }): DatosPantalla => ({
    ...DATOS,
    gruposVida: ok({ grupos: 62, sanos: 47, requierenAtencion: 10, enRiesgo: 5, porSemana: [{ semana: '2026-11-23', porcentaje: 74, presentes: 480, gruposConReporte: 50, gruposActivos: 62 }, { semana: '2026-11-30', ...s }] }),
  })
  const tile = (lista: string, etiqueta: string) => within(screen.getByRole('list', { name: lista })).getByText(etiqueta).closest('li') as HTMLElement

  it('fija: cuántos grupos reportaron, el % de los grupos activos y la tendencia de reportes', () => {
    pintar()
    expect(tile('Resumen', 'Grupos que reportaron')).toHaveTextContent('52')
    expect(tile('Resumen', 'Grupos que reportaron')).toHaveTextContent('de 62 · semana del 30 nov')
    const gdv = within(screen.getByRole('region', { name: 'Asistencia de los grupos activos' }))
    expect(gdv.getByText('52 de 62 grupos reportaron · semana del 30 nov · 486 personas en esos grupos')).toBeInTheDocument()
    expect(gdv.getByText('Los grupos sin reporte cuentan 0 %')).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: /^Asistencia de los grupos activos, últimas 8 semanas: / })).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: /^Grupos que reportaron por semana: 52 de 60 la semana del 12 oct, .*52 de 62 la semana del 30 nov$/ })).toBeInTheDocument()
  })

  it('rotando: los conteos de Grupos de Vida y la salud con sus nombres', () => {
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))
    fireEvent.click(screen.getByRole('button', { name: 'Grupos de Vida' }))

    expect(tile('Grupos de Vida', 'Grupos que reportaron')).toHaveTextContent('52de 62 · semana del 30 nov')
    expect(tile('Grupos de Vida', 'Asistencia de los grupos activos')).toHaveTextContent('76%Los grupos sin reporte cuentan 0 %')
    expect(tile('Grupos de Vida', 'Personas en esos grupos')).toHaveTextContent('486')
    const salud = within(screen.getByRole('region', { name: 'Salud de los grupos' }))
    expect(salud.getByRole('img', { name: '47 reportaron bien, 10 sin reporte, 5 asistencia baja' })).toBeInTheDocument()
    expect(salud.getByText('Asistencia baja: menos del 50% presentes')).toBeInTheDocument()
  })

  it('si ningún grupo reportó, lo dice en vez de un %', () => {
    render(<PantallaGrande datos={NINGUNO} actualizado={AHORA.toISOString()} hoy="2026-12-10" />)
    expect(tile('Resumen', 'Grupos que reportaron')).toHaveTextContent('0de 62 · semana del 30 nov')
    expect(within(screen.getByRole('region', { name: 'Asistencia de los grupos activos' })).getByText('Ningún grupo reportó la semana del 30 nov')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))
    fireEvent.click(screen.getByRole('button', { name: 'Grupos de Vida' }))
    const asistencia = tile('Grupos de Vida', 'Asistencia de los grupos activos')
    expect(asistencia).toHaveTextContent('—')
    expect(asistencia).toHaveTextContent('Ningún grupo reportó la semana del 30 nov')
    expect(asistencia).not.toHaveTextContent('0%')
  })

  it('M es el de los grupos activos de esa semana, no el total de hoy', () => {
    render(<PantallaGrande datos={ultimaSemana({ porcentaje: 70, presentes: 400, gruposConReporte: 50, gruposActivos: 58 })} actualizado={AHORA.toISOString()} hoy="2026-12-10" />)
    expect(tile('Resumen', 'Grupos que reportaron')).toHaveTextContent('50de 58 · semana del 30 nov')
    const gdv = within(screen.getByRole('region', { name: 'Asistencia de los grupos activos' }))
    expect(gdv.getByText('50 de 58 grupos reportaron · semana del 30 nov · 400 personas en esos grupos')).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: 'Grupos que reportaron por semana: 50 de 62 la semana del 23 nov, 50 de 58 la semana del 30 nov' })).toBeInTheDocument()
  })

  it('una semana sin grupos activos dice «Sin grupos activos», sin conteo ni %', () => {
    render(<PantallaGrande datos={ultimaSemana({ porcentaje: null, presentes: 0, gruposConReporte: 0, gruposActivos: 0 })} actualizado={AHORA.toISOString()} hoy="2026-12-10" />)
    const resumen = tile('Resumen', 'Grupos que reportaron')
    expect(resumen).toHaveTextContent('—')
    expect(resumen).toHaveTextContent('Sin grupos activos la semana del 30 nov')
    const gdv = within(screen.getByRole('region', { name: 'Asistencia de los grupos activos' }))
    expect(gdv.getByText('Sin grupos activos la semana del 30 nov')).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: 'Grupos que reportaron por semana: 50 de 62 la semana del 23 nov, Sin grupos activos la semana del 30 nov' })).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: /^Asistencia de los grupos activos, últimas 2 semanas: 74% la semana del 23 nov, sin grupos activos la semana del 30 nov$/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))
    fireEvent.click(screen.getByRole('button', { name: 'Grupos de Vida' }))
    expect(tile('Grupos de Vida', 'Asistencia de los grupos activos')).toHaveTextContent('Sin grupos activos la semana del 30 nov')
  })

  // odd/tasks/recesos-y-temporadas.md T4, S1.
  it('una semana de receso dice «Receso», sin %, y cuántos grupos se reunieron igual', () => {
    render(
      <PantallaGrande
        datos={ultimaSemana({ porcentaje: null, presentes: 0, gruposConReporte: 0, gruposActivos: 0, enReceso: 62, reunidosEnReceso: 2 })}
        actualizado={AHORA.toISOString()}
        hoy="2026-12-10"
      />,
    )
    expect(tile('Resumen', 'Grupos que reportaron')).toHaveTextContent('Receso la semana del 30 nov')
    const gdv = within(screen.getByRole('region', { name: 'Asistencia de los grupos activos' }))
    expect(gdv.getByText('Receso la semana del 30 nov')).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: 'Grupos que reportaron por semana: 50 de 62 la semana del 23 nov, Receso la semana del 30 nov' })).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: /^Asistencia de los grupos activos, últimas 2 semanas: 74% la semana del 23 nov, receso la semana del 30 nov$/ })).toBeInTheDocument()
    expect(gdv.getByText('2 grupos se reunieron en receso · semana del 30 nov')).toBeInTheDocument()
  })
})

describe('PantallaGrande · actualización', () => {
  it('dice hace cuánto se actualizó y pide datos nuevos cada 60 s', () => {
    pintar(new Date(AHORA.getTime() - 2 * 60_000).toISOString())
    expect(screen.getByText('Actualizado hace 2 min')).toBeInTheDocument()

    act(() => jest.advanceTimersByTime(60_000))
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Actualizado hace 3 min')).toBeInTheDocument()

    act(() => jest.advanceTimersByTime(60_000))
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('recién actualizado: «hace menos de 1 min»', () => {
    pintar()
    expect(screen.getByText('Actualizado hace menos de 1 min')).toBeInTheDocument()
  })
})

describe('PantallaGrande · rotando (L6)', () => {
  it('cambia de vista cada 20 s, en orden, y vuelve a la primera', () => {
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))

    expect(vista()).toHaveAccessibleName('1 de 5: General')
    expect(screen.getByRole('button', { name: 'General' })).toHaveAttribute('aria-current', 'true')
    act(() => jest.advanceTimersByTime(20_000))
    expect(vista()).toHaveAccessibleName('2 de 5: Grupos de Vida')
    act(() => jest.advanceTimersByTime(20_000))
    expect(vista()).toHaveAccessibleName('3 de 5: Dream Team')
    act(() => jest.advanceTimersByTime(20_000))
    expect(vista()).toHaveAccessibleName('4 de 5: Niños y Estudiantes')
    act(() => jest.advanceTimersByTime(20_000))
    expect(vista()).toHaveAccessibleName('5 de 5: Talleres')
    act(() => jest.advanceTimersByTime(20_000))
    expect(vista()).toHaveAccessibleName('1 de 5: General')
  })

  it('la pausa detiene la rotación; reanudar sigue', () => {
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))

    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }))
    act(() => jest.advanceTimersByTime(60_000))
    expect(vista()).toHaveAccessibleName('1 de 5: General')
    expect(screen.getByRole('status')).toHaveTextContent('Rotación en pausa')

    fireEvent.click(screen.getByRole('button', { name: 'Reanudar' }))
    act(() => jest.advanceTimersByTime(20_000))
    expect(vista()).toHaveAccessibleName('2 de 5: Grupos de Vida')
  })

  it('elegir una vista la muestra y lo anuncia', () => {
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))

    fireEvent.click(screen.getByRole('button', { name: 'Dream Team' }))

    expect(vista()).toHaveAccessibleName('3 de 5: Dream Team')
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando Dream Team')
    expect(within(vista()).getByText('Sin cuenta')).toBeInTheDocument()
  })

  // S6: one person can miss two fields; the tile counts people (personas - en orden), not the sum of the types.
  it('Dream Team: las fichas por completar son personas distintas, no la suma de los tipos', () => {
    const pendientes = [
      { tipo: 'sin_cuenta' as const, etiqueta: 'Sin cuenta', cantidad: 40 },
      { tipo: 'sin_cedula' as const, etiqueta: 'Sin cédula', cantidad: 30 },
    ]
    render(<PantallaGrande datos={{ ...DATOS, dreamTeam: ok({ ...(DATOS.dreamTeam as { datos: ResumenDreamTeam }).datos, pendientes }) }} actualizado={AHORA.toISOString()} hoy="2026-12-10" />)
    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))
    fireEvent.click(screen.getByRole('button', { name: 'Dream Team' }))

    const tile = within(screen.getByRole('list', { name: 'Dream Team' })).getByText('Fichas por completar').closest('li')
    expect(tile).toHaveTextContent('51')
    expect(tile).not.toHaveTextContent('70')
  })

  it('volver a fija detiene la rotación', () => {
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fija' }))

    act(() => jest.advanceTimersByTime(60_000))
    expect(screen.queryByRole('group', { name: /de 5:/ })).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Resumen' })).toBeInTheDocument()
  })

  it('con movimiento reducido no anima la franja de progreso', () => {
    const { container, unmount } = pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))
    expect(container.querySelector('[data-progreso]')).not.toBeNull()
    unmount()

    movimientoReducido(true)
    const reducido = pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Rotando' }))
    expect(reducido.container.querySelector('[data-progreso]')).toBeNull()
    // The rotation itself keeps its 20 s and its pause.
    act(() => jest.advanceTimersByTime(20_000))
    expect(vista()).toHaveAccessibleName('2 de 5: Grupos de Vida')
  })
})

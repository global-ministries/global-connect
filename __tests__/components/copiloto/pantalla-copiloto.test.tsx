/**
 * The copiloto home of the pastor/admin and the director general
 * (odd/tasks/copiloto.md T4; S1-S3, S5; artboards 01, 02, 04): «Te toca
 * responder» first, «Requiere atención hoy», En vivo only during a turno,
 * one block per ministry, Liderazgo y soporte and «Lo tuyo». Each block shows
 * its own empty and error state: one failed read never blanks the rest.
 */
import { render, screen, within } from '@testing-library/react'

import { PantallaCopiloto } from '@/components/copiloto/pantalla-copiloto'
import type { Atencion, EnVivo } from '@/lib/copiloto/atencion'
import type { DatosCopiloto } from '@/lib/copiloto/cargar'

jest.mock('recharts', () => {
  const Vacio = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>
  return new Proxy({}, { get: () => Vacio })
})

const ok = <T,>(datos: T) => ({ estado: 'ok' as const, datos })
const ERROR = { estado: 'error' as const }
const dia = (inicio: number, i: number) => new Date(Date.UTC(2026, 9, inicio + i * 7)).toISOString().slice(0, 10)
// Mondays from 12 oct and Sundays from 18 oct, 8 weeks.
const semanas = [70, 71, 72, 72, 74, 75, 74, 76].map((porcentaje, i) => ({ semana: dia(12, i), porcentaje, presentes: 400 + i * 10, gruposConReporte: 50, gruposActivos: 62 }))
const domingos = (valores: number[]) => valores.map((valor, i) => ({ fecha: dia(18, i), valor }))

const IGLESIA: DatosCopiloto = {
  alcance: 'iglesia',
  gruposVida: ok({ grupos: 62, sanos: 47, requierenAtencion: 10, enRiesgo: 5, porSemana: semanas }),
  unoAUno: ok({ lideres: 52, alDia: 48, atrasados: 4 }),
  interesados: ok({ interesados: 46, cortoPlazo: 21, grupoVida: 14, porUbicar: 32 }),
  dreamTeam: ok({
    servidoresActivos: 268,
    personas: 270,
    personasEnOrden: 219,
    porcentajeEnOrden: 81,
    pendientes: [{ tipo: 'sin_cuenta', etiqueta: 'Sin cuenta', cantidad: 22 }],
    turnosSinCubrir: 7,
  }),
  ninos: ok(domingos([142, 151, 134, 152, 151, 154, 151, 162])),
  estudiantes: ok(domingos([78, 83, 74, 84, 83, 86, 79, 88])),
  talleres: ok({ edicionesAbiertas: 4, inscritosActivos: 226, inscripcionesPorAprobar: 12, aprobadosSinGrupo: 5, certificadosDelMes: 9 }),
  soporte: ok({ abiertos: 3, sinAsignar: 1 }),
}

const ATENCION: Atencion = {
  items: [{ id: 'turnos-sin-cubrir', titulo: 'Turnos sin cubrir', detalle: 'Próximos 7 días · Dream Team', cantidad: 7, tono: 'danger', href: '/pendientes/dream-team' }],
  sinLeer: [],
}

function pintar(p: { datos?: DatosCopiloto; atencion?: Atencion; enVivo?: EnVivo | null; teToca?: boolean } = {}) {
  return render(
    <PantallaCopiloto
      nombre="Ricardo Colmenárez"
      hoy="2026-12-10"
      datos={p.datos ?? IGLESIA}
      personas={{ personas: 1214, nuevos: 38 }}
      atencion={p.atencion ?? ATENCION}
      enVivo={p.enVivo ?? null}
      gruposSinCasa={3}
      teTocaResponder={p.teToca ? { cantidad: 1, contenido: <p>Tarjeta del servicio por confirmar</p> } : null}
      loTuyo={<section aria-label="Próximos cumpleaños">Carmen Rodríguez</section>}
    />,
  )
}

const region = (nombre: string | RegExp) => screen.getByRole('region', { name: nombre })

describe('PantallaCopiloto · pastor/admin', () => {
  it('saluda y resume cuántos temas requieren atención', () => {
    pintar()
    expect(screen.getAllByRole('heading', { level: 1, name: 'Hola, Ricardo' }).length).toBeGreaterThan(0)
    expect(screen.getAllByText((_t, el) => el?.textContent === '1 tema requiere atención hoy').length).toBeGreaterThan(0)
  })

  it('muestra cada bloque de la iglesia y «Lo tuyo»', () => {
    pintar()
    for (const nombre of ['Requiere atención hoy', 'Grupos de Vida', 'Dream Team', 'Niños y Estudiantes por domingo', 'Interesados', 'Talleres', 'Liderazgo y soporte', 'Lo tuyo']) {
      expect(region(nombre)).toBeInTheDocument()
    }
    expect(within(region('Lo tuyo')).getByText('Carmen Rodríguez')).toBeInTheDocument()
    expect(within(region('Dream Team')).getByText('268')).toBeInTheDocument()
    expect(within(region('Grupos de Vida')).getByRole('link', { name: /3 sin casa anfitriona/ })).toHaveAttribute('href', '/grupos-vida/casas-anfitrionas/asignar')
  })

  it('«Te toca responder» va antes que «Requiere atención hoy» (L12); sin servicio por confirmar no aparece', () => {
    const { unmount } = pintar({ teToca: true })
    const teToca = region('Te toca responder')
    expect(within(teToca).getByText('Tarjeta del servicio por confirmar')).toBeInTheDocument()
    expect(teToca.compareDocumentPosition(region('Requiere atención hoy')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    unmount()

    pintar()
    expect(screen.queryByRole('region', { name: 'Te toca responder' })).not.toBeInTheDocument()
  })

  it('«Líderes atrasados con sus 1 a 1» lleva su explicación y solo conteos (S3)', () => {
    pintar()
    const liderazgo = region('Liderazgo y soporte')
    expect(within(liderazgo).getAllByText('Líderes atrasados con sus 1 a 1').length).toBeGreaterThan(0)
    expect(within(liderazgo).getAllByText('Pasaron más días de los esperados para su cargo sin hacer 1 a 1 con alguien de su equipo').length).toBeGreaterThan(0)
  })

  it('En vivo solo mientras hay un turno en curso', () => {
    const { unmount } = pintar()
    expect(screen.queryByRole('region', { name: /En vivo/ })).not.toBeInTheDocument()
    unmount()

    pintar({ enVivo: { hora: '11:00', ninosAdentro: 121, llegando: 14, voluntariosFaltantes: 2, estudiantesPresentes: 61 } })
    const vivo = region('En vivo · servicio de 11:00 am')
    expect(within(vivo).getByText('121')).toBeInTheDocument()
    expect(within(vivo).getByText('61')).toBeInTheDocument()
  })
})

describe('PantallaCopiloto · estados vacíos', () => {
  it('sin pendientes: «Todo al día»', () => {
    pintar({ atencion: { items: [], sinLeer: [] } })
    expect(within(region('Requiere atención hoy')).getByText('Todo al día')).toBeInTheDocument()
  })

  it('un bloque que no se leyó se nombra en la atención, nunca «Todo al día»', () => {
    pintar({ atencion: { items: [], sinLeer: ['Dream Team'] } })
    const atencion = region('Requiere atención hoy')
    expect(within(atencion).queryByText('Todo al día')).not.toBeInTheDocument()
    expect(within(atencion).getByText('No pudimos leer: Dream Team')).toBeInTheDocument()
  })

  it('cada bloque sin datos dice qué falta', () => {
    pintar({
      datos: {
        ...IGLESIA,
        gruposVida: ok({ grupos: 0, sanos: 0, requierenAtencion: 0, enRiesgo: 0, porSemana: [] }),
        dreamTeam: ok({ servidoresActivos: 0, personas: 0, personasEnOrden: 0, porcentajeEnOrden: null, pendientes: [], turnosSinCubrir: 0 }),
        ninos: ok(domingos([0, 0])),
        estudiantes: ok(domingos([0, 0])),
        interesados: ok({ interesados: 0, cortoPlazo: 0, grupoVida: 0, porUbicar: 0 }),
        talleres: ok({ edicionesAbiertas: 0, inscritosActivos: 0, inscripcionesPorAprobar: 0, aprobadosSinGrupo: 0, certificadosDelMes: 0 }),
        unoAUno: ok({ lideres: 0, alDia: 0, atrasados: 0 }),
      },
    })
    expect(within(region('Grupos de Vida')).getByText('Sin grupos activos')).toBeInTheDocument()
    expect(within(region('Dream Team')).getByText('Sin servidores activos')).toBeInTheDocument()
    expect(within(region('Niños y Estudiantes por domingo')).getByText('Sin asistencia registrada')).toBeInTheDocument()
    expect(within(region('Interesados')).getByText('Nadie dijo «Me interesa» en estas 12 semanas')).toBeInTheDocument()
    expect(within(region('Talleres')).getByText('Sin participantes en grupos activos')).toBeInTheDocument()
    expect(within(region('Liderazgo y soporte')).getByText('Sin líderes con 1 a 1 configurado')).toBeInTheDocument()
  })
})

describe('PantallaCopiloto · domingos sin registro', () => {
  it('un domingo que falta en una serie queda vacío, no en 0', () => {
    pintar({
      datos: {
        ...IGLESIA,
        ninos: ok([{ fecha: '2026-11-29', valor: 151 }, { fecha: '2026-12-06', valor: 162 }]),
        estudiantes: ok([{ fecha: '2026-11-29', valor: 79 }]),
      },
    })
    const grafico = within(region('Niños y Estudiantes por domingo')).getByRole('img')
    expect(grafico).toHaveAccessibleName(expect.stringContaining('Estudiantes sin registro'))
    expect(grafico).not.toHaveAccessibleName(expect.stringContaining('Estudiantes 0'))
  })
})

describe('PantallaCopiloto · errores por bloque', () => {
  it.each([
    ['gruposVida', 'Grupos de Vida'],
    ['dreamTeam', 'Dream Team'],
    ['ninos', 'Niños y Estudiantes por domingo'],
    ['interesados', 'Interesados'],
    ['talleres', 'Talleres'],
    ['unoAUno', 'Liderazgo y soporte'],
  ] as const)('si %s falla, solo su bloque muestra el error', (clave, nombre) => {
    pintar({ datos: { ...IGLESIA, [clave]: ERROR } })

    expect(within(region(nombre)).getByText(/^No pudimos leer/)).toBeInTheDocument()
    // The rest is still there.
    const otros = ['Grupos de Vida', 'Dream Team', 'Talleres', 'Interesados'].filter((n) => n !== nombre)
    for (const otro of otros) expect(within(region(otro)).queryByText(/^No pudimos leer/)).not.toBeInTheDocument()
  })

  it('Niños falla y Estudiantes no: el bloque muestra Estudiantes y avisa de Niños', () => {
    pintar({ datos: { ...IGLESIA, ninos: ERROR } })
    const ne = region('Niños y Estudiantes por domingo')
    expect(within(ne).getByText('No pudimos leer Niños')).toBeInTheDocument()
  })
})

// L23/L24: the production week of 30 nov, 18 of 71 groups reported, 147 distinct people present in them.
const REPORTARON = [60, 58, 55, 50, 41, 30, 25, 18]
const PORCENTAJES = [60, 58, 55, 50, 41, 30, 25, 19]
// M of each week: the groups running that week (grupos_activos), not today's total.
const ACTIVOS = [64, 65, 66, 68, 69, 70, 71, 71]
const SALUD_S7 = {
  grupos: 71,
  sanos: 16,
  requierenAtencion: 53,
  enRiesgo: 2,
  porSemana: REPORTARON.map((gruposConReporte, i) => ({ semana: dia(12, i), porcentaje: PORCENTAJES[i], presentes: 147, gruposConReporte, gruposActivos: ACTIVOS[i] })),
}
const NINGUNO = { ...SALUD_S7, sanos: 0, requierenAtencion: 71, enRiesgo: 0, porSemana: SALUD_S7.porSemana.map((s, i) => (i === 7 ? { ...s, porcentaje: 0, presentes: 0, gruposConReporte: 0 } : s)) }

/** The innermost element whose whole text is `texto` (a sentence split by mono numbers). */
const frase = (texto: string) => (_t: string, el: Element | null) => el?.textContent === texto && Array.from(el.children).every((c) => c.textContent !== texto)

describe('PantallaCopiloto · Grupos de Vida: cuántos grupos reportaron (S7, S8)', () => {
  it('titular «18 de 71 grupos reportaron», las personas de esos grupos y el % de los grupos activos con su tendencia', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(SALUD_S7) } })
    const gdv = within(region('Grupos de Vida'))

    expect(gdv.getByText(frase('18 de 71 grupos reportaron · semana del 30 nov'))).toBeInTheDocument()
    expect(gdv.getByText(frase('147 personas en esos grupos'))).toBeInTheDocument()
    expect(gdv.getByText((_t, el) => el?.tagName === 'P' && (el.textContent ?? '').startsWith('Asistencia de los grupos activos · 19%'))).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: 'Baja 31 puntos frente a hace 4 semanas' })).toBeInTheDocument()
    expect(gdv.getByText('Los grupos sin reporte cuentan 0 %')).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: /^Asistencia de los grupos activos, últimas 8 semanas: 60% la semana del 12 oct/ })).toBeInTheDocument()
    expect(gdv.queryByText(/Asistencia promedio|en los grupos que reportaron|personas la última semana/)).not.toBeInTheDocument()
  })

  it('la tendencia de cuántos grupos reportan cada semana, nombrada «N de M»', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(SALUD_S7) } })
    expect(within(region('Grupos de Vida')).getByRole('img', { name: /^Grupos que reportaron por semana: / })).toHaveAccessibleName(
      'Grupos que reportaron por semana: 60 de 64 la semana del 12 oct, 58 de 65 la semana del 19 oct, 55 de 66 la semana del 26 oct, 50 de 68 la semana del 2 nov, ' +
        '41 de 69 la semana del 9 nov, 30 de 70 la semana del 16 nov, 25 de 71 la semana del 23 nov, 18 de 71 la semana del 30 nov',
    )
  })

  it('M es el de los grupos activos de la semana: el titular y la fila del celular no usan el total de hoy', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok({ ...SALUD_S7, grupos: 75 }) } })
    expect(within(region('Grupos de Vida')).getByText(frase('18 de 71 grupos reportaron · semana del 30 nov'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Grupos de Vida · 18 de 71 reportaron/ })).toBeInTheDocument()
  })

  it('una semana sin grupos activos dice «Sin grupos activos», sin conteo ni %', () => {
    const primera = { semana: dia(12, 0), porcentaje: null, presentes: 0, gruposConReporte: 0, gruposActivos: 0 }
    pintar({ datos: { ...IGLESIA, gruposVida: ok({ ...SALUD_S7, porSemana: [primera, ...SALUD_S7.porSemana.slice(1)] }) } })
    const gdv = within(region('Grupos de Vida'))
    expect(gdv.getByRole('img', { name: /^Grupos que reportaron por semana: / })).toHaveAccessibleName(expect.stringMatching(/^Grupos que reportaron por semana: Sin grupos activos la semana del 12 oct, 58 de 65 la semana del 19 oct/))
    expect(gdv.getByRole('img', { name: /^Asistencia de los grupos activos, últimas 8 semanas: / })).toHaveAccessibleName(expect.stringMatching(/: sin grupos activos la semana del 12 oct, 58% la semana del 19 oct/))
  })

  it('la salud: «Reportaron bien · Sin reporte · Asistencia baja» y qué es asistencia baja', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(SALUD_S7) } })
    const gdv = within(region('Grupos de Vida'))
    expect(gdv.getByRole('img', { name: '16 reportaron bien, 53 sin reporte, 2 asistencia baja' })).toBeInTheDocument()
    for (const etiqueta of ['Reportaron bien', 'Sin reporte', 'Asistencia baja']) expect(gdv.getByText(etiqueta)).toBeInTheDocument()
    expect(gdv.getByText('Asistencia baja: menos del 50% presentes')).toBeInTheDocument()
    expect(gdv.queryByText(/^(Sanos|Requieren atención|En riesgo)$/)).not.toBeInTheDocument()
  })

  it('las métricas y la fila del celular dicen lo mismo', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(SALUD_S7) } })
    const metrica = within(screen.getByRole('group', { name: 'Resumen de la iglesia' })).getByText('Asistencia de grupos activos').closest('[data-metrica]')
    expect(metrica).toHaveTextContent('19%')
    expect(screen.getByRole('link', { name: /Grupos de Vida · 18 de 71 reportaron/ })).toHaveTextContent('Semana del 30 nov · 147 personas en esos grupos')
  })

  it('si ningún grupo reportó, lo dice en vez de un %', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(NINGUNO) } })
    const gdv = within(region('Grupos de Vida'))

    expect(gdv.getByText('Ningún grupo reportó la semana del 30 nov')).toBeInTheDocument()
    expect(gdv.queryByText(/personas en esos grupos/)).not.toBeInTheDocument()
    expect(gdv.queryByText((_t, el) => el?.tagName === 'P' && (el.textContent ?? '').startsWith('Asistencia de los grupos activos ·'))).not.toBeInTheDocument()
    expect(gdv.getByRole('img', { name: /^Grupos que reportaron por semana: .*0 de 71 la semana del 30 nov$/ })).toBeInTheDocument()
    const metrica = within(screen.getByRole('group', { name: 'Resumen de la iglesia' })).getByText('Asistencia de grupos activos').closest('[data-metrica]')
    expect(metrica).toHaveTextContent('sin dato')
    expect(metrica).toHaveTextContent('Ningún grupo reportó la semana del 30 nov')
    expect(screen.getByRole('link', { name: /Grupos de Vida · ningún grupo reportó/ })).toBeInTheDocument()
  })

  it('director general: el mismo titular en su alcance', () => {
    pintar({ datos: { ...IGLESIA, alcance: 'director-general', dreamTeam: null, ninos: null, estudiantes: null, talleres: null, soporte: null, gruposVida: ok(SALUD_S7) } })
    const gdv = within(region('Grupos de Vida de tu alcance'))
    expect(gdv.getByText(frase('18 de 71 grupos reportaron · semana del 30 nov'))).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: '16 reportaron bien, 53 sin reporte, 2 asistencia baja' })).toBeInTheDocument()
    const metricas = within(screen.getByRole('group', { name: 'Resumen de tu alcance' }))
    expect(metricas.getByText('Asistencia de grupos activos').closest('[data-metrica]')).toHaveTextContent('19%')
    expect(metricas.getByText('Personas en grupos').closest('[data-metrica]')).toHaveTextContent('En los 18 que reportaron · semana del 30 nov')
  })
})

// odd/tasks/recesos-y-temporadas.md T4, S1: a week where every running group is in receso has no % (gdv_iglesia_salud
// por_semana: grupos_activos 0, en_receso > 0) and says «Receso»; the groups that met anyway are counted.
describe('PantallaCopiloto · Grupos de Vida: semanas de receso (recesos T4, S1)', () => {
  const RECESO = {
    ...SALUD_S7,
    porSemana: SALUD_S7.porSemana.map((s, i) =>
      i === 7
        ? { ...s, porcentaje: null, presentes: 0, gruposConReporte: 0, gruposActivos: 0, enReceso: 71, reunidosEnReceso: 3 }
        : i === 6
          ? { ...s, enReceso: 4, reunidosEnReceso: 1 }
          : { ...s, enReceso: 0, reunidosEnReceso: 0 },
    ),
  }

  it('la semana de receso dice «Receso», sin punto de % en la tendencia ni conteo en las barras', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(RECESO) } })
    const gdv = within(region('Grupos de Vida'))
    expect(gdv.getByText('Receso la semana del 30 nov')).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: /^Asistencia de los grupos activos, últimas 8 semanas: / })).toHaveAccessibleName(expect.stringMatching(/, 25% la semana del 23 nov, receso la semana del 30 nov$/))
    const barras = gdv.getByRole('img', { name: /^Grupos que reportaron por semana: / })
    expect(barras).toHaveAccessibleName(expect.stringMatching(/25 de 71 la semana del 23 nov, Receso la semana del 30 nov$/))
    expect(within(barras).getByText('Receso')).toBeInTheDocument()
    expect(gdv.queryByText((_t, el) => el?.tagName === 'P' && (el.textContent ?? '').startsWith('Asistencia de los grupos activos ·'))).not.toBeInTheDocument()
  })

  it('«N grupos se reunieron en receso» por semana, solo cuando hay alguno', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(RECESO) } })
    const gdv = within(region('Grupos de Vida'))
    expect(gdv.getByText('3 grupos se reunieron en receso · semana del 30 nov')).toBeInTheDocument()
    expect(gdv.getByText('1 grupo se reunió en receso · semana del 23 nov')).toBeInTheDocument()
    expect(gdv.queryByText(/se reuni(eron|ó) en receso · semana del (12|19|26) oct/)).not.toBeInTheDocument()
  })

  it('sin recesos no aparece', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(SALUD_S7) } })
    expect(within(region('Grupos de Vida')).queryByText(/en receso/)).not.toBeInTheDocument()
  })

  it('la métrica y la fila del celular dicen «Receso», no «Sin grupos activos»', () => {
    pintar({ datos: { ...IGLESIA, gruposVida: ok(RECESO) } })
    const metrica = within(screen.getByRole('group', { name: 'Resumen de la iglesia' })).getByText('Asistencia de grupos activos').closest('[data-metrica]')
    expect(metrica).toHaveTextContent('Receso la semana del 30 nov')
    expect(screen.getByRole('link', { name: /Grupos de Vida · receso/ })).toBeInTheDocument()
    expect(screen.queryByText(/Sin grupos activos/)).not.toBeInTheDocument()
  })
})

// S7 (odd/tasks/legacy-screens-anti-ai.md): the blocks' column is 8/12 from lg, too narrow for four metric cards
// («Asistencia d…» at 1280), so its metrics stay 2 × 2 there.
describe('PantallaCopiloto · métricas en la columna de bloques (S7)', () => {
  const dosColumnas = (nombre: string) => {
    const grupo = screen.getByRole('group', { name: nombre })
    expect(grupo).toHaveClass('grid-cols-2', 'lg:grid-cols-2')
    expect(grupo).not.toHaveClass('lg:grid-cols-4')
    expect(grupo).not.toHaveClass('lg:grid-cols-5')
  }

  it('«Resumen de la iglesia» y «En vivo» quedan en 2 columnas desde lg', () => {
    pintar({ enVivo: { hora: '11:00', ninosAdentro: 121, llegando: 14, voluntariosFaltantes: 2, estudiantesPresentes: 61 } })
    dosColumnas('Resumen de la iglesia')
    dosColumnas('En vivo')
  })

  it('«Resumen de tu alcance» del director general también', () => {
    pintar({ datos: { ...IGLESIA, alcance: 'director-general', dreamTeam: null, ninos: null, estudiantes: null, talleres: null, soporte: null } })
    dosColumnas('Resumen de tu alcance')
  })
})

describe('PantallaCopiloto · director general (S2, artboard 04)', () => {
  const DG: DatosCopiloto = { ...IGLESIA, alcance: 'director-general', dreamTeam: null, ninos: null, estudiantes: null, talleres: null, soporte: null }

  it('solo su alcance: Grupos de Vida, 1 a 1 e interesados de su campus, y «Lo tuyo»', () => {
    pintar({ datos: DG })

    expect(region('Grupos de Vida de tu alcance')).toBeInTheDocument()
    expect(region('Interesados de tu campus')).toBeInTheDocument()
    expect(region('Lo tuyo')).toBeInTheDocument()
    expect(region('Liderazgo')).toBeInTheDocument()
    for (const nombre of ['Dream Team', 'Talleres', 'Niños y Estudiantes por domingo', 'Liderazgo y soporte']) {
      expect(screen.queryByRole('region', { name: nombre })).not.toBeInTheDocument()
    }
    expect(screen.queryByText(/Tickets/)).not.toBeInTheDocument()
  })
})

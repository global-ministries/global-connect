/**
 * The directors' copiloto (odd/tasks/copiloto.md T5; S4, S5; artboards
 * 06-11): «Te toca responder» and «Requiere atención hoy» first, the blocks
 * of the dirección, Liderazgo (counts only) and «Lo tuyo». Each block shows
 * its own ok, empty and error state: one failed read never blanks the rest.
 */
import { render, screen, within } from '@testing-library/react'

import { PantallaDireccion } from '@/components/copiloto/pantalla-direccion'
import type { Atencion, EnVivo } from '@/lib/copiloto/atencion'
import { direccionSinLeer, type DatosDireccion } from '@/lib/copiloto/cargar-direccion'
import type { AreaDreamTeam } from '@/lib/copiloto/datos-direccion'

jest.mock('recharts', () => {
  const Vacio = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>
  return new Proxy({}, { get: () => Vacio })
})

const ok = <T,>(datos: T) => ({ estado: 'ok' as const, datos })
const ERROR = { estado: 'error' as const }
const dia = (inicio: number, i: number) => new Date(Date.UTC(2026, 9, inicio + i * 7)).toISOString().slice(0, 10)
const domingos = (valores: number[]) => valores.map((valor, i) => ({ fecha: dia(18, i), valor }))

const area = (equipoId: string, padreId: string | null, equipo: string, a: Partial<AreaDreamTeam> = {}): AreaDreamTeam => ({
  equipoId,
  padreId,
  equipo,
  nivel: padreId ? 1 : 0,
  servidoresActivos: 98,
  personas: 100,
  personasEnOrden: 84,
  porcentajeEnOrden: 84,
  sinCuenta: 7,
  porActivar: 4,
  porActivarSinProximoPaso: 2,
  turnosSinCubrir: 3,
  puestos: 33,
  puestosCubiertos: 30,
  porcentajeCobertura: 91,
  ...a,
})

const DREAM_TEAM = ok({
  servidoresActivos: 219,
  personas: 230,
  personasEnOrden: 186,
  porcentajeEnOrden: 81,
  pendientes: [{ tipo: 'sin_cuenta' as const, etiqueta: 'Sin cuenta', cantidad: 17 }],
  turnosSinCubrir: 6,
})

const EXPERIENCIA: DatosDireccion = {
  ...direccionSinLeer('experiencia'),
  unoAUno: ok({ lideres: 13, alDia: 11, atrasados: 2 }),
  dreamTeam: DREAM_TEAM,
  areas: ok([
    area('eq-exp', null, 'Dirección de Experiencia', { servidoresActivos: 219, puestos: 84, puestosCubiertos: 78, porcentajeCobertura: 93 }),
    area('eq-dps', 'eq-exp', 'DPS'),
    area('eq-ninos', 'eq-exp', 'Dirección de Niños', { servidoresActivos: 56, turnosSinCubrir: null, puestos: null, puestosCubiertos: null, porcentajeCobertura: null }),
  ]),
  ninos: ok(domingos([142, 151, 134, 152, 151, 154, 151, 162])),
  estudiantes: ok(domingos([78, 83, 74, 84, 83, 86, 79, 88])),
  proximoPaso: ok({ ediciones: [{ edicionId: 'ed-1', fechaInicio: '2026-12-13', inscritos: 27 }], terminados30Dias: 34, voluntariosSinMarca: 5 }),
}

const NINOS: DatosDireccion = {
  ...direccionSinLeer('ninos'),
  unoAUno: ok({ lideres: 7, alDia: 6, atrasados: 1 }),
  dreamTeam: DREAM_TEAM,
  areas: ok([area('eq-ninos', null, 'Dirección de Niños', { turnosSinCubrir: null, puestos: null, puestosCubiertos: null, porcentajeCobertura: null }), area('eq-w', 'eq-ninos', 'Salones Waumba Land', { porcentajeCobertura: null, puestos: null, puestosCubiertos: null, turnosSinCubrir: null })]),
  ninos: ok(domingos([150, 162])),
  programasNinos: ok([
    { fecha: dia(18, 0), primeraVez: 2, waumba: 100, upstreet: 50 },
    { fecha: dia(18, 1), primeraVez: 6, waumba: 112, upstreet: 50 },
  ]),
  // Waumba Land's two salones add up to 27 of 26 puestos: detail only, the totals are the RPC's (S6, L20).
  coberturaNinos: ok({
    fecha: '2026-12-13',
    puestos: 28,
    puestosCubiertos: 26,
    porcentaje: 93,
    turnosSinCubrir: 1,
    areas: [
      {
        areaId: 'eq-w',
        area: 'Waumba Land',
        turnoId: 't1',
        turno: 'Primer servicio',
        hora: '09:00',
        minimo: 20,
        esperados: 18,
        faltan: 2,
        salones: [
          { salonId: 's-1', salon: 'Bebés', minimo: 12, esperados: 11, faltan: 1 },
          { salonId: 's-2', salon: 'Caminantes', minimo: 15, esperados: 16, faltan: 0 },
        ],
      },
      { areaId: 'eq-u', area: 'UpStreet', turnoId: 't1', turno: 'Primer servicio', hora: '09:00', minimo: 8, esperados: 9, faltan: 0, salones: [] },
    ],
  }),
}

const CONEXION: DatosDireccion = {
  ...direccionSinLeer('conexion'),
  unoAUno: ok({ lideres: 15, alDia: 14, atrasados: 1 }),
  dreamTeam: DREAM_TEAM,
  areas: ok([area('eq-b', null, 'Bienvenida'), area('eq-t', null, 'Talleres', { porcentajeCobertura: null, puestos: null, puestosCubiertos: null, turnosSinCubrir: null })]),
  talleres: ok({ edicionesAbiertas: 4, inscritosActivos: 226, inscripcionesPorAprobar: 12, aprobadosSinGrupo: 5, certificadosDelMes: 0 }),
  talleresPorTaller: ok({ asistencia: 82, talleres: [{ tallerId: 't-1', taller: 'Mujer de Hoy', grupos: 5, participantes: 71, asistencia: 81 }] }),
}

const GDV: DatosDireccion = {
  ...direccionSinLeer('grupos-vida'),
  unoAUno: ok({ lideres: 52, alDia: 48, atrasados: 4 }),
  gruposVida: ok({ grupos: 62, sanos: 47, requierenAtencion: 10, enRiesgo: 5, porSemana: [{ semana: '2026-11-30', porcentaje: 76, presentes: 486, gruposConReporte: 52, gruposActivos: 62 }] }),
  segmentos: ok([{ segmentoId: 's-1', segmento: 'Matrimonios', grupos: 18, porcentaje: 83 }]),
  unoAUnoSegmentos: ok([{ segmentoId: 's-1', segmento: 'Matrimonios', lideres: 20, alDia: 18, atrasados: 2 }]),
}

const ATENCION: Atencion = {
  items: [{ id: 'turnos-sin-cubrir', titulo: 'Turnos sin cubrir', detalle: 'Próximos 7 días · DPS 3', cantidad: 6, tono: 'danger', href: '/pendientes/dream-team' }],
  sinLeer: [],
}

function pintar(datos: DatosDireccion, p: { atencion?: Atencion; enVivo?: EnVivo | null; teToca?: boolean } = {}) {
  return render(
    <PantallaDireccion
      nombre="Daniela Rojas"
      hoy="2026-12-10"
      datos={datos}
      atencion={p.atencion ?? ATENCION}
      enVivo={p.enVivo ?? null}
      gruposSinCasa={3}
      teTocaResponder={p.teToca ? { cantidad: 1, contenido: <p>Tarjeta del servicio por confirmar</p> } : null}
      loTuyo={<section aria-label="Próximos cumpleaños">Andreína Salas</section>}
    />,
  )
}

const region = (nombre: string | RegExp) => screen.getByRole('region', { name: nombre })
const sinRegion = (nombre: string) => expect(screen.queryByRole('region', { name: nombre })).not.toBeInTheDocument()

describe('PantallaDireccion · Experiencia (06, 07)', () => {
  it('saluda con su dirección y muestra sus bloques y «Lo tuyo»', () => {
    pintar(EXPERIENCIA)
    expect(screen.getAllByText((_t, el) => el?.textContent === '1 tema requiere atención hoy · Dirección de Experiencia').length).toBeGreaterThan(0)
    for (const nombre of ['Requiere atención hoy', 'Dream Team en tus áreas', 'Niños y Estudiantes por domingo', 'Próximo Paso', 'Liderazgo', 'Lo tuyo']) {
      expect(region(nombre)).toBeInTheDocument()
    }
    expect(within(region('Lo tuyo')).getByText('Andreína Salas')).toBeInTheDocument()
    for (const nombre of ['Grupos de Vida', 'Talleres de Corto Plazo', 'Interesados', 'Liderazgo y soporte']) sinRegion(nombre)
  })

  it('«Te toca responder» va antes que «Requiere atención hoy»', () => {
    pintar(EXPERIENCIA, { teToca: true })
    expect(region('Te toca responder').compareDocumentPosition(region('Requiere atención hoy')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('Dream Team por área: servidores, en orden, cobertura y sin cubrir; sin turnos del Dream Team, «—»', () => {
    pintar(EXPERIENCIA)
    const tabla = within(region('Dream Team en tus áreas')).getByRole('table', { name: 'Servidores por área' })
    const dps = within(tabla).getByRole('row', { name: /DPS/ })
    expect(within(dps).getAllByRole('cell').map((c) => c.textContent)).toEqual(['98', '84%', '91%', '3', '7'])
    const ninos = within(tabla).getByRole('row', { name: /Dirección de Niños/ })
    expect(within(ninos).getAllByRole('cell')[2]).toHaveTextContent('sin turnos')
    expect(within(region('Dream Team en tus áreas')).getByText(/Cobertura del domingo/)).toHaveTextContent('93%')
  })

  it('Próximo Paso: inscritos, terminados y voluntarios sin la marca; nunca «Quiero servir sin Próximo Paso»', () => {
    pintar(EXPERIENCIA)
    const pp = region('Próximo Paso')
    expect(within(pp).getByText('27')).toBeInTheDocument()
    expect(within(pp).getByText('34')).toBeInTheDocument()
    expect(within(pp).getByText('Voluntarios sin la marca de Próximo Paso')).toBeInTheDocument()
    expect(screen.queryByText(/sin Próximo Paso/)).not.toBeInTheDocument()
  })

  it('En vivo solo mientras hay un turno en curso', () => {
    pintar(EXPERIENCIA, { enVivo: { hora: '11:00', ninosAdentro: 121, llegando: 14, voluntariosFaltantes: 2, estudiantesPresentes: 61 } })
    expect(within(region('En vivo · servicio de 11:00 am')).getByText('61')).toBeInTheDocument()
  })
})

describe('PantallaDireccion · estados por bloque', () => {
  it.each([
    ['dreamTeam', 'Dream Team en tus áreas', 'No pudimos leer Dream Team'],
    ['proximoPaso', 'Próximo Paso', 'No pudimos leer Próximo Paso'],
    ['ninos', 'Niños y Estudiantes por domingo', 'No pudimos leer Niños'],
    ['unoAUno', 'Liderazgo', 'No pudimos leer los 1 a 1'],
  ] as const)('si %s falla, solo su bloque muestra el error', (clave, nombre, texto) => {
    pintar({ ...EXPERIENCIA, [clave]: ERROR })
    expect(within(region(nombre)).getByText(texto)).toBeInTheDocument()
    for (const otro of ['Dream Team en tus áreas', 'Próximo Paso', 'Liderazgo'].filter((n) => n !== nombre)) {
      expect(within(region(otro)).queryByText(/^No pudimos leer/)).not.toBeInTheDocument()
    }
  })

  it('las áreas fallan y el resto de Dream Team sigue', () => {
    pintar({ ...EXPERIENCIA, areas: ERROR })
    const dt = region('Dream Team en tus áreas')
    expect(within(dt).getByText('No pudimos leer las áreas')).toBeInTheDocument()
    expect(within(dt).getByText('81%')).toBeInTheDocument()
  })

  it('cada bloque sin datos dice qué falta', () => {
    pintar({
      ...EXPERIENCIA,
      dreamTeam: ok({ servidoresActivos: 0, personas: 0, personasEnOrden: 0, porcentajeEnOrden: null, pendientes: [], turnosSinCubrir: 0 }),
      proximoPaso: ok({ ediciones: [], terminados30Dias: 0, voluntariosSinMarca: 0 }),
      ninos: ok(domingos([0])),
      estudiantes: ok(domingos([0])),
      unoAUno: ok({ lideres: 0, alDia: 0, atrasados: 0 }),
    })
    expect(within(region('Dream Team en tus áreas')).getByText('Sin servidores activos')).toBeInTheDocument()
    expect(within(region('Próximo Paso')).getByText('Sin actividad de Próximo Paso')).toBeInTheDocument()
    expect(within(region('Niños y Estudiantes por domingo')).getByText('Sin asistencia registrada')).toBeInTheDocument()
    expect(within(region('Liderazgo')).getByText('Sin líderes con 1 a 1 configurado')).toBeInTheDocument()
  })

  it('DPS: el taller no es suyo, Próximo Paso queda con la marca', () => {
    pintar({ ...direccionSinLeer('dps'), unoAUno: EXPERIENCIA.unoAUno, dreamTeam: DREAM_TEAM, areas: ok([]), proximoPaso: ok({ ediciones: null, terminados30Dias: null, voluntariosSinMarca: 3 }) })
    const pp = region('Próximo Paso')
    expect(within(pp).getByText('3')).toBeInTheDocument()
    expect(within(pp).queryByText(/inscritos/)).not.toBeInTheDocument()
    expect(region('Dream Team de DPS')).toBeInTheDocument()
  })
})

describe('PantallaDireccion · Niños (10, 11)', () => {
  it('por programa, primera vez y voluntarios con su cobertura por área y turno', () => {
    pintar(NINOS)
    const programas = region('Niños por domingo')
    expect(within(programas).getByText('Waumba Land')).toBeInTheDocument()
    expect(within(programas).getByText('UpStreet')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Resumen de tu dirección' })).toHaveTextContent('Primera vez6')
    const voluntarios = region('Voluntarios')
    expect(within(voluntarios).getByText(/Cobertura del domingo 13 dic/)).toHaveTextContent('93% · 26 de 28 puestos · 1 turno sin cubrir')
    const waumba = within(voluntarios).getByText('Waumba Land').closest('li') as HTMLElement
    expect(waumba).toHaveTextContent('18 de 20')
    expect(within(waumba).getByText('Faltan 2')).toBeInTheDocument()
    // Salones fold under their área, as detail.
    expect(within(waumba).getByText('Ver salones (2)').closest('details')).not.toHaveAttribute('open')
    expect(within(waumba).getByText('Bebés')).toBeInTheDocument()
    for (const nombre of ['Dream Team en tus áreas', 'Próximo Paso', 'Niños y Estudiantes por domingo']) sinRegion(nombre)
  })

  // S6: the salones (12 + 15 = 27 puestos) are never added to the totals; the card and the line are the RPC's 28.
  it('cobertura: los totales del RPC aunque los salones sumen otra cosa', () => {
    pintar(NINOS)
    const metrica = within(screen.getByRole('group', { name: 'Resumen de tu dirección' })).getByText('Cobertura del domingo').closest('[data-metrica]')
    expect(metrica).toHaveTextContent('93%')
    expect(metrica).toHaveTextContent('26 de 28 puestos')
    expect(region('Voluntarios')).not.toHaveTextContent('27')
  })

  it('cobertura: falla o está vacía por su cuenta', () => {
    const { unmount } = pintar({ ...NINOS, coberturaNinos: ERROR })
    const voluntarios = region('Voluntarios')
    expect(within(voluntarios).getByText('No pudimos leer la cobertura de Niños')).toBeInTheDocument()
    expect(within(voluntarios).getByText('81%')).toBeInTheDocument()
    unmount()

    pintar({ ...NINOS, coberturaNinos: ok({ fecha: '2026-12-13', puestos: 0, puestosCubiertos: 0, porcentaje: null, turnosSinCubrir: 0, areas: [] }) })
    expect(within(region('Voluntarios')).getByText('Cobertura del domingo 13 dic: sin mínimos de voluntarios para ese domingo')).toBeInTheDocument()
  })

  it('por programa: falla o está vacío por su cuenta', () => {
    const { unmount } = pintar({ ...NINOS, programasNinos: ERROR })
    expect(within(region('Niños por domingo')).getByText('No pudimos leer Niños por programa')).toBeInTheDocument()
    expect(within(region('Voluntarios')).queryByText(/^No pudimos leer/)).not.toBeInTheDocument()
    unmount()

    pintar({ ...NINOS, programasNinos: ok([{ fecha: dia(18, 0), primeraVez: 0, waumba: 0, upstreet: 0 }]) })
    expect(within(region('Niños por domingo')).getByText('Sin check-ins registrados')).toBeInTheDocument()
  })

  it('En vivo de Niños sin Estudiantes', () => {
    pintar(NINOS, { enVivo: { hora: '09:00', ninosAdentro: 121, llegando: 14, voluntariosFaltantes: 2, estudiantesPresentes: 0 } })
    const vivo = region('En vivo · servicio de 9:00 am')
    expect(within(vivo).getByText('121')).toBeInTheDocument()
    expect(within(vivo).queryByText('Estudiantes presentes')).not.toBeInTheDocument()
  })
})

describe('PantallaDireccion · Conexión (08)', () => {
  it('Talleres de Corto Plazo por taller y su Dream Team; sin Próximo Paso (L9)', () => {
    pintar(CONEXION)
    const talleres = region('Talleres de Corto Plazo')
    expect(within(talleres).getByRole('row', { name: /Mujer de Hoy/ })).toHaveTextContent('57181%')
    expect(region('Dream Team de Conexión')).toBeInTheDocument()
    sinRegion('Próximo Paso')
  })

  it('por taller falla o está vacío por su cuenta', () => {
    const { unmount } = pintar({ ...CONEXION, talleresPorTaller: ERROR })
    expect(within(region('Talleres de Corto Plazo')).getByText('No pudimos leer los talleres')).toBeInTheDocument()
    unmount()

    pintar({ ...CONEXION, talleresPorTaller: ok({ asistencia: null, talleres: [] }) })
    expect(within(region('Talleres de Corto Plazo')).getByText('Sin grupos activos de Corto Plazo')).toBeInTheDocument()
  })
})

// S6 (L19): every total shown is the RPC's own (a single top row or distinct people), never a sum of rows that overlap.
describe('PantallaDireccion · S6, nadie cuenta dos veces', () => {
  const metrica = (nombre: string) => within(screen.getByRole('group', { name: 'Resumen de tu dirección' })).getByText(nombre).closest('[data-metrica]')

  it('Dream Team: servidores activos del RPC aunque las áreas sumen más (alguien sirve en dos)', () => {
    const areas = ok([area('eq-exp', null, 'Dirección de Experiencia', { servidoresActivos: 219 }), area('eq-dps', 'eq-exp', 'DPS', { servidoresActivos: 150 }), area('eq-n', 'eq-exp', 'Niños', { servidoresActivos: 100 })])
    pintar({ ...EXPERIENCIA, areas })
    expect(metrica('Servidores activos')).toHaveTextContent('219')
    expect(metrica('Servidores activos')).not.toHaveTextContent('250')
    expect(within(region('Dream Team en tus áreas')).getByText(/servidores activos/)).toHaveTextContent('219')
  })

  it('cobertura: la fila de la única cabeza; con varias cabezas no se suma un %', () => {
    const { unmount } = pintar(EXPERIENCIA)
    expect(metrica('Cobertura del domingo')).toHaveTextContent('93%')
    unmount()

    // A director over two separate equipos: no row for the whole scope.
    pintar({ ...EXPERIENCIA, areas: ok([area('eq-a', null, 'DPS', { porcentajeCobertura: 91 }), area('eq-b', null, 'Global Music', { porcentajeCobertura: 100 })]) })
    expect(metrica('Cobertura del domingo')).toHaveTextContent('—')
    expect(metrica('Cobertura del domingo')).toHaveTextContent('6 turnos sin cubrir')
    expect(within(region('Dream Team en tus áreas')).queryByText(/Cobertura del domingo/)).not.toBeInTheDocument()
  })

  it('Próximo Paso: los inscritos de la próxima edición, nunca la suma de las ediciones', () => {
    const ediciones = [
      { edicionId: 'ed-1', fechaInicio: '2026-12-13', inscritos: 27 },
      { edicionId: 'ed-2', fechaInicio: '2026-12-20', inscritos: 4 },
    ]
    pintar({ ...EXPERIENCIA, proximoPaso: ok({ ediciones, terminados30Dias: 34, voluntariosSinMarca: 5 }) })
    expect(within(region('Próximo Paso')).getByText('27')).toBeInTheDocument()
    expect(within(region('Próximo Paso')).queryByText('31')).not.toBeInTheDocument()
  })

  it('Niños: el total del día son niños distintos, no Waumba Land + UpStreet', () => {
    pintar({ ...NINOS, programasNinos: ok([{ fecha: dia(18, 1), primeraVez: 6, waumba: 112, upstreet: 60 }]) })
    expect(metrica('Niños')).toHaveTextContent('162')
    expect(region('Niños por domingo')).not.toHaveTextContent('172')
  })

  it('Conexión: participantes y asistencia del RPC, no la suma ni el promedio de los talleres', () => {
    const talleres = [
      { tallerId: 't-1', taller: 'Mujer de Hoy', grupos: 5, participantes: 71, asistencia: 81 },
      { tallerId: 't-2', taller: 'Punto de Partida', grupos: 4, participantes: 55, asistencia: 60 },
    ]
    pintar({ ...CONEXION, talleresPorTaller: ok({ asistencia: 75, talleres }) })
    expect(metrica('Participantes')).toHaveTextContent('226')
    expect(metrica('Asistencia')).toHaveTextContent('75')
    expect(metrica('Asistencia')).not.toHaveTextContent('71')
  })

  it('Grupos de Vida: grupos y 1 a 1 de los totales, nunca la suma de los segmentos', () => {
    pintar({
      ...GDV,
      segmentos: ok([
        { segmentoId: 's-1', segmento: 'Matrimonios', grupos: 40, porcentaje: 83 },
        { segmentoId: 's-2', segmento: 'Jóvenes', grupos: 30, porcentaje: 74 },
      ]),
      unoAUnoSegmentos: ok([
        { segmentoId: 's-1', segmento: 'Matrimonios', lideres: 40, alDia: 37, atrasados: 3 },
        { segmentoId: 's-2', segmento: 'Jóvenes', lideres: 20, alDia: 17, atrasados: 3 },
      ]),
    })
    expect(metrica('Grupos activos')).toHaveTextContent('62')
    expect(metrica('1 a 1 al día')).toHaveTextContent('48')
    const liderazgo = region('Liderazgo')
    expect(within(liderazgo).getByText('48')).toBeInTheDocument()
    expect(within(liderazgo).getAllByText('Líderes atrasados con sus 1 a 1')[0].closest('li')).toHaveTextContent('4')
    expect(liderazgo).not.toHaveTextContent('60 líderes')
  })
})

describe('PantallaDireccion · Grupos de Vida (09)', () => {
  it('salud de toda la iglesia, asistencia por segmento y 1 a 1 por segmento, solo conteos', () => {
    pintar(GDV)
    expect(region('Grupos de Vida')).toBeInTheDocument()
    expect(within(region('Asistencia por segmento')).getByText('Matrimonios')).toBeInTheDocument()
    const liderazgo = region('Liderazgo')
    expect(within(liderazgo).getByText('Atrasados en Matrimonios')).toBeInTheDocument()
    for (const nombre of ['Dream Team en tus áreas', 'Voluntarios', 'Próximo Paso']) sinRegion(nombre)
  })

  it('Grupos de Vida (S7, S8): cuántos grupos reportaron, sus personas, el % de los grupos activos y la salud con sus nombres', () => {
    pintar(GDV)
    const gdv = within(region('Grupos de Vida'))
    const frase = (texto: string) => (_t: string, el: Element | null) => el?.textContent === texto && Array.from(el.children).every((c) => c.textContent !== texto)
    expect(gdv.getByText(frase('52 de 62 grupos reportaron · semana del 30 nov'))).toBeInTheDocument()
    expect(gdv.getByText(frase('486 personas en esos grupos'))).toBeInTheDocument()
    expect(gdv.getByText('Los grupos sin reporte cuentan 0 %')).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: 'Grupos que reportaron por semana: 52 de 62 la semana del 30 nov' })).toBeInTheDocument()
    expect(gdv.getByRole('img', { name: '47 reportaron bien, 10 sin reporte, 5 asistencia baja' })).toBeInTheDocument()
    expect(gdv.getByText('Asistencia baja: menos del 50% presentes')).toBeInTheDocument()
    const metricas = within(screen.getByRole('group', { name: 'Resumen de tu dirección' }))
    expect(metricas.getByText('Asistencia de grupos activos').closest('[data-metrica]')).toHaveTextContent('76%')
  })

  // S7 (odd/tasks/legacy-screens-anti-ai.md): the metrics sit in the 8/12 blocks column, 2 × 2 from lg.
  it('«Resumen de tu dirección» queda en 2 columnas desde lg', () => {
    pintar(GDV)
    const grupo = screen.getByRole('group', { name: 'Resumen de tu dirección' })
    expect(grupo).toHaveClass('grid-cols-2', 'lg:grid-cols-2')
    expect(grupo).not.toHaveClass('lg:grid-cols-4')
  })

  it('segmentos: falla o está vacío por su cuenta', () => {
    const { unmount } = pintar({ ...GDV, segmentos: ERROR, unoAUnoSegmentos: ERROR })
    expect(within(region('Asistencia por segmento')).getByText('No pudimos leer los segmentos')).toBeInTheDocument()
    expect(within(region('Grupos de Vida')).queryByText(/^No pudimos leer/)).not.toBeInTheDocument()
    unmount()

    pintar({ ...GDV, segmentos: ok([]) })
    expect(within(region('Asistencia por segmento')).getByText('Sin grupos activos en los segmentos')).toBeInTheDocument()
  })
})

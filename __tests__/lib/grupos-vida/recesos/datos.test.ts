/**
 * Recesos (odd/tasks/recesos-y-temporadas.md T4, S1-S3; T3, S2): the reader of
 * recesos_listar(p_ambito) (per-row puede_editar and the «Área» choices of
 * 20261208510000_domingos_sin_servicio.sql), the scope and dates as the page
 * says them, the copy of each ámbito, and every RPC error of recesos_guardar /
 * recesos_eliminar as clear Spanish copy.
 */
import {
  alcanceReceso,
  AMBITOS_RECESO,
  esAmbitoReceso,
  leerRecesos,
  mensajeErrorReceso,
  PISTA_FECHAS_PASADAS,
  rangoFechas,
  REGLA_DOMINGO_SIN_SERVICIO,
  REGLA_SEMANA_RECESO,
} from '@/lib/grupos-vida/recesos/datos'

const S1 = 'a0000000-0000-4000-8000-000000000001'
const C1 = 'b0000000-0000-4000-8000-000000000001'
const E1 = 'e0000000-0000-4000-8000-000000000001'

describe('leerRecesos', () => {
  it('lee puede_editar, las áreas elegibles y cada receso con su alcance y su permiso, en el orden del RPC', () => {
    const datos = leerRecesos({
      ambito: 'dream_team',
      puede_editar: true,
      equipos: [{ id: E1, label: 'Alabanza' }, { id: null, label: 'x' }],
      recesos: [
        { id: 'r-2', fecha_inicio: '2026-12-27', fecha_fin: '2026-12-27', motivo: 'Sin servicio', segmento_id: null, segmento: null, campus_id: null, campus: null, equipo_id: null, equipo: null, puede_editar: false },
        { id: 'r-1', fecha_inicio: '2026-08-02', fecha_fin: '2026-08-02', motivo: 'Retiro', segmento_id: null, segmento: null, campus_id: C1, campus: 'Cabudare', equipo_id: E1, equipo: 'Alabanza', puede_editar: true },
      ],
    })
    expect(datos).toEqual({
      puedeEditar: true,
      equipos: [{ id: E1, etiqueta: 'Alabanza' }],
      recesos: [
        { id: 'r-2', fechaInicio: '2026-12-27', fechaFin: '2026-12-27', motivo: 'Sin servicio', segmentoId: null, segmento: null, campusId: null, campus: null, equipoId: null, equipo: null, puedeEditar: false },
        { id: 'r-1', fechaInicio: '2026-08-02', fechaFin: '2026-08-02', motivo: 'Retiro', segmentoId: null, segmento: null, campusId: C1, campus: 'Cabudare', equipoId: E1, equipo: 'Alabanza', puedeEditar: true },
      ],
    })
  })

  it('sin puede_editar es solo lectura (la fila sin permiso también); una fila sin fechas o id se omite; sin equipos, ninguna área', () => {
    expect(
      leerRecesos({
        ambito: 'grupos_vida',
        recesos: [
          { id: 'r-1', fecha_inicio: null, fecha_fin: '2026-12-31', motivo: 'x' },
          { id: 'r-2', fecha_inicio: '2026-12-19', fecha_fin: '2026-12-31', motivo: 'Diciembre', segmento_id: S1, segmento: 'Mujeres' },
        ],
      }),
    ).toEqual({
      puedeEditar: false,
      equipos: [],
      recesos: [
        { id: 'r-2', fechaInicio: '2026-12-19', fechaFin: '2026-12-31', motivo: 'Diciembre', segmentoId: S1, segmento: 'Mujeres', campusId: null, campus: null, equipoId: null, equipo: null, puedeEditar: false },
      ],
    })
  })

  it('una respuesta sin lista de recesos es null (estado de error)', () => {
    expect(leerRecesos(null)).toBeNull()
    expect(leerRecesos({ puede_editar: true })).toBeNull()
  })
})

describe('ámbitos', () => {
  it('Grupos de Vida · Dream Team · Niños · Estudiantes, en ese orden', () => {
    expect(AMBITOS_RECESO.map((a) => `${a.ambito}:${a.etiqueta}`)).toEqual(['grupos_vida:Grupos de Vida', 'dream_team:Dream Team', 'ninos:Niños', 'estudiantes:Estudiantes'])
  })

  it('solo esos cuatro son ámbitos', () => {
    expect(['grupos_vida', 'dream_team', 'ninos', 'estudiantes'].every(esAmbitoReceso)).toBe(true)
    expect([undefined, '', 'otro', 'GRUPOS_VIDA'].some(esAmbitoReceso)).toBe(false)
  })
})

describe('alcanceReceso', () => {
  const base = { segmentoId: null, segmento: null, campusId: null, campus: null, equipoId: null, equipo: null }
  it('Toda la iglesia, un segmento, un área, un campus o la combinación', () => {
    expect(alcanceReceso(base)).toBe('Toda la iglesia')
    expect(alcanceReceso({ ...base, segmentoId: S1, segmento: 'Mujeres' })).toBe('Segmento Mujeres')
    expect(alcanceReceso({ ...base, campusId: C1, campus: 'Cabudare' })).toBe('Campus Cabudare')
    expect(alcanceReceso({ ...base, segmentoId: S1, segmento: 'Mujeres', campusId: C1, campus: 'Cabudare' })).toBe('Segmento Mujeres · Campus Cabudare')
    expect(alcanceReceso({ ...base, equipoId: E1, equipo: 'Alabanza' })).toBe('Área Alabanza')
    expect(alcanceReceso({ ...base, equipoId: E1, equipo: 'Alabanza', campusId: C1, campus: 'Cabudare' })).toBe('Área Alabanza · Campus Cabudare')
  })
})

describe('rangoFechas', () => {
  it('un día, el mismo año o dos años', () => {
    expect(rangoFechas('2026-12-25', '2026-12-25')).toBe('25 dic 2026')
    expect(rangoFechas('2026-12-19', '2026-12-31')).toBe('19 dic – 31 dic 2026')
    expect(rangoFechas('2026-12-28', '2027-01-03')).toBe('28 dic 2026 – 3 ene 2027')
  })
})

describe('textos de la regla', () => {
  it('la regla de la semana, la del domingo sin servicio y las fechas pasadas', () => {
    expect(REGLA_SEMANA_RECESO).toBe('Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días')
    expect(REGLA_DOMINGO_SIN_SERVICIO).toBe('Un domingo sin servicio no cuenta en turnos sin cubrir, faltas ni reportes; se puede pasar asistencia igual')
    expect(PISTA_FECHAS_PASADAS).toBe('Puedes cargar fechas pasadas: las estadísticas se recalculan solas')
  })
})

describe('mensajeErrorReceso', () => {
  it.each([
    ['sin_autoridad', '42501', 'No tienes permiso para configurar recesos. Solo admin, pastor o la Dirección de Grupos de Vida pueden hacerlo.'],
    ['ambito_invalido', '22023', 'Este receso no es de Grupos de Vida.'],
    ['receso_no_encontrado', 'P0002', 'Este receso ya no existe: alguien lo eliminó. Recarga la página.'],
    ['fechas_invalidas', '22023', 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.'],
    ['rango_demasiado_largo', '22023', 'Un receso dura como máximo un año (366 días). Revisa las fechas.'],
    ['motivo_vacio', '22023', 'Escribe el motivo del receso.'],
    ['segmento_invalido', '22023', 'Ese segmento ya no existe. Elige otro o deja «Todos los segmentos».'],
    ['campus_invalido', '22023', 'Ese campus ya no existe. Elige otro o deja «Todos los campus».'],
    ['equipo_invalido', '22023', 'Los recesos de Grupos de Vida se configuran por segmento o campus.'],
  ])('Grupos de Vida: %s', (message, code, texto) => {
    expect(mensajeErrorReceso({ message, code }, 'guardar')).toBe(texto)
    expect(mensajeErrorReceso({ message, code }, 'guardar', 'grupos_vida')).toBe(texto)
  })

  it.each([
    ['sin_autoridad', '42501', 'No tienes permiso para este receso. La dirección de un área configura los de sus áreas; los de toda la iglesia o un campus sin área, solo admin y pastor.'],
    ['ambito_invalido', '22023', 'Elige si el receso es de Grupos de Vida, Dream Team, Niños o Estudiantes.'],
    ['receso_no_encontrado', 'P0002', 'Este receso ya no existe: alguien lo eliminó. Recarga la página.'],
    ['fechas_invalidas', '22023', 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.'],
    ['rango_demasiado_largo', '22023', 'Un receso dura como máximo un año (366 días). Revisa las fechas.'],
    ['motivo_vacio', '22023', 'Escribe el motivo del receso.'],
    ['segmento_invalido', '22023', 'Los domingos sin servicio se configuran por área o campus, no por segmento.'],
    ['campus_invalido', '22023', 'Ese campus ya no existe. Elige otro o deja «Todos los campus».'],
    ['equipo_invalido', '22023', 'Esa área ya no existe. Elige otra o deja «Todas las áreas».'],
  ])('Dream Team, Niños y Estudiantes: %s', (message, code, texto) => {
    for (const ambito of ['dream_team', 'ninos', 'estudiantes'] as const) {
      expect(mensajeErrorReceso({ message, code }, 'guardar', ambito)).toBe(texto)
    }
  })

  it('un error desconocido dice qué no se pudo hacer', () => {
    expect(mensajeErrorReceso({ message: 'fetch failed' }, 'guardar')).toBe('No pudimos guardar el receso. Vuelve a intentarlo en unos minutos.')
    expect(mensajeErrorReceso({ message: 'fetch failed' }, 'eliminar', 'ninos')).toBe('No pudimos eliminar el receso. Vuelve a intentarlo en unos minutos.')
    expect(mensajeErrorReceso(null, 'eliminar')).toBe('No pudimos eliminar el receso. Vuelve a intentarlo en unos minutos.')
  })
})

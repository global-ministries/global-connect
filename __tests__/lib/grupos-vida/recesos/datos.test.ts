/**
 * Recesos of Grupos de Vida (odd/tasks/recesos-y-temporadas.md T4, S1-S3): the
 * reader of recesos_listar('grupos_vida'), the scope and dates as the page
 * says them, and every RPC error of recesos_guardar / recesos_eliminar
 * (supabase/migrations/20261208470000_recesos.sql) as clear Spanish copy.
 */
import {
  alcanceReceso,
  leerRecesos,
  mensajeErrorReceso,
  PISTA_FECHAS_PASADAS,
  rangoFechas,
  REGLA_SEMANA_RECESO,
} from '@/lib/grupos-vida/recesos/datos'

const S1 = 'a0000000-0000-4000-8000-000000000001'
const C1 = 'b0000000-0000-4000-8000-000000000001'

describe('leerRecesos', () => {
  it('lee puede_editar y cada receso con su alcance, en el orden del RPC', () => {
    const datos = leerRecesos({
      ambito: 'grupos_vida',
      puede_editar: true,
      recesos: [
        { id: 'r-2', fecha_inicio: '2026-12-19', fecha_fin: '2026-12-31', motivo: 'Vacaciones de diciembre', segmento_id: null, segmento: null, campus_id: null, campus: null, equipo_id: null, equipo: null },
        { id: 'r-1', fecha_inicio: '2026-08-03', fecha_fin: '2026-08-16', motivo: 'Receso de agosto', segmento_id: S1, segmento: 'Mujeres', campus_id: C1, campus: 'Cabudare', equipo_id: null, equipo: null },
      ],
    })
    expect(datos).toEqual({
      puedeEditar: true,
      recesos: [
        { id: 'r-2', fechaInicio: '2026-12-19', fechaFin: '2026-12-31', motivo: 'Vacaciones de diciembre', segmentoId: null, segmento: null, campusId: null, campus: null },
        { id: 'r-1', fechaInicio: '2026-08-03', fechaFin: '2026-08-16', motivo: 'Receso de agosto', segmentoId: S1, segmento: 'Mujeres', campusId: C1, campus: 'Cabudare' },
      ],
    })
  })

  it('sin puede_editar es solo lectura; una fila sin fechas o id se omite', () => {
    expect(leerRecesos({ ambito: 'grupos_vida', recesos: [{ id: 'r-1', fecha_inicio: null, fecha_fin: '2026-12-31', motivo: 'x' }] })).toEqual({ puedeEditar: false, recesos: [] })
  })

  it('una respuesta sin lista de recesos es null (estado de error)', () => {
    expect(leerRecesos(null)).toBeNull()
    expect(leerRecesos({ puede_editar: true })).toBeNull()
  })
})

describe('alcanceReceso', () => {
  const base = { segmentoId: null, segmento: null, campusId: null, campus: null }
  it('Toda la iglesia, un segmento, un campus o ambos', () => {
    expect(alcanceReceso(base)).toBe('Toda la iglesia')
    expect(alcanceReceso({ ...base, segmentoId: S1, segmento: 'Mujeres' })).toBe('Segmento Mujeres')
    expect(alcanceReceso({ ...base, campusId: C1, campus: 'Cabudare' })).toBe('Campus Cabudare')
    expect(alcanceReceso({ segmentoId: S1, segmento: 'Mujeres', campusId: C1, campus: 'Cabudare' })).toBe('Segmento Mujeres · Campus Cabudare')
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
  it('la regla de la semana y las fechas pasadas', () => {
    expect(REGLA_SEMANA_RECESO).toBe('Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días')
    expect(PISTA_FECHAS_PASADAS).toBe('Puedes cargar fechas pasadas: las estadísticas se recalculan solas')
  })
})

describe('mensajeErrorReceso', () => {
  it.each([
    ['sin_autoridad', '42501', 'No tienes permiso para configurar recesos. Solo admin, pastor o la Dirección de Grupos de Vida pueden hacerlo.'],
    ['ambito_invalido', '22023', 'Este receso no es de Grupos de Vida.'],
    ['receso_no_encontrado', 'P0002', 'Este receso ya no existe: alguien lo eliminó. Recarga la página.'],
    ['fechas_invalidas', '22023', 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.'],
    ['motivo_vacio', '22023', 'Escribe el motivo del receso.'],
    ['segmento_invalido', '22023', 'Ese segmento ya no existe. Elige otro o deja «Todos los segmentos».'],
    ['campus_invalido', '22023', 'Ese campus ya no existe. Elige otro o deja «Todos los campus».'],
    ['equipo_invalido', '22023', 'Los recesos de Grupos de Vida se configuran por segmento o campus.'],
  ])('%s', (message, code, texto) => {
    expect(mensajeErrorReceso({ message, code }, 'guardar')).toBe(texto)
  })

  it('un error desconocido dice qué no se pudo hacer', () => {
    expect(mensajeErrorReceso({ message: 'fetch failed' }, 'guardar')).toBe('No pudimos guardar el receso. Vuelve a intentarlo en unos minutos.')
    expect(mensajeErrorReceso({ message: 'fetch failed' }, 'eliminar')).toBe('No pudimos eliminar el receso. Vuelve a intentarlo en unos minutos.')
    expect(mensajeErrorReceso(null, 'eliminar')).toBe('No pudimos eliminar el receso. Vuelve a intentarlo en unos minutos.')
  })
})

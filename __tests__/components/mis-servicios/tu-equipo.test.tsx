/**
 * «Tu equipo» (odd/tasks/mi-servicio-dream-team.md, S3, S4): per active
 * servicio the equipo with its route, the rol and the next turno dates; on the
 * page, also the compañeros (name and rol, read only).
 */
import { render, screen, within } from '@testing-library/react'

import { CompanerosEquipo, TarjetaTuEquipo } from '@/components/mis-servicios/tu-equipo'
import { mapMiServicio } from '@/lib/platform/dream-team/mi-servicio'

const HOY = '2026-12-08' // martes

const SERVICIOS = mapMiServicio([
  {
    servicio_id: '11111111-1111-4111-8111-111111111111',
    equipo: { id: '22222222-2222-4222-8222-222222222222', nombre: 'Cámaras', ruta: ['Producción', 'Audiovisual', 'Cámaras'] },
    rol: { nombre: 'Operador de cámara', nivel: 'voluntario' },
    turnos: [
      { id: '33333333-3333-4333-8333-333333333333', nombre: 'Primer servicio', dia_semana: 0, hora: '09:00', tipo: 'semanal', frecuencia: 'semanal', fechas: [] },
    ],
    companeros: [
      { persona_id: '44444444-4444-4444-8444-444444444444', nombre: 'Ana', apellido: 'Pérez', rol: 'Líder de cámaras' },
      { persona_id: '55555555-5555-4555-8555-555555555555', nombre: 'Luis', apellido: 'Gómez', rol: 'Operador de cámara' },
    ],
  },
  {
    servicio_id: '66666666-6666-4666-8666-666666666666',
    equipo: { id: '77777777-7777-4777-8777-777777777777', nombre: 'Bienvenida', ruta: ['Hospitalidad', 'Bienvenida'] },
    rol: { nombre: 'Anfitrión', nivel: 'voluntario' },
    turnos: [],
    companeros: [],
  },
])

describe('TarjetaTuEquipo', () => {
  it('shows each servicio: equipo, route, rol and the next dates, with the link to Mi servicio', () => {
    render(<TarjetaTuEquipo servicios={SERVICIOS} hoy={HOY} fechas={3} enlace />)

    const seccion = screen.getByRole('region', { name: 'Próximos turnos del equipo' })
    expect(within(seccion).getByRole('link', { name: 'Ver mi servicio' })).toHaveAttribute('href', '/mis-servicios')

    const camaras = within(seccion).getByRole('article', { name: 'Cámaras' })
    expect(camaras).toHaveTextContent('Producción › Audiovisual')
    expect(camaras).toHaveTextContent('Operador de cámara')
    const fechas = within(camaras).getAllByRole('listitem')
    expect(fechas.map((f) => f.textContent)).toEqual([
      expect.stringContaining('Domingo 13 dic'),
      expect.stringContaining('Domingo 20 dic'),
      expect.stringContaining('Domingo 27 dic'),
    ])
    expect(fechas[0]).toHaveTextContent('Domingo 13 dic · 9:00 · Primer servicio')
    // A voluntario reads the dates: none opens the attendance (feedback-engels S3).
    expect(within(camaras).queryByRole('link')).toBeNull()

    const bienvenida = within(seccion).getByRole('article', { name: 'Bienvenida' })
    expect(bienvenida).toHaveTextContent('Hospitalidad')
    expect(bienvenida).toHaveTextContent('Anfitrión')
    expect(bienvenida).toHaveTextContent('Sin turnos próximos')
  })

  it('lists up to the dates asked for, and no link when not asked', () => {
    render(<TarjetaTuEquipo servicios={SERVICIOS.slice(0, 1)} hoy={HOY} fechas={8} />)

    expect(within(screen.getByRole('article', { name: 'Cámaras' })).getAllByRole('listitem')).toHaveLength(8)
    expect(screen.queryByRole('link', { name: 'Ver mi servicio' })).toBeNull()
  })

  // odd/tasks/feedback-engels.md, S3: a clear title, no repeated day or hour, and the attendance of a date reached.
  describe('the dates of who directs or coordinates', () => {
    const EQUIPO = '88888888-8888-4888-8888-888888888888'
    const TURNO = '99999999-9999-4999-8999-999999999999'
    const servicio = (nivel: string, turno: { nombre: string; dia_semana: number; hora: string }) =>
      mapMiServicio([
        {
          servicio_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          equipo: { id: EQUIPO, nombre: 'Dirección de Estudiantes', ruta: ['Estudiantes', 'Dirección de Estudiantes'] },
          rol: { nombre: 'Director', nivel },
          turnos: [{ id: TURNO, tipo: 'semanal', frecuencia: 'semanal', fechas: [], ...turno }],
          companeros: [],
        },
      ])

    it.each(['director', 'coordinador'])('a %s opens the attendance of today; the next dates stay as information', (nivel) => {
      render(<TarjetaTuEquipo servicios={servicio(nivel, { nombre: 'Martes 7:00 pm', dia_semana: 2, hora: '19:00' })} hoy={HOY} fechas={3} />)

      const fechas = within(screen.getByRole('article', { name: 'Dirección de Estudiantes' })).getAllByRole('listitem')
      const hoy = within(fechas[0]).getByRole('link')
      expect(hoy).toHaveAttribute('href', `/dream-team/asistencia?area=${EQUIPO}&turno=${TURNO}&fecha=2026-12-08`)
      expect(hoy).toHaveTextContent('8 dic · Martes 7:00 pm')
      expect(hoy).toHaveTextContent('Pasar asistencia')
      expect(within(fechas[1]).queryByRole('link')).toBeNull()
      expect(within(fechas[2]).queryByRole('link')).toBeNull()
      expect(fechas[1]).toHaveTextContent('15 dic · Martes 7:00 pm')
    })

    it('a líder or voluntario reads the dates without links', () => {
      render(<TarjetaTuEquipo servicios={servicio('lider', { nombre: 'Martes 7:00 pm', dia_semana: 2, hora: '19:00' })} hoy={HOY} fechas={3} />)
      expect(screen.queryByRole('link')).toBeNull()
    })

    it('does not repeat the day or the hour the turno name already says', () => {
      const linea = (nombre: string, hora = '09:00') => {
        const { unmount } = render(<TarjetaTuEquipo servicios={servicio('voluntario', { nombre, dia_semana: 0, hora })} hoy={HOY} fechas={1} />)
        const texto = screen.getByRole('listitem').textContent
        unmount()
        return texto
      }
      expect(linea('Domingo 9:00 am')).toBe('13 dic · Domingo 9:00 am')
      expect(linea('Domingo')).toBe('13 dic · 9:00 · Domingo')
      expect(linea('Servicio de las 09:00')).toBe('Domingo 13 dic · Servicio de las 09:00')
      expect(linea('Domingo 7 pm', '19:00')).toBe('13 dic · Domingo 7 pm')
      expect(linea('Culto 7:00 p. m.', '19:00')).toBe('Domingo 13 dic · Culto 7:00 p. m.')
      expect(linea('Domingo 2do servicio')).toBe('13 dic · 9:00 · Domingo 2do servicio')
      expect(linea('Primer servicio')).toBe('Domingo 13 dic · 9:00 · Primer servicio')
      expect(linea('')).toBe('Domingo 13 dic · 9:00')
    })
  })

  it('renders nothing without servicios', () => {
    const { container } = render(<TarjetaTuEquipo servicios={[]} hoy={HOY} fechas={3} enlace />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('CompanerosEquipo', () => {
  it('lists the teammates of each equipo by name and rol, read only', () => {
    render(<CompanerosEquipo servicios={SERVICIOS} />)

    const seccion = screen.getByRole('region', { name: 'Compañeros' })
    const camaras = within(seccion).getByRole('list', { name: 'Cámaras' })
    expect(within(camaras).getAllByRole('listitem').map((f) => f.textContent)).toEqual([
      expect.stringContaining('Ana Pérez'),
      expect.stringContaining('Luis Gómez'),
    ])
    expect(within(camaras).getAllByRole('listitem')[0]).toHaveTextContent('Líder de cámaras')
    expect(within(seccion).queryByRole('link')).toBeNull()
    expect(within(seccion).queryByRole('button')).toBeNull()
    expect(within(seccion).getByText('Todavía no hay más personas en Bienvenida.')).toBeInTheDocument()
  })

  it('renders nothing without servicios', () => {
    const { container } = render(<CompanerosEquipo servicios={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

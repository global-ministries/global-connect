/**
 * «Su grupo» for a teen in Mis hijos (odd/tasks/mis-hijos-unificado.md T4,
 * S4): group, sub-área, schedule, leaders and attendance history.
 */
import { render, screen, within } from '@testing-library/react'

import { TarjetaEstudianteHijo } from '@/components/perfil/mis-hijos-estudiante'
import type { EstudianteHijo } from '@/lib/platform/ninos/mis-hijos-estudiante'

const SOFIA: EstudianteHijo = {
  hijo: { id: 't-1', nombre: 'Sofía', apellido: 'Pérez' },
  grupos: [
    {
      id: 'g-1',
      nombre: 'Chicas Transit 1',
      subarea: 'Grupos de Chicas',
      horario: [{ nombre: 'Primer servicio', diaSemana: 0, hora: '09:00:00' }],
      lideres: [
        { nombre: 'Ana', apellido: 'Ruiz' },
        { nombre: 'Eva', apellido: 'Gil' },
      ],
      asistencia: [
        { fecha: '2026-12-06', estado: 'presente' },
        { fecha: '2026-11-29', estado: 'ausente' },
      ],
    },
  ],
}

describe('TarjetaEstudianteHijo', () => {
  it('shows «Su grupo» with the schedule, the leaders and the attendance in words', () => {
    render(<TarjetaEstudianteHijo estudiante={SOFIA} />)
    const tarjeta = screen.getByRole('region', { name: 'Sofía Pérez' })
    expect(within(tarjeta).getByText('Su grupo')).toBeInTheDocument()
    expect(tarjeta).toHaveTextContent('Chicas Transit 1')
    expect(tarjeta).toHaveTextContent('Grupos de Chicas')
    expect(tarjeta).toHaveTextContent('Domingo · 09:00 (Primer servicio)')
    expect(tarjeta).toHaveTextContent('Líderes: Ana Ruiz y Eva Gil')
    const filas = within(within(tarjeta).getByRole('list', { name: 'Asistencia de Sofía' })).getAllByRole('listitem')
    expect(filas).toHaveLength(2)
    expect(filas[0]).toHaveTextContent('Dom 6 dic')
    expect(filas[0]).toHaveTextContent('Presente')
    expect(filas[1]).toHaveTextContent('Ausente')
  })

  it('says when there is no group or no attendance yet', () => {
    const { rerender } = render(<TarjetaEstudianteHijo estudiante={{ ...SOFIA, grupos: [] }} />)
    expect(screen.getByText('Aún no está en un grupo de Estudiantes.')).toBeInTheDocument()
    rerender(<TarjetaEstudianteHijo estudiante={{ ...SOFIA, grupos: [{ ...SOFIA.grupos[0], asistencia: [], lideres: [] }] }} />)
    expect(screen.getByText('Aún no hay asistencia registrada.')).toBeInTheDocument()
    expect(screen.queryByText(/Líderes:/)).not.toBeInTheDocument()
  })
})

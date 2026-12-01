/**
 * @jest-environment jsdom
 *
 * T4 (odd/tasks/uno-a-uno.md) — the history of "Mis 1 a 1": the private
 * fields only on the leader side; the dirigido side is read-only. T7 (S7.3):
 * the celebración and the motivo de cancelación show only on the leader side;
 * the dirigido side gets the history, nothing the leader wrote. T13d-2: one
 * list of realizados and cancelados, latest first, with the acuerdos count;
 * the member view never shows what the leader wrote, even if a row carried it.
 */

import { render, screen, within } from '@testing-library/react'

import { ListaUnoAUno } from '@/components/uno-a-uno/lista-uno-a-uno'
import type { UnoAUno } from '@/lib/uno-a-uno/vista'

const ana = { id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }
const luis = { id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }
const maria = { id: 'd-2', nombre: 'María', apellido: 'Gómez' }

function uno(over: Partial<UnoAUno>): UnoAUno {
  return {
    id: 'u-1',
    estado: 'realizado',
    fechaHora: '2026-10-20T19:30:00Z',
    lugar: null,
    miLado: 'lider',
    lideres: [ana],
    dirigidos: [luis, maria],
    resumen: null,
    notaPrivada: null,
    motivoCancelacion: null,
    celebracion: null,
    ...over,
  }
}

describe('ListaUnoAUno', () => {
  it('lists realizados and cancelados latest first, with the couple together and the acuerdos', () => {
    render(
      <ListaUnoAUno
        etiqueta="Historial"
        lista={[
          uno({ id: 'a', fechaHora: '2026-10-01T19:30:00Z', acuerdosTotal: 3 }),
          uno({ id: 'b', estado: 'cancelado', fechaHora: '2026-11-05T19:30:00Z' }),
          uno({ id: 'c', estado: 'agendado', fechaHora: '2026-12-05T19:30:00Z' }),
        ]}
      />,
    )
    const filas = within(screen.getByRole('list', { name: 'Historial' })).getAllByRole('listitem')
    expect(filas).toHaveLength(2)
    expect(filas[0]).toHaveTextContent('5 nov 2026')
    expect(filas[0]).toHaveTextContent('Cancelado')
    expect(filas[1]).toHaveTextContent('Con Luis Gómez y María Gómez')
    expect(filas[1]).toHaveTextContent('Tú lideras · 3 acuerdos')
    expect(filas[1]).toHaveTextContent('Realizado')
  })

  it('shows the resumen and the private note of a realizado to the leader side', () => {
    render(
      <ListaUnoAUno
        etiqueta="Historial"
        lista={[uno({ resumen: 'Hablamos de su familia.', notaPrivada: 'Orar por su trabajo' })]}
      />,
    )
    expect(screen.getByText('Ver lo registrado')).toBeInTheDocument()
    expect(screen.getByText('Hablamos de su familia.')).toBeInTheDocument()
    expect(screen.getByText('Orar por su trabajo')).toBeInTheDocument()
  })

  it('shows the celebración of a realizado on the leader side', () => {
    render(<ListaUnoAUno etiqueta="Historial" lista={[uno({ resumen: 'Bien', celebracion: 'Se bautizó' })]} />)
    expect(screen.getByText('Celebración')).toBeInTheDocument()
    expect(screen.getByText('Se bautizó')).toBeInTheDocument()
  })

  it('lists a cancelled 1:1 with its motivo on the leader side', () => {
    render(<ListaUnoAUno etiqueta="Historial" lista={[uno({ estado: 'cancelado', motivoCancelacion: 'Viaje' })]} />)
    expect(screen.getByText('Motivo: Viaje')).toBeInTheDocument()
  })

  it('never shows what the leader wrote on the dirigido side, even if it arrives', () => {
    render(
      <ListaUnoAUno
        etiqueta="Historial"
        lista={[
          uno({ id: 'r', miLado: 'dirigido', resumen: 'Resumen filtrado', celebracion: 'Se bautizó' }),
          uno({ id: 'c', estado: 'cancelado', miLado: 'dirigido', motivoCancelacion: 'Viaje' }),
        ]}
      />,
    )
    expect(screen.queryByText('Ver lo registrado')).not.toBeInTheDocument()
    expect(screen.queryByText(/Resumen filtrado|Se bautizó|Viaje/)).not.toBeInTheDocument()
    expect(screen.getAllByText(/Te lidera/)).toHaveLength(2)
  })

  it('never shows it in the member view either, whatever the row says', () => {
    render(
      <ListaUnoAUno etiqueta="Historial" soloLectura lista={[uno({ resumen: 'Resumen filtrado', notaPrivada: 'Nota' })]} />,
    )
    expect(screen.queryByText(/Resumen filtrado|Nota/)).not.toBeInTheDocument()
  })

  it('shows no registered block when there is nothing written', () => {
    render(<ListaUnoAUno etiqueta="Historial" lista={[uno({})]} />)
    expect(screen.queryByText('Ver lo registrado')).not.toBeInTheDocument()
  })

  it('folds the older rows under «Ver los N»', () => {
    render(
      <ListaUnoAUno
        etiqueta="Historial"
        visibles={1}
        lista={[uno({ id: 'a', fechaHora: '2026-10-01T19:30:00Z' }), uno({ id: 'b', fechaHora: '2026-11-01T19:30:00Z' })]}
      />,
    )
    expect(within(screen.getByRole('list', { name: 'Historial' })).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('Ver los 2')).toBeInTheDocument()
  })
})

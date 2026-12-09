/**
 * A person who left the same group more than once has one history row per
 * membership; each one is listed, without duplicate React keys. Each past
 * group says what became of it (odd/tasks/gdv-lider-miembro.md T3, S4).
 */
import React from 'react'
import { render, screen, within } from '@testing-library/react'

import type { MiGrupoVida } from '@/lib/navegacion/grupos-vida'
import type { GrupoAnterior } from '@/components/grupos-vida/mis-grupos/cargar-grupos-anteriores'
import { MisGruposVida } from '@/components/grupos-vida/mis-grupos/mis-grupos-vida'

const pasado = (desde: string, hasta: string): MiGrupoVida => ({
  id: 'g-1',
  nombre: 'Adultos Centro',
  rol: 'Miembro',
  temporada: '2025',
  temporadaInicio: '2025-01-01',
  temporadaFin: '2025-12-31',
  desde,
  hasta,
  actual: false,
})

it('lists every past membership of the same group without duplicate keys', () => {
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})

  render(<MisGruposVida grupos={[pasado('2025-01-10', '2025-03-01'), pasado('2025-05-02', '2025-09-30')]} />)

  const historia = screen.getByRole('region', { name: /Grupos anteriores/ })
  expect(within(historia).getAllByText('Adultos Centro')).toHaveLength(2)
  const avisosDeKey = errorSpy.mock.calls.filter((args) => String(args[0]).includes('same key'))
  expect(avisosDeKey).toHaveLength(0)
  errorSpy.mockRestore()
})

const anterior = (id: string, nombre: string): MiGrupoVida => ({ ...pasado('2025-01-10', '2025-03-01'), id, nombre })
const destino = (grupoId: string, cambios: Partial<GrupoAnterior>): GrupoAnterior => ({
  grupoId,
  nombre: 'x',
  temporada: '2025',
  sigueActivo: true,
  eliminado: false,
  lideres: [],
  ...cambios,
})

it('says what became of each past group: still running and who leads it today, no longer meeting, or gone', () => {
  render(
    <MisGruposVida
      grupos={[anterior('g-1', 'Adultos Centro'), anterior('g-2', 'Jóvenes Norte'), anterior('g-3', 'Matrimonios'), anterior('g-4', 'Mujeres')]}
      anteriores={[
        destino('g-1', { lideres: ['Ana Pérez', 'Luis Torres'] }),
        destino('g-2', { sigueActivo: false, lideres: ['Ana Pérez'] }),
        destino('g-3', { sigueActivo: false, eliminado: true }),
        destino('g-4', { lideres: ['Rosa Díaz'] }),
      ]}
    />,
  )

  const filas = within(screen.getByRole('region', { name: /Grupos anteriores/ })).getAllByRole('listitem')
  expect(filas[0]).toHaveTextContent('Sigue activo')
  expect(within(filas[0]).getByText('Lo lideran Ana Pérez y Luis Torres')).toBeInTheDocument()
  expect(filas[1]).toHaveTextContent('Ya no se reúne')
  expect(filas[1]).not.toHaveTextContent('Ana Pérez')
  expect(filas[2]).toHaveTextContent('Ya no existe')
  expect(within(filas[3]).getByText('Lo lidera Rosa Díaz')).toBeInTheDocument()
})

it('a past group with no answer about it keeps its row as before', () => {
  render(<MisGruposVida grupos={[anterior('g-1', 'Adultos Centro')]} anteriores={[]} />)

  const [fila] = within(screen.getByRole('region', { name: /Grupos anteriores/ })).getAllByRole('listitem')
  expect(fila).toHaveTextContent('Adultos Centro')
  expect(fila).not.toHaveTextContent(/Sigue activo|Ya no/)
})

/**
 * A person who left the same group more than once has one history row per
 * membership; each one is listed, without duplicate React keys.
 */
import React from 'react'
import { render, screen, within } from '@testing-library/react'

import type { MiGrupoVida } from '@/lib/navegacion/grupos-vida'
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

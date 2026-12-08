/**
 * The notice of a denied page (odd/tasks/guardian-unico.md, S3): Inicio says
 * "No tienes acceso a esa sección" once and drops the flag from the URL, so a
 * reload does not repeat it.
 */
import { render } from '@testing-library/react'
import { StrictMode } from 'react'

const error = jest.fn()
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ error, success: jest.fn(), info: jest.fn() }) }))

import { AvisoSinAcceso, MENSAJE_SIN_ACCESO } from '@/components/navegacion/aviso-sin-acceso'

beforeEach(() => {
  error.mockClear()
  window.history.replaceState(null, '', '/dashboard?sin-acceso=1&vista=hoy')
})

it('shows the notice once, even under StrictMode, and drops only its flag from the URL', () => {
  render(
    <StrictMode>
      <AvisoSinAcceso />
    </StrictMode>,
  )

  expect(MENSAJE_SIN_ACCESO).toBe('No tienes acceso a esa sección')
  expect(error).toHaveBeenCalledTimes(1)
  expect(error).toHaveBeenCalledWith('No tienes acceso a esa sección')
  expect(window.location.pathname + window.location.search).toBe('/dashboard?vista=hoy')
})

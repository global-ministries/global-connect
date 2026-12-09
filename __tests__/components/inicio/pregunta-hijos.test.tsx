/**
 * The children question of the home as a stories-style onboarding
 * (odd/tasks/mis-hijos-unificado.md S1, L4): one question per card, a
 * segmented progress bar, it advances on each answer, and it cannot be
 * dismissed without answering. Only the answer is stored
 * (responderPreguntaHijos); the steps live on the client.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), refresh, replace: jest.fn() }) }))
const fallo = jest.fn()
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => ({ success: jest.fn(), error: fallo, info: jest.fn() }) }))
const responderPreguntaHijos = jest.fn()
jest.mock('@/lib/actions/mis-hijos.actions', () => ({ responderPreguntaHijos: (...a: unknown[]) => responderPreguntaHijos(...a) }))

import { PreguntaHijos } from '@/components/inicio/pregunta-hijos'

const tarjeta = () => screen.getByRole('region', { name: 'Mis hijos' })
const progreso = () => within(tarjeta()).getByRole('progressbar')
const botones = () => within(tarjeta()).queryAllByRole('button').map((b) => b.textContent)

beforeEach(() => {
  jest.clearAllMocks()
  responderPreguntaHijos.mockImplementation(async (respuesta: string) => ({ ok: true, respuesta }))
})

describe('PreguntaHijos · la pregunta', () => {
  it('pregunta por hijos en Niños o Estudiantes, con sus edades, en el paso 1 de 3', () => {
    render(<PreguntaHijos />)

    expect(within(tarjeta()).getByRole('heading', { name: '¿Tienes hijos que asisten a Niños o Estudiantes?' })).toBeInTheDocument()
    expect(tarjeta()).toHaveTextContent('Niños: menores de 13 años')
    expect(tarjeta()).toHaveTextContent('Estudiantes: de 13 años en adelante')
    expect(progreso()).toHaveAttribute('aria-valuenow', '1')
    expect(progreso()).toHaveAttribute('aria-valuemax', '3')
    expect(progreso()).toHaveAccessibleName('Paso 1 de 3')
  })

  it('no se puede descartar sin responder: solo Sí y No, sin «más tarde», cerrar ni omitir', () => {
    render(<PreguntaHijos />)

    expect(botones()).toEqual(['Sí', 'No'])
    expect(within(tarjeta()).queryByRole('link')).toBeNull()
    expect(responderPreguntaHijos).not.toHaveBeenCalled()
  })
})

describe('PreguntaHijos · No', () => {
  it('guarda «no», avanza a «Listo, no volveremos a preguntarte» y al cerrar refresca el inicio', async () => {
    render(<PreguntaHijos />)

    await userEvent.click(screen.getByRole('button', { name: 'No' }))

    expect(responderPreguntaHijos).toHaveBeenCalledWith('no')
    expect(within(tarjeta()).getByRole('heading', { name: 'Listo, no volveremos a preguntarte' })).toHaveFocus()
    expect(progreso()).toHaveAttribute('aria-valuenow', '3')
    expect(refresh).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Entendido' }))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('si no se pudo guardar, avisa y sigue en la pregunta', async () => {
    responderPreguntaHijos.mockResolvedValue({ ok: false, message: 'No pudimos guardar tu respuesta. Inténtalo de nuevo.' })
    render(<PreguntaHijos />)

    await userEvent.click(screen.getByRole('button', { name: 'No' }))

    expect(fallo).toHaveBeenCalledWith('No pudimos guardar tu respuesta. Inténtalo de nuevo.')
    expect(within(tarjeta()).getByRole('heading', { name: '¿Tienes hijos que asisten a Niños o Estudiantes?' })).toBeInTheDocument()
    expect(progreso()).toHaveAttribute('aria-valuenow', '1')
  })
})

describe('PreguntaHijos · Sí', () => {
  async function responderSi() {
    render(<PreguntaHijos />)
    await userEvent.click(screen.getByRole('button', { name: 'Sí' }))
  }

  it('guarda «si» y avanza a elegir dónde asisten, paso 2 de 3', async () => {
    await responderSi()

    expect(responderPreguntaHijos).toHaveBeenCalledWith('si')
    expect(within(tarjeta()).getByRole('heading', { name: '¿A dónde asisten?' })).toHaveFocus()
    expect(progreso()).toHaveAttribute('aria-valuenow', '2')
    expect(botones()).toEqual(['NiñosMenores de 13 años', 'EstudiantesDe 13 años en adelante', 'Los dos'])
  })

  it('Niños: lleva al registro de Niños de Mis hijos', async () => {
    await responderSi()
    await userEvent.click(screen.getByRole('button', { name: /^Niños/ }))

    expect(within(tarjeta()).getByRole('heading', { name: 'Registra a tus hijos de Niños' })).toHaveFocus()
    expect(progreso()).toHaveAttribute('aria-valuenow', '3')
    expect(within(tarjeta()).getByRole('link', { name: 'Registrar a mis hijos' })).toHaveAttribute('href', '/perfil#mis-hijos')
    expect(tarjeta()).not.toHaveTextContent('Estudiantes')
    expect(responderPreguntaHijos).toHaveBeenCalledTimes(1)
  })

  it('Estudiantes: dice que su registro viene después y enlaza a Mis hijos', async () => {
    await responderSi()
    await userEvent.click(screen.getByRole('button', { name: /^Estudiantes/ }))

    expect(within(tarjeta()).getByRole('heading', { name: 'El registro de Estudiantes viene a continuación' })).toHaveFocus()
    expect(within(tarjeta()).getByRole('link', { name: 'Ir a Mis hijos' })).toHaveAttribute('href', '/perfil#mis-hijos')
  })

  it('Los dos: registro de Niños ahora y el aviso de Estudiantes', async () => {
    await responderSi()
    await userEvent.click(screen.getByRole('button', { name: 'Los dos' }))

    expect(within(tarjeta()).getByRole('heading', { name: 'Registra a tus hijos de Niños' })).toBeInTheDocument()
    expect(tarjeta()).toHaveTextContent('El registro de tus hijos de Estudiantes viene a continuación')
    expect(within(tarjeta()).getByRole('link', { name: 'Registrar a mis hijos' })).toHaveAttribute('href', '/perfil#mis-hijos')
  })
})

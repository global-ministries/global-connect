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
// The teen form has its own tests (registrar-adolescente-form.test.tsx); here only where it shows and its «Listo».
jest.mock('@/components/estudiantes/registro-padre/registrar-adolescente-form', () => ({
  RegistrarAdolescenteForm: ({ onCerrar }: { onCerrar?: () => void }) => (
    <form aria-label="Registrar un adolescente">{onCerrar && <button type="button" onClick={onCerrar}>Listo</button>}</form>
  ),
}))

import { PreguntaHijos } from '@/components/inicio/pregunta-hijos'

const tarjeta = () => screen.getByRole('region', { name: 'Mis hijos' })
const progreso = () => within(tarjeta()).getByRole('progressbar')
const botones = () => within(tarjeta()).queryAllByRole('button').map((b) => b.textContent)

beforeEach(() => {
  jest.clearAllMocks()
  responderPreguntaHijos.mockImplementation(async (respuesta: string) => ({ ok: true, respuesta }))
})

describe('PreguntaHijos · la pregunta', () => {
  it('pregunta por hijos en Niños (por edad) o Estudiantes (por año escolar), en el paso 1 de 3', () => {
    render(<PreguntaHijos />)

    expect(within(tarjeta()).getByRole('heading', { name: '¿Tienes hijos que asisten a Niños o Estudiantes?' })).toBeInTheDocument()
    expect(tarjeta()).toHaveTextContent('Niños: menores de 13 años')
    expect(tarjeta()).toHaveTextContent('Estudiantes: de 1er año de bachillerato en adelante')
    expect(tarjeta()).not.toHaveTextContent('13 años en adelante')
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
    expect(botones()).toEqual(['NiñosMenores de 13 años', 'EstudiantesDe 1er año de bachillerato en adelante', 'Los dos'])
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

  it('Estudiantes: muestra el registro del adolescente en la tarjeta y «Listo» refresca el inicio', async () => {
    await responderSi()
    await userEvent.click(screen.getByRole('button', { name: /^Estudiantes/ }))

    expect(within(tarjeta()).getByRole('heading', { name: 'Registra a tu hijo de Estudiantes' })).toHaveFocus()
    expect(progreso()).toHaveAttribute('aria-valuenow', '3')
    expect(progreso()).toHaveAttribute('aria-valuemax', '3')
    expect(within(tarjeta()).getByRole('form', { name: 'Registrar un adolescente' })).toBeInTheDocument()
    expect(tarjeta()).toHaveTextContent('Lo aprueba la dirección de Estudiantes.')
    expect(tarjeta()).not.toHaveTextContent('viene a continuación')
    expect(within(tarjeta()).queryByRole('link')).toBeNull()
    await userEvent.click(within(tarjeta()).getByRole('button', { name: 'Listo' }))
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(responderPreguntaHijos).toHaveBeenCalledTimes(1)
  })

  it('Los dos: primero el adolescente (paso 3 de 4), luego «Seguir con Niños» lleva al registro de Niños (paso 4 de 4)', async () => {
    await responderSi()
    await userEvent.click(screen.getByRole('button', { name: 'Los dos' }))

    expect(within(tarjeta()).getByRole('heading', { name: 'Registra a tu hijo de Estudiantes' })).toHaveFocus()
    expect(progreso()).toHaveAttribute('aria-valuenow', '3')
    expect(progreso()).toHaveAttribute('aria-valuemax', '4')
    expect(within(tarjeta()).getByRole('form', { name: 'Registrar un adolescente' })).toBeInTheDocument()
    expect(within(tarjeta()).queryByRole('button', { name: 'Listo' })).toBeNull()

    await userEvent.click(within(tarjeta()).getByRole('button', { name: 'Seguir con Niños' }))
    expect(within(tarjeta()).getByRole('heading', { name: 'Registra a tus hijos de Niños' })).toHaveFocus()
    expect(progreso()).toHaveAttribute('aria-valuenow', '4')
    expect(progreso()).toHaveAccessibleName('Paso 4 de 4')
    expect(within(tarjeta()).getByRole('link', { name: 'Registrar a mis hijos' })).toHaveAttribute('href', '/perfil#mis-hijos')
    expect(within(tarjeta()).queryByRole('form')).toBeNull()
  })
})

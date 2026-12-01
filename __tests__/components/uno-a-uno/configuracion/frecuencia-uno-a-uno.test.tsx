/**
 * @jest-environment jsdom
 *
 * T13d-4 (odd/tasks/uno-a-uno.md, S13.16, S13.23) — «Cada cuánto se espera un
 * 1 a 1»: the general value and, per active dirección, «Usa el general» or its
 * own number (7–365). Invalid values never reach guardarConfiguracion;
 * «Guardar» sends every dirección, «Usa el general» as null.
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const guardarMock = jest.fn()
const refreshMock = jest.fn()
const toast = { success: jest.fn(), error: jest.fn(), info: jest.fn() }

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  guardarConfiguracion: (...args: unknown[]) => guardarMock(...args),
}))
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock, replace: jest.fn(), push: jest.fn() }) }))
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => toast }))

import { FrecuenciaUnoAUno } from '@/components/uno-a-uno/configuracion/frecuencia-uno-a-uno'
import type { ConfiguracionUnoAUno } from '@/lib/uno-a-uno/configuracion'

const EXP = '11111111-1111-4111-8111-111111111111'
const CON = '22222222-2222-4222-8222-222222222222'
const EVE = '33333333-3333-4333-8333-333333333333'

const CONFIG: ConfiguracionUnoAUno = {
  dias: 30,
  direcciones: [
    { direccionId: EXP, direccion: 'Dirección de Experiencia', dias: null },
    { direccionId: CON, direccion: 'Dirección de Conexión', dias: 21 },
    { direccionId: EVE, direccion: 'Dirección de Eventos', dias: 60 },
  ],
}

beforeEach(() => {
  guardarMock.mockReset().mockResolvedValue({ ok: true })
  refreshMock.mockReset()
  toast.success.mockReset()
  toast.error.mockReset()
})

const fila = (direccion: string) => within(screen.getByRole('listitem', { name: direccion }))
const general = () => screen.getByLabelText('Para todos') as HTMLInputElement
const guardar = () => screen.getByRole('button', { name: /^guardar/i })

function escribir(campo: HTMLElement, valor: string) {
  fireEvent.change(campo, { target: { value: valor } })
  fireEvent.blur(campo)
}

describe('FrecuenciaUnoAUno — what it shows', () => {
  it('shows the general value and each dirección with its own number or «Usa el general»', () => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    expect(general().value).toBe('30')
    expect(screen.getByText('Entre 7 y 365 · por defecto 30')).toBeInTheDocument()

    expect(fila('Dirección de Experiencia').getByRole('button', { name: 'Usa el general' })).toHaveAttribute('aria-pressed', 'true')
    expect(fila('Dirección de Experiencia').getByText(/30/)).toBeInTheDocument()
    expect(fila('Dirección de Experiencia').queryByRole('spinbutton')).not.toBeInTheDocument()

    expect(fila('Dirección de Conexión').getByRole('button', { name: 'Propio' })).toHaveAttribute('aria-pressed', 'true')
    expect(fila('Dirección de Conexión').getByLabelText('Días para Dirección de Conexión')).toHaveValue(21)
  })

  it('shows 30 when nothing is stored (the parsed default)', () => {
    render(<FrecuenciaUnoAUno configuracion={{ dias: 30, direcciones: [] }} />)
    expect(general().value).toBe('30')
  })

  it('says the number measures the leader and that the smallest one applies', () => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    expect(
      screen.getByText(/se espera que cada líder haga al menos un 1 a 1 cada 30 días, con personas distintas/),
    ).toBeInTheDocument()
    expect(screen.getByText('Si alguien lidera en dos direcciones, se usa el número menor.')).toBeInTheDocument()
  })

  it('says when there is no active dirección', () => {
    render(<FrecuenciaUnoAUno configuracion={{ dias: 30, direcciones: [] }} />)
    expect(screen.getByText('No hay direcciones activas de Dream Team.')).toBeInTheDocument()
  })

  it('has no save bar until something changes', () => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    expect(screen.queryByRole('button', { name: /^guardar/i })).not.toBeInTheDocument()
    escribir(general(), '45')
    expect(screen.getByRole('region', { name: 'Cambios sin guardar' })).toHaveTextContent('1 cambio')
  })
})

describe('FrecuenciaUnoAUno — validation (7 to 365)', () => {
  it.each([
    ['6', true],
    ['7', false],
    ['365', false],
    ['366', true],
    ['', true],
    ['12.5', true],
  ])('general %s → error %s', (valor, conError) => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    escribir(general(), valor)
    const error = screen.queryByText('Escribe un número entre 7 y 365.')
    if (conError) {
      expect(error).toBeInTheDocument()
      expect(general()).toHaveAttribute('aria-invalid', 'true')
    } else {
      expect(error).not.toBeInTheDocument()
      expect(general()).not.toHaveAttribute('aria-invalid')
    }
  })

  it.each([
    ['6', true],
    ['7', false],
    ['365', false],
    ['366', true],
  ])('own value of a dirección %s → error %s', (valor, conError) => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    escribir(fila('Dirección de Conexión').getByLabelText('Días para Dirección de Conexión'), valor)
    expect(Boolean(fila('Dirección de Conexión').queryByText('Escribe un número entre 7 y 365.'))).toBe(conError)
  })

  it('does not call guardarConfiguracion while a value is invalid, and says how many to fix', () => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    escribir(general(), '6')
    escribir(fila('Dirección de Eventos').getByLabelText('Días para Dirección de Eventos'), '366')
    fireEvent.click(guardar())
    expect(guardarMock).not.toHaveBeenCalled()
    expect(screen.getByRole('region', { name: 'Cambios sin guardar' })).toHaveTextContent('Revisa 2 campos')
  })
})

describe('FrecuenciaUnoAUno — saving', () => {
  it('sends the general value and every dirección, «Usa el general» as null', async () => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    escribir(general(), '45')
    // Experiencia gets its own value; Eventos goes back to the general one.
    fireEvent.click(fila('Dirección de Experiencia').getByRole('button', { name: 'Propio' }))
    escribir(fila('Dirección de Experiencia').getByLabelText('Días para Dirección de Experiencia'), '14')
    fireEvent.click(fila('Dirección de Eventos').getByRole('button', { name: 'Usa el general' }))
    fireEvent.click(guardar())

    await waitFor(() => expect(guardarMock).toHaveBeenCalledTimes(1))
    expect(guardarMock).toHaveBeenCalledWith({
      dias: 45,
      direcciones: [
        { direccionId: EXP, dias: 14 },
        { direccionId: CON, dias: 21 },
        { direccionId: EVE, dias: null },
      ],
    })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Guardamos cada cuánto se espera un 1 a 1.'))
    expect(refreshMock).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Cambios sin guardar' })).not.toBeInTheDocument())
  })

  it('prefills «Propio» with the general value', () => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    fireEvent.click(fila('Dirección de Experiencia').getByRole('button', { name: 'Propio' }))
    expect(fila('Dirección de Experiencia').getByLabelText('Días para Dirección de Experiencia')).toHaveValue(30)
  })

  it('shows the server error and keeps the changes', async () => {
    guardarMock.mockResolvedValue({ ok: false, error: 'forbidden', message: 'Solo un administrador puede cambiar esta configuración.' })
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    escribir(general(), '45')
    fireEvent.click(guardar())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Solo un administrador puede cambiar esta configuración.'))
    expect(refreshMock).not.toHaveBeenCalled()
    expect(general().value).toBe('45')
    expect(screen.getByRole('region', { name: 'Cambios sin guardar' })).toBeInTheDocument()
  })

  it('«Cancelar» puts the loaded values back', () => {
    render(<FrecuenciaUnoAUno configuracion={CONFIG} />)
    escribir(general(), '45')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(general().value).toBe('30')
    expect(guardarMock).not.toHaveBeenCalled()
  })
})

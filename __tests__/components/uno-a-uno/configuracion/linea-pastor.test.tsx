/**
 * @jest-environment jsdom
 *
 * T13d-4 (odd/tasks/uno-a-uno.md, S13.17, S13.20) — «Línea directa del
 * pastor»: choose the pastor, his line with its origin, «Quitar», «Volver a
 * incluir», «Volver a la regla» and «Agregar a alguien». Every change goes
 * through ajustarLineaPastor and reloads the route; the people search is the
 * one of «Fusionar personas» (buscarPersonasParaFusion).
 */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const ajustarMock = jest.fn()
const buscarMock = jest.fn()
const refreshMock = jest.fn()
const replaceMock = jest.fn()
const toast = { success: jest.fn(), error: jest.fn(), info: jest.fn() }

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  ajustarLineaPastor: (...args: unknown[]) => ajustarMock(...args),
}))
jest.mock('@/lib/actions/personas-fusionar.actions', () => ({
  buscarPersonasParaFusion: (...args: unknown[]) => buscarMock(...args),
}))
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: refreshMock, replace: replaceMock, push: jest.fn() }),
  usePathname: () => '/admin/uno-a-uno',
}))
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => toast }))

import { LineaPastor } from '@/components/uno-a-uno/configuracion/linea-pastor'
import type { PersonaLineaPastor } from '@/lib/uno-a-uno/configuracion'

const P1 = '11111111-1111-4111-8111-111111111111'
const P2 = '22222222-2222-4222-8222-222222222222'
const MARIA = 'a1111111-1111-4111-8111-111111111111'
const ROSAURA = 'a2222222-2222-4222-8222-222222222222'
const MIGUEL = 'a3333333-3333-4333-8333-333333333333'
const ENGELS = 'a4444444-4444-4444-8444-444444444444'

const PASTORES = [
  { id: P1, nombre: 'Alfredo', apellido: 'Gomez' },
  { id: P2, nombre: 'Blanca', apellido: 'Rojas' },
]

const LINEA: PersonaLineaPastor[] = [
  { personaId: MARIA, nombre: 'María Laura', apellido: 'Navas', contexto: 'Directora · Dirección de Experiencia', origen: 'defecto', incluido: true },
  { personaId: ROSAURA, nombre: 'Rosaura', apellido: 'Afonso', contexto: null, origen: 'agregado', incluido: true },
  { personaId: MIGUEL, nombre: 'Miguel', apellido: 'Robles', contexto: 'Director · Dirección de Alabanza', origen: 'defecto', incluido: false },
]

function pintar(props: Partial<Parameters<typeof LineaPastor>[0]> = {}) {
  return render(<LineaPastor pastores={PASTORES} pastorId={P1} linea={LINEA} errorLinea={false} {...props} />)
}

beforeEach(() => {
  ajustarMock.mockReset().mockResolvedValue({ ok: true })
  buscarMock.mockReset().mockResolvedValue({ ok: true, data: [] })
  refreshMock.mockReset()
  replaceMock.mockReset()
  toast.success.mockReset()
  toast.error.mockReset()
})

const linea = () => within(screen.getByRole('list', { name: /^Línea directa de Alfredo Gomez/ }))
const quitados = () => within(screen.getByRole('list', { name: 'Quitados de la regla' }))

describe('LineaPastor — choosing the pastor', () => {
  it('shows an empty state and no select when nobody holds the pastor role', () => {
    pintar({ pastores: [], pastorId: null, linea: [] })
    expect(screen.getByText('Nadie tiene el rol de pastor')).toBeInTheDocument()
    expect(screen.queryByLabelText('Pastor')).not.toBeInTheDocument()
  })

  it('lists the pastors with the current one chosen, and choosing another reloads his line', () => {
    pintar()
    const select = screen.getByLabelText('Pastor') as HTMLSelectElement
    expect(select.value).toBe(P1)
    expect(Array.from(select.options).map((o) => o.text)).toEqual(['Alfredo Gomez', 'Blanca Rojas'])
    fireEvent.change(select, { target: { value: P2 } })
    expect(replaceMock).toHaveBeenCalledWith(`/admin/uno-a-uno?pastor=${P2}`, { scroll: false })
  })

  it('explains the rule and the limits of «Agregar»', () => {
    pintar()
    expect(screen.getByText(/directores de cada dirección de Dream Team y los directores generales de Grupos de Vida/)).toBeInTheDocument()
    expect(screen.getByText('No puedes agregar al pastor ni a su cónyuge.')).toBeInTheDocument()
  })
})

describe('LineaPastor — the line', () => {
  it('lists the people in the line with their origin, and the removed ones apart', () => {
    pintar()
    expect(linea().getAllByRole('listitem')).toHaveLength(2)
    const maria = within(linea().getByRole('listitem', { name: 'María Laura Navas' }))
    expect(maria.getByText('Directora · Dirección de Experiencia')).toBeInTheDocument()
    expect(maria.getByText('Por regla')).toBeInTheDocument()
    expect(within(linea().getByRole('listitem', { name: 'Rosaura Afonso' })).getByText('Agregado')).toBeInTheDocument()

    expect(screen.getByText(/Quitados de la regla ·/)).toHaveTextContent('Quitados de la regla · 1')
    const miguel = within(quitados().getByRole('listitem', { name: 'Miguel Robles' }))
    expect(miguel.getByText('Por regla · quitado')).toBeInTheDocument()
    expect(miguel.getByRole('button', { name: 'Volver a incluir a Miguel Robles en la línea directa' })).toBeInTheDocument()
  })

  it('lets a long «Por qué está» wrap to more lines instead of cutting it (T13e D6)', () => {
    const largo = 'Director general: Hombre +36, Director general: Mujeres +36, Director: Dirección de Conexión'
    pintar({ linea: [{ ...LINEA[0], contexto: largo }] })
    const celda = within(linea().getByRole('listitem', { name: 'María Laura Navas' })).getByText(largo)
    expect(celda.className).not.toMatch(/\b(truncate|line-clamp-\d+|text-ellipsis|whitespace-nowrap)\b/)
  })

  it('has no «Quitados» block when nobody was removed', () => {
    pintar({ linea: LINEA.filter((p) => p.incluido) })
    expect(screen.queryByText(/Quitados de la regla/)).not.toBeInTheDocument()
  })

  it('shows an empty state when the line is empty', () => {
    pintar({ linea: [] })
    expect(screen.getByText('Su línea directa está vacía')).toBeInTheDocument()
  })

  it('shows a load error when the line could not be read', () => {
    pintar({ linea: [], errorLinea: true })
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar la línea directa de este pastor. Recarga la página para intentarlo de nuevo.')
  })
})

describe('LineaPastor — adjusting', () => {
  it('«Quitar» removes the person (incluido false) and reloads', async () => {
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar a María Laura Navas de la línea directa' }))
    await waitFor(() => expect(ajustarMock).toHaveBeenCalledWith({ pastorId: P1, personaId: MARIA, incluido: false }))
    await waitFor(() => expect(refreshMock).toHaveBeenCalled())
    expect(toast.success).toHaveBeenCalledWith('Quitaste a María Laura Navas de la línea directa.')
  })

  it('«Volver a incluir» includes the person again (incluido true)', async () => {
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a incluir a Miguel Robles en la línea directa' }))
    await waitFor(() => expect(ajustarMock).toHaveBeenCalledWith({ pastorId: P1, personaId: MIGUEL, incluido: true }))
    await waitFor(() => expect(refreshMock).toHaveBeenCalled())
  })

  it('«Volver a la regla» returns every adjusted person to the rule (incluido null)', async () => {
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a la regla' }))
    await waitFor(() => expect(ajustarMock).toHaveBeenCalledTimes(2))
    expect(ajustarMock.mock.calls).toEqual([
      [{ pastorId: P1, personaId: ROSAURA, incluido: null }],
      [{ pastorId: P1, personaId: MIGUEL, incluido: null }],
    ])
    await waitFor(() => expect(refreshMock).toHaveBeenCalled())
  })

  it('«Volver a la regla» is disabled when nothing was adjusted', () => {
    pintar({ linea: LINEA.filter((p) => p.origen === 'defecto' && p.incluido) })
    expect(screen.getByRole('button', { name: 'Volver a la regla' })).toBeDisabled()
  })

  it('shows the server error and does not reload', async () => {
    ajustarMock.mockResolvedValue({ ok: false, error: 'invalid-input', message: 'El pastor y su cónyuge no pueden estar en su propia línea directa.' })
    pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar a Rosaura Afonso de la línea directa' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('El pastor y su cónyuge no pueden estar en su propia línea directa.'))
    expect(refreshMock).not.toHaveBeenCalled()
  })
})

describe('LineaPastor — «Agregar a alguien»', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  async function buscar(q: string) {
    fireEvent.change(screen.getByLabelText('Agregar a alguien'), { target: { value: q } })
    await act(async () => {
      jest.advanceTimersByTime(400)
    })
  }

  it('searches with the «Fusionar personas» search and adds the person (incluido true)', async () => {
    buscarMock.mockResolvedValue({
      ok: true,
      data: [
        { id: P1, nombre: 'Alfredo', apellido: 'Gomez', email: null, tieneCuenta: true },
        { id: MARIA, nombre: 'María Laura', apellido: 'Navas', email: null, tieneCuenta: true },
        { id: ENGELS, nombre: 'Engels', apellido: 'Galindez', email: 'engels@example.com', tieneCuenta: true },
      ],
    })
    pintar()
    await buscar('Eng')
    expect(buscarMock).toHaveBeenCalledWith('Eng')
    const resultados = within(await screen.findByRole('list', { name: 'Personas que coinciden' }))
    // The pastor himself and whoever is already in the line are not offered.
    expect(resultados.getAllByRole('listitem')).toHaveLength(1)
    fireEvent.click(resultados.getByRole('button', { name: 'Agregar a Engels Galindez' }))
    await waitFor(() => expect(ajustarMock).toHaveBeenCalledWith({ pastorId: P1, personaId: ENGELS, incluido: true }))
    await waitFor(() => expect(refreshMock).toHaveBeenCalled())
  })

  it('does not search under two characters', async () => {
    pintar()
    await buscar('E')
    expect(buscarMock).not.toHaveBeenCalled()
  })

  it('says when nobody matches', async () => {
    pintar()
    await buscar('Zzz')
    expect(await screen.findByText('Nadie coincide con esa búsqueda.')).toBeInTheDocument()
  })
})

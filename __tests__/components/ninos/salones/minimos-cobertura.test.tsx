/**
 * Mínimo de voluntarios por área y turno de Niños (odd/tasks/copiloto.md T5,
 * S4, S6; L16) inside /ninos/salones: per área a row per turno with its day
 * and hour, the saved minimum (empty when none is saved, with the sum of its
 * salones as the hint), the minimum that counts and a save button. The
 * section exists only when ninos_cobertura_minimos_leer returns áreas. All
 * data is fictitious.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { MinimosCobertura } from '@/components/ninos/salones/minimos-cobertura'
import { leerMinimosCobertura, type AreaMinimos } from '@/components/ninos/salones/minimos-cobertura-datos'
import { SalonesClient } from '@/components/ninos/salones/salones-client'

const fijarMinimoCobertura = jest.fn()

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn(), push: jest.fn(), replace: jest.fn() }) }))
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs }: { breadcrumbs?: React.ReactNode }) => <header>{breadcrumbs}</header>,
}))
jest.mock('@/lib/actions/ninos-salones.actions', () => ({
  guardarReglasSalon: jest.fn(),
  guardarDatosSalon: jest.fn(),
  guardarCarpeta: jest.fn(),
  crearSalon: jest.fn(),
}))
jest.mock('@/lib/actions/ninos-cobertura.actions', () => ({
  fijarMinimoCobertura: (...a: unknown[]) => fijarMinimoCobertura(...a),
}))

const CAMPUS = '33333333-3333-4333-8333-333333333333'
const WAUMBA = '11111111-1111-4111-8111-111111111111'
const UPSTREET = '44444444-4444-4444-8444-444444444444'
const T9 = '22222222-2222-4222-8222-222222222222'
const T11 = '55555555-5555-4555-8555-555555555555'

const LECTURA = {
  areas: [
    {
      area_id: WAUMBA,
      area: 'Waumba Land',
      campus_id: CAMPUS,
      turnos: [
        { turno_id: T9, turno: 'Primer servicio', dia: 0, hora: '09:00:00', minimo_guardado: null, suma_salones: 6, minimo_efectivo: 6 },
        { turno_id: T11, turno: 'Segundo servicio', dia: 0, hora: '11:30:00', minimo_guardado: 0, suma_salones: 4, minimo_efectivo: 0 },
      ],
    },
    {
      area_id: UPSTREET,
      area: 'UpStreet',
      campus_id: CAMPUS,
      turnos: [{ turno_id: T9, turno: 'Primer servicio', dia: 0, hora: '09:00:00', minimo_guardado: 5, suma_salones: 3, minimo_efectivo: 5 }],
    },
  ],
}

const areas = (): AreaMinimos[] => leerMinimosCobertura(LECTURA)
const fila = (nombre: RegExp) => screen.getByRole('listitem', { name: nombre })

beforeEach(() => jest.clearAllMocks())

describe('leerMinimosCobertura', () => {
  it('lee áreas y turnos con la hora en HH:MM y null cuando no hay mínimo guardado', () => {
    expect(areas()[0]).toEqual({
      areaId: WAUMBA,
      area: 'Waumba Land',
      campusId: CAMPUS,
      turnos: [
        { turnoId: T9, turno: 'Primer servicio', dia: 0, hora: '09:00', minimoGuardado: null, sumaSalones: 6, minimoEfectivo: 6 },
        { turnoId: T11, turno: 'Segundo servicio', dia: 0, hora: '11:30', minimoGuardado: 0, sumaSalones: 4, minimoEfectivo: 0 },
      ],
    })
  })

  it('sin datos o mal formados devuelve una lista vacía', () => {
    expect(leerMinimosCobertura(null)).toEqual([])
    expect(leerMinimosCobertura({ areas: 'x' })).toEqual([])
    expect(leerMinimosCobertura({ areas: [{ area: 'Sin id' }] })).toEqual([])
  })
})

describe('MinimosCobertura', () => {
  it('pinta una fila por turno con día y hora, el mínimo guardado y el que cuenta, y la explicación del 0', () => {
    render(<MinimosCobertura areas={areas()} />)
    expect(screen.getByRole('heading', { name: 'Mínimo de voluntarios por turno' })).toBeInTheDocument()
    expect(screen.getByText('0 = sin mínimo; si no fijas uno, se usa la suma de los mínimos de sus salones.')).toBeInTheDocument()

    const waumba = screen.getByRole('list', { name: 'Turnos de Waumba Land' })
    expect(within(waumba).getAllByRole('listitem')).toHaveLength(2)
    const primero = fila(/Waumba Land, Domingo 09:00/)
    expect(primero).toHaveTextContent('Domingo 09:00')
    expect(primero).toHaveTextContent('Primer servicio')
    expect(primero).toHaveTextContent('Mínimo que cuenta: 6')
    expect(within(primero).getByRole('button', { name: /Guardar/ })).toBeInTheDocument()

    expect(fila(/UpStreet, Domingo 09:00/)).toHaveTextContent('Mínimo que cuenta: 5')
    expect(within(fila(/UpStreet, Domingo 09:00/)).getByRole('spinbutton')).toHaveValue(5)
  })

  it('sin mínimo guardado el campo queda vacío con la pista de la suma; un 0 guardado se muestra como 0 sin pista', () => {
    render(<MinimosCobertura areas={areas()} />)
    const sinGuardar = fila(/Waumba Land, Domingo 09:00/)
    const campo = within(sinGuardar).getByRole('spinbutton', { name: 'Mínimo de Waumba Land, Domingo 09:00' })
    expect(campo).toHaveValue(null)
    expect(campo).toHaveAccessibleDescription('Usa la suma de sus salones: 6')

    const cero = fila(/Waumba Land, Domingo 11:30/)
    expect(within(cero).getByRole('spinbutton')).toHaveValue(0)
    expect(cero).toHaveTextContent('Mínimo que cuenta: 0')
    expect(within(cero).queryByText(/Usa la suma de sus salones/)).not.toBeInTheDocument()
  })

  it('guardar llama a la acción, muestra «Guardando…» y luego «Guardado» con el mínimo que cuenta nuevo', async () => {
    let resolver: (v: unknown) => void = () => {}
    fijarMinimoCobertura.mockReturnValue(new Promise((r) => (resolver = r)))
    render(<MinimosCobertura areas={areas()} />)
    const f = fila(/Waumba Land, Domingo 09:00/)
    fireEvent.change(within(f).getByRole('spinbutton'), { target: { value: '8' } })
    fireEvent.click(within(f).getByRole('button', { name: /Guardar/ }))

    expect(fijarMinimoCobertura).toHaveBeenCalledWith({ areaId: WAUMBA, turnoId: T9, minimo: 8 })
    expect(within(f).getByRole('status')).toHaveTextContent('Guardando…')
    resolver({ ok: true, data: { minimo: 8 } })

    await waitFor(() => expect(within(f).getByRole('status')).toHaveTextContent('Guardado'))
    expect(f).toHaveTextContent('Mínimo que cuenta: 8')
    expect(within(f).queryByText(/Usa la suma de sus salones/)).not.toBeInTheDocument()
  })

  it('guardar 0 es válido y deja el mínimo que cuenta en 0', async () => {
    fijarMinimoCobertura.mockResolvedValue({ ok: true, data: { minimo: 0 } })
    render(<MinimosCobertura areas={areas()} />)
    const f = fila(/UpStreet, Domingo 09:00/)
    fireEvent.change(within(f).getByRole('spinbutton'), { target: { value: '0' } })
    fireEvent.click(within(f).getByRole('button', { name: /Guardar/ }))
    expect(fijarMinimoCobertura).toHaveBeenCalledWith({ areaId: UPSTREET, turnoId: T9, minimo: 0 })
    await waitFor(() => expect(f).toHaveTextContent('Mínimo que cuenta: 0'))
  })

  it('un error de la acción se muestra en la fila y no cambia el mínimo que cuenta', async () => {
    fijarMinimoCobertura.mockResolvedValue({ ok: false, message: 'Solo la dirección o la coordinación de Niños fija el mínimo por turno.' })
    render(<MinimosCobertura areas={areas()} />)
    const f = fila(/Waumba Land, Domingo 09:00/)
    fireEvent.change(within(f).getByRole('spinbutton'), { target: { value: '8' } })
    fireEvent.click(within(f).getByRole('button', { name: /Guardar/ }))

    expect(await within(f).findByRole('alert')).toHaveTextContent('Solo la dirección o la coordinación de Niños fija el mínimo por turno.')
    expect(f).toHaveTextContent('Mínimo que cuenta: 6')
    expect(within(f).getByRole('status')).toBeEmptyDOMElement()
  })

  it('si la acción falla (red o excepción), la fila deja «Guardando…», muestra el error y se puede reintentar', async () => {
    fijarMinimoCobertura.mockRejectedValueOnce(new Error('Failed to fetch'))
    render(<MinimosCobertura areas={areas()} />)
    const f = fila(/Waumba Land, Domingo 09:00/)
    fireEvent.change(within(f).getByRole('spinbutton'), { target: { value: '8' } })
    fireEvent.click(within(f).getByRole('button', { name: /Guardar/ }))

    expect(await within(f).findByRole('alert')).toHaveTextContent('No se pudo guardar el mínimo. Intenta de nuevo.')
    expect(within(f).getByRole('status')).toBeEmptyDOMElement()
    expect(within(f).getByRole('button', { name: /Guardar/ })).not.toHaveAttribute('aria-disabled', 'true')
    expect(f).toHaveTextContent('Mínimo que cuenta: 6')

    fijarMinimoCobertura.mockResolvedValueOnce({ ok: true, data: { minimo: 8 } })
    fireEvent.click(within(f).getByRole('button', { name: /Guardar/ }))
    await waitFor(() => expect(within(f).getByRole('status')).toHaveTextContent('Guardado'))
    expect(fijarMinimoCobertura).toHaveBeenCalledTimes(2)
  })

  it('editar el campo tras un error lo quita', () => {
    render(<MinimosCobertura areas={areas()} />)
    const f = fila(/Waumba Land, Domingo 09:00/)
    const campo = within(f).getByRole('spinbutton')
    fireEvent.change(campo, { target: { value: '101' } })
    fireEvent.click(within(f).getByRole('button', { name: /Guardar/ }))
    expect(within(f).getByRole('alert')).toBeInTheDocument()

    fireEvent.change(campo, { target: { value: '10' } })
    expect(within(f).queryByRole('alert')).not.toBeInTheDocument()
    expect(campo).not.toHaveAttribute('aria-invalid')
    expect(campo).toHaveAccessibleDescription('Usa la suma de sus salones: 6')
  })

  it('la descripción accesible: la pista sin error; con error, el error (de InputSistema)', () => {
    render(<MinimosCobertura areas={areas()} />)
    const conPista = within(fila(/Waumba Land, Domingo 09:00/)).getByRole('spinbutton')
    const sinPista = within(fila(/UpStreet, Domingo 09:00/)).getByRole('spinbutton')
    expect(conPista).toHaveAccessibleDescription('Usa la suma de sus salones: 6')
    expect(sinPista).toHaveAccessibleDescription('')

    for (const campo of [conPista, sinPista]) {
      fireEvent.change(campo, { target: { value: '101' } })
      fireEvent.click(within(campo.closest('li') as HTMLElement).getByRole('button', { name: /Guardar/ }))
      expect(campo).toHaveAttribute('aria-invalid', 'true')
      expect(campo).toHaveAccessibleDescription('El mínimo por turno va de 0 a 100.')
    }
  })

  it.each([[''], ['101'], ['-1'], ['2.5']])('«%s» no se envía: pide un número de 0 a 100', (valor) => {
    render(<MinimosCobertura areas={areas()} />)
    const f = fila(/Waumba Land, Domingo 09:00/)
    fireEvent.change(within(f).getByRole('spinbutton'), { target: { value: valor } })
    fireEvent.click(within(f).getByRole('button', { name: /Guardar/ }))
    expect(fijarMinimoCobertura).not.toHaveBeenCalled()
    expect(within(f).getByRole('alert')).toHaveTextContent('El mínimo por turno va de 0 a 100.')
  })

  // odd/tasks/pendientes-tecnicos.md T3, S4: quitar un mínimo guardado vuelve a la suma de los salones.
  it('«Quitar mínimo» solo aparece en las filas con un mínimo guardado (también un 0)', () => {
    render(<MinimosCobertura areas={areas()} />)
    expect(within(fila(/Waumba Land, Domingo 09:00/)).queryByRole('button', { name: /Quitar mínimo/ })).not.toBeInTheDocument()
    expect(within(fila(/Waumba Land, Domingo 11:30/)).getByRole('button', { name: 'Quitar mínimo de Waumba Land, Domingo 11:30' })).toBeInTheDocument()
    expect(within(fila(/UpStreet, Domingo 09:00/)).getByRole('button', { name: 'Quitar mínimo de UpStreet, Domingo 09:00' })).toBeInTheDocument()
  })

  it('quitar llama a la acción con null, muestra «Quitando…» y luego «Mínimo quitado» con la suma de salones', async () => {
    let resolver: (v: unknown) => void = () => {}
    fijarMinimoCobertura.mockReturnValue(new Promise((r) => (resolver = r)))
    render(<MinimosCobertura areas={areas()} />)
    const f = fila(/UpStreet, Domingo 09:00/)
    fireEvent.click(within(f).getByRole('button', { name: /Quitar mínimo/ }))

    expect(fijarMinimoCobertura).toHaveBeenCalledWith({ areaId: UPSTREET, turnoId: T9, minimo: null })
    expect(within(f).getByRole('status')).toHaveTextContent('Quitando…')
    resolver({ ok: true, data: { minimo: null } })

    await waitFor(() => expect(within(f).getByRole('status')).toHaveTextContent('Mínimo quitado'))
    expect(f).toHaveTextContent('Mínimo que cuenta: 3')
    const campo = within(f).getByRole('spinbutton')
    expect(campo).toHaveValue(null)
    expect(campo).toHaveAccessibleDescription('Usa la suma de sus salones: 3')
    expect(within(f).queryByRole('button', { name: /Quitar mínimo/ })).not.toBeInTheDocument()
  })

  it('si quitar falla, la fila muestra el error y conserva el mínimo guardado', async () => {
    fijarMinimoCobertura.mockResolvedValueOnce({ ok: false, message: 'Solo la dirección o la coordinación de Niños fija el mínimo por turno.' })
    render(<MinimosCobertura areas={areas()} />)
    const f = fila(/UpStreet, Domingo 09:00/)
    fireEvent.click(within(f).getByRole('button', { name: /Quitar mínimo/ }))

    expect(await within(f).findByRole('alert')).toHaveTextContent('Solo la dirección o la coordinación de Niños fija el mínimo por turno.')
    expect(within(f).getByRole('status')).toBeEmptyDOMElement()
    expect(f).toHaveTextContent('Mínimo que cuenta: 5')
    expect(within(f).getByRole('spinbutton')).toHaveValue(5)

    fijarMinimoCobertura.mockRejectedValueOnce(new Error('Failed to fetch'))
    fireEvent.click(within(f).getByRole('button', { name: /Quitar mínimo/ }))
    await waitFor(() => expect(within(f).getByRole('alert')).toHaveTextContent('No se pudo quitar el mínimo. Intenta de nuevo.'))
    expect(f).toHaveTextContent('Mínimo que cuenta: 5')
  })

  it('un área sin turnos lo dice', () => {
    render(<MinimosCobertura areas={[{ areaId: WAUMBA, area: 'Waumba Land', campusId: CAMPUS, turnos: [] }]} />)
    expect(screen.getByText('Esta área no tiene turnos.')).toBeInTheDocument()
  })
})

describe('SalonesClient con mínimos', () => {
  const base = {
    campus: [{ id: CAMPUS, nombre: 'Barquisimeto' }],
    campusId: CAMPUS,
    salones: [],
    carpetas: [],
    equiposEditables: [],
    ocupadosHoy: {},
    fechaServicio: '2026-12-13',
    errorLectura: null,
  }

  it('sin áreas (sin_autoridad o ninguna) la sección no aparece', () => {
    render(<SalonesClient {...base} />)
    expect(screen.queryByRole('heading', { name: 'Mínimo de voluntarios por turno' })).not.toBeInTheDocument()
    render(<SalonesClient {...base} minimosCobertura={[]} />)
    expect(screen.queryByRole('heading', { name: 'Mínimo de voluntarios por turno' })).not.toBeInTheDocument()
  })

  it('con áreas la sección aparece en la configuración de salones', () => {
    render(<SalonesClient {...base} minimosCobertura={areas()} />)
    expect(screen.getByRole('heading', { name: 'Mínimo de voluntarios por turno' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Turnos de UpStreet' })).toBeInTheDocument()
  })
})

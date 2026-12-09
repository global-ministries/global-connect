import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { MisHijos } from '@/components/perfil/mis-hijos'
import { parseMisHijos } from '@/lib/platform/ninos/mis-hijos'

const rpc = jest.fn()
jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
jest.mock('@/lib/platform/ninos/fecha', () => ({
  ...jest.requireActual('@/lib/platform/ninos/fecha'),
  hoyEnCaracas: () => '2026-10-10',
}))

// The teen form has its own tests (registrar-adolescente-form.test.tsx); here only where it opens.
jest.mock('@/components/estudiantes/registro-padre/registrar-adolescente-form', () => ({
  RegistrarAdolescenteForm: ({ onCancelar, onCerrar }: { onCancelar?: () => void; onCerrar?: () => void }) => (
    <form aria-label="Datos del adolescente">
      <button type="button" onClick={onCancelar}>Cancelar</button>
      <button type="button" onClick={onCerrar}>Listo</button>
    </form>
  ),
}))

const fetchMock = jest.fn()
global.fetch = fetchMock as unknown as typeof fetch

beforeEach(() => {
  rpc.mockReset()
  fetchMock.mockReset()
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ campos: ['alergias'] }) })
})

/** The JSON body of the n-th save sent to the route. */
const guardado = (n = 0) => JSON.parse(fetchMock.mock.calls[n][1].body) as { payload: Record<string, unknown> }

const luis = {
  id: 'h1', nombre: 'Luis', apellido: 'Pérez', fecha_nacimiento: '2021-05-05', genero: 'Masculino', edad: 5,
  tiene_ficha: true, grado: null, alergias: 'Maní', necesidades_especiales: null, habitos: null, notas: null,
  puede_comer: null, cambio_panal: null, autoriza_imagen: null, escolarizado: null,
  autorizados: [{ id: 'a1', nombre: 'Abuela Rosa', telefono: '04140000000', relacion: 'Abuela' }],
  otros_padres: [{ nombre: 'Juan', apellido: 'Pérez' }], puede_editar_identidad: true,
}
const eva = {
  ...luis, id: 'h2', nombre: 'Eva', fecha_nacimiento: '2014-02-02', edad: 12, alergias: null, autorizados: [],
  otros_padres: [], puede_editar_identidad: false,
}

describe('MisHijos', () => {
  it('shows one card per child with age, allergies and the other parents', () => {
    render(<MisHijos hijos={parseMisHijos([luis, eva])} />)
    expect(screen.getByRole('heading', { name: 'Mis hijos' })).toBeInTheDocument()
    const [tarjetaLuis, tarjetaEva] = screen.getAllByTestId('mi-hijo')
    expect(tarjetaLuis).toHaveTextContent('Luis Pérez')
    expect(tarjetaLuis).toHaveTextContent('5 años')
    expect(tarjetaLuis).toHaveTextContent('Alergias: Maní')
    expect(tarjetaLuis).toHaveTextContent('Otros representantes: Juan Pérez')
    expect(tarjetaEva).toHaveTextContent('12 años')
    expect(tarjetaEva).toHaveTextContent('Sin alergias registradas')
    expect(within(tarjetaEva).queryByText(/Otros representantes/)).not.toBeInTheDocument()
  })

  it('edits a child in parent mode and refreshes the list after saving', async () => {
    rpc.mockResolvedValueOnce({ data: [{ ...luis, alergias: 'Maní y huevo' }, eva], error: null })
    render(<MisHijos hijos={parseMisHijos([luis, eva])} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos de Luis' }))

    expect(screen.queryByLabelText('Nivel')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Alergias'), { target: { value: 'Maní y huevo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Guardamos los datos de Luis.')).toBeInTheDocument()
    // Saved through the route (it emails the other parents when the pickup list changes).
    expect(fetchMock).toHaveBeenCalledWith('/api/ninos/mis-hijos/h1', expect.objectContaining({ method: 'POST' }))
    expect(guardado().payload).toEqual(expect.objectContaining({ alergias: 'Maní y huevo', nombre: 'Luis' }))
    expect(guardado().payload).not.toHaveProperty('salon_preferido_id')
    expect(rpc).not.toHaveBeenCalledWith('ninos_mis_hijos_guardar', expect.anything())
    expect(rpc).toHaveBeenNthCalledWith(1, 'ninos_mis_hijos')
    await waitFor(() => expect(screen.getAllByTestId('mi-hijo')[0]).toHaveTextContent('Alergias: Maní y huevo'))
  })

  it('says the data was saved but not refreshed when the reload fails, and retries', async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: { code: '500', message: 'fetch failed' } })
      .mockResolvedValueOnce({ data: [{ ...luis, alergias: 'Maní y huevo' }], error: null })
    render(<MisHijos hijos={parseMisHijos([luis])} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos de Luis' }))
    fireEvent.change(screen.getByLabelText('Alergias'), { target: { value: 'Maní y huevo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(
      await screen.findByText('Guardamos los datos de Luis, pero no pudimos actualizar la lista.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Guardamos los datos de Luis.')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('mi-hijo')[0]).toHaveTextContent('Alergias: Maní')

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar lista' }))
    await waitFor(() => expect(screen.getAllByTestId('mi-hijo')[0]).toHaveTextContent('Alergias: Maní y huevo'))
    expect(rpc).toHaveBeenNthCalledWith(2, 'ninos_mis_hijos')
    expect(screen.queryByRole('button', { name: 'Actualizar lista' })).not.toBeInTheDocument()
  })

  it('a child with an own account is edited without identity fields', () => {
    render(<MisHijos hijos={parseMisHijos([luis, eva])} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos de Eva' }))
    expect(screen.queryByLabelText('Nombre del niño 1')).not.toBeInTheDocument()
    expect(screen.getByText(/Eva tiene su propia cuenta/)).toBeInTheDocument()
  })

  it('shows the Spanish message of an RPC error and keeps the form open', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({ error: { code: '22023', message: 'nino_no_encontrado' } }),
    })
    render(<MisHijos hijos={parseMisHijos([luis])} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos de Luis' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos a este niño entre tus hijos. Recarga la página.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(rpc).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument()
  })

  it('a network failure while saving keeps the form open with a retry message', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    render(<MisHijos hijos={parseMisHijos([luis])} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos de Luis' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar. Intenta de nuevo.')
  })

  it('tells a parent how to add a missing child', () => {
    render(<MisHijos hijos={parseMisHijos([luis])} />)
    expect(screen.getByText(/pide en la mesa de check-in de Niños/)).toBeInTheDocument()
  })

  it('«Registrar un adolescente» sits next to «Agregar a mis hijos» and opens the Estudiantes request in a panel (T2b, S3)', async () => {
    render(<MisHijos hijos={[]} />)
    expect(screen.getByRole('button', { name: 'Agregar a mis hijos' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Datos del adolescente' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Registrar un adolescente' }))
    const panel = await screen.findByRole('dialog', { name: 'Registrar un adolescente' })
    expect(panel).toHaveTextContent('Para Estudiantes. Lo aprueba la dirección de Estudiantes.')
    expect(within(panel).getByRole('form', { name: 'Datos del adolescente' })).toBeInTheDocument()

    fireEvent.click(within(panel).getByRole('button', { name: 'Listo' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrar un adolescente' })).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Registrar un adolescente' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Registrar un adolescente' })).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrar un adolescente' })).toBeNull())
  })

  // odd/tasks/mis-hijos-unificado.md T4: the active visit (S5) and the teen's group (S4).
  it('shows the active visit with the pickup code, and «Su grupo» for each teen', () => {
    render(
      <MisHijos
        hijos={parseMisHijos([luis])}
        visitas={[{ ninoId: 'h1', nombre: 'Luis', salon: 'Preescolar II', entradaAt: '2026-10-11T13:05:00Z', estado: 'en_salon', codigo: '7301' }]}
        estudiantes={[{ hijo: { id: 't-1', nombre: 'Sofía', apellido: 'Pérez' }, grupos: [] }]}
      />,
    )
    expect(screen.getByRole('region', { name: 'Luis está en Preescolar II' })).toBeInTheDocument()
    expect(screen.getByTestId('codigo-retiro-h1')).toHaveTextContent('7301')
    expect(within(screen.getByRole('region', { name: 'Sofía Pérez' })).getByText('Su grupo')).toBeInTheDocument()
  })

  // T5 (S6): the salón's call, with «Voy en camino».
  it('shows the salón\'s call with «Voy en camino»', () => {
    render(
      <MisHijos
        hijos={parseMisHijos([luis])}
        llamados={[{ id: 'l-1', ninoId: 'h1', nombre: 'Luis', salon: 'Preescolar II', motivo: 'recoger', nota: null, creadoAt: '2026-10-11T13:05:00Z', atendidoAt: null }]}
      />,
    )
    expect(screen.getByRole('region', { name: 'Te llaman del salón Preescolar II: Pasar a buscarlo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voy en camino' })).toBeInTheDocument()
  })

  it('without a visit or teens nothing of that shows', () => {
    render(<MisHijos hijos={parseMisHijos([luis])} />)
    expect(screen.queryByText(/Código de retiro/)).not.toBeInTheDocument()
    expect(screen.queryByText('Su grupo')).not.toBeInTheDocument()
    expect(screen.queryByText(/Te llaman/)).not.toBeInTheDocument()
  })
})
